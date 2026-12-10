# ADR-017: Optional alt field on images

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 17: Optional `alt` field on images: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 567-581 (the decision section stays in that file, unchanged) |

## Context

User-uploaded photos need accessible alternative text.

## Decision

Option A: keep frontend-generated alternative text built from the photo position and album name, for example `Foto 2 do álbum Férias`, and do not add an `alt` field to the API or database.

## Alternatives

Storing user-provided or AI-assisted alt text is not implemented now, but the implementation must stay compatible with adding it.

## Consequences

Filenames, storage keys, URLs and identifiers are never used as alt text, decorative empty tiles use `alt=""`, and QA verifies alt text and screen-reader behavior. No API or schema change.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Not started.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 567-581 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 567-581 sha256 65a8ac70d797461c007ceaf69f59d956a944a7484844ecee6c1da2e8986a480d -->
**Decision 17 — Optional `alt` field on images: APPROVED — Option A.**

Keep frontend-generated alternative text for user-uploaded photos. Do not add an `alt` field to the API or database in this implementation.

Requirements:
1. Generate contextual alt text using the photo's position and album name, for example: `Foto 2 do álbum Férias`.
2. Ensure generated text updates correctly when the album name or photo ordering changes.
3. Do not use filenames, storage keys, URLs, or internal identifiers as alternative text.
4. For purely decorative empty tiles and decorative image elements, use empty alt text (`alt=""`) so screen readers do not announce meaningless content.
5. Ensure album cover images and photo thumbnails have appropriate accessible names and do not produce duplicate announcements.
6. Keep the implementation compatible with adding user-provided or descriptive AI-assisted alt text in the future, but do not implement that functionality now.

QA must verify alternative text, empty decorative tiles, and screen-reader behavior.

This decision does not authorize changes to the API contract or database schema.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `FE-01` (frontend features)
