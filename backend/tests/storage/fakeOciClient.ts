import { Readable } from "node:stream";
import type { OciObjectStorageClientLike } from "../../storage/index.js";

/**
 * SIMULATED OCI client for unit tests. It is an in-process fake that records requests; it is NOT OCI, performs no
 * network I/O and proves nothing about real OCI behavior (authentication, IAM, error shapes, streaming).
 */
export interface FakeOciClient extends OciObjectStorageClientLike {
  readonly calls: Array<{ op: string; request: Record<string, unknown> }>;
  readonly objects: Map<string, { data: Buffer; contentType: string; lastModified: Date }>;
  failNext(op: "putObject" | "getObject" | "headObject" | "deleteObject", error: unknown): void;
}

export function createFakeOciClient(): FakeOciClient {
  const objects = new Map<string, { data: Buffer; contentType: string; lastModified: Date }>();
  const calls: FakeOciClient["calls"] = [];
  const failures = new Map<string, unknown>();

  const ociStyleError = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
  const record = (op: string, request: object) => {
    calls.push({ op, request: { ...request } as Record<string, unknown> });
    if (failures.has(op)) {
      const err = failures.get(op);
      failures.delete(op);
      throw err;
    }
  };
  const idOf = (r: { namespaceName: string; bucketName: string; objectName: string }) => `${r.namespaceName}/${r.bucketName}/${r.objectName}`;

  return {
    calls,
    objects,
    failNext(op, error) {
      failures.set(op, error);
    },
    async putObject(request) {
      record("putObject", request);
      const body = request.putObjectBody;
      const chunks: Buffer[] = [];
      if (body instanceof Readable) for await (const c of body) chunks.push(Buffer.from(c as Uint8Array));
      else chunks.push(Buffer.from(body));
      objects.set(idOf(request), { data: Buffer.concat(chunks), contentType: request.contentType, lastModified: new Date() });
      return {};
    },
    async getObject(request) {
      record("getObject", request);
      const o = objects.get(idOf(request));
      if (!o) throw ociStyleError(404, "ObjectNotFound: The object was not found in the bucket (secret-detail)");
      return { value: Readable.from([o.data]), contentLength: o.data.length, contentType: o.contentType };
    },
    async headObject(request) {
      record("headObject", request);
      const o = objects.get(idOf(request));
      if (!o) throw ociStyleError(404, "NotFound");
      return { contentLength: o.data.length, contentType: o.contentType, lastModified: o.lastModified };
    },
    async deleteObject(request) {
      record("deleteObject", request);
      if (!objects.delete(idOf(request))) throw ociStyleError(404, "NotFound");
      return {};
    },
  };
}
