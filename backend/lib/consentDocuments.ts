/**
 * Allow-list of consent document types. Pure constants (no I/O) so routes and the model share one list.
 * The database also enforces it with a CHECK constraint (migration 006_consent_documents).
 */
/** Strict shape of a document version identifier (shared by request validation and configuration). */
export const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export const DOCUMENT_TYPES = ["terms", "privacy"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
