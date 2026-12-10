import sql from "../config/db.js";
import type { DocumentType } from "../lib/consentDocuments.js";

export interface TermsConsent {
  user_id: string;
  terms_version: string;
  accepted_at: string | Date;
}

/**
 * Server-side record of terms acceptance. One row per (user, version).
 * accepted_at is always set by the database clock, never by the client.
 * No IP address or other personal data is stored.
 */
export async function createTermsConsentTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS terms_consents (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES neon_auth.users_sync(id) ON DELETE CASCADE,
      terms_version TEXT NOT NULL,
      accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT terms_consents_user_version_key UNIQUE (user_id, terms_version)
    );
  `;
  // The unique constraint above already creates an index with user_id as the leading column,
  // so lookups by user are indexed; no separate index is needed.
  console.log("✅ Table 'terms_consents' ready");
}

/**
 * Migration 006: generalizes terms_consents to several document types (additive; see docs/database-migrations.md).
 * Each statement is idempotent and runs separately (the Neon HTTP client executes one statement per call).
 *  - document_type: existing rows become 'terms' (the column default) and keep their accepted_at.
 *  - uniqueness moves from (user_id, terms_version) to (user_id, document_type, terms_version); the new
 *    constraint is added BEFORE the old one is dropped, so there is no window without protection.
 *  - an UPDATE trigger keeps the table append-only. DELETE stays possible because the user FK cascades
 *    (account deletion). The column keeps its historical name terms_version: it now holds the version of
 *    whichever document document_type names.
 */
export async function upgradeTermsConsentsToMultiDocument() {
  await sql`ALTER TABLE terms_consents ADD COLUMN IF NOT EXISTS document_type TEXT NOT NULL DEFAULT 'terms';`;
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'terms_consents_document_type_check' AND conrelid = 'terms_consents'::regclass
      ) THEN
        ALTER TABLE terms_consents
          ADD CONSTRAINT terms_consents_document_type_check CHECK (document_type IN ('terms', 'privacy'));
      END IF;
    END
    $$;
  `;
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'terms_consents_user_doc_version_key' AND conrelid = 'terms_consents'::regclass
      ) THEN
        ALTER TABLE terms_consents
          ADD CONSTRAINT terms_consents_user_doc_version_key UNIQUE (user_id, document_type, terms_version);
      END IF;
    END
    $$;
  `;
  await sql`ALTER TABLE terms_consents DROP CONSTRAINT IF EXISTS terms_consents_user_version_key;`;
  await sql`
    CREATE OR REPLACE FUNCTION terms_consents_reject_update() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'terms_consents is append-only' USING ERRCODE = 'restrict_violation';
    END
    $$ LANGUAGE plpgsql;
  `;
  await sql`DROP TRIGGER IF EXISTS terms_consents_no_update ON terms_consents;`;
  await sql`
    CREATE TRIGGER terms_consents_no_update
    BEFORE UPDATE ON terms_consents
    FOR EACH ROW EXECUTE FUNCTION terms_consents_reject_update();
  `;
  console.log("✅ Table 'terms_consents' supports several document types (append-only)");
}

export interface ConsentRecord extends TermsConsent {
  document_type: DocumentType;
}

/** The user's acceptance of one specific version of one document, or undefined. */
export async function getConsent(userId: string, version: string, documentType: DocumentType = "terms") {
  const [row] = (await sql`
    SELECT user_id, document_type, terms_version, accepted_at
    FROM terms_consents
    WHERE user_id = ${userId} AND document_type = ${documentType} AND terms_version = ${version};
  `) as ConsentRecord[];
  return row;
}

/**
 * Idempotent, append-only insert. Returns the stored row (the original one if already recorded, never
 * overwritten) and whether it was newly created. accepted_at is the database clock.
 */
export async function recordConsent(userId: string, version: string, documentType: DocumentType = "terms") {
  const inserted = (await sql`
    INSERT INTO terms_consents (user_id, document_type, terms_version)
    VALUES (${userId}, ${documentType}, ${version})
    ON CONFLICT (user_id, document_type, terms_version) DO NOTHING
    RETURNING user_id, document_type, terms_version, accepted_at;
  `) as ConsentRecord[];
  if (inserted[0]) return { consent: inserted[0], created: true };
  const existing = await getConsent(userId, version, documentType);
  return { consent: existing as ConsentRecord, created: false };
}

/** The user's own acceptance history, newest first, bounded. Always scoped to the given user id. */
export async function listConsents(userId: string, limit = 100) {
  return (await sql`
    SELECT user_id, document_type, terms_version, accepted_at
    FROM terms_consents
    WHERE user_id = ${userId}
    ORDER BY accepted_at DESC, id DESC
    LIMIT ${limit};
  `) as ConsentRecord[];
}
