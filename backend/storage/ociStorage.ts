import { Readable } from "node:stream";
import { StorageError, StorageNotFoundError, StorageOperationError } from "./errors.js";
import { assertValidObjectKey } from "./keys.js";
import { sizeGuardedStream, validatePutInput } from "./putInput.js";
import type { ObjectMetadata, PhotoStorage, PutObjectInput, PutObjectResult, StoredObject } from "./types.js";

/**
 * The subset of the OCI Object Storage client this adapter uses. The real client (oci-objectstorage
 * ObjectStorageClient, created in ociClient.ts) satisfies it; tests supply a SIMULATED fake.
 * There is deliberately no pre-authenticated-request or public-URL operation here: the bucket is private and every
 * read goes through the backend (decision 1).
 */
export interface OciObjectStorageClientLike {
  putObject(request: {
    namespaceName: string;
    bucketName: string;
    objectName: string;
    putObjectBody: Buffer | Uint8Array | Readable;
    contentLength: number;
    contentType: string;
  }): Promise<unknown>;
  getObject(request: { namespaceName: string; bucketName: string; objectName: string }): Promise<{
    /** Node Readable or a web ReadableStream, depending on the SDK runtime. */
    value: unknown;
    contentLength?: number;
    contentType?: string;
  }>;
  headObject(request: { namespaceName: string; bucketName: string; objectName: string }): Promise<{
    contentLength?: number;
    contentType?: string;
    lastModified?: Date;
  }>;
  deleteObject(request: { namespaceName: string; bucketName: string; objectName: string }): Promise<unknown>;
}

export interface OciPhotoStorageOptions {
  client: OciObjectStorageClientLike;
  /** Owner-supplied values; this adapter never defaults or invents them. */
  namespace: string;
  bucketName: string;
}

function isNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { statusCode?: unknown }).statusCode === 404;
}

function toNodeReadable(value: unknown): Readable {
  if (value instanceof Readable) return value;
  if (value && typeof (value as { getReader?: unknown }).getReader === "function") {
    return Readable.fromWeb(value as Parameters<typeof Readable.fromWeb>[0]);
  }
  if (value && typeof (value as { pipe?: unknown }).pipe === "function") return new Readable().wrap(value as NodeJS.ReadableStream);
  throw new StorageOperationError("get", new Error("Unsupported response body type"));
}

/**
 * OCI Object Storage adapter (private bucket, application-level only).
 *
 * STATUS: prepared, NOT verified against real OCI. It is unit-tested only with a simulated client. Real behavior
 * (authentication, IAM permissions, streaming, error shapes) is untested until the owner supplies a development
 * bucket, namespace, region and identity (decision 4).
 */
export function createOciPhotoStorage(options: OciPhotoStorageOptions): PhotoStorage {
  const { client, namespace, bucketName } = options;
  const target = (objectName: string) => ({ namespaceName: namespace, bucketName, objectName });

  return {
    driver: "oci",

    async put(input: PutObjectInput): Promise<PutObjectResult> {
      const key = validatePutInput(input);
      const body = input.body instanceof Readable ? sizeGuardedStream(input.body, input.size) : input.body;
      try {
        await client.putObject({
          ...target(key),
          putObjectBody: body,
          contentLength: input.size,
          contentType: input.contentType,
        });
      } catch (err) {
        if (body instanceof Readable) body.destroy();
        if (err instanceof StorageError) throw err;
        throw new StorageOperationError("put", err);
      }
      return { key, size: input.size, contentType: input.contentType };
    },

    async get(key: string): Promise<StoredObject> {
      assertValidObjectKey(key);
      let response: Awaited<ReturnType<OciObjectStorageClientLike["getObject"]>>;
      try {
        response = await client.getObject(target(key));
      } catch (err) {
        if (isNotFound(err)) throw new StorageNotFoundError(err);
        throw new StorageOperationError("get", err);
      }
      let stream: Readable;
      try {
        stream = toNodeReadable(response.value);
      } catch (err) {
        throw err instanceof StorageError ? err : new StorageOperationError("get", err);
      }
      if (typeof response.contentLength !== "number" || !Number.isFinite(response.contentLength)) {
        stream.destroy();
        throw new StorageOperationError("get", new Error("Missing content length"));
      }
      if (typeof response.contentType !== "string" || response.contentType.length === 0) {
        stream.destroy();
        throw new StorageOperationError("get", new Error("Missing content type"));
      }
      return { stream, size: response.contentLength, contentType: response.contentType };
    },

    async head(key: string): Promise<ObjectMetadata> {
      assertValidObjectKey(key);
      try {
        const r = await client.headObject(target(key));
        if (typeof r.contentLength !== "number" || typeof r.contentType !== "string") {
          throw new Error("Incomplete object metadata");
        }
        return {
          key,
          size: r.contentLength,
          contentType: r.contentType,
          ...(r.lastModified instanceof Date ? { lastModified: r.lastModified } : {}),
        };
      } catch (err) {
        if (isNotFound(err)) throw new StorageNotFoundError(err);
        throw new StorageOperationError("head", err);
      }
    },

    async exists(key: string): Promise<boolean> {
      assertValidObjectKey(key);
      try {
        await client.headObject(target(key));
        return true;
      } catch (err) {
        if (isNotFound(err)) return false;
        throw new StorageOperationError("head", err);
      }
    },

    async delete(key: string): Promise<void> {
      assertValidObjectKey(key);
      try {
        await client.deleteObject(target(key));
      } catch (err) {
        if (isNotFound(err)) return; // idempotent
        throw new StorageOperationError("delete", err);
      }
    },
  };
}
