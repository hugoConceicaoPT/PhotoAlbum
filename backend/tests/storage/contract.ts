import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  StorageError,
  StorageInvalidInputError,
  StorageInvalidKeyError,
  StorageNotFoundError,
  buildObjectKey,
  newPhotoId,
  parseObjectKey,
  type PhotoStorage,
} from "../../storage/index.js";

/**
 * Reusable PhotoStorage contract suite. Every adapter must pass it unchanged:
 * - in-memory adapter (real implementation under test)
 * - OCI adapter with a SIMULATED client (see ociStorage.test.ts; this is NOT a real OCI test)
 * - the OCI adapter against a real development bucket, once the owner supplies one (not possible today)
 */
export async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

export function bytes(size: number, seed = 1): Buffer {
  const b = Buffer.alloc(size);
  for (let i = 0; i < size; i++) b[i] = (i * 31 + seed) & 0xff;
  return b;
}

export function runPhotoStorageContract(label: string, createStorage: () => PhotoStorage | Promise<PhotoStorage>): void {
  describe(`PhotoStorage contract: ${label}`, () => {
    it("put then get/head/exists round-trip with the stored content type and size", async () => {
      const storage = await createStorage();
      const data = bytes(1000);
      const photoId = newPhotoId();
      const put = await storage.put({ photoId, variant: "original", contentType: "image/png", body: data, size: data.length });
      expect(put).toEqual({ key: `photos/${photoId}/original.png`, size: 1000, contentType: "image/png" });

      expect(await storage.exists(put.key)).toBe(true);
      const head = await storage.head(put.key);
      expect(head).toMatchObject({ key: put.key, size: 1000, contentType: "image/png" });
      const got = await storage.get(put.key);
      expect(got.size).toBe(1000);
      expect(got.contentType).toBe("image/png");
      expect((await readAll(got.stream)).equals(data)).toBe(true);
    });

    it("accepts a stream body with a declared size", async () => {
      const storage = await createStorage();
      const data = bytes(200_000, 7);
      const photoId = newPhotoId();
      const put = await storage.put({
        photoId,
        variant: "preview",
        contentType: "image/webp",
        body: Readable.from([data.subarray(0, 70_000), data.subarray(70_000)]),
        size: data.length,
      });
      expect(put.key).toBe(`photos/${photoId}/preview.webp`);
      expect((await readAll((await storage.get(put.key)).stream)).equals(data)).toBe(true);
    });

    it("get returns a readable stream (incremental reads, not a buffer)", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const data = bytes(300_000, 3);
      const { key } = await storage.put({ photoId, variant: "original", contentType: "image/jpeg", body: data, size: data.length });
      const { stream } = await storage.get(key);
      expect(stream).toBeInstanceOf(Readable);
      expect(Buffer.isBuffer(stream)).toBe(false);
      let total = 0;
      for await (const chunk of stream) total += (chunk as Uint8Array).byteLength;
      expect(total).toBe(300_000);
    });

    it("stores thumbnail, preview and original of one photo as separate objects", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const a = bytes(10, 1);
      const b = bytes(20, 2);
      const c = bytes(30, 3);
      const t = await storage.put({ photoId, variant: "thumbnail", contentType: "image/webp", body: a, size: a.length });
      const p = await storage.put({ photoId, variant: "preview", contentType: "image/webp", body: b, size: b.length });
      const o = await storage.put({ photoId, variant: "original", contentType: "image/jpeg", body: c, size: c.length });
      expect(new Set([t.key, p.key, o.key]).size).toBe(3);
      expect((await readAll((await storage.get(t.key)).stream)).equals(a)).toBe(true);
      expect((await readAll((await storage.get(p.key)).stream)).equals(b)).toBe(true);
      expect((await readAll((await storage.get(o.key)).stream)).equals(c)).toBe(true);

      await storage.delete(p.key);
      expect(await storage.exists(p.key)).toBe(false);
      expect(await storage.exists(t.key)).toBe(true);
      expect(await storage.exists(o.key)).toBe(true);
    });

    it("missing objects give a typed not-found error (get, head) and false (exists); delete is idempotent", async () => {
      const storage = await createStorage();
      const key = buildObjectKey({ photoId: newPhotoId(), variant: "original", contentType: "image/png" });
      await expect(storage.get(key)).rejects.toBeInstanceOf(StorageNotFoundError);
      await expect(storage.head(key)).rejects.toBeInstanceOf(StorageNotFoundError);
      expect(await storage.exists(key)).toBe(false);
      await expect(storage.delete(key)).resolves.toBeUndefined();

      const err = await storage.get(key).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(StorageError);
      expect((err as StorageError).code).toBe("NOT_FOUND");
      expect((err as Error).message).not.toContain(key);
    });

    it("delete removes the object", async () => {
      const storage = await createStorage();
      const data = bytes(50);
      const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/gif", body: data, size: 50 });
      await storage.delete(key);
      expect(await storage.exists(key)).toBe(false);
      await expect(storage.get(key)).rejects.toBeInstanceOf(StorageNotFoundError);
      await expect(storage.delete(key)).resolves.toBeUndefined();
    });

    it("put to the same photo, variant and extension overwrites the previous content", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const first = bytes(100, 1);
      const second = bytes(64, 9);
      const a = await storage.put({ photoId, variant: "thumbnail", contentType: "image/webp", body: first, size: first.length });
      const b = await storage.put({ photoId, variant: "thumbnail", contentType: "image/webp", body: second, size: second.length });
      expect(b.key).toBe(a.key);
      expect((await storage.head(a.key)).size).toBe(64);
      expect((await readAll((await storage.get(a.key)).stream)).equals(second)).toBe(true);
    });

    it("rejects a declared size that does not match the body, and stores nothing", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const key = buildObjectKey({ photoId, variant: "original", contentType: "image/png" });
      const data = bytes(100);
      await expect(storage.put({ photoId, variant: "original", contentType: "image/png", body: data, size: 99 })).rejects.toBeInstanceOf(StorageInvalidInputError);
      await expect(
        storage.put({ photoId, variant: "original", contentType: "image/png", body: Readable.from([data]), size: 99 }),
      ).rejects.toBeInstanceOf(StorageInvalidInputError);
      await expect(
        storage.put({ photoId, variant: "original", contentType: "image/png", body: Readable.from([data]), size: 101 }),
      ).rejects.toBeInstanceOf(StorageInvalidInputError);
      await expect(storage.put({ photoId, variant: "original", contentType: "image/png", body: data, size: 0 })).rejects.toBeInstanceOf(StorageInvalidInputError);
      expect(await storage.exists(key)).toBe(false);
    });

    it("a failed overwrite leaves the previous object intact", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const good = bytes(80, 4);
      const { key } = await storage.put({ photoId, variant: "original", contentType: "image/png", body: good, size: 80 });
      await expect(
        storage.put({ photoId, variant: "original", contentType: "image/png", body: Readable.from([bytes(10)]), size: 80 }),
      ).rejects.toBeInstanceOf(StorageInvalidInputError);
      expect((await readAll((await storage.get(key)).stream)).equals(good)).toBe(true);
    });

    it("rejects unsupported content types, bad photo ids, bad variants and non-binary bodies", async () => {
      const storage = await createStorage();
      const data = bytes(10);
      const base = { photoId: newPhotoId(), variant: "original" as const, contentType: "image/png", body: data, size: 10 };
      for (const contentType of ["image/svg+xml", "text/html", "application/octet-stream", "IMAGE/PNG", "image/png; charset=x", ""]) {
        await expect(storage.put({ ...base, contentType })).rejects.toBeInstanceOf(StorageInvalidInputError);
      }
      for (const photoId of ["", "../../etc/passwd", "photo.png", "A".repeat(32), "a".repeat(31), "a".repeat(33), `${"a".repeat(31)}/`]) {
        await expect(storage.put({ ...base, photoId })).rejects.toBeInstanceOf(StorageInvalidInputError);
      }
      await expect(storage.put({ ...base, variant: "huge" as never })).rejects.toBeInstanceOf(StorageInvalidInputError);
      await expect(storage.put({ ...base, body: "text" as never })).rejects.toBeInstanceOf(StorageInvalidInputError);
    });

    it("rejects keys the backend could not have generated, for every key-taking operation", async () => {
      const storage = await createStorage();
      const id = newPhotoId();
      const bad = [
        "",
        "../secret",
        `photos/${id}/../../x.png`,
        `photos/${id}/original.svg`,
        `photos/${id}/original.png/extra`,
        `photos/${id}/photo.png`,
        `photos/${id}/original.png?x=1`,
        `other/${id}/original.png`,
        `/photos/${id}/original.png`,
        `photos/${id}/ORIGINAL.png`,
        `photos/${id.toUpperCase()}/original.png`,
        "photos/my holiday.jpg",
      ];
      for (const key of bad) {
        await expect(storage.get(key)).rejects.toBeInstanceOf(StorageInvalidKeyError);
        await expect(storage.head(key)).rejects.toBeInstanceOf(StorageInvalidKeyError);
        await expect(storage.exists(key)).rejects.toBeInstanceOf(StorageInvalidKeyError);
        await expect(storage.delete(key)).rejects.toBeInstanceOf(StorageInvalidKeyError);
      }
    });

    it("generates unique, unguessable keys that never contain client-provided names", async () => {
      const storage = await createStorage();
      const data = bytes(8);
      const hostileClientNames = ["../../etc/passwd", "holiday photo.jpg", "<script>.png", "C:\\Users\\bob\\secret.png"];
      const keys = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const { key } = await storage.put({
          photoId: newPhotoId(),
          variant: "original",
          contentType: "image/jpeg",
          body: data,
          size: data.length,
        });
        keys.add(key);
        expect(parseObjectKey(key)).not.toBeNull();
        expect(key).toMatch(/^photos\/[0-9a-f]{32}\/original\.jpg$/);
        for (const name of hostileClientNames) expect(key).not.toContain(name);
      }
      expect(keys.size).toBe(200);
    });

    it("handles many concurrent puts, reads and deletes", async () => {
      const storage = await createStorage();
      const items = Array.from({ length: 40 }, (_, i) => ({ photoId: newPhotoId(), data: bytes(500 + i, i) }));
      const puts = await Promise.all(
        items.map((it) => storage.put({ photoId: it.photoId, variant: "original", contentType: "image/png", body: it.data, size: it.data.length })),
      );
      const reads = await Promise.all(puts.map(async (p) => readAll((await storage.get(p.key)).stream)));
      reads.forEach((buf, i) => expect(buf.equals((items[i] as { data: Buffer }).data)).toBe(true));
      await Promise.all(puts.map((p) => storage.delete(p.key)));
      const exist = await Promise.all(puts.map((p) => storage.exists(p.key)));
      expect(exist.every((e) => e === false)).toBe(true);
    });

    it("concurrent overwrites of one key leave exactly one complete version", async () => {
      const storage = await createStorage();
      const photoId = newPhotoId();
      const versions = Array.from({ length: 10 }, (_, i) => bytes(1000 + i * 7, i + 1));
      const results = await Promise.all(
        versions.map((v) => storage.put({ photoId, variant: "preview", contentType: "image/webp", body: Readable.from([v]), size: v.length })),
      );
      const key = (results[0] as { key: string }).key;
      const final = await readAll((await storage.get(key)).stream);
      expect(versions.some((v) => v.equals(final))).toBe(true);
      expect((await storage.head(key)).size).toBe(final.length);
    });
  });
}
