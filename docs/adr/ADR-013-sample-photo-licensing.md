# ADR-013: Sample photo licensing

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 13: Sample photo licensing: APPROVED — Option B (public-domain or CC0 images only). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 469-493 (the decision section stays in that file, unchanged) |

## Context

Bundled demo content needs clearly licensed photographs.

## Decision

Option B: use only photographs with clearly documented public-domain or CC0 status, verified individually, with an asset inventory in the repository (filename, source page and URL, license classification, evidence, date verified).

## Alternatives

The owner may instead supply photographs, provided the owner confirms the rights; owner-supplied images are not automatically cleared. Attribution-only, unclear, non-commercial or redistribution-restricting licenses are excluded.

## Consequences

Images with identifiable people need model-release evidence, and landscapes, nature, architecture and objects are preferred. No real user photographs are committed. Demo assets stay separate from user uploads.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Not started (Frontend, Phase 3).

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 469-493 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 469-493 sha256 0fa2cd891a13cb255efe6f9e667edd1c34a4828b4eba2d8fc6b3d27e9cfa4d38 -->
**Decision 13 — Sample photo licensing: APPROVED — Option B (public-domain or CC0 images only).**

Use only photographs with clearly documented public-domain or CC0 status for bundled demo content.

**Implementation requirements:**

1. Source demo photographs only from reputable repositories that explicitly identify the individual image as public domain or CC0.
2. Verify the license and provenance of every selected image individually. Do not assume an entire website or collection has one license.
3. Record an asset inventory in the repository, including:
   - Local filename and intended demo use.
   - Original source page and source URL.
   - License classification (public domain or CC0).
   - Evidence or reference confirming the license.
   - Date verified.
4. Do not use images with unclear licensing, attribution-only licenses, non-commercial restrictions, or restrictions incompatible with bundling and redistribution.
5. Avoid identifiable people in demo photographs unless appropriate model-release evidence is available. Public-domain or CC0 copyright status does not itself establish a person's consent or resolve privacy, publicity, or other personality rights.
6. Prefer landscapes, nature, architecture, objects, travel scenes, and other images without identifiable people.
7. Do not download, bundle, or commit real user photographs or private photographs.
8. Keep demo assets separate from user-uploaded photos and ensure they cannot be mistaken for private user content.

**Alternative:** The owner may supply photographs for demo use, provided the owner confirms the necessary rights and permissions. Do not assume that owner-supplied images are automatically cleared.

**Coordination:** Frontend Engineer selects and integrates the demo assets; Security Engineer reviews provenance and privacy concerns; QA checks that the sample assets load correctly and are not confused with user uploads.

**Report:** Provide the asset inventory, source and license evidence, any images excluded, and unresolved rights or model-release concerns before adding the assets to the repository.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
