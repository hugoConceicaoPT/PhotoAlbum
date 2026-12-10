import type { Readable } from "node:stream";
import type { PhotoVariant } from "./keys.js";

export interface PutObjectInput {
  /** Backend-generated photo id (see newPhotoId). The adapter derives the key; callers never supply one. */
  photoId: string;
  variant: PhotoVariant;
  /** DETECTED content type (image/jpeg, image/png, image/webp or image/gif), never the client-declared one. */
  contentType: string;
  /** Bytes to store. A stream is consumed incrementally; it is not required to fit in memory for OCI. */
  body: Buffer | Uint8Array | Readable;
  /** Exact byte length of `body`. A mismatch (shorter or longer) is rejected and nothing is stored. */
  size: number;
}

export interface PutObjectResult {
  /** Generated object key (photos/{photoId}/{variant}.{ext}). Store it in PostgreSQL; never send it to clients. */
  key: string;
  size: number;
  contentType: string;
}

export interface ObjectMetadata {
  key: string;
  size: number;
  contentType: string;
  lastModified?: Date;
}

export interface StoredObject {
  /**
   * Readable byte stream. Consume it incrementally (pipe to the HTTP response); the caller must destroy it if it
   * stops reading early (for example when the client disconnects) to release the underlying connection.
   */
  stream: Readable;
  size: number;
  contentType: string;
}

export type StorageDriverName = "memory" | "oci";

/**
 * Storage boundary for photo objects (thumbnail, preview and sanitized original of the same photo are separate
 * objects). All implementations throw only StorageError subclasses (storage/errors.ts):
 *
 * - put: overwrites an existing object with the same key (same photoId + variant + extension). Throws
 *   StorageInvalidInputError (bad id, variant, content type, size mismatch, unreadable body),
 *   StorageLimitError (adapter safeguards) or StorageOperationError (provider failure).
 * - get / head: StorageNotFoundError when the object does not exist.
 * - exists: never throws NotFound; false for a missing object.
 * - delete: idempotent. Deleting a missing object succeeds.
 * - every key argument is validated; anything the backend could not have generated throws StorageInvalidKeyError.
 *
 * Authorization is NOT part of this interface. Ownership checks and the future short-lived photo tokens run in the
 * backend before a key is passed here, so they are identical for every adapter.
 */
export interface PhotoStorage {
  readonly driver: StorageDriverName;
  put(input: PutObjectInput): Promise<PutObjectResult>;
  get(key: string): Promise<StoredObject>;
  head(key: string): Promise<ObjectMetadata>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}
