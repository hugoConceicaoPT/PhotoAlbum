> **Moved 2026-12-10.** Original location: `docs/database-migrations.md`. The content below this notice is unchanged, including file paths that were valid when it was written. Decision: [ADR-010](../adr/ADR-010-database-migrations.md). The execution status by environment at the end of this document is the status recorded when it was written; open work is tracked in the task ledger (`docs/agent-work/current-tasks.md`, row MG-01).

# Database migrations

Owner decision 10: migrations are run **explicitly by the owner, per environment**. The application never
changes the schema on startup or during ordinary requests.

Code: `backend/migrations/migrate.ts` (list, ordering, tracking), `backend/migrations/run.ts` (command line), `backend/migrations/guard.ts` (target confirmation), `backend/migrations/lock.ts` (advisory lock).

## What changed in this implementation

| Before | Now |
|---|---|
| `migrate.ts` ran on import; `server.ts` imported it automatically when `NODE_ENV=development` | Nothing runs on import or startup. `server.ts` no longer touches migrations |
| No record of what had run; relied on `IF NOT EXISTS` only | `schema_migrations` table records each applied migration; applied ones are skipped |
| Errors were logged and the process exited 0 | First failure stops the run, prints the step id and SQLSTATE, exits 1 |
| No way to see what is pending | `npm run migrate -- --status` is read-only |
| Applying used whatever `DATABASE_URL` was in the environment or `.env` | Applying needs an explicit target confirmation and takes an advisory lock (see "Target confirmation and lock") |

## Migrations

| Id | Purpose | Source |
|---|---|---|
| `001_album` | `Album` (owner column `user_id` references `neon_auth.users_sync(id)`) | `models/album.ts` |
| `002_collection` | `Collection` (references `Album`, cascade delete) | `models/collection.ts` |
| `003_image` | `Image` (references `Collection`, cascade delete; legacy `image_url`, `public_id`) | `models/image.ts` |
| `004_terms_consents` | `terms_consents`, unique `(user_id, terms_version)` | `models/termsConsent.ts` |
| `005_summary_indexes` | `album_user_id_idx`, `collection_album_id_idx`, `image_collection_created_idx` | `models/albumSummary.ts` |
| `006_consent_documents` | `terms_consents.document_type`, unique `(user_id, document_type, terms_version)`, append-only trigger (details below) | `models/termsConsent.ts` |

### `006_consent_documents` (consent plumbing, owner decision 21)

- **Purpose:** generalize `terms_consents` to several document types (`terms`, `privacy`) with an append-only history. Source: `upgradeTermsConsentsToMultiDocument` in `models/termsConsent.ts`. API: `docs/api/consent.md`.
- **Prerequisite:** `004_terms_consents` applied (the table exists). Additive: existing rows, ids and timestamps are kept.
- **SQL (each statement idempotent, executed in this order):**

```sql
ALTER TABLE terms_consents ADD COLUMN IF NOT EXISTS document_type TEXT NOT NULL DEFAULT 'terms';   -- existing rows become 'terms'
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'terms_consents_document_type_check'
  AND conrelid = 'terms_consents'::regclass) THEN ALTER TABLE terms_consents ADD CONSTRAINT
  terms_consents_document_type_check CHECK (document_type IN ('terms', 'privacy')); END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'terms_consents_user_doc_version_key'
  AND conrelid = 'terms_consents'::regclass) THEN ALTER TABLE terms_consents ADD CONSTRAINT
  terms_consents_user_doc_version_key UNIQUE (user_id, document_type, terms_version); END IF; END $$;
ALTER TABLE terms_consents DROP CONSTRAINT IF EXISTS terms_consents_user_version_key;               -- only after the new key exists
CREATE OR REPLACE FUNCTION terms_consents_reject_update() RETURNS trigger AS $$ BEGIN
  RAISE EXCEPTION 'terms_consents is append-only' USING ERRCODE = 'restrict_violation'; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS terms_consents_no_update ON terms_consents;
CREATE TRIGGER terms_consents_no_update BEFORE UPDATE ON terms_consents
  FOR EACH ROW EXECUTE FUNCTION terms_consents_reject_update();
```

- **Effects to know:** the `DEFAULT 'terms'` is kept so code from before this change can still insert; the column `terms_version` keeps its name. The old unique key `(user_id, terms_version)` is dropped (replaced by the new one), so code from before this change that uses `ON CONFLICT (user_id, terms_version)` fails once this migration has run: **deploy the matching backend right after migrating** (there is no enforcement, so the only effect of a gap is that `POST /me/consent` returns 500). The trigger blocks UPDATE only; DELETE stays allowed because the user FK cascades (account deletion). A database superuser can still disable the trigger; the history is protected against application code, not against database administrators.
- **Verification queries:**

```sql
SELECT id FROM schema_migrations WHERE id = '006_consent_documents';                                   -- 1 row
SELECT column_name FROM information_schema.columns WHERE table_name = 'terms_consents' ORDER BY 1;     -- accepted_at, document_type, id, terms_version, user_id
SELECT conname FROM pg_constraint WHERE conrelid = 'terms_consents'::regclass AND contype IN ('u','c');
   -- terms_consents_document_type_check, terms_consents_user_doc_version_key (the old *_user_version_key is gone)
SELECT document_type, count(*) FROM terms_consents GROUP BY 1;                                         -- pre-existing rows all 'terms'
SELECT tgname FROM pg_trigger WHERE tgrelid = 'terms_consents'::regclass AND NOT tgisinternal;         -- terms_consents_no_update
```

- **Rollback:** no down migration. Forward fix only (or restore from backup, infrastructure owner). To drop the trigger manually: `DROP TRIGGER terms_consents_no_update ON terms_consents;`.
- **Status by environment:** local scratch PostgreSQL 17: verified (fresh database, database with pre-existing 004 rows, repeat run). Neon development: unknown / not run. Shared and production: not run.

The approved OCI-related schema changes (object keys, thumbnails, deletion outbox) **do not exist in the
code yet** (Phase 2/3 of `docs/api/oci-object-storage-plan.md`). They must be added as new entries, not by
editing the ones above.

Rules for adding a migration (also in the header of `migrate.ts`):

1. Append a new entry with the next id (ids must be unique and ascending; the runner checks this before any SQL runs).
2. Never edit an entry that may already be applied anywhere. Express changes to existing tables as a new entry (`ALTER TABLE ...`).
3. Keep each step idempotent (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`). The Neon HTTP client the app uses cannot wrap a step and its bookkeeping in one transaction, so a crash between the two re-runs the same idempotent SQL next time.
4. Avoid destructive steps (`DROP`, column type rewrites) without explicit owner approval.

## Prerequisites

- A PostgreSQL 13 or newer database (the schema uses `gen_random_uuid()`), reachable through the Neon HTTP driver used by `backend/config/db.ts`.
- **Neon Auth must already provide `neon_auth.users_sync`** (`Album` and `terms_consents` reference it). On a plain PostgreSQL without it, `001_album` fails with SQLSTATE `3F000`/`42P01`. For local experiments see "Local verification" below.
- `DATABASE_URL` set in the environment or `backend/.env` for the database you intend to migrate. The command prints only host, port and database name, never credentials.
- A database role that may create tables, indexes and (first run) `schema_migrations`.
- Back up or snapshot the target before the first run in any environment you care about (backups are the infrastructure owner's responsibility).

## Running (owner, per environment)

```
cd backend
npm run migrate -- --status                          # read-only: applied and pending (does not create schema_migrations)
MIGRATE_EXPECT_HOST=<db-host> npm run migrate        # compiles (tsc) and applies pending migrations in order
npm run migrate -- --status                          # confirm nothing is pending
```

(PowerShell: `$env:MIGRATE_EXPECT_HOST="<db-host>"; npm run migrate`.) Instead of `MIGRATE_EXPECT_HOST` you can pass
`npm run migrate -- --yes`, which only acknowledges the printed target.

### Target confirmation and lock (Security L3)

Every run prints `Target database: <host>:<port>/<database>` (never the user, password or query string).
Applying migrations is then refused (exit 1, nothing changed) unless it is confirmed:

| Setting | Behavior |
|---|---|
| `MIGRATE_EXPECT_HOST=<host>` (or `<host:port>`, case-insensitive) | Must equal the host in `DATABASE_URL`. A set value that does not match always refuses, even with `--yes`. Recommended. |
| `--yes` (no `MIGRATE_EXPECT_HOST`) | Acknowledges the printed target without comparing it. |
| neither | Refused with an explanation. |

`--status` is read-only and needs neither. `DATABASE_URL` is rejected if it contains `host`, `hostaddr`, `socket`
or `service` query parameters, because they could change the real host behind the printed target.

Applying also takes a database-wide advisory lock so two runs cannot overlap: a dedicated `pg` connection to the same
`DATABASE_URL` opens a transaction and calls `pg_try_advisory_xact_lock(hashtext('photoalbum:schema_migrations'))`.
A second run fails immediately with "Another migration run holds the migration lock" instead of waiting. The lock
is released when the run finishes and automatically if the process dies. It is transaction-scoped (the open
transaction pins the connection), so it also works through a pooler in transaction mode. Caveats: the lock uses a
second connection (TCP, not the Neon HTTP driver the migrations themselves use), so the database must accept a
normal `pg` connection with the same `DATABASE_URL`; a server that kills idle transactions
(`idle_in_transaction_session_timeout`) would drop the lock mid-run, in which case the run prints a warning.

Expected output on a fresh database: six `apply` lines, `Done. Applied 6, skipped 0.` A second run prints six
`skip` lines and `Applied 0, skipped 6`. (A database that had 001-005 applied before `006_consent_documents` existed applies only 006.)

**Existing database created by the previous `migrate.ts`** (tables exist, no `schema_migrations`): the first
run executes the same idempotent `IF NOT EXISTS` statements (no data is touched), then records all five
migrations. No manual step is needed.

`dev` (`npm run dev`) no longer migrates. After pulling a change that adds a migration, run `npm run migrate`.

## Expected schema changes

Creates tables `album`, `collection`, `image`, `terms_consents`, `schema_migrations` and three indexes in the
`public` schema. Creates no data and drops or alters nothing.

## Verification queries

```sql
SELECT id, applied_at FROM schema_migrations ORDER BY id;           -- 5 rows after a full run
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public' ORDER BY 1;                          -- album, collection, image, schema_migrations, terms_consents
SELECT indexname FROM pg_indexes
 WHERE schemaname = 'public' AND indexname IN
 ('album_user_id_idx','collection_album_id_idx','image_collection_created_idx');   -- 3 rows
SELECT conname, conrelid::regclass, confrelid::regclass
  FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace;  -- collection->album, image->collection, album/terms_consents->neon_auth.users_sync
```

## Failure and recovery

- The run stops at the first failing step; **later steps are not attempted**; earlier successes stay recorded.
  The message names the step, for example `Migration 001_album failed: schema "neon_auth" does not exist (code 3F000)`.
- Fix the cause (a missing prerequisite, permissions, connectivity) and run `npm run migrate` again: applied steps are skipped and the failed step is retried. Because every step is idempotent, a partial DDL effect is harmless.
- If `--status` reports "Recorded but unknown to this code", the database was migrated by a newer code base: update the code before migrating further.
- Do not delete rows from `schema_migrations` to "redo" a step unless the step is idempotent and you understand its effect.
- There are no down migrations. Recovery from a bad schema change is restore-from-backup (infrastructure owner) or a new forward migration.
- Concurrent runs are blocked by the advisory lock described above (a second run fails fast). The lock protects only runs of this command; it does not stop someone applying SQL by hand.

## Local verification (what was actually run)

The application's database client is the Neon HTTP driver, so the app and `npm run migrate` cannot talk to a
plain local PostgreSQL. The migration logic was therefore verified with an **opt-in test suite** that swaps
the client for a `pg`-backed adapter against a **local throwaway PostgreSQL** and creates a local stub of
`neon_auth.users_sync`:

```
# start any LOCAL PostgreSQL (Docker, or a scratch initdb cluster), then:
LOCAL_TEST_ADMIN_URL=postgres://postgres@127.0.0.1:5432/postgres npm run test:integration
```

`LOCAL_TEST_ADMIN_URL` must be a postgres:// URL whose host is `localhost`, `127.0.0.1` or `::1`. Query parameters other than
`sslmode`, `application_name` and `connect_timeout` are rejected (`host`, `hostaddr`, `socket` could point the connection
elsewhere). The validation is unit-tested without a database (`backend/tests/pgHarness.test.ts`).

The harness (`backend/tests/integration/pgHarness.ts`) refuses non-local hosts and host-overriding parameters, never reads `DATABASE_URL`, and
creates and drops only databases named `photoalbum_it_*`. These tests are not part of `npm test`.

Covered: fresh database; database created by the old untracked migrator (data preserved, all steps adopted);
repeat run (nothing re-applied, timestamps unchanged); the advisory lock (second holder rejected, released on release and on connection loss); failing first step and failing middle step (stops, then
resumes); mis-ordered list (rejected before any SQL); unknown recorded migration (warning). Not covered: a
real Neon database and `npm run migrate` end to end against any database (the command's apply path uses the Neon HTTP
driver, which cannot reach a plain local PostgreSQL; only its refusal paths and the lock were exercised locally).

## Execution status by environment

| Environment | Status |
|---|---|
| Local scratch PostgreSQL (integration tests) | Verified (fresh and already-migrated; 006 also on a database with pre-existing consent rows) |
| Neon development database | Unknown / not run by the agent. Owner to run |
| Any shared, staging or production database | Not run |
