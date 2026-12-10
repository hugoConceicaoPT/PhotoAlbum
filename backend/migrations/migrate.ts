import sql from "../config/db.js";
import { createAlbumTable } from "../models/album.js";
import { createCollectionTable } from "../models/collection.js";
import { createImageTable } from "../models/image.js";
import { createSummaryIndexes } from "../models/albumSummary.js";
import { createTermsConsentTable, upgradeTermsConsentsToMultiDocument } from "../models/termsConsent.js";

/**
 * Explicit, owner-run migrations (decision 10). Nothing here runs on import or on application startup:
 * use `npm run migrate` (see docs/database-migrations.md).
 *
 * RULES
 *  - Entries are applied in array order, which must also be ascending id order.
 *  - An entry is recorded in `schema_migrations` only AFTER it succeeds, and is never applied again.
 *  - Never edit an entry that may already have been applied somewhere. Add a NEW entry with the schema
 *    change (for example an ALTER TABLE) instead. Each `up` must stay idempotent (IF NOT EXISTS ...),
 *    because the database client used by the application (Neon HTTP) cannot wrap a step and its
 *    bookkeeping in one transaction: a crash between the DDL and the record simply re-runs the same
 *    idempotent DDL next time.
 */
export interface Migration {
  id: string;
  description: string;
  up: () => Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  { id: "001_album", description: "Album table (owner: neon_auth.users_sync)", up: createAlbumTable },
  { id: "002_collection", description: "Collection table", up: createCollectionTable },
  { id: "003_image", description: "Image table (legacy image_url / public_id columns)", up: createImageTable },
  { id: "004_terms_consents", description: "terms_consents table (one row per user and version)", up: createTermsConsentTable },
  { id: "005_summary_indexes", description: "Three indexes for GET /albums/summaries", up: createSummaryIndexes },
  {
    id: "006_consent_documents",
    description: "terms_consents: document_type (terms, privacy), unique per user, type and version, append-only",
    up: upgradeTermsConsentsToMultiDocument,
  },
];

export interface MigrationLogger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
}

export class MigrationError extends Error {
  constructor(public readonly migrationId: string, cause: unknown) {
    super(`Migration ${migrationId} failed: ${describe(cause)}`);
    this.name = "MigrationError";
  }
}

/** Short, secret-free description of a database error (message and SQLSTATE code only). */
function describe(err: unknown): string {
  const e = err as { message?: string; code?: string };
  return `${e?.message ?? String(err)}${e?.code ? ` (code ${e.code})` : ""}`;
}

/** Throws if the list is not strictly ascending and unique, so ordering mistakes fail before any DDL runs. */
export function assertMigrationOrder(list: Migration[] = MIGRATIONS) {
  for (let i = 1; i < list.length; i++) {
    if (!(list[i - 1]!.id < list[i]!.id)) {
      throw new Error(`Migrations must have unique, ascending ids: "${list[i - 1]!.id}" then "${list[i]!.id}"`);
    }
  }
}

async function ensureTrackingTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
}

async function appliedIds(): Promise<Set<string>> {
  const rows = (await sql`SELECT id FROM schema_migrations;`) as { id: string }[];
  return new Set(rows.map((r) => r.id));
}

export interface MigrationStatus {
  applied: string[];
  pending: string[];
  /** Recorded in the database but unknown to this code (a newer or different code base ran them). */
  unknown: string[];
}

/** Read-only: reports applied and pending migrations without changing anything (not even the tracking table). */
export async function migrationStatus(list: Migration[] = MIGRATIONS): Promise<MigrationStatus> {
  const exists = (await sql`SELECT to_regclass('schema_migrations')::text AS t;`) as { t: string | null }[];
  const done = exists[0]?.t ? await appliedIds() : new Set<string>();
  const known = new Set(list.map((m) => m.id));
  return {
    applied: list.filter((m) => done.has(m.id)).map((m) => m.id),
    pending: list.filter((m) => !done.has(m.id)).map((m) => m.id),
    unknown: [...done].filter((id) => !known.has(id)).sort(),
  };
}

/**
 * Applies every pending migration in order and stops at the first failure (later migrations are not
 * attempted), throwing MigrationError. Already-applied migrations are skipped, so running it twice is safe.
 */
export async function runMigrations(
  list: Migration[] = MIGRATIONS,
  log: MigrationLogger = { info: console.log, warn: console.warn }
): Promise<{ applied: string[]; skipped: string[] }> {
  assertMigrationOrder(list);
  await ensureTrackingTable();
  const done = await appliedIds();

  const known = new Set(list.map((m) => m.id));
  for (const id of done) {
    if (!known.has(id)) log.warn(`Database has migration ${id} that this code does not know (newer code base?).`);
  }

  const applied: string[] = [];
  const skipped: string[] = [];
  for (const m of list) {
    if (done.has(m.id)) {
      skipped.push(m.id);
      log.info(`skip   ${m.id} (already applied)`);
      continue;
    }
    log.info(`apply  ${m.id}: ${m.description}`);
    try {
      await m.up();
      await sql`INSERT INTO schema_migrations (id, description) VALUES (${m.id}, ${m.description}) ON CONFLICT (id) DO NOTHING;`;
    } catch (err) {
      throw new MigrationError(m.id, err);
    }
    applied.push(m.id);
  }
  return { applied, skipped };
}
