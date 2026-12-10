/**
 * Target confirmation for `npm run migrate` (Security L3, owner-approved guard).
 *
 * Applying migrations needs an explicit confirmation of WHICH database is being changed, because the command
 * reads DATABASE_URL (possibly implicitly from backend/.env). Two ways to confirm:
 *   - MIGRATE_EXPECT_HOST=<host> (or <host:port>): must equal the target in DATABASE_URL, otherwise refused.
 *     Recommended: it fails when the environment points somewhere unexpected.
 *   - --yes: acknowledges the printed target (host, port, database name) without comparing it.
 * `--status` is read-only and needs no confirmation.
 * Only host, port and database name are ever printed: never the user name, password or query string.
 */
export interface MigrationTarget {
  host: string;
  port: string;
  database: string;
}

/** libpq-style parameters that can change the real host behind the URL, which would make the printed target untrue. */
const HOST_OVERRIDE_PARAMS = new Set(["host", "hostaddr", "socket", "service", "pgservice"]);

export function describeTarget(databaseUrl: string): MigrationTarget {
  let u: URL;
  try {
    u = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.");
  }
  if (!u.hostname) throw new Error("DATABASE_URL has no host.");
  for (const key of new Set(u.searchParams.keys())) {
    if (HOST_OVERRIDE_PARAMS.has(key.toLowerCase())) {
      throw new Error(`DATABASE_URL must not contain the "${key}" query parameter (it can override the host shown above).`);
    }
  }
  return { host: u.hostname.toLowerCase(), port: u.port || "5432", database: decodeURIComponent(u.pathname.replace(/^\//, "")) };
}

export function formatTarget(t: MigrationTarget): string {
  return `${t.host}:${t.port}/${t.database}`;
}

export type Confirmation = { ok: true; via: "expect-host" | "yes" } | { ok: false; reason: string };

export function confirmApply(target: MigrationTarget, env: NodeJS.ProcessEnv, argv: string[]): Confirmation {
  const expected = env.MIGRATE_EXPECT_HOST?.trim().toLowerCase();
  if (expected) {
    if (expected === target.host || expected === `${target.host}:${target.port}`) return { ok: true, via: "expect-host" };
    // A set but wrong expectation always refuses, even with --yes: the operator stated a different target.
    return {
      ok: false,
      reason: `MIGRATE_EXPECT_HOST does not match the target host (target is ${target.host}:${target.port}). Nothing was changed.`,
    };
  }
  if (argv.includes("--yes")) return { ok: true, via: "yes" };
  return {
    ok: false,
    reason:
      "Refusing to apply migrations without confirming the target above. Re-run with MIGRATE_EXPECT_HOST=<host> set to the " +
      "expected database host (recommended), or pass --yes (npm run migrate -- --yes). Nothing was changed.",
  };
}
