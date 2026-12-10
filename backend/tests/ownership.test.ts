import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import fs from "node:fs";
import { collectionModel, imageModel } from "./mocks.js";

// Decision 5 (F5 + owner-scoped addImage / insertCollection).
//  - Route tests: real Express app and real multipart parsing; models are ownership-honouring fakes
//    (tests/mocks.ts) and Cloudinary is a test double.
//  - SQL tests: the tagged-template client is replaced by a capture function. The statements are NOT
//    executed here (see tests/sqlOwnership.integration.test.ts for the opt-in real-PostgreSQL run).
const calls: Array<{ text: string; values: unknown[] }> = [];
let nextResult: unknown[] = [];
const { upload, destroy, resources, deleteFolder } = vi.hoisted(() => ({
  upload: vi.fn(),
  destroy: vi.fn(),
  resources: vi.fn(),
  deleteFolder: vi.fn(),
}));

vi.mock("../config/db.js", () => ({
  default: (strings: TemplateStringsArray, ...values: unknown[]) => {
    calls.push({ text: strings.join("?"), values });
    return Promise.resolve(nextResult);
  },
}));
vi.mock("../models/termsConsent.js", () => ({ getConsent: vi.fn(), recordConsent: vi.fn() }));
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("cloudinary", () => ({
  v2: {
    config: () => undefined,
    url: () => "https://signed.example/img",
    uploader: { upload, destroy },
    api: { resources, delete_folder: deleteFolder },
  },
}));

// Route tests use the fakes; the SQL tests import the real models explicitly (vi.importActual).
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);

const { createApp } = await import("../app.js");
const { ALBUM_A, ALBUM_B, ALICE, BOB, COLL_A, IMG_A, authz, mockVerifier, testConfig } = await import("./helpers.js");
const realImage = await vi.importActual<typeof import("../models/image.js")>("../models/image.js");
const realCollection = await vi.importActual<typeof import("../models/collection.js")>("../models/collection.js");

const app = createApp(testConfig(), mockVerifier);
const UNKNOWN_UUID = "99999999-9999-4999-8999-999999999999";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);
const tempFiles = () => (fs.existsSync("uploads") ? fs.readdirSync("uploads").sort() : []);

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  nextResult = [];
  destroy.mockResolvedValue({});
  resources.mockResolvedValue({ resources: [{}] });
  upload.mockImplementation(async () => ({ secure_url: "https://res.example/x", public_id: "collections/Trip/abc" }));
  imageModel.addImage.mockImplementation(async (collection_id: string, _userId: string, image_url: string, public_id: string) => ({
    id: "11111111-1111-4111-8111-111111111111",
    collection_id,
    image_url,
    public_id,
  }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("F5 deleteImage (route level; the six documented tests, adapted to the current Cloudinary flow)", () => {
  it("1. owner deletes own image -> 200; deleteImage called with (id, ALICE); provider delete called once", async () => {
    const res = await request(app).delete(`/images/${IMG_A}`).set(authz("alice"));
    expect(res.status).toBe(200);
    expect(imageModel.deleteImage).toHaveBeenCalledTimes(1);
    expect(imageModel.deleteImage).toHaveBeenCalledWith(IMG_A, ALICE);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("2. another user deletes it -> 404, image still present, provider delete NOT called, deleteImage NOT called", async () => {
    const res = await request(app).delete(`/images/${IMG_A}`).set(authz("bob"));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Image not found" });
    expect(destroy).not.toHaveBeenCalled();
    expect(imageModel.deleteImage).not.toHaveBeenCalled();
    // still readable by the owner
    expect((await request(app).get(`/images/collection/${COLL_A}`).set(authz("alice"))).body).toHaveLength(1);
  });

  it("2b. defence in depth: if the route check were bypassed, the owner-scoped statement still refuses Bob", async () => {
    expect(await imageModel.deleteImage(IMG_A, BOB)).toBeNull();
    expect(await imageModel.deleteImage(IMG_A, ALICE)).toEqual({ id: IMG_A, public_id: expect.any(String) });
  });

  it("3. unauthenticated -> 401, nothing called", async () => {
    const res = await request(app).delete(`/images/${IMG_A}`);
    expect(res.status).toBe(401);
    expect(imageModel.getImageById).not.toHaveBeenCalled();
    expect(imageModel.deleteImage).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
  });

  it("4. unknown UUID -> 404; malformed id -> 404 without touching the model", async () => {
    expect((await request(app).delete(`/images/${UNKNOWN_UUID}`).set(authz("alice"))).status).toBe(404);
    expect(imageModel.deleteImage).not.toHaveBeenCalled();
    vi.clearAllMocks();
    expect((await request(app).delete("/images/not-a-uuid").set(authz("alice"))).status).toBe(404);
    expect(imageModel.getImageById).not.toHaveBeenCalled();
    expect(imageModel.deleteImage).not.toHaveBeenCalled();
  });

  it("race: the row vanished between the route check and the owner-scoped delete -> 404", async () => {
    imageModel.deleteImage.mockResolvedValueOnce(null);
    expect((await request(app).delete(`/images/${IMG_A}`).set(authz("alice"))).status).toBe(404);
  });

  it("6. provider failure -> 500 generic, database row is not deleted (no half-state in the database)", async () => {
    destroy.mockRejectedValueOnce(new Error("provider down secret-detail"));
    const res = await request(app).delete(`/images/${IMG_A}`).set(authz("alice"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret-detail");
    expect(imageModel.deleteImage).not.toHaveBeenCalled();
  });
});

describe("F5 deleteImage SQL (test 5, captured and NOT executed)", () => {
  it("constrains the DELETE by image id AND the owner, both bound as parameters", async () => {
    nextResult = [{ id: IMG_A, public_id: "p" }];
    const removed = await realImage.deleteImage(IMG_A, ALICE);
    expect(removed).toEqual({ id: IMG_A, public_id: "p" });
    expect(calls).toHaveLength(1);
    const { text, values } = calls[0]!;
    expect(text).toMatch(/DELETE FROM Image/);
    expect(text).toMatch(/WHERE id = \?/);
    expect(text).toMatch(/JOIN Album a ON a\.id = c\.album_id WHERE a\.user_id = \?/);
    expect(text).toMatch(/RETURNING id, public_id/);
    expect(values).toEqual([IMG_A, ALICE]);
    expect(text).not.toContain(ALICE);
  });

  it("returns null when no row matched (missing or not owned)", async () => {
    nextResult = [];
    expect(await realImage.deleteImage(IMG_A, BOB)).toBeNull();
  });
});

describe("addImage (owner-scoped)", () => {
  it("SQL: INSERT ... SELECT constrained by collection id AND owner; all values are parameters", async () => {
    nextResult = [{ id: "i1" }];
    await realImage.addImage(COLL_A, ALICE, "https://u", "pub");
    const { text, values } = calls[0]!;
    expect(text).toMatch(/INSERT INTO Image \(collection_id, image_url, public_id\)\s+SELECT c\.id, \?::text, \?::text/);
    expect(text).toMatch(/JOIN Album a ON a\.id = c\.album_id/);
    expect(text).toMatch(/WHERE c\.id = \? AND a\.user_id = \?/);
    expect(text).not.toMatch(/VALUES/);
    expect(values).toEqual(["https://u", "pub", COLL_A, ALICE]);
  });

  it("returns undefined when the statement inserted nothing (collection not owned)", async () => {
    nextResult = [];
    expect(await realImage.addImage(COLL_A, BOB, "https://u", "pub")).toBeUndefined();
  });

  it("upload route passes the AUTHENTICATED user, ignoring forged owner fields in query and form", async () => {
    const res = await request(app)
      .post(`/images/upload/${COLL_A}?user_id=${BOB}&userId=${BOB}`)
      .set(authz("alice"))
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(imageModel.addImage).toHaveBeenCalledTimes(1);
    expect(imageModel.addImage.mock.calls[0]!.slice(0, 2)).toEqual([COLL_A, ALICE]);
  });

  it("mismatched owner: Bob uploading to Alice's collection -> 404, nothing stored, nothing inserted, no temp file", async () => {
    const before = tempFiles();
    const res = await request(app)
      .post(`/images/upload/${COLL_A}`)
      .set(authz("bob"))
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(404);
    expect(upload).not.toHaveBeenCalled();
    expect(imageModel.addImage).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("unauthenticated upload -> 401, nothing called", async () => {
    const res = await request(app)
      .post(`/images/upload/${COLL_A}`)
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(401);
    expect(imageModel.addImage).not.toHaveBeenCalled();
  });

  it("owner-scoped insert refuses (collection removed or re-owned after the route check) -> 400 and no temp file", async () => {
    const before = tempFiles();
    imageModel.addImage.mockResolvedValueOnce(undefined as never);
    const res = await request(app)
      .post(`/images/upload/${COLL_A}`)
      .set(authz("alice"))
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(tempFiles()).toEqual(before);
  });
});

describe("insertCollection (owner-scoped)", () => {
  it("SQL: INSERT ... SELECT from Album constrained by album id AND owner; all values are parameters", async () => {
    nextResult = [{ id: "c1" }];
    await realCollection.insertCollection(ALBUM_A, ALICE, "Trip", "d", "2026-01-02", undefined);
    const { text, values } = calls[0]!;
    expect(text).toMatch(/INSERT INTO Collection \(album_id, name, description, begin_date, end_date\)/);
    expect(text).toMatch(/FROM Album a\s+WHERE a\.id = \? AND a\.user_id = \?/);
    expect(text).not.toMatch(/VALUES/);
    expect(values).toEqual(["Trip", "d", "2026-01-02", null, ALBUM_A, ALICE]);
  });

  it("returns the created row, or undefined when the album is not owned", async () => {
    nextResult = [{ id: "c1", album_id: ALBUM_A, name: "Trip" }];
    expect(await realCollection.insertCollection(ALBUM_A, ALICE, "Trip")).toEqual({ id: "c1", album_id: ALBUM_A, name: "Trip" });
    nextResult = [];
    expect(await realCollection.insertCollection(ALBUM_A, BOB, "Trip")).toBeUndefined();
  });

  it("unauthenticated -> 401, model not called", async () => {
    const res = await request(app).post("/collections").send({ album_id: ALBUM_A, name: "x" });
    expect(res.status).toBe(401);
    expect(collectionModel.insertCollection).not.toHaveBeenCalled();
  });

  it("mismatched owner: Bob cannot create in Alice's album -> 404, model not called", async () => {
    const res = await request(app).post("/collections").set(authz("bob")).send({ album_id: ALBUM_A, name: "x" });
    expect(res.status).toBe(404);
    expect(collectionModel.insertCollection).not.toHaveBeenCalled();
  });

  it("valid owner: Alice creates in her album -> 201 with the created row; owner is the authenticated user", async () => {
    const res = await request(app)
      .post("/collections")
      .set(authz("alice"))
      .send({ album_id: ALBUM_A, name: "Trip 2", user_id: BOB, userId: BOB });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ album_id: ALBUM_A, name: "Trip 2" });
    expect(collectionModel.insertCollection).toHaveBeenCalledTimes(1);
    expect(collectionModel.insertCollection.mock.calls[0]!.slice(0, 3)).toEqual([ALBUM_A, ALICE, "Trip 2"]);
  });

  it("owner-scoped insert refuses after the route check passed (album removed/re-owned) -> 404", async () => {
    collectionModel.insertCollection.mockResolvedValueOnce(undefined as never);
    const res = await request(app).post("/collections").set(authz("alice")).send({ album_id: ALBUM_A, name: "x" });
    expect(res.status).toBe(404);
  });

  it("cross-user isolation: Bob's attempts never change what Alice sees; Bob cannot place data in Alice's album", async () => {
    const aliceBefore = (await request(app).get("/collections").set(authz("alice"))).body;
    await request(app).post("/collections").set(authz("bob")).send({ album_id: ALBUM_A, name: "intrusion" });
    await request(app).put(`/collections/${COLL_A}`).set(authz("bob")).send({ name: "hijack" });
    await request(app).delete(`/collections/${COLL_A}`).set(authz("bob"));
    await request(app)
      .post(`/images/upload/${COLL_A}`)
      .set(authz("bob"))
      .attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect((await request(app).get("/collections").set(authz("alice"))).body).toEqual(aliceBefore);
    expect((await request(app).get("/collections").set(authz("bob"))).body).toEqual([]);
    // Bob owns ALBUM_B only: creating there works and is attributed to Bob.
    const ok = await request(app).post("/collections").set(authz("bob")).send({ album_id: ALBUM_B, name: "mine" });
    expect(ok.status).toBe(201);
    expect(collectionModel.insertCollection.mock.calls.at(-1)!.slice(0, 2)).toEqual([ALBUM_B, BOB]);
  });
});
