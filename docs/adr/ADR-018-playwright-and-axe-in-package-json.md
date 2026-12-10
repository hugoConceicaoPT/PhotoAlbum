# ADR-018: Playwright and axe in package.json

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 18: Playwright and axe in `package.json`: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 583-608 (the decision section stays in that file, unchanged) |

## Context

Browser and accessibility checks existed only as scratch-folder scripts.

## Decision

Option A: add Playwright (preferably `@playwright/test`) and `@axe-core/playwright` as frontend development dependencies, move the scratch checks into version-controlled tests, and cover Home, Login, Register and the signed-in Albums page at desktop and mobile sizes.

## Alternatives

The other options are not recorded in the original decision.

## Consequences

Browser binaries are not committed and the Chromium install step is documented. Results are reported only from actual runs. CI/CD and infrastructure are not modified.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified
- Evidence and what remains: 16 e2e tests passed; zero axe violations (Chromium; stubbed Stack and mocked API).

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 583-608 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 583-608 sha256 ed041a6848be1181569c207e2b0168141f38d8e9df0fcc771e58523fe3213883 -->
**Decision 18 — Playwright and axe in `package.json`: APPROVED — Option A.**

Add the browser-testing and accessibility-testing dependencies to the appropriate frontend project as development dependencies.

**Implementation requirements:**

1. Inspect the existing frontend `package.json`, lockfile, test setup and any existing browser-testing dependencies before adding packages.
2. Add compatible, maintained versions of:
   - Playwright, preferably `@playwright/test` if adopting its test runner.
   - `@axe-core/playwright` for automated accessibility checks.
3. Avoid duplicate or unnecessary Playwright packages. Review the dependency tree and peer dependencies before installation.
4. Move the existing scratch-folder browser and axe checks into version-controlled tests and reusable configuration.
5. Add documented scripts for running browser tests and accessibility checks locally.
6. Include coverage for the Home, Login, Register and signed-in Albums pages, at desktop and mobile viewport sizes.
7. Keep browser binaries separate from npm dependencies. Document the required Chromium installation step; do not commit browser binaries to the repository.
8. Run the tests locally and report actual results. Do not claim that a test passed merely because its configuration exists.
9. Run `npm audit` and review the dependency changes. Do not use `npm audit fix --force`.

**Coordination:**
- QA Engineer owns test configuration, browser tests and accessibility checks.
- Frontend Engineer supports testability and fixes verified frontend defects.
- Security Engineer reviews dependency risks where relevant.

**Boundaries:** Local development and testing only. Do not modify CI/CD pipelines, deployment configuration or infrastructure.

**Report:** Package names and versions, changed files, test commands, browser installation requirements, accessibility results, test results and remaining issues.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
