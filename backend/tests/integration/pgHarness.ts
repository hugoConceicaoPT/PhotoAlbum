import pg from "pg";
import crypto from "node:crypto";

/**
 * Local-only PostgreSQL harness for the opt-in integration tests.
 * Safety: refuses to run unless LOCAL_TEST_ADMIN_URL points at localhost (no host-overriding query parameters), and only ever creates and drops
 * databases named photoalbum_it_*. It never reads DATABASE_URL, so it cannot touch a development, shared
 * or production database by accident.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Query parameters that are harmless for a local admin URL. Everything else is rejected, because libpq-style
 * parameters such as host, hostaddr, socket (or service files) can override the hostname in the URL and so
 * bypass the local-host check below.
 */
const ALLOWED_QUERY_PARAMS = new Set(["sslmode", "application_name", "connect_timeout"]);

/**
 * Pure validation (no I/O, no database): returns the parsed URL only for a plain local PostgreSQL URL.
 * Rejects: a non-postgres scheme, an empty or non-local hostname, and any query parameter outside the
 * allow-list (in particular host, hostaddr, socket, service). Error messages never include the password.
 */
export function validateAdminUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("LOCAL_TEST_ADMIN_URL is not a valid URL");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") {
    throw new Error("LOCAL_TEST_ADMIN_URL must use the postgres:// or postgresql:// scheme");
  }
  if (!LOCAL_HOSTS.has(u.hostname)) {
    throw new Error(`Refusing to run integration tests against non-local host "${u.hostname}"`);
  }
  for (const key of new Set(u.searchParams.keys())) {
    if (!ALLOWED_QUERY_PARAMS.has(key.toLowerCase())) {
      throw new Error(`Refusing LOCAL_TEST_ADMIN_URL with query parameter "${key}" (it could override the host); allowed: ${[...ALLOWED_QUERY_PARAMS].join(", ")}`);
    }
  }
  return u;
}

export function adminUrl(): URL {
  const raw = process.env.LOCAL_TEST_ADMIN_URL;
  if (!raw) throw new Error("LOCAL_TEST_ADMIN_URL is not set (for example postgres://postgres@127.0.0.1:5432/postgres)");
  return validateAdminUrl(raw);
}

/** Tagged-template adapter with the same shape as the Neon client used by the models: returns the rows. */
export type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, unknown>[]>;

export interface TestDb {
  name: string;
  sql: Sql;
  pool: pg.Pool;
  drop: () => Promise<void>;
}

export async function createTestDb(opts: { stubAuthSchema?: boolean } = {}): Promise<TestDb> {
  const admin = adminUrl();
  const name = `photoalbum_it_${crypto.randomBytes(5).toString("hex")}`;
  const adminPool = new pg.Pool({ connectionString: admin.toString(), max: 1 });
  await adminPool.query(`CREATE DATABASE ${name}`);
  await adminPool.end();

  const url = new URL(admin.toString());
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 4 });

  if (opts.stubAuthSchema !== false) {
    // LOCAL STUB of the Neon Auth table that Album and terms_consents reference. On Neon it is provided
    // by Neon Auth; a plain local PostgreSQL does not have it.
    await pool.query(`CREATE SCHEMA neon_auth; CREATE TABLE neon_auth.users_sync (id TEXT PRIMARY KEY);`);
  }

  const sql: Sql = async (strings, ...values) => {
    const text = strings.reduce((acc, s, i) => acc + (i === 0 ? "" : `$${i}`) + s, "");
    const r = await pool.query(text, values as unknown[]);
    return r.rows;
  };

  return {
    name,
    sql,
    pool,
    drop: async () => {
      await pool.end();
      const p = new pg.Pool({ connectionString: admin.toString(), max: 1 });
      await p.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await p.end();
    },
  };
}
