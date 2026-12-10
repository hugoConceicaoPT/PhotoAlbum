import { Readable } from "node:stream";
import { StorageConfigError, StorageLimitError, StorageNotFoundError } from "./errors.js";
import { assertValidObjectKey } from "./keys.js";
import { readBodyExactly, validatePutInput } from "./putInput.js";
import type { ObjectMetadata, PhotoStorage, PutObjectInput, PutObjectResult, StoredObject } from "./types.js";

/**
 * IN-MEMORY photo storage. FOR LOCAL DEVELOPMENT AND AUTOMATED TESTS ONLY.
 *
 * - Temporary: every object is lost when the process restarts, and it is not shared between replicas or
 *   processes. It must NEVER be used in production; the constructor refuses to run when NODE_ENV is "production".
 * - Bounded: the size safeguards below keep a test or a runaway upload from exhausting process memory.
 */
export interface MemoryStorageLimits {
  /** Largest single object, in bytes. */
  maxObjectBytes: number;
  /** Total bytes held (plus bytes of in-flight puts), in bytes. */
  maxTotalBytes: number;
  /** Maximum number of stored objects (plus in-flight puts). */
  maxObjects: number;
}

export const DEFAULT_MEMORY_LIMITS: MemoryStorageLimits = {
  maxObjectBytes: 25 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
  maxObjects: 5000,
};

/** Hard ceilings: configuration can lower the limits but never raise them beyond these. */
export const MEMORY_LIMIT_CEILINGS: MemoryStorageLimits = {
  maxObjectBytes: 100 * 1024 * 1024,
  maxTotalBytes: 1024 * 1024 * 1024,
  maxObjects: 100_000,
};

/** Size of the slices produced by get(); bounds per-chunk copying. */
export const MEMORY_READ_CHUNK_BYTES = 64 * 1024;

interface Entry {
  data: Buffer;
  contentType: string;
  lastModified: Date;
}

export interface MemoryStorageOptions {
  limits?: Partial<MemoryStorageLimits>;
  /** Defaults to process.env.NODE_ENV. Exposed so the production guard is testable. */
  nodeEnv?: string | undefined;
}

export function createMemoryStorage(options: MemoryStorageOptions = {}): PhotoStorage {
  const nodeEnv = "nodeEnv" in options ? options.nodeEnv : process.env.NODE_ENV;
  if (nodeEnv?.trim().toLowerCase() === "production") {
    throw new StorageConfigError(
      "The in-memory storage adapter is temporary (data is lost on restart) and must not be used in production.",
    );
  }
  const limits: MemoryStorageLimits = {
    maxObjectBytes: Math.min(options.limits?.maxObjectBytes ?? DEFAULT_MEMORY_LIMITS.maxObjectBytes, MEMORY_LIMIT_CEILINGS.maxObjectBytes),
    maxTotalBytes: Math.min(options.limits?.maxTotalBytes ?? DEFAULT_MEMORY_LIMITS.maxTotalBytes, MEMORY_LIMIT_CEILINGS.maxTotalBytes),
    maxObjects: Math.min(options.limits?.maxObjects ?? DEFAULT_MEMORY_LIMITS.maxObjects, MEMORY_LIMIT_CEILINGS.maxObjects),
  };

  const objects = new Map<string, Entry>();
  let usedBytes = 0;
  // Reservations for puts that are still reading their body, so concurrent puts cannot overshoot the limits.
  let reservedBytes = 0;
  let reservedCount = 0;

  return {
    driver: "memory",

    async put(input: PutObjectInput): Promise<PutObjectResult> {
      const key = validatePutInput(input);
      if (input.size > limits.maxObjectBytes) {
        throw new StorageLimitError("Object exceeds the in-memory storage object size limit");
      }
      // Reserve the growth this put needs (an overwrite only needs the difference) so concurrent puts that are
      // still reading their bodies cannot overshoot the limits together.
      const existing = objects.get(key);
      const growth = Math.max(0, input.size - (existing?.data.byteLength ?? 0));
      const newObject = existing ? 0 : 1;
      if (usedBytes + reservedBytes + growth > limits.maxTotalBytes) {
        throw new StorageLimitError("In-memory storage total size limit reached");
      }
      if (objects.size + reservedCount + newObject > limits.maxObjects) {
        throw new StorageLimitError("In-memory storage object count limit reached");
      }
      reservedBytes += growth;
      reservedCount += newObject;
      let data: Buffer;
      try {
        data = await readBodyExactly(input.body, input.size);
      } finally {
        reservedBytes -= growth;
        reservedCount -= newObject;
      }
      // Commit synchronously (no await between the checks and the write). The previous object may have been
      // deleted or replaced while the body was being read, so the limits are re-checked against the current state.
      const previous = objects.get(key);
      const delta = data.byteLength - (previous?.data.byteLength ?? 0);
      if (usedBytes + delta > limits.maxTotalBytes) {
        throw new StorageLimitError("In-memory storage total size limit reached");
      }
      if (!previous && objects.size + 1 > limits.maxObjects) {
        throw new StorageLimitError("In-memory storage object count limit reached");
      }
      usedBytes += delta;
      objects.set(key, { data, contentType: input.contentType, lastModified: new Date() });
      return { key, size: data.byteLength, contentType: input.contentType };
    },

    async get(key: string): Promise<StoredObject> {
      assertValidObjectKey(key);
      const entry = objects.get(key);
      if (!entry) throw new StorageNotFoundError();
      const data = entry.data; // immutable once stored (put always stores a private copy, nothing mutates it)
      async function* chunks(): AsyncGenerator<Buffer> {
        for (let offset = 0; offset < data.byteLength; offset += MEMORY_READ_CHUNK_BYTES) {
          // Copy each slice so a consumer that mutates a chunk cannot corrupt the stored object.
          yield Buffer.from(data.subarray(offset, offset + MEMORY_READ_CHUNK_BYTES));
        }
      }
      return { stream: Readable.from(chunks(), { objectMode: false }), size: data.byteLength, contentType: entry.contentType };
    },

    async head(key: string): Promise<ObjectMetadata> {
      assertValidObjectKey(key);
      const entry = objects.get(key);
      if (!entry) throw new StorageNotFoundError();
      return { key, size: entry.data.byteLength, contentType: entry.contentType, lastModified: entry.lastModified };
    },

    async exists(key: string): Promise<boolean> {
      assertValidObjectKey(key);
      return objects.has(key);
    },

    async delete(key: string): Promise<void> {
      assertValidObjectKey(key);
      const entry = objects.get(key);
      if (!entry) return;
      objects.delete(key);
      usedBytes -= entry.data.byteLength;
    },
  };
}
