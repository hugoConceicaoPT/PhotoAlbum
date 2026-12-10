# Frontend architecture and design

How the React and TypeScript frontend follows the approved Figma design. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- React and TypeScript with Bootstrap, using centralized theme tokens (`frontend/src/css/tokens.css`). The Home and Álbuns pages are implemented from the approved frames, with amber and font values verified from Figma ([Figma reference](../design/figma-reference.md)).
- Browser and accessibility tests with Playwright and axe: 16 end-to-end tests passed with zero axe violations, using Chromium, a stubbed Stack and a mocked API ([Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decision 18; [ADR-018](../adr/ADR-018-playwright-and-axe-in-package-json.md)).
- The design source of truth is the Figma file PhotoMemory – Redesign, read through Figwright only ([ADR-029](../adr/ADR-029-figwright-is-the-exclusive-figma-integration.md)). The frame inventory is in the [Figma reference](../design/figma-reference.md).

## Intended

Approved direction that is not yet implemented.

- Empty album tiles use neutral lavender ([ADR-016](../adr/ADR-016-empty-tile-style.md)); frontend-generated alt text ([ADR-017](../adr/ADR-017-optional-alt-field-on-images.md)); signed-in header and mobile account menu after design review ([ADR-022](../adr/ADR-022-signed-in-header-and-mobile-account-menu.md)).
- The Criar coleção flow ([ADR-015](../adr/ADR-015-upload-flow.md)) and password recovery after owner review ([ADR-020](../adr/ADR-020-password-recovery-proposal.md)).

## Planned or unresolved

- No frontend work in these items is implemented (ledger row FE-01); Figma-dependent work stops if Figwright is unavailable.
- Sample photo licensing (decision 13) has not started.
- The owner decisions of 2026-11-15 in the Figma reference are transcribed as [ADR-035](../adr/ADR-035-figma-design-direction-decisions-2026-11-15.md), Proposed.

## Sources

- docs/design/figma-reference.md
- docs/design/photography-plan.md
