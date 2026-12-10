import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import { createTestDb, type Sql, type TestDb } from "./pgHarness.js";

// Consent SQL and migration 006 executed for real against a LOCAL PostgreSQL (opt-in, see docs/database-migrations.md).
const h = vi.hoisted(() => ({ sql: undefined as unknown as Sql }));
vi.mock("../../config/db.js", () => ({
  default: (strings: TemplateStringsArray, ...values: unknown[]) => h.sql(strings, ...values),
}));
vi.spyOn(console, "log").mockImplementation(() => undefined);

const { MIGRATIONS, runMigrations } = await import("../../migrations/migrate.js");
const { getConsent, recordConsent, listConsents } = await import("../../models/termsConsent.js");
const { createConsentRouter } = await import("../../routes/consentRoute.js");
const { requireAuth } = await import("../../middleware/auth.js");

const quiet = { info: () => undefined, warn: () => undefined };
const ALICE = "user-alice";
const BOB = "user-bob";
const verifier = async (token: string) => {
  if (token === "ta") return { userId: ALICE };
  if (token === "tb") return { userId: BOB };
  throw new Error("bad token");
};
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const rows = async (db: TestDb, where = "TRUE") =>
  (await db.pool.query(`SELECT user_id, document_type, terms_version, accepted_at FROM terms_consents WHERE ${where} ORDER BY id`)).rows;

describe("migration 006 on a fresh database", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDb();
    h.sql = db.sql;
    await runMigrations(MIGRATIONS, quiet);
    await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ($1), ($2)`, [ALICE, BOB]);
  });
  afterAll(async () => db.drop());

  it("creates the document_type column, the CHECK, the new unique key, drops the old one, and records 006", async () => {
    const cols = await db.pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name='terms_consents' ORDER BY 1`);
    expect(cols.rows.map((r) => r.column_name)).toEqual(["accepted_at", "document_type", "id", "terms_version", "user_id"]);
    const cons = await db.pool.query(`SELECT conname FROM pg_constraint WHERE conrelid='terms_consents'::regclass AND contype IN ('u','c') ORDER BY 1`);
    expect(cons.rows.map((r) => r.conname)).toEqual(["terms_consents_document_type_check", "terms_consents_user_doc_version_key"]);
    expect((await db.pool.query(`SELECT id FROM schema_migrations WHERE id='006_consent_documents'`)).rows).toHaveLength(1);
  });

  it("running the migration step again directly is harmless (idempotent) and a normal repeat run skips it", async () => {
    await MIGRATIONS.find((m) => m.id === "006_consent_documents")!.up();
    await MIGRATIONS.find((m) => m.id === "006_consent_documents")!.up();
    const r = await runMigrations(MIGRATIONS, quiet);
    expect(r.applied).toEqual([]);
    expect(r.skipped).toHaveLength(MIGRATIONS.length);
  });

  it("first acceptance records the row with the database clock; a repeat is idempotent and keeps the original timestamp", async () => {
    const first = await recordConsent(ALICE, "terms-v1", "terms");
    expect(first.created).toBe(true);
    expect(new Date(first.consent.accepted_at).getTime()).toBeGreaterThan(Date.now() - 60_000);
    const again = await recordConsent(ALICE, "terms-v1", "terms");
    expect(again.created).toBe(false);
    expect(new Date(again.consent.accepted_at).getTime()).toBe(new Date(first.consent.accepted_at).getTime());
    expect(await rows(db, `user_id='${ALICE}' AND document_type='terms'`)).toHaveLength(1);
  });

  it("two document types with the same version string are separate acceptances", async () => {
    const t = await recordConsent(BOB, "v1", "terms");
    const p = await recordConsent(BOB, "v1", "privacy");
    expect([t.created, p.created]).toEqual([true, true]);
    expect((await getConsent(BOB, "v1", "terms"))?.document_type).toBe("terms");
    expect((await getConsent(BOB, "v1", "privacy"))?.document_type).toBe("privacy");
    expect(await rows(db, `user_id='${BOB}'`)).toHaveLength(2);
  });

  it("a new version appends; earlier acceptances are preserved and listed newest first", async () => {
    await recordConsent(ALICE, "terms-v2", "terms");
    const list = await listConsents(ALICE);
    expect(list.map((r) => `${r.document_type}:${r.terms_version}`)).toEqual(["terms:terms-v2", "terms:terms-v1"]);
    expect(await getConsent(ALICE, "terms-v1", "terms")).toBeDefined();
  });

  it("ownership: reads and listings are scoped to the user id; another user's rows never appear", async () => {
    expect(await getConsent(ALICE, "v1", "privacy")).toBeUndefined();
    expect((await listConsents(ALICE)).every((r) => r.user_id === ALICE)).toBe(true);
    expect((await listConsents(BOB)).every((r) => r.user_id === BOB)).toBe(true);
  });

  it("the table is append-only: UPDATE is rejected, a duplicate insert is rejected, an unknown document type is rejected", async () => {
    await expect(db.pool.query(`UPDATE terms_consents SET accepted_at = NOW() WHERE user_id = $1`, [ALICE])).rejects.toMatchObject({
      message: expect.stringContaining("append-only"),
    });
    await expect(db.pool.query(`INSERT INTO terms_consents (user_id, document_type, terms_version) VALUES ($1,'terms','terms-v1')`, [ALICE])).rejects.toMatchObject({ code: "23505" });
    await expect(db.pool.query(`INSERT INTO terms_consents (user_id, document_type, terms_version) VALUES ($1,'cookies','x')`, [ALICE])).rejects.toMatchObject({ code: "23514" });
  });

  it("deleting a user still cascades (account deletion is not blocked by the append-only trigger)", async () => {
    await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ('user-temp')`);
    await recordConsent("user-temp", "terms-v1", "terms");
    await db.pool.query(`DELETE FROM neon_auth.users_sync WHERE id='user-temp'`);
    expect(await rows(db, `user_id='user-temp'`)).toHaveLength(0);
  });

  it("an unsynced user id fails with the FK violation the route maps to 409", async () => {
    await expect(recordConsent("not-synced", "terms-v1", "terms")).rejects.toMatchObject({ code: "23503" });
  });
});

describe("migration 006 on a database that already has the old table with rows", () => {
  let db: TestDb;
  let before: Record<string, unknown>[];
  beforeAll(async () => {
    db = await createTestDb();
    h.sql = db.sql;
    await runMigrations(MIGRATIONS.slice(0, 5), quiet); // 001-005: the schema as it is today
    await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ($1), ($2)`, [ALICE, BOB]);
    await db.pool.query(
      `INSERT INTO terms_consents (user_id, terms_version, accepted_at) VALUES ($1,'placeholder-0','2026-01-02T03:04:05Z'), ($1,'placeholder-1','2026-02-03T04:05:06Z'), ($2,'placeholder-0','2026-01-05T00:00:00Z')`,
      [ALICE, BOB]
    );
    before = (await db.pool.query(`SELECT id, user_id, terms_version, accepted_at FROM terms_consents ORDER BY id`)).rows;
  });
  afterAll(async () => db.drop());

  it("keeps every row, id and timestamp, labels them 'terms', and swaps the unique key", async () => {
    const r = await runMigrations(MIGRATIONS, quiet);
    expect(r.applied).toEqual(["006_consent_documents"]);
    const after = (await db.pool.query(`SELECT id, user_id, terms_version, accepted_at, document_type FROM terms_consents ORDER BY id`)).rows;
    expect(after).toHaveLength(3);
    expect(after.map(({ document_type: _type, ...rest }) => rest)).toEqual(before);
    expect(after.every((x) => x.document_type === "terms")).toBe(true);
    const cons = await db.pool.query(`SELECT conname FROM pg_constraint WHERE conrelid='terms_consents'::regclass AND contype='u'`);
    expect(cons.rows.map((x) => x.conname)).toEqual(["terms_consents_user_doc_version_key"]);
  });

  it("old acceptances are still found, are not duplicated by a repeat, and privacy of the same version is new", async () => {
    expect((await recordConsent(ALICE, "placeholder-0", "terms")).created).toBe(false);
    expect((await recordConsent(ALICE, "placeholder-0", "privacy")).created).toBe(true);
    expect(await rows(db, `user_id='${ALICE}'`)).toHaveLength(3);
  });

  it("a repeat run of the whole migration list changes nothing", async () => {
    const snapshot = (await db.pool.query(`SELECT * FROM terms_consents ORDER BY id`)).rows;
    expect((await runMigrations(MIGRATIONS, quiet)).applied).toEqual([]);
    expect((await db.pool.query(`SELECT * FROM terms_consents ORDER BY id`)).rows).toEqual(snapshot);
  });
});

describe("HTTP routes against the real SQL (token identity only)", () => {
  let db: TestDb;
  const app = () => {
    const a = express();
    a.use(express.json());
    a.use(requireAuth(verifier));
    a.use("/me/consent", createConsentRouter({ terms: "terms-v1", privacy: "privacy-v1" }));
    return a;
  };
  beforeAll(async () => {
    db = await createTestDb();
    h.sql = db.sql;
    await runMigrations(MIGRATIONS, quiet);
    await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ($1), ($2)`, [ALICE, BOB]);
  });
  afterAll(async () => db.drop());

  it("rejects unauthenticated requests", async () => {
    expect((await request(app()).post("/me/consent").send({ version: "terms-v1" })).status).toBe(401);
    expect((await request(app()).get("/me/consent")).status).toBe(401);
  });

  it("records, repeats idempotently, rejects unknown type/version, and ignores a forged user id", async () => {
    const a = app();
    expect((await request(a).post("/me/consent").set(bearer("ta")).send({ documentType: "terms", version: "terms-v1", userId: BOB })).status).toBe(201);
    expect((await request(a).post("/me/consent").set(bearer("ta")).send({ documentType: "terms", version: "terms-v1" })).status).toBe(200);
    expect((await request(a).post("/me/consent").set(bearer("ta")).send({ documentType: "privacy", version: "privacy-v1" })).status).toBe(201);
    expect((await request(a).post("/me/consent").set(bearer("ta")).send({ documentType: "cookies", version: "x" })).status).toBe(400);
    expect((await request(a).post("/me/consent").set(bearer("ta")).send({ documentType: "terms", version: "terms-v0" })).status).toBe(400);
    expect(await rows(db, `user_id='${BOB}'`)).toHaveLength(0);
    expect(await rows(db, `user_id='${ALICE}'`)).toHaveLength(2);

    const alice = await request(a).get("/me/consent").set(bearer("ta"));
    expect(alice.body).toMatchObject({ accepted: true, allCurrentAccepted: true });
    const bob = await request(a).get("/me/consent").set(bearer("tb"));
    expect(bob.body).toMatchObject({ accepted: false, allCurrentAccepted: false });
    const bobHistory = await request(a).get("/me/consent/history").set(bearer("tb"));
    expect(bobHistory.body).toEqual({ history: [] });
  });
});
