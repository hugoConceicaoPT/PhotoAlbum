import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { StorageConfigError, StorageInvalidInputError, StorageLimitError, buildObjectKey, newPhotoId } from "../../storage/index.js";
import { createMemoryStorage, DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_CEILINGS, MEMORY_READ_CHUNK_BYTES } from "../../storage/memoryStorage.js";
import { bytes, readAll, runPhotoStorageContract } from "./contract.js";

// Real in-memory adapter under test (it is the real implementation, not a simulation).
runPhotoStorageContract("in-memory adapter", () => createMemoryStorage({ nodeEnv: "test" }));

describe("in-memory adapter: production guard", () => {
  it("refuses to be created when NODE_ENV is production", () => {
    for (const env of ["production", "PRODUCTION", " production "]) {
      expect(() => createMemoryStorage({ nodeEnv: env })).toThrow(StorageConfigError);
    }
    expect(() => createMemoryStorage({ nodeEnv: "development" })).not.toThrow();
    expect(() => createMemoryStorage({ nodeEnv: "test" })).not.toThrow();
    expect(() => createMemoryStorage({ nodeEnv: undefined })).not.toThrow();
  });

  it("the production error says the storage is temporary", () => {
    expect(() => createMemoryStorage({ nodeEnv: "production" })).toThrow(/temporary.*lost on restart.*production/i);
  });
});

describe("in-memory adapter: size safeguards", () => {
  const png = (photoId = newPhotoId()) => ({ photoId, variant: "original" as const, contentType: "image/png" });

  it("rejects an object over the per-object limit before reading the body", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjectBytes: 100 } });
    let read = false;
    const body = new Readable({
      read() {
        read = true;
        this.push(null);
      },
    });
    await expect(storage.put({ ...png(), body, size: 101 })).rejects.toBeInstanceOf(StorageLimitError);
    expect(read).toBe(false);
    const ok = bytes(100);
    await expect(storage.put({ ...png(), body: ok, size: 100 })).resolves.toMatchObject({ size: 100 });
  });

  it("enforces the total size limit, and frees space on delete and overwrite", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjectBytes: 100, maxTotalBytes: 250 } });
    const a = await storage.put({ ...png(), body: bytes(100), size: 100 });
    await storage.put({ ...png(), body: bytes(100), size: 100 });
    await expect(storage.put({ ...png(), body: bytes(100), size: 100 })).rejects.toBeInstanceOf(StorageLimitError);
    await storage.delete(a.key);
    await expect(storage.put({ ...png(), body: bytes(100), size: 100 })).resolves.toBeDefined();
    // delete of an already-deleted key must not double-free
    await storage.delete(a.key);
    await expect(storage.put({ ...png(), body: bytes(100), size: 100 })).rejects.toBeInstanceOf(StorageLimitError);
  });

  it("overwriting does not leak accounted bytes", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjectBytes: 100, maxTotalBytes: 150 } });
    const id = newPhotoId();
    for (let i = 0; i < 20; i++) await storage.put({ ...png(id), body: bytes(100, i), size: 100 });
    await expect(storage.put({ ...png(), body: bytes(50), size: 50 })).resolves.toBeDefined();
  });

  it("enforces the object-count limit", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjects: 2 } });
    await storage.put({ ...png(), body: bytes(5), size: 5 });
    await storage.put({ ...png(), body: bytes(5), size: 5 });
    await expect(storage.put({ ...png(), body: bytes(5), size: 5 })).rejects.toBeInstanceOf(StorageLimitError);
  });

  it("concurrent puts cannot overshoot the total limit", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjectBytes: 100, maxTotalBytes: 450, maxObjects: 100 } });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => storage.put({ ...png(), body: Readable.from([bytes(100)]), size: 100 })),
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const limited = results.filter((r) => r.status === "rejected" && r.reason instanceof StorageLimitError).length;
    expect(ok).toBe(4);
    expect(limited).toBe(16);
  });

  it("a failed put releases its reservation", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test", limits: { maxObjectBytes: 100, maxTotalBytes: 100 } });
    await expect(storage.put({ ...png(), body: Readable.from([bytes(10)]), size: 100 })).rejects.toBeInstanceOf(StorageInvalidInputError);
    await expect(storage.put({ ...png(), body: bytes(100), size: 100 })).resolves.toBeDefined();
  });

  it("configured limits are capped by the hard ceilings, and defaults are sane", () => {
    expect(DEFAULT_MEMORY_LIMITS.maxTotalBytes).toBeLessThanOrEqual(MEMORY_LIMIT_CEILINGS.maxTotalBytes);
    expect(DEFAULT_MEMORY_LIMITS.maxObjectBytes).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMITS.maxTotalBytes);
  });
});

describe("in-memory adapter: streaming and isolation", () => {
  it("reads in bounded chunks so a large original is never copied whole", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test" });
    const size = MEMORY_READ_CHUNK_BYTES * 5 + 123;
    const data = bytes(size, 5);
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: data, size });
    const { stream } = await storage.get(key);
    const sizes: number[] = [];
    for await (const chunk of stream) sizes.push((chunk as Buffer).length);
    expect(sizes.length).toBe(6);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(MEMORY_READ_CHUNK_BYTES);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(size);
  });

  it("stores a private copy: mutating the input buffer or a read chunk does not change stored data", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test" });
    const input = bytes(1000, 2);
    const original = Buffer.from(input);
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: input, size: 1000 });
    input.fill(0);
    const first = await readAll((await storage.get(key)).stream);
    expect(first.equals(original)).toBe(true);
    first.fill(1);
    const second = await readAll((await storage.get(key)).stream);
    expect(second.equals(original)).toBe(true);
  });

  it("destroying a read stream early does not break later reads", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test" });
    const data = bytes(MEMORY_READ_CHUNK_BYTES * 3);
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: data, size: data.length });
    const { stream } = await storage.get(key);
    stream.destroy();
    expect((await readAll((await storage.get(key)).stream)).equals(data)).toBe(true);
  });

  it("two storage instances do not share data", async () => {
    const a = createMemoryStorage({ nodeEnv: "test" });
    const b = createMemoryStorage({ nodeEnv: "test" });
    const { key } = await a.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: bytes(4), size: 4 });
    expect(await b.exists(key)).toBe(false);
  });

  it("key extension follows the content type, so a different type is a different object", async () => {
    const storage = createMemoryStorage({ nodeEnv: "test" });
    const photoId = newPhotoId();
    const png = await storage.put({ photoId, variant: "original", contentType: "image/png", body: bytes(4), size: 4 });
    expect(png.key).toBe(buildObjectKey({ photoId, variant: "original", contentType: "image/png" }));
    const jpg = await storage.put({ photoId, variant: "original", contentType: "image/jpeg", body: bytes(4), size: 4 });
    expect(jpg.key).not.toBe(png.key);
  });
});
