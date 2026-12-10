# ADR-021: Terms and Privacy

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 21: Terms and Privacy: APPROVED — Option A (text first, enforcement later). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 683-732 (the decision section stays in that file, unchanged) |

## Context

The owner will supply or approve the Terms of Service and Privacy Policy text and version identifiers before consent enforcement is activated.

## Decision

Option A (text first, enforcement later): prepare versioned consent functionality without blocking users. The backend records the user, document type, exact version and acceptance time, preserves previous acceptances, and never marks users as accepted automatically. Enforcement happens only after separate owner approval.

## Alternatives

Activating enforcement, or inventing or presenting draft legal text as approved, before the owner supplies and approves the content is excluded. The other options are not recorded in the original decision.

## Consequences

The owner must supply the text, version identifiers, effective dates, re-acceptance rules and the features that require acceptance. Registration, login, album creation and uploads are not blocked until then. The identifiers `terms-v1` and `privacy-v1` are provisional examples.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial (plumbing done), Owner action
- Evidence and what remains: Migration 006 and API verified locally; no enforcement. Owner must supply text, versions, effective dates, re-acceptance rules; M-3 placeholder decision pending.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 683-732 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 683-732 sha256 842ef37cf1c618b0234565994cc0292346216d436f31c3029aea020745e74b85 -->
**Decision 21 — Terms and Privacy: APPROVED — Option A (text first, enforcement later).**

The owner will supply or approve the Terms of Service and Privacy Policy text and their version identifiers before consent enforcement is activated.

**Phase 1 — Prepare consent functionality without blocking users**

1. Review the existing consent table, migrations, and API implementation.
2. Ensure the backend can record:
   - Authenticated user ID.
   - Document type (Terms of Service or Privacy Policy).
   - Exact document version.
   - Acceptance timestamp.
3. Use explicit, versioned identifiers, for example:
   - `terms-v1`
   - `privacy-v1`
   These are provisional examples pending owner approval.
4. Preserve an auditable record of previous acceptances; do not silently overwrite historical consent.
5. Do not mark users as having accepted documents automatically.
6. Do not block registration, login, album creation, collection creation, or photo uploads because the final legal text has not yet been supplied and approved.
7. Do not invent legal text or represent draft text as legally approved.

**Phase 2 — Owner supplies and approves legal content**

The owner must provide or approve:
- Complete Terms of Service text and version identifier.
- Complete Privacy Policy text and version identifier.
- Effective dates.
- Whether existing users must accept updated versions.
- Which application features require acceptance.

The documents must be reviewed appropriately before publication.

**Phase 3 — Enforcement, after separate approval**

Once the documents and enforcement rules are approved:
- Display the applicable documents to users.
- Record explicit acceptance server-side.
- Enforce acceptance using authenticated server-side checks, not frontend-only controls.
- Handle updated document versions and re-consent.
- Provide a clear user experience for users who have not accepted the current versions.

**Coordination:**
- Backend Engineer prepares the versioned consent API and migration.
- Frontend Engineer prepares the consent presentation only when the approved content is available.
- Security Engineer reviews consent integrity, ownership, and enforcement.
- QA verifies recording, version changes, duplicate requests, and historical records.

**Boundaries:** Do not activate consent enforcement or invent legal content without explicit owner approval.

**Report:** Document the current consent schema and API, migration status, supported document versions, implementation status, and outstanding owner decisions.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: [BUG-009](../bugs/BUG-009.md) TERMS_VERSION not validated
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
- API documentation: [Consent API](../api/consent.md)
