# ADR-016: Empty-tile style

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 16: Empty-tile style: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 552-565 (the decision section stays in that file, unchanged) |

## Context

An album with fewer than four photos leaves unused positions in the 2 x 2 album grid.

## Decision

Option A: fill unused positions with a neutral lavender background and display actual photos in the positions available.

## Alternatives

Fabricated photos, unrelated sample images, misleading placeholders, icons and text in empty tiles are excluded.

## Consequences

The lavender color is an approved engineering proposal, not a Figma-specified value, and its token or value must be documented. The approved 2 x 2 layout and responsive behavior are preserved.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Not started.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 552-565 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 552-565 sha256 110859622782cda0b800ab3575ff01f6780b7e7f480eb625ca46c8a79e074cb2 -->
**Decision 16 — Empty-tile style: APPROVED — Option A.**

Use neutral lavender tiles for unused positions in the existing 2×2 album photo grid.

Requirements:
1. Display actual album photos in their available positions.
2. Fill remaining positions with a neutral lavender background when an album contains fewer than four photos.
3. Do not use fabricated photos, unrelated sample images, or misleading placeholders.
4. Preserve the approved Figma 2×2 layout, dimensions, spacing, borders, and responsive behavior.
5. Albums with four or more photos continue displaying the selected four cover photos according to the approved cover-selection rules.
6. Treat the lavender empty-tile color as an approved engineering proposal, not a Figma-specified color. Document its chosen token/value.
7. Do not add icons, text, or other decorative elements to empty tiles without approval.

This approval concerns only the appearance of unused photo positions; it does not authorize changes to the album-card composition.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `FE-01` (frontend features)
