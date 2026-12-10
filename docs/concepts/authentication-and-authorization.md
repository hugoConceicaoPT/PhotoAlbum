# Authentication and authorization

How users are identified and how access to albums, collections and photos is limited to their owner. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- Every endpoint except `GET /` requires `Authorization: Bearer <Stack Auth access token>`; anonymous Stack users are rejected with 401. The user is identified only from the token `sub` claim, and any user id in a body, URL or query is ignored or checked against the token ([auth contract](../api/auth-contract.md), section 1).
- Owner scoping is applied to `deleteImage`, `addImage` and `insertCollection` and was verified with 40 HTTP checks on a local PostgreSQL, not on Neon ([Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decision 5; [ADR-005](../adr/ADR-005-f5-and-f4.md)).
- The deprecated `/albums/user/:userId` and `/collections/user/:userId` routes still exist; a mismatching `:userId` returns 403 (auth contract, section 3; [ADR-026](../adr/ADR-026-deprecated-user-specific-routes.md)).
- The frontend uses `@stackframe/react`; the unused `@stackframe/stack` dependency was removed and the audit reduction from 43 to 40 was reproduced ([ADR-024](../adr/ADR-024-remove-unused-stackframe-stack.md)).
- Consent plumbing (migration 006 and the consent API) exists with no enforcement ([consent API](../api/consent.md); [ADR-021](../adr/ADR-021-terms-and-privacy.md)).

## Intended

Approved direction that is not yet implemented.

- Uploads require a verified email, checked on the backend from trusted Stack Auth data, failing closed ([ADR-019](../adr/ADR-019-email-verification.md)).
- Consent is enforced server-side after the owner supplies and approves the legal text and versions ([ADR-021](../adr/ADR-021-terms-and-privacy.md)).
- The deprecated user-specific routes are removed after the frontend migrates ([ADR-026](../adr/ADR-026-deprecated-user-specific-routes.md)).

## Planned or unresolved

- The owner's Stack Auth checks (Google sign-in, trusted domains, one real-token smoke test) are unverified until the owner reports results ([ADR-023](../adr/ADR-023-stack-auth-owner-checks.md); non-secret configuration notes: [Hexclave / Stack Auth development configuration](../reports/implementation/2026-11-18-hexclave-stack-auth-development-configuration.md)).
- Whether the access token carries a trustworthy `email_verified` claim is unconfirmed (ledger row AU-01; [Decision 19 findings](../reports/security/2026-11-17-decision-19-email-verification-findings.md)).
- Password recovery is a deferred proposal ([ADR-020](../adr/ADR-020-password-recovery-proposal.md)).

## Sources

- docs/api/auth-contract.md
- docs/api/consent.md
- docs/decisions.md (decisions 5, 19, 21, 23, 24, 26)
