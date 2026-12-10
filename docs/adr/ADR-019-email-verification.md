# ADR-019: Email verification

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 19: Email verification: APPROVED — Option A (uploads only). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 610-636 (the decision section stays in that file, unchanged) |

## Context

Photo uploads should come from users with verified email addresses, while creating albums should stay open to unverified users.

## Decision

Option A (uploads only): require a verified email before photo uploads, enforced in the upload API before files are accepted or processed, using trusted Stack Auth data on the backend. Authenticated unverified users may still create albums and collections.

## Alternatives

Requiring verification to create albums or collections is not chosen. The other options are not recorded in the original decision.

## Consequences

A frontend-supplied `emailVerified` value is never trusted, and a missing or unavailable status fails closed. If Stack Auth does not expose a trustworthy status, work stops and the limitation is reported. Stack Auth dashboard settings are not changed without owner approval.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending, Owner action
- Evidence and what remains: Inspection done (signed `email_verification` claim likely available, unconfirmed). Owner smoke test and a go-ahead on timing needed.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 610-636 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 610-636 sha256 9ea0189b6914e658dfbd3d84749a073b4b008bbe66e05ba07e1bbf48266c3677 -->
**Decision 19 — Email verification: APPROVED — Option A (uploads only).**

Require verified email addresses before allowing photo uploads. Do not require email verification merely to create albums or collections.

**Implementation requirements:**

1. Confirm how the existing Stack Auth integration exposes the authenticated user's email-verification status.
2. Verify that status on the backend using trusted authentication data. Never trust a frontend-supplied `emailVerified` value.
3. Enforce the verification requirement in the upload API, before accepting or processing uploaded files.
4. Return a clear, consistent error response when an authenticated user has not verified their email.
5. Allow authenticated but unverified users to create albums and collections, subject to the existing ownership and authorization rules.
6. Do not duplicate Stack Auth's verification-token or email-delivery functionality.
7. Do not assume Stack Auth enforces verification automatically. Inspect the actual project configuration and test its behavior.
8. If the current Stack Auth setup does not expose a trustworthy verification status, stop and report the limitation before implementing a workaround.

**QA requirements:**
- Verified user can upload.
- Unverified user cannot upload.
- Unverified user can create an album or collection.
- Missing or unavailable verification status fails closed for uploads.
- A client cannot bypass the restriction by modifying request data.

**Coordination:** Backend Engineer implements enforcement; Security Engineer reviews the trust boundary; QA verifies all cases.

**Report:** Document the Stack Auth verification configuration, how the backend obtains the verified status, upload enforcement, test results, and any email-delivery or configuration dependencies.

No changes to Stack Auth dashboard settings or external authentication configuration without owner approval.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [security/2026-11-17-decision-19-email-verification-findings](../reports/security/2026-11-17-decision-19-email-verification-findings.md)
- Concepts: [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `AU-01` (email verification enforcement)
