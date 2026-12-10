import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  StorageConfigError,
  StorageInvalidInputError,
  StorageNotFoundError,
  StorageOperationError,
  createOciPhotoStorage,
  newPhotoId,
} from "../../storage/index.js";
import { createOciObjectStorageClient } from "../../storage/ociClient.js";
import { bytes, readAll, runPhotoStorageContract } from "./contract.js";
import { createFakeOciClient } from "./fakeOciClient.js";

// SIMULATED: these tests run the OCI adapter against an in-process fake client (tests/storage/fakeOciClient.ts).
// They verify the adapter's own logic (key use, request shape, error mapping). They do NOT test real OCI:
// authentication, IAM permissions, networking, streaming behavior and real error shapes remain UNVERIFIED until
// the owner supplies a development bucket, namespace, region and identity.
const NS = "test-namespace";
const BUCKET = "test-bucket";

function newAdapter() {
  const client = createFakeOciClient();
  return { client, storage: createOciPhotoStorage({ client, namespace: NS, bucketName: BUCKET }) };
}

runPhotoStorageContract("OCI adapter with SIMULATED client (not real OCI)", () => newAdapter().storage);

describe("OCI adapter (SIMULATED client, not real OCI): request shape", () => {
  it("sends namespace, bucket, generated key, content type and content length; uses the object key as objectName", async () => {
    const { client, storage } = newAdapter();
    const photoId = newPhotoId();
    const data = bytes(321);
    const { key } = await storage.put({ photoId, variant: "thumbnail", contentType: "image/webp", body: data, size: data.length });
    const call = client.calls.find((c) => c.op === "putObject");
    expect(call?.request).toMatchObject({
      namespaceName: NS,
      bucketName: BUCKET,
      objectName: `photos/${photoId}/thumbnail.webp`,
      contentLength: 321,
      contentType: "image/webp",
    });
    expect(key).toBe(`photos/${photoId}/thumbnail.webp`);
    await storage.get(key);
    await storage.head(key);
    await storage.exists(key);
    await storage.delete(key);
    for (const op of ["getObject", "headObject", "deleteObject"]) {
      expect(client.calls.find((c) => c.op === op)?.request).toMatchObject({ namespaceName: NS, bucketName: BUCKET, objectName: key });
    }
  });

  it("only uses object read/write/head/delete operations (no pre-authenticated requests or public URLs)", async () => {
    const { client, storage } = newAdapter();
    const d = bytes(5);
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: d, size: 5 });
    await storage.get(key);
    await storage.exists(key);
    await storage.delete(key);
    expect(new Set(client.calls.map((c) => c.op))).toEqual(new Set(["putObject", "getObject", "headObject", "deleteObject"]));
    expect(Object.keys(client).filter((k) => /par|preauth|public|url/i.test(k))).toEqual([]);
  });

  it("does not call the provider for invalid input or invalid keys", async () => {
    const { client, storage } = newAdapter();
    await expect(storage.get("../etc/passwd")).rejects.toBeDefined();
    await expect(storage.put({ photoId: "x", variant: "original", contentType: "image/png", body: bytes(1), size: 1 })).rejects.toBeInstanceOf(StorageInvalidInputError);
    expect(client.calls).toEqual([]);
  });
});

describe("OCI adapter (SIMULATED client, not real OCI): error mapping", () => {
  it("maps provider 404 to NotFound without leaking the provider message", async () => {
    const { storage } = newAdapter();
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: bytes(3), size: 3 });
    await storage.delete(key);
    const err = await storage.get(key).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StorageNotFoundError);
    expect((err as Error).message).not.toContain("secret-detail");
  });

  it("maps other provider failures to a generic StorageOperationError and keeps the cause server-side", async () => {
    const { client, storage } = newAdapter();
    const providerError = Object.assign(new Error("Forbidden: policy xyz denies user ocid1.user.oc1..secret"), { statusCode: 403 });
    const photoId = newPhotoId();
    const key = `photos/${photoId}/original.png`;

    client.failNext("putObject", providerError);
    const put = await storage.put({ photoId, variant: "original", contentType: "image/png", body: bytes(3), size: 3 }).catch((e: unknown) => e);
    expect(put).toBeInstanceOf(StorageOperationError);
    expect((put as Error).message).toBe("Storage put failed");
    expect((put as StorageOperationError).cause).toBe(providerError);

    for (const [op, call] of [
      ["getObject", () => storage.get(key)],
      ["headObject", () => storage.head(key)],
      ["headObject", () => storage.exists(key)],
      ["deleteObject", () => storage.delete(key)],
    ] as const) {
      client.failNext(op, Object.assign(new Error("boom ocid1.secret"), { statusCode: 500 }));
      const err = await call().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(StorageOperationError);
      expect((err as Error).message).not.toMatch(/ocid1|boom/);
    }
  });

  it("a network error without a status code is an operation error, not NotFound", async () => {
    const { client, storage } = newAdapter();
    client.failNext("headObject", new Error("ECONNRESET"));
    await expect(storage.exists(`photos/${newPhotoId()}/original.png`)).rejects.toBeInstanceOf(StorageOperationError);
  });
});

describe("OCI adapter (SIMULATED client, not real OCI): streaming", () => {
  it("passes a size-guarded stream to the provider and rejects a short stream", async () => {
    const { client, storage } = newAdapter();
    const photoId = newPhotoId();
    await expect(
      storage.put({ photoId, variant: "original", contentType: "image/png", body: Readable.from([bytes(10)]), size: 20 }),
    ).rejects.toBeInstanceOf(StorageInvalidInputError);
    expect(client.objects.size).toBe(0);
  });

  it("accepts a web ReadableStream returned by the provider", async () => {
    const { client, storage } = newAdapter();
    const data = bytes(1000);
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: data, size: 1000 });
    const original = client.getObject.bind(client);
    client.getObject = async (req) => {
      const r = await original(req);
      const buf = await readAll(r.value as Readable);
      return { ...r, value: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(buf)); c.close(); } }) };
    };
    const got = await storage.get(key);
    expect((await readAll(got.stream)).equals(data)).toBe(true);
  });

  it("rejects a provider response without a content length or content type", async () => {
    const { client, storage } = newAdapter();
    const { key } = await storage.put({ photoId: newPhotoId(), variant: "original", contentType: "image/png", body: bytes(4), size: 4 });
    const original = client.getObject.bind(client);
    client.getObject = async (req) => ({ ...(await original(req)), contentLength: undefined as never });
    await expect(storage.get(key)).rejects.toBeInstanceOf(StorageOperationError);
  });
});

describe("OCI client factory (real SDK code, offline, no network, no OCI resources)", () => {
  it("fails with a StorageConfigError that does not echo the path when the config file is unusable", async () => {
    const secretPath = "/definitely/not/a/real/oci-config-path-xyz";
    const err = await createOciObjectStorageClient({
      region: "test-region",
      auth: { mode: "config-file", configFilePath: secretPath, profile: "TEST_PROFILE" },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StorageConfigError);
    expect((err as Error).message).not.toContain(secretPath);
  });
});
