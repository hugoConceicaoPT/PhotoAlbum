# ADR-005: F5 and F4: owner-scoped image and collection operations

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 5: F5 and F4 — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 198-241 (the decision section stays in that file, unchanged) |

## Context

F5 (`deleteImage`) and owner scoping of `addImage` and `insertCollection` are documented in `docs/api/oci-object-storage-plan.md`. F4 (a Cloudinary-related change) is no longer required because the project does not migrate or retain existing Cloudinary photos.

## Decision

Option A: implement F5 plus owner-scoped `addImage` and `insertCollection`. Deletion is constrained by both the image ID and the authenticated owner's ID, the owner ID comes from the server-side identity and never from the client, and the route-level check is kept as an additional protection.

## Alternatives

F4 is dropped as a separate task. The other options are not recorded in the original decision.

## Consequences

The six documented F5 tests must run and pass, with added tests for unauthorized access and mismatched ownership. Existing legitimate owner operations must keep working. No unrelated database or API redesign.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified locally
- Evidence and what remains: QA: 40 HTTP checks on a local PostgreSQL. Not run on Neon. F5 test 6 not applicable until a storage adapter and outbox exist.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 198-241 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 198-241 sha256 7811a49b9427bd497dd8c2fa036264cb49dd5a5bed0813eae9fead0815c222c6 -->
**Decision: F5 and F4 — APPROVED**

I approve **Option A: F5 plus owner-scoped `addImage` and `insertCollection`**.

### 1. F5 — `deleteImage`
Approved.

- Implement the owner-scoped SQL change documented in `docs/api/oci-object-storage-plan.md`.
- Verify that deletion is constrained by both the image ID and the authenticated owner's ID.
- Preserve the existing route-level authorization check as an additional protection.
- Ensure an unauthorized user cannot delete another user's image, even if they know its ID.
- Run and verify all six documented tests.

### 2. `addImage` and `insertCollection`
Also approved.

- Make both database operations owner-scoped.
- Derive the owner ID from the authenticated server-side identity, never from an untrusted client-supplied owner ID.
- Ensure images cannot be added to collections belonging to another user.
- Ensure collection creation and image association cannot result in cross-user ownership.
- Add or update tests for unauthorized access, mismatched ownership and valid owner operations.
- Review transaction handling and database constraints where appropriate.

### 3. F4 — Cloudinary-related change
F4 is no longer required as a separate implementation task because the project has decided not to migrate or retain existing Cloudinary photos.

- Do not implement Cloudinary migration functionality.
- Inspect and remove obsolete Cloudinary integration code and dependencies where safe.
- Check for remaining Cloudinary references in application code, configuration, environment variables and database usage.
- Do not delete external Cloudinary resources without separate owner approval.

### 4. Security and QA requirements
- Security Engineer reviews all ownership-sensitive SQL changes.
- QA Engineer verifies the six F5 tests and additional ownership tests for `addImage` and `insertCollection`.
- Include tests proving that one user's operations cannot read, modify or delete another user's data.
- Verify that existing legitimate owner operations continue working.
- Report the exact SQL changes, affected files and test results.

### 5. Approval boundary
Implement the approved ownership changes without unrelated database or API redesign.

Do not weaken existing authorization checks or introduce client-controlled ownership.

**Decision status: Approved — Option A.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Albums and collections](../concepts/albums-and-collections.md); [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
