import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type Sql, type TestDb } from "./pgHarness.js";

// Real SQL against a LOCAL PostgreSQL. The application's Neon client is replaced by a pg-backed adapter.
const h = vi.hoisted(() => ({ sql: undefined as unknown as Sql }));
vi.mock("../../config/db.js", () => ({
  default: (strings: TemplateStringsArray, ...values: unknown[]) => h.sql(strings, ...values),
}));
vi.spyOn(console, "log").mockImplementation(() => undefined);

const { MIGRATIONS, MigrationError, assertMigrationOrder, migrationStatus, runMigrations } = await import("../../migrations/migrate.js");
const quiet = { info: () => undefined, warn: vi.fn() };

const tables = async (db: TestDb) =>
  (await db.pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`)).rows.map((r) => r.table_name);

describe("fresh database", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDb();
    h.sql = db.sql;
  });
  afterAll(async () => db.drop());

  it("status is read-only: everything pending and the tracking table is NOT created", async () => {
    const s = await migrationStatus();
    expect(s.pending).toEqual(MIGRATIONS.map((m) => m.id));
    expect(s.applied).toEqual([]);
    expect(await tables(db)).toEqual([]);
  });

  it("applies every migration in order and records them", async () => {
    const r = await runMigrations(MIGRATIONS, quiet);
    expect(r.applied).toEqual(MIGRATIONS.map((m) => m.id));
    expect(r.skipped).toEqual([]);
    expect(await tables(db)).toEqual(["album", "collection", "image", "schema_migrations", "terms_consents"]);
    const rec = await db.pool.query(`SELECT id FROM schema_migrations ORDER BY applied_at, id`);
    expect(rec.rows.map((x) => x.id)).toEqual(MIGRATIONS.map((m) => m.id));
    const idx = await db.pool.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename IN ('album','collection','image') AND indexname NOT LIKE '%pkey' ORDER BY 1`
    );
    expect(idx.rows).toHaveLength(3);
    const status = await migrationStatus();
    expect(status.pending).toEqual([]);
  });

  it("a second run applies nothing and changes no recorded timestamps", async () => {
    const before = (await db.pool.query(`SELECT id, applied_at FROM schema_migrations ORDER BY id`)).rows;
    const r = await runMigrations(MIGRATIONS, quiet);
    expect(r.applied).toEqual([]);
    expect(r.skipped).toEqual(MIGRATIONS.map((m) => m.id));
    expect((await db.pool.query(`SELECT id, applied_at FROM schema_migrations ORDER BY id`)).rows).toEqual(before);
  });
});

describe("already-migrated database (created by the previous untracked migrate.ts)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDb();
    h.sql = db.sql;
    // Reproduce the legacy state: schema created by the old idempotent steps, no schema_migrations table, with data.
    for (const m of MIGRATIONS) await m.up();
    await db.pool.query(`INSERT INTO neon_auth.users_sync (id) VALUES ('u1')`);
    const a = await db.pool.query(`INSERT INTO Album (name, user_id) VALUES ('A','u1') RETURNING id`);
    const c = await db.pool.query(`INSERT INTO Collection (album_id, name) VALUES ($1,'C') RETURNING id`, [a.rows[0].id]);
    await db.pool.query(`INSERT INTO Image (collection_id, image_url, public_id) VALUES ($1,'u','p')`, [c.rows[0].id]);
  });
  afterAll(async () => db.drop());

  it("adopts the existing schema: records all migrations, keeps every row, applies no destructive change", async () => {
    expect((await migrationStatus()).pending).toHaveLength(MIGRATIONS.length);
    const r = await runMigrations(MIGRATIONS, quiet);
    expect(r.applied).toHaveLength(MIGRATIONS.length);
    const count = async (t: string) => Number((await db.pool.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
    expect([await count("Album"), await count("Collection"), await count("Image")]).toEqual([1, 1, 1]);
    expect((await runMigrations(MIGRATIONS, quiet)).applied).toEqual([]);
  });
});

describe("failure handling", () => {
  it("stops at the failing step, records only successes, and a later run retries the failed step", async () => {
    // No neon_auth schema in this database: Album references neon_auth.users_sync, so 001 must fail.
    const db = await createTestDb({ stubAuthSchema: false });
    h.sql = db.sql;
    try {
      const err = await runMigrations(MIGRATIONS, quiet).catch((e) => e);
      expect(err).toBeInstanceOf(MigrationError);
      expect((err as InstanceType<typeof MigrationError>).migrationId).toBe("001_album");
      expect((err as Error).message).toMatch(/001_album failed/);
      expect((await db.pool.query(`SELECT id FROM schema_migrations`)).rows).toEqual([]);
      expect(await tables(db)).toEqual(["schema_migrations"]); // later migrations were not attempted

      // Fix the prerequisite; the same command now succeeds from the failed step.
      await db.pool.query(`CREATE SCHEMA neon_auth; CREATE TABLE neon_auth.users_sync (id TEXT PRIMARY KEY);`);
      const r = await runMigrations(MIGRATIONS, quiet);
      expect(r.applied).toEqual(MIGRATIONS.map((m) => m.id));
    } finally {
      await db.drop();
    }
  });

  it("a failure in a middle step keeps earlier ones recorded and skips them next time", async () => {
    const db = await createTestDb();
    h.sql = db.sql;
    try {
      let broken = true;
      const list = [
        MIGRATIONS[0]!,
        {
          id: "002_broken",
          description: "fails once",
          up: async () => {
            if (broken) throw Object.assign(new Error("boom"), { code: "XX000" });
          },
        },
        MIGRATIONS[1]!,
      ];
      await expect(runMigrations(list, quiet)).rejects.toThrow(/002_broken failed: boom \(code XX000\)/);
      expect((await db.pool.query(`SELECT id FROM schema_migrations ORDER BY id`)).rows.map((r) => r.id)).toEqual(["001_album"]);
      broken = false;
      const r = await runMigrations(list, quiet);
      expect(r.skipped).toEqual(["001_album"]);
      expect(r.applied).toEqual(["002_broken", "002_collection"]);
    } finally {
      await db.drop();
    }
  });

  it("rejects a mis-ordered list before running any DDL", async () => {
    const db = await createTestDb();
    h.sql = db.sql;
    try {
      expect(() => assertMigrationOrder([MIGRATIONS[1]!, MIGRATIONS[0]!])).toThrow(/ascending/);
      await expect(runMigrations([MIGRATIONS[1]!, MIGRATIONS[0]!], quiet)).rejects.toThrow(/ascending/);
      expect(await tables(db)).toEqual([]);
    } finally {
      await db.drop();
    }
  });

  it("warns about recorded migrations this code does not know", async () => {
    const db = await createTestDb();
    h.sql = db.sql;
    try {
      await runMigrations(MIGRATIONS, quiet);
      await db.pool.query(`INSERT INTO schema_migrations (id, description) VALUES ('999_future','x')`);
      quiet.warn.mockClear();
      await runMigrations(MIGRATIONS, quiet);
      expect(quiet.warn).toHaveBeenCalledWith(expect.stringContaining("999_future"));
      expect((await migrationStatus()).unknown).toEqual(["999_future"]);
    } finally {
      await db.drop();
    }
  });
});
