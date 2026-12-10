import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type Sql, type TestDb } from "./pgHarness.js";

// Decision 5: the owner-scoped statements executed for real against a LOCAL PostgreSQL (the SQL text that
// the unit tests only capture). Schema comes from the real migrations.
const h = vi.hoisted(() => ({ sql: undefined as unknown as Sql }));
vi.mock("../../config/db.js", () => ({
  default: (strings: TemplateStringsArray, ...values: unknown[]) => h.sql(strings, ...values),
}));
vi.spyOn(console, "log").mockImplementation(() => undefined);

const { runMigrations } = await import("../../migrations/migrate.js");
const { addImage, deleteImage, getImageById, getImagesByCollectionId } = await import("../../models/image.js");
const { insertCollection, getCollectionById } = await import("../../models/collection.js");
const { addAlbum } = await import("../../models/album.js");

const ALICE = "user-alice";
const BOB = "user-bob";
const MISSING = "99999999-9999-4999-8999-999999999999";

let db: TestDb;
let aliceAlbum: string;
let bobAlbum: string;
let aliceColl: string;
let bobColl: string;
const count = async (t: string, where = "TRUE") => Number((await db.pool.query(`SELECT count(*) FROM ${t} WHERE ${where}`)).rows[0].count);

beforeAll(async () => {
  db = await createTestDb();
  h.sql = db.sql;
  await runMigrations(undefined, { info: () => undefined, warn: () => undefined });
  await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ($1), ($2)`, [ALICE, BOB]);
  aliceAlbum = (await addAlbum("Alice album", ALICE))!.id;
  bobAlbum = (await addAlbum("Bob album", BOB))!.id;
  aliceColl = (await insertCollection(aliceAlbum, ALICE, "Alice coll"))!.id as unknown as string;
  bobColl = (await insertCollection(bobAlbum, BOB, "Bob coll"))!.id as unknown as string;
});
afterAll(async () => db.drop());

describe("insertCollection (owner-scoped INSERT ... SELECT)", () => {
  it("owner creates; fields, optional dates and nulls bind correctly", async () => {
    const c = await insertCollection(aliceAlbum, ALICE, "Trip", "desc", "2026-01-02", undefined);
    expect(c).toMatchObject({ album_id: aliceAlbum, name: "Trip", description: "desc", end_date: null });
    expect(String(c!.begin_date)).toContain("2026");
    const bare = await insertCollection(aliceAlbum, ALICE, "Bare");
    expect(bare).toMatchObject({ description: null, begin_date: null, end_date: null });
  });

  it("another user cannot create in the album: no row, count unchanged", async () => {
    const before = await count("Collection", `album_id = '${aliceAlbum}'`);
    expect(await insertCollection(aliceAlbum, BOB, "intrusion")).toBeUndefined();
    expect(await count("Collection", `album_id = '${aliceAlbum}'`)).toBe(before);
  });

  it("missing album: no row", async () => {
    expect(await insertCollection(MISSING, ALICE, "x")).toBeUndefined();
  });

  it("a name that looks like SQL is stored as data", async () => {
    const c = await insertCollection(aliceAlbum, ALICE, "x'); DROP TABLE Image; --");
    expect(c!.name).toBe("x'); DROP TABLE Image; --");
    expect(await count("Image")).toBeGreaterThanOrEqual(0);
  });
});

describe("addImage (owner-scoped INSERT ... SELECT)", () => {
  it("owner adds; returned row carries the collection and the values", async () => {
    const img = await addImage(aliceColl, ALICE, "https://u/1", "pub/1");
    expect(img).toMatchObject({ collection_id: aliceColl, image_url: "https://u/1", public_id: "pub/1" });
  });

  it("another user cannot add to the collection: no row, count unchanged", async () => {
    const before = await count("Image", `collection_id = '${aliceColl}'`);
    expect(await addImage(aliceColl, BOB, "https://u/x", "pub/x")).toBeUndefined();
    expect(await count("Image", `collection_id = '${aliceColl}'`)).toBe(before);
  });

  it("missing collection: no row; and a collection removed after a route check cannot receive the image", async () => {
    expect(await addImage(MISSING, ALICE, "https://u/x", "pub/x")).toBeUndefined();
    const tmp = (await insertCollection(aliceAlbum, ALICE, "tmp"))!.id as unknown as string;
    await db.pool.query(`DELETE FROM Collection WHERE id = $1`, [tmp]);
    expect(await addImage(tmp, ALICE, "https://u/x", "pub/x")).toBeUndefined();
  });
});

describe("deleteImage (F5, owner-scoped DELETE ... RETURNING)", () => {
  it("another user cannot delete the image even knowing its id; the owner can, once", async () => {
    const img = (await addImage(aliceColl, ALICE, "https://u/del", "pub/del"))!;
    expect(await deleteImage(img.id as unknown as string, BOB)).toBeNull();
    expect(await count("Image", `id = '${img.id}'`)).toBe(1);

    expect(await deleteImage(img.id as unknown as string, ALICE)).toEqual({ id: img.id, public_id: "pub/del" });
    expect(await count("Image", `id = '${img.id}'`)).toBe(0);
    expect(await deleteImage(img.id as unknown as string, ALICE)).toBeNull();
  });

  it("unknown id and a user that does not exist both delete nothing", async () => {
    expect(await deleteImage(MISSING, ALICE)).toBeNull();
    const img = (await addImage(aliceColl, ALICE, "https://u/keep", "pub/keep"))!;
    expect(await deleteImage(img.id as unknown as string, "no-such-user")).toBeNull();
    expect(await count("Image", `id = '${img.id}'`)).toBe(1);
  });
});

describe("cross-user isolation (reads are owner-scoped too)", () => {
  it("Bob cannot read Alice's collection or images; Alice's data is unchanged by Bob's attempts", async () => {
    const img = (await addImage(aliceColl, ALICE, "https://u/iso", "pub/iso"))!;
    expect(await getCollectionById(aliceColl, BOB)).toBeNull();
    expect(await getImagesByCollectionId(aliceColl, BOB)).toEqual([]);
    expect(await getImageById(img.id as unknown as string, BOB)).toBeUndefined();
    expect(await getImageById(img.id as unknown as string, ALICE)).toMatchObject({ id: img.id });
    // Bob's legitimate operations on his own data still work.
    expect(await addImage(bobColl, BOB, "https://u/b", "pub/b")).toBeDefined();
    expect(await getImagesByCollectionId(bobColl, BOB)).toHaveLength(1);
  });

  it("deleting the album cascades to its collections and images (FK ON DELETE CASCADE)", async () => {
    const album = (await addAlbum("Temp", ALICE))!.id;
    const coll = (await insertCollection(album, ALICE, "c"))!.id as unknown as string;
    await addImage(coll, ALICE, "https://u/c", "pub/c");
    await db.pool.query(`DELETE FROM Album WHERE id = $1`, [album]);
    expect(await count("Collection", `id = '${coll}'`)).toBe(0);
    expect(await count("Image", `collection_id = '${coll}'`)).toBe(0);
  });
});
