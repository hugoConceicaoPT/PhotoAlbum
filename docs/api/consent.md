# Consent API (Terms of Service and Privacy Policy), plumbing only

Owner decision 21, Phase 1 ("text first, enforcement later"). This is **recording plumbing**. Nothing is enforced:
registration, login, album and collection creation and uploads do not check consent, no user is ever marked as
accepted automatically, and no legal text exists or is represented as approved. This document supersedes section 7
of `auth-contract.md` (which stays valid for the original terms-only fields; everything below is backward compatible).

All endpoints are mounted at `/me/consent` behind the Bearer-token middleware. The user is derived ONLY from the
verified token; a user id in the body or query is ignored. Responses contain only the caller's own data.

## Configuration

| Document | Setting | Status |
|---|---|---|
| Terms of Service (`terms`) | `TERMS_VERSION` (existing; default placeholder `placeholder-0`) | wired |
| Privacy Policy (`privacy`) | `PRIVACY_VERSION` (no default) | wired (`config.privacyVersion`, passed in `app.ts`). Unset or blank means not configured; a value that fails the identifier pattern below is also treated as not configured, with a startup warning that does not echo the value. When not configured, `privacy` is reported as `currentVersion: null` and `POST` for it returns 400 |

Version identifiers such as `terms-v1` / `privacy-v1` are **provisional examples** pending owner approval. The backend
treats them as opaque strings matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$` and accepts only the configured current version
of a type (allow-list of exactly one value per type).

## `GET /me/consent`

```json
{
  "currentTermsVersion": "terms-v1",
  "accepted": false,
  "acceptedVersion": null,
  "acceptedAt": null,
  "documents": {
    "terms":   { "currentVersion": "terms-v1", "accepted": false, "acceptedAt": null },
    "privacy": { "currentVersion": null,       "accepted": false, "acceptedAt": null }
  },
  "allCurrentAccepted": false
}
```

- The first four fields are the original contract (terms only), unchanged.
- `documents` (new) reports, per type, whether the caller accepted the CURRENT configured version. `currentVersion: null` means the type is not configured.
- `allCurrentAccepted` (new) is true when at least one type is configured and every configured type is accepted. Informational only; nothing consumes it for enforcement.

## `GET /me/consent/history` (new)

`200 { "history": [ { "documentType": "terms", "version": "terms-v1", "acceptedAt": "<ISO 8601 UTC>" } ] }`
The caller's own recorded acceptances, newest first, at most 100 entries.

## `POST /me/consent`

Body: `{ "documentType": "terms" | "privacy", "version": "<string>" }`.
Compatibility: `documentType` defaults to `terms`, and the original `{ "termsVersion": "<string>" }` still works (terms only; if both `version` and `termsVersion` are sent they must be equal).

| Status | Body | When |
|---|---|---|
| 201 | `{ "documentType", "version", "acceptedAt", "termsVersion"? }` | Newly recorded. `termsVersion` is present for the terms document only (original field) |
| 200 | same shape, original `acceptedAt` | Already recorded for this user, type and version (idempotent; nothing is overwritten) |
| 400 | `{ "error" }` | Unknown or non-string `documentType`; missing, non-string, malformed or over-long version; version is not the current one; type not configured; `termsVersion` sent for `privacy`; `version` and `termsVersion` differ |
| 401 | `{ "error" }` | No or invalid token |
| 409 | `{ "error" }` | The user's profile row is not synced yet (retry shortly) |
| 429 | `{ "error" }` | Per-user consent write limit (default 20 per window, `RATE_LIMIT_CONSENT_WRITE`); GET is counted against the general read limit only |

Compatibility notes: the original request and the original response fields are unchanged; the new fields are additive
(`documentType`, `version`, `documents`, `allCurrentAccepted`). The 400 message texts changed (for example
"Invalid or missing version"); clients must rely on the status code, which is already the case in the frontend.

## Storage

Table `terms_consents` (migration `006_consent_documents`, see `docs/concepts/database-migrations.md`):
`id`, `user_id` (FK to `neon_auth.users_sync`, cascade), `document_type` (`terms` | `privacy`, CHECK), `terms_version`
(historical column name; holds the version of the document named by `document_type`), `accepted_at` (database clock).
`UNIQUE (user_id, document_type, terms_version)` makes repeats idempotent. An UPDATE trigger rejects every update, so
the table is an append-only history; rows can only be removed by the account-deletion cascade. No IP address or other
personal data is stored.

## Not done / owner decisions still required

1. Complete Terms of Service text and its version identifier.
2. Complete Privacy Policy text and its version identifier (to be set as `PRIVACY_VERSION`).
3. Effective dates (not stored today; would be a further additive change).
4. Whether existing users must re-accept (including users with a `placeholder-0` terms row, which is a placeholder and not an acceptance of any real text).
5. Which application features require acceptance, and a separate approval to enable server-side enforcement (Phase 3).
6. Whether a `privacy` acceptance and a `terms` acceptance are recorded together or separately by the UI.
