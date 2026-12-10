# ADR-022: Signed-in header and mobile account menu

| Field | Value |
|---|---|
| Status | Accepted (subject to design review) |
| Original decision | Decision 22: Signed-in header and mobile account menu: APPROVED — Option A, subject to design review. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 734-758 (the decision section stays in that file, unchanged) |

## Context

Two engineering proposals, a signed-in desktop header and a mobile account menu, were presented to the owner.

## Decision

Option A: both proposals are approved in principle, subject to design review. They are recorded as engineering proposals, not existing Figma specifications, with proposal frames created in the PhotoMemory – Redesign file for owner inspection before implementation.

## Alternatives

A full profile-management feature is not part of this approval; Profile remains deferred. The other options are not recorded in the original decision.

## Consequences

Approved Figma frames are not overwritten. The mobile menu must support keyboard navigation, accessible names, focus handling and Escape-to-close. No additional account functionality or routes are invented.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Figma proposal frames not built; nothing implemented.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 734-758 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 734-758 sha256 1c846f60e254db3ca5063fc963b970006260f8775db8dbf794536fb34247706e -->
**Decision 22 — Signed-in header and mobile account menu: APPROVED — Option A, subject to design review.**

The owner approves both engineering proposals in principle:

1. Signed-in desktop header.
2. Mobile account menu.

**Design requirements:**
- Keep the signed-in experience visually distinct from the public Home page.
- Preserve PhotoMemory's approved visual language, typography, colors, spacing, and components.
- Keep navigation clear and consistent across desktop and mobile.
- Ensure the mobile account menu is usable on narrow screens and supports keyboard navigation.
- Include appropriate accessible names, focus handling, and Escape-to-close behavior.
- Do not implement a full profile-management feature; Profile remains deferred.
- Do not invent additional account functionality or routes.

**Figma/documentation:**
- Record these as engineering proposals, not existing Figma specifications.
- If the proposals are not already available for inspection, create desktop and mobile proposal frames in the existing PhotoMemory – Redesign Figma file.
- Do not overwrite approved Figma frames.
- Provide the owner with the relevant Figma links and document the final design references.

**Implementation:** Once the proposals are documented and available for owner inspection, Frontend Engineer may implement the approved header and mobile menu. QA must verify responsive behavior, navigation, accessibility, and interaction states.

**Scope:** This approval covers the signed-in header and mobile account menu only. Profile management remains deferred.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `FE-01` (frontend features)
