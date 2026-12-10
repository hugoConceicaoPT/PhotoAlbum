# ADR-012: Retiring legacy image fields

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 12: Retiring legacy image fields: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 440-467 (the decision section stays in that file, unchanged) |

## Context

`image_url`, `public_id` and `signed_url` are legacy image fields that the new aggregate albums and private photo-delivery contract replaces.

## Decision

Option A: deprecate the three fields now and do not remove them in this change. Document the replacement contract for each, keep them only where backward compatibility requires, and mark them deprecated in API documentation and code comments.

## Alternatives

Immediate removal is not chosen. The other options are not recorded in the original decision.

## Consequences

Removal needs completed and tested frontend integration, identified and migrated consumers, reviewed database references, QA confirmation and explicit owner approval. A legacy field must not act as an authorization mechanism, and external Cloudinary resources are not deleted.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Deprecation planned in the token design; no code or docs marking yet. No removal without owner approval.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 440-467 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 440-467 sha256 ff6fc1c05360d54096992d3718a1357a6a01b3aeec797f12563efdff79d114d6 -->
**Decision 12 — Retiring legacy image fields: APPROVED — Option A.**

Deprecate `image_url`, `public_id`, and `signed_url` now. Do not remove them in this change.

**Implementation requirements:**

1. Identify every backend and frontend reference to these three fields, including API responses, database queries, upload handling, tests, and documentation.
2. Document the replacement contract for each field as part of the aggregate albums and private photo-delivery API.
3. Keep legacy fields temporarily where required for backward compatibility. Mark them as deprecated in API documentation and code comments.
4. Ensure the new frontend integration uses the approved private photo-access strategy and the appropriate generated image variants. Do not make the frontend depend on permanent public URLs.
5. Avoid adding new dependencies on legacy fields in newly implemented code.
6. Verify that the new aggregate endpoint and photo-delivery flow work without relying on the old N+1 loader.
7. Remove legacy fields only after:
   - Frontend integration has been completed and tested.
   - Existing consumers have been identified and migrated.
   - Relevant database references and stored data have been reviewed.
   - QA confirms that album covers, previews, uploads, and authorized photo access still work.
   - The owner approves the removal.

**Security requirements:**
- Do not expose `public_id` or permanent/public image URLs unnecessarily.
- Do not return expired or unauthorized signed URLs.
- Do not treat a legacy field as an authorization mechanism.
- Do not delete external Cloudinary resources; the owner previously decided that existing Cloudinary photos are not needed, but external cleanup was not authorized.

**Coordination:** Backend Engineer documents and implements compatibility; Frontend Engineer migrates to the new contract; Security Engineer reviews exposure and authorization; QA verifies both the transition and removal readiness.

**Report:** List each legacy field, its remaining consumers, its replacement, compatibility behavior, test results, and whether removal is safe. Do not remove any field until the owner explicitly approves the later cleanup.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [API conventions](../concepts/api-conventions.md); [Private photo delivery](../concepts/private-photo-delivery.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
