import { Readable, Transform } from "node:stream";
import { StorageInvalidInputError } from "./errors.js";
import { buildObjectKey } from "./keys.js";
import type { PutObjectInput } from "./types.js";

/** Validates a put request and returns the generated key. Shared by every adapter so they behave identically. */
export function validatePutInput(input: PutObjectInput): string {
  if (!input || typeof input !== "object") throw new StorageInvalidInputError("Invalid put request");
  const key = buildObjectKey({ photoId: input.photoId, variant: input.variant, contentType: input.contentType });
  if (!Number.isSafeInteger(input.size) || input.size < 1) {
    throw new StorageInvalidInputError("Object size must be a positive integer");
  }
  if (!isBinaryBody(input.body)) throw new StorageInvalidInputError("Unsupported body type");
  if (!(input.body instanceof Readable) && input.body.byteLength !== input.size) {
    throw new StorageInvalidInputError("Declared size does not match body length");
  }
  return key;
}

export function isBinaryBody(body: unknown): body is Buffer | Uint8Array | Readable {
  return body instanceof Uint8Array || body instanceof Readable;
}

/**
 * Reads a body fully into a NEW Buffer (a copy, so later changes by the caller cannot alter stored data),
 * enforcing the declared size while reading: a stream longer than `size` is destroyed as soon as it exceeds it,
 * and one shorter than `size` is rejected. Never buffers more than `size` bytes.
 */
export async function readBodyExactly(body: Buffer | Uint8Array | Readable, size: number): Promise<Buffer> {
  if (!(body instanceof Readable)) return Buffer.from(body);
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of body) {
      if (!(chunk instanceof Uint8Array)) throw new StorageInvalidInputError("Stream must produce binary chunks");
      total += chunk.byteLength;
      if (total > size) throw new StorageInvalidInputError("Body is larger than the declared size");
      chunks.push(Buffer.from(chunk));
    }
  } catch (err) {
    body.destroy();
    if (err instanceof StorageInvalidInputError) throw err;
    throw new StorageInvalidInputError("Body stream failed");
  }
  if (total !== size) throw new StorageInvalidInputError("Body is shorter than the declared size");
  return Buffer.concat(chunks, total);
}

/**
 * Wraps a source stream so it errors (StorageInvalidInputError) when it produces more or fewer than `size` bytes,
 * without buffering. Used when the provider is given a stream plus a Content-Length.
 */
export function sizeGuardedStream(source: Readable, size: number): Readable {
  let total = 0;
  const guard = new Transform({
    transform(chunk: unknown, _enc, cb) {
      if (!(chunk instanceof Uint8Array)) return cb(new StorageInvalidInputError("Stream must produce binary chunks"));
      total += chunk.byteLength;
      if (total > size) return cb(new StorageInvalidInputError("Body is larger than the declared size"));
      cb(null, chunk);
    },
    flush(cb) {
      if (total !== size) return cb(new StorageInvalidInputError("Body is shorter than the declared size"));
      cb();
    },
  });
  source.on("error", () => guard.destroy(new StorageInvalidInputError("Body stream failed")));
  guard.on("close", () => {
    if (!source.destroyed) source.destroy();
  });
  return source.pipe(guard);
}
