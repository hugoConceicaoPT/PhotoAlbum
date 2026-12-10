import pg from "pg";

/**
 * Cross-process lock so two `npm run migrate` runs cannot overlap (Security L3).
 *
 * The application's query client (Neon HTTP) is stateless, so it cannot hold a lock between statements. This
 * module opens ONE dedicated `pg` connection to the same DATABASE_URL, begins a transaction and takes a
 * TRANSACTION-scoped advisory lock (`pg_try_advisory_xact_lock`). The lock lasts until that transaction ends:
 *   - it is released by `release()` (ROLLBACK, nothing was written through this connection);
 *   - it is released automatically if the process dies, because the connection closes.
 * A transaction-scoped lock is used instead of a session-scoped one because it also behaves correctly through
 * a pooler in transaction mode: the open transaction pins the backend connection for the whole run.
 *
 * The attempt is non-blocking: a second run fails fast with MigrationLockError instead of waiting.
 */
export const MIGRATION_LOCK_NAME = "photoalbum:schema_migrations";

export class MigrationLockError extends Error {
  constructor() {
    super("Another migration run holds the migration lock on this database. Wait for it to finish, then run again.");
    this.name = "MigrationLockError";
  }
}

export interface MigrationLock {
  /** True if the lock connection broke after acquisition, so the lock may no longer be held. */
  readonly lost: boolean;
  release: () => Promise<void>;
}

export async function acquireMigrationLock(connectionString: string, onLost?: (err: Error) => void): Promise<MigrationLock> {
  const client = new pg.Client({ connectionString });
  let lost = false;
  // A pg client emits 'error' for a dropped connection; without a listener that would crash the process.
  client.on("error", (err) => {
    lost = true;
    onLost?.(err);
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked", [MIGRATION_LOCK_NAME]);
    if (!r.rows[0]?.locked) throw new MigrationLockError();
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    await client.end().catch(() => undefined);
    throw err;
  }
  return {
    get lost() {
      return lost;
    },
    release: async () => {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* connection already gone: the lock is gone with it */
      } finally {
        await client.end().catch(() => undefined);
      }
    },
  };
}
