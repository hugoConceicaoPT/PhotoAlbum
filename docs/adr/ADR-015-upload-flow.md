# ADR-015: Upload flow

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 15: Upload flow: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 514-550 (the decision section stays in that file, unchanged) |

## Context

The upload API and the Criar coleção frontend flow depend on each other.

## Decision

Option A: implement and verify the API-level upload now with real multipart requests against the local backend, then build the Criar coleção frontend flow as the next feature.

## Alternatives

The other options are not recorded in the original decision.

## Consequences

API-level and browser-level verification are reported separately. Backend and Security agree the upload contract before frontend integration. OCI integration is not claimed verified until real OCI configuration exists. Missing Figma details are documented as proposals for owner approval.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial
- Evidence and what remains: API hardening in Wave 3a (developer-tested); no Criar coleção frontend; real browser-to-backend upload not verified.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 514-550 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 514-550 sha256 dc4792ff51b7e02d6743f3ad89045861daa4ff1d7c0f8e54caa821dc19137564 -->
**Decision 15 — Upload flow: APPROVED — Option A.**

Proceed with API-level upload implementation and verification now. Build the **Criar coleção** frontend flow as the next feature.

**Phase 1 — Upload API verification**

1. Backend Engineer verifies the complete upload API using real multipart HTTP requests against the local development backend.
2. Verify authentication and server-side ownership checks.
3. Verify the approved Multer limits, accepted `images` field, file count, file size, MIME/signature validation, image dimensions, and malformed-file rejection.
4. Verify `sharp` processing:
   - 320×320 thumbnails.
   - 960px previews.
   - Sanitized/re-encoded originals.
   - EXIF/GPS metadata removal and correct orientation.
5. Verify temporary-file cleanup on success, failure, and rejected uploads.
6. Verify private storage behavior using the approved in-memory adapter for local development. Do not claim OCI integration is verified until real OCI configuration is supplied.
7. Verify database ownership, transaction behavior, and cleanup when an upload or database operation fails.
8. Security Engineer reviews authorization, validation, storage access, and resource-exhaustion risks.
9. QA Engineer records actual HTTP request/response results and tests successful and rejected uploads.

**Phase 2 — Criar coleção frontend**

After the API contract and upload behavior are verified:
1. Frontend Engineer implements the Criar coleção flow using the agreed backend contract.
2. Preserve the approved Figma design language and responsive behavior.
3. Support upload progress, validation errors, processing states, and success feedback.
4. Ensure the user can only upload to collections they own.
5. Integrate the new photo variants and private photo-access strategy.
6. QA verifies the complete browser-to-backend upload flow.

**Coordination and boundaries:**
- Backend and Security must agree on the upload contract before frontend integration.
- Do not invent UI details where the Figma design is missing; document proposals and request owner approval for material design decisions.
- Do not implement OCI provisioning, infrastructure, deployment, or production operations.
- Local development and testing only.

**Report:** Separate API-level verification from browser-level verification. List tested cases, actual results, security findings, API contract, outstanding OCI dependencies, and readiness to start Criar coleção.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Photo upload and processing](../concepts/photo-upload-and-processing.md); [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `UP-01` (upload pipeline acceptance); `FE-01` (frontend features)
