# ADR-026: Deprecated user-specific routes

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 26: Deprecated user-specific routes: APPROVED — Option A (remove after frontend migration). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 853-887 (the decision section stays in that file, unchanged) |

## Context

`/albums/user/:userId` and `/collections/user/:userId` take a client-supplied user ID.

## Decision

Option A: retire both routes after the frontend has migrated to the authenticated-user endpoints and QA has verified the replacements. Replacement endpoints derive the user identity only from validated backend authentication data.

## Alternatives

Removing them before frontend migration is excluded. The other options are not recorded in the original decision.

## Consequences

Tests must show that users only receive their own data and that changing request parameters cannot reach another user's albums or collections. A final repository search must show no active consumers before removal.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Not started; needs frontend migration first.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 853-887 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 853-887 sha256 fa67a0917344e3b7fcde5ade575949f315886ffa1210a7203a7ae8ad3c431833 -->
**Decision 26 — Deprecated user-specific routes: APPROVED — Option A (remove after frontend migration).**

Retire:
- `/albums/user/:userId`
- `/collections/user/:userId`

Do not remove them until the frontend has migrated to the authenticated-user endpoints and QA has verified the replacement.

**Implementation requirements:**

1. Search the entire repository for references to both deprecated routes, including frontend code, backend code, tests, documentation, and API clients.
2. Identify and document the actual replacement endpoints. Do not assume endpoint behavior or naming without inspecting the current implementation.
3. Ensure replacement endpoints derive the authenticated user identity exclusively from validated backend authentication data (`req.auth` or the existing equivalent).
4. Never trust a client-supplied user ID to determine album or collection ownership.
5. Verify server-side ownership and authorization for listing, viewing, creating, updating, and deleting albums and collections.
6. Migrate all frontend consumers to the replacement endpoints.
7. Add or update tests verifying:
   - Authenticated users only receive their own albums and collections.
   - Alice cannot access Bob's albums or collections by changing request parameters.
   - Missing or invalid authentication is rejected.
   - The replacement routes preserve expected API behavior.
8. Remove the deprecated routes only after frontend migration and QA verification.
9. Search again to confirm no active consumers remain.
10. Document the removal and any API compatibility implications.

**Security requirements:**
- User identity must come from verified authentication.
- Route-level checks and database ownership constraints must remain consistent.
- Do not introduce client-controlled ownership identifiers in replacement endpoints.

**Coordination:** Backend Engineer owns route changes; Frontend Engineer migrates consumers; Security Engineer reviews ownership enforcement; QA verifies cross-user isolation and regression behavior.

**Boundaries:** Application API changes and local tests only. No infrastructure, deployment, or production operations.

**Report:** List old and replacement routes, migrated consumers, ownership checks, tests, removal status, and any remaining compatibility risks.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Authentication and authorization](../concepts/authentication-and-authorization.md); [Albums and collections](../concepts/albums-and-collections.md); [API conventions](../concepts/api-conventions.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
