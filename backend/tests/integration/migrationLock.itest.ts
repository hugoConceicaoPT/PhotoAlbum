import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./pgHarness.js";
import { acquireMigrationLock, MigrationLockError } from "../../migrations/lock.js";

// Real advisory locking against a LOCAL PostgreSQL (see docs/database-migrations.md).
describe("migration advisory lock", () => {
  let db: TestDb;
  let url: string;
  beforeAll(async () => {
    db = await createTestDb({ stubAuthSchema: false });
    url = db.pool.options.connectionString as string;
  });
  afterAll(async () => db.drop());

  it("a second simultaneous run fails fast while the first holds the lock", async () => {
    const first = await acquireMigrationLock(url);
    await expect(acquireMigrationLock(url)).rejects.toBeInstanceOf(MigrationLockError);
    await first.release();
  });

  it("the lock can be taken again after release", async () => {
    const a = await acquireMigrationLock(url);
    await a.release();
    const b = await acquireMigrationLock(url);
    expect(b.lost).toBe(false);
    await b.release();
  });

  it("the lock is released when the holding connection dies", async () => {
    const holder = await acquireMigrationLock(url);
    await db.pool.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid() AND state = 'idle in transaction'`
    );
    // the terminated connection reports an error (listener keeps the process alive); wait for the lock to free up
    let acquired = false;
    for (let i = 0; i < 20 && !acquired; i++) {
      try {
        const l = await acquireMigrationLock(url);
        await l.release();
        acquired = true;
      } catch (e) {
        if (!(e instanceof MigrationLockError)) throw e;
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    expect(acquired).toBe(true);
    await holder.release();
  });

  it("only the lock connection is affected: it is an idle transaction that wrote nothing", async () => {
    const l = await acquireMigrationLock(url);
    const r = await db.pool.query(
      `SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`
    );
    expect(r.rows[0].n).toBe(1);
    await l.release();
    const after = await db.pool.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`);
    expect(after.rows[0].n).toBe(0);
  });
});
