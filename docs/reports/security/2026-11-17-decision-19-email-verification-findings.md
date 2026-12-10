# Decision 19 findings from Wave 1b (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1217-1242 sha256 33b8e5babef6f9ed257d2247d5eae3b02182509b267f0baafdf4f74e67bba344 -->
## Decision 19 findings from Wave 1b (Security, read-only, 2026-11-17)

Bottom line: the setup likely exposes a signed email-verification claim usable for fail-closed enforcement, but this is NOT confirmed against a real token. The backend currently discards it. Nothing was implemented, per decision 19.

Confirmed from the repository and installed SDK:
- The backend verifies the Stack Auth access token (JWT) locally with `jose` against the project JWKS (`backend/lib/stackAuth.ts:55-74`; ES256, issuer and audience pinned; anonymous users and non-"authenticated" roles rejected).
- `VerifiedUser` is only `{ userId }` and `req.auth = { userId }`; verification status is read nowhere in the backend today.
- The installed `@stackframe/stack-shared` 2.8.48 (frontend tree only) defines the access-token payload with `email` and `email_verified: boolean`. The claim is part of the signed payload, so after the existing signature check it is trustworthy as signed by Stack. No server secret key is needed.
- The frontend sets no verification callback or UI (matches earlier security-review findings F-11 and F-14).

Not confirmed or assumed:
- No real token has been inspected, so it is unconfirmed that a real project issues `email_verified`, and with what value for password and Google users.
- Whether Stack blocks unverified sign-in is not established; the backend must enforce it itself.
- Token staleness (assumption): a just-verified user may be refused until the client refreshes its token.
- The Stack Auth docs site redirected to another domain, which was not followed; the SDK types were used instead.

Recommended enforcement design (proposal, not implemented, Wave 4): `emailVerified: payload.email_verified === true` (anything else is false) added to `req.auth`; a `requireVerifiedEmail` middleware on the upload route only, after `requireAuth` and the per-user limiters and before multer; 403 `{ "error": "Email verification required", "code": "EMAIL_NOT_VERIFIED" }` (401 stays for missing or invalid tokens; 403 not counted by the 401 limiter); albums, collections, deletes, reads and consent are not gated; document in `docs/api/auth-contract.md`.

Owner actions (decision 23 stays with the owner): decode a real development access token locally and confirm `email_verified` is present, false for a fresh password account and true after verification (never share the token); confirm email sending and the verification callback URL work; say whether the Stack project requires verification at sign-in and whether Google sign-ins arrive verified; confirm token lifetime and that a refresh picks up the change.

Fallback options if the claim is absent or unreliable (none approved): fix the Stack project configuration; query Stack's REST API server-side (needs a server secret key, a new environment variable and approval); read from the synced `neon_auth.users_sync` data if it carries the field (not inspected).

Open owner question: may Wave 4 be implemented now against the signed claim with mock-based tests (labelled "unverified against a real Stack token" until your smoke test), or must it wait for your smoke test first?

---

<!-- END VERBATIM part 1 -->
