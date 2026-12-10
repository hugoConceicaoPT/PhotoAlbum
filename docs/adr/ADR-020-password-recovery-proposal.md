# ADR-020: Password recovery proposal

| Field | Value |
|---|---|
| Status | Proposed (deferred) |
| Original decision | Decision 20: Password recovery proposal: DEFERRED pending Figma design and owner review. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 638-681 (the decision section stays in that file, unchanged) |

> **Deferred: no approval to implement is implied.**

## Context

The owner cannot locate `docs/design/figma-reference.md` and therefore cannot inspect the existing proposal.

## Decision

Deferred pending a Figma design and owner review. The owner requests a dedicated Figma page named Password Recovery — Proposal in the PhotoMemory – Redesign file, covering the recovery states at desktop and mobile, labelled PROPOSAL — NOT YET APPROVED. The password recovery UI is not implemented until the owner reviews and approves the proposal.

## Alternatives

A custom password-reset mechanism that bypasses Stack Auth is excluded; Stack Auth's supported flow is used where compatible.

## Consequences

Deferred: no approval to implement is implied. The decision status is "Pending owner review. No approval of the current undocumented proposal is implied." Account enumeration must be avoided and the Security Engineer reviews the flow before implementation.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending, Blocked
- Evidence and what remains: Figma page not created (Figma tooling unreliable). No UI.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 638-681 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 638-681 sha256 2bc66e08150d931444c9e59cc657002f9af1d3e3e65efe29f512eb4de6cc2150 -->
**Decision 20 — Password recovery proposal: DEFERRED pending Figma design and owner review.**

The owner cannot locate `docs/design/figma-reference.md` and therefore cannot inspect the existing proposal. The owner explicitly requests a dedicated Figma page containing the password recovery design before making a decision.

**1. Locate and document the proposal**
- Check whether `docs/design/figma-reference.md` exists in the repository.
- If it exists, provide the exact repository path and identify the password recovery proposal section.
- If it does not exist, investigate the repository structure and restore or create the appropriate reference document without overwriting unrelated documentation.
- Ensure the document links to the new Figma page and clearly identifies the proposal as awaiting owner approval.

**2. Create a dedicated Figma page**
- Use the existing Figma file: **PhotoMemory – Redesign**.
- Create a separate page named **Password Recovery — Proposal**.
- Design the password recovery experience consistently with the existing approved Login and Register designs.
- Include the relevant states:
  - Request password recovery (email entry).
  - Confirmation that the recovery instructions have been sent, without revealing whether an account exists.
  - Reset-password screen reached through a valid recovery link.
  - Invalid, expired, or already-used recovery link.
  - Successful password reset.
  - Appropriate loading, validation, and error states.
- Include desktop and mobile layouts.
- Preserve the approved typography, palette, amber color, spacing, components, and visual language wherever verified.
- Do not modify existing approved Login or Register frames.
- Clearly label the new page and frames as **PROPOSAL — NOT YET APPROVED**.

**3. Security and implementation considerations**
- Use Stack Auth's supported password-recovery flow where compatible with the existing integration.
- Do not design a custom password-reset mechanism that bypasses Stack Auth.
- Avoid account enumeration in confirmation and error messages.
- Never display or store actual recovery tokens in Figma.
- Security Engineer must review the proposed flow before implementation.

**4. Figma access safeguards**
- Use the existing approved Figma file and Figwright workflow.
- Do not repeatedly retry or bypass Figma MCP rate limits.
- If the Figma write operation is unavailable, report the blocker and do not claim the page was created.
- Record the Figma page and frame references in `docs/design/figma-reference.md`.

**5. Owner review**
- Send the owner the exact Figma page link and the repository documentation path.
- Do not implement the password recovery UI until the owner reviews and approves the proposal.

**Decision status:** Pending owner review. No approval of the current undocumented proposal is implied.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md); [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `FE-01` (frontend features)
