# ADR-011: Aggregate albums endpoint defaults

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 11: Aggregate albums endpoint defaults: APPROVED — Option B (accept defaults with the following changes). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 416-438 (the decision section stays in that file, unchanged) |

## Context

A proposal for the aggregate albums endpoint listed default choices that the owner reviewed one by one.

## Decision

Option B: accept the defaults with changes. Covers are the newest N photos with a deterministic tie-breaker. `lastActivityAt` is included and counts photo upload or album update, not ordinary reads. Photo access follows the approved short-lived token strategy instead of a one-hour access URL. Pagination defaults to 50 items with a maximum of 100. The endpoint returns 320 x 320 thumbnails and 960 px previews rather than originals only, and falls under the approved per-user limit of 120 requests per 15 minutes.

## Alternatives

A one-hour access URL, an additional dedicated limiter and original-size images only are not adopted. Option A is not recorded in the original decision.

## Consequences

The response contract must be documented before frontend integration. The endpoint returns only authorized albums and photos, avoids N+1 queries, keeps tokens out of logs and prevents unintended caching. The approved Figma 2 x 2 album-card composition is unchanged.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Not changed. Depends on token design, pipeline and storage wiring.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 416-438 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 416-438 sha256 528f5f5764775fc077248b6c45dbc611ab84072c8c8edfb31c51a7a6b7ebf186 -->
**Decision 11 — Aggregate albums endpoint defaults: APPROVED — Option B (accept defaults with the following changes).**

Implement the aggregate albums endpoint using these decisions:

1. **Cover selection:** Accept newest-N cover photos. Define deterministic ordering, including a tie-breaker, so pagination and cover selection are stable.
2. **`lastActivityAt`:** Include this field. Define it consistently as the latest relevant album activity, such as photo upload or album update. Do not count ordinary reads unless explicitly approved.
3. **Photo access:** Do not adopt a one-hour access URL by default. Follow the previously approved backend-authorized, photo-scoped, short-lived token strategy. Backend and Security Engineers must agree on token expiry, validation, revocation behavior, and cache policy before implementation. Do not expose permanent public object URLs.
4. **Pagination:** Accept 50 items by default and 100 as the maximum. Validate pagination inputs and use deterministic ordering.
5. **Image variants:** Do not return original-size images only. Decision 3 approved `sharp` processing. Use 320×320 thumbnails for album mosaics and 960px previews where appropriate. Original images should only be requested when the feature requires them and access is authorized.
6. **Rate limiting:** Do not introduce an additional dedicated limiter if the existing approved per-user album summaries limiter applies to this endpoint. Confirm the actual route mapping and ensure the endpoint is covered by the approved limit of 120 requests per user per 15 minutes. Do not leave it unprotected accidentally.

**Implementation requirements:**
- Follow the existing API conventions and document the final response contract before frontend integration.
- Return only albums and photos authorized for the authenticated user.
- Avoid database N+1 queries when retrieving album metadata and cover photos.
- Keep image URLs/tokens out of logs and prevent unintended browser or intermediary caching.
- Add tests for ownership isolation, cover ordering, pagination boundaries, `lastActivityAt`, token expiry/authorization, image variants, and rate-limit coverage.

**Coordination:** Backend Engineer proposes and documents the contract; Security Engineer reviews authorization, token handling, and caching; Frontend Engineer integrates against the agreed contract; QA verifies the end-to-end behavior.

Do not change the approved Figma 2×2 album-card composition. This decision concerns the data and image variants supplied to the existing design.

**Report:** Document the endpoint and response schema, cover-selection rules, timestamp definition, token lifetime decision, image variants, pagination, rate-limit coverage, query efficiency, tests, and outstanding issues.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Albums and collections](../concepts/albums-and-collections.md); [Private photo delivery](../concepts/private-photo-delivery.md); [API conventions](../concepts/api-conventions.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
