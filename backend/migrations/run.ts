// Command-line entry point for `npm run migrate` (owner-run; never imported by the server).
//   npm run migrate -- --status   list applied and pending migrations without changing anything (read-only)
//   MIGRATE_EXPECT_HOST=<host> npm run migrate   apply pending migrations; the target host must match
//   npm run migrate -- --yes      apply pending migrations, acknowledging the printed target
// Applying requires one of the two confirmations above and takes a database-wide advisory lock, so two runs
// cannot overlap (see docs/database-migrations.md).
import { MIGRATIONS, MigrationError, migrationStatus, runMigrations } from "./migrate.js";
import { confirmApply, describeTarget, formatTarget } from "./guard.js";
import { acquireMigrationLock, MigrationLockError } from "./lock.js";

async function main(): Promise<number> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set. Point it at the database you intend to migrate.");
    return 1;
  }
  // Print host, port and database name only (never credentials) so the owner can confirm which database this is.
  let target;
  try {
    target = describeTarget(databaseUrl);
  } catch (err) {
    console.error((err as Error).message);
    return 1;
  }
  console.log(`Target database: ${formatTarget(target)}`);

  if (process.argv.includes("--status")) {
    const s = await migrationStatus();
    console.log(`Applied (${s.applied.length}/${MIGRATIONS.length}): ${s.applied.join(", ") || "none"}`);
    console.log(`Pending (${s.pending.length}): ${s.pending.join(", ") || "none"}`);
    if (s.unknown.length) console.log(`Recorded but unknown to this code: ${s.unknown.join(", ")}`);
    return 0;
  }

  const confirmation = confirmApply(target, process.env, process.argv);
  if (!confirmation.ok) {
    console.error(confirmation.reason);
    return 1;
  }

  const lock = await acquireMigrationLock(databaseUrl, () =>
    console.warn("Warning: the migration lock connection was lost; another run could now start.")
  );
  try {
    const result = await runMigrations();
    console.log(`Done. Applied ${result.applied.length}, skipped ${result.skipped.length}.`);
    return 0;
  } finally {
    await lock.release();
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    if (err instanceof MigrationLockError) {
      console.error(err.message);
    } else if (err instanceof MigrationError) {
      console.error(err.message);
      console.error("Later migrations were not attempted. Fix the cause and run again: applied steps are skipped and the failed step is retried.");
    } else {
      console.error("Migration run failed:", (err as { message?: string })?.message ?? err);
    }
    process.exit(1);
  }
);
