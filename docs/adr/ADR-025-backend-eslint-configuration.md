# ADR-025: Backend ESLint configuration

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 25: Backend ESLint configuration: APPROVED — Option A (repair). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 827-851 (the decision section stays in that file, unchanged) |

## Context

The existing backend ESLint configuration was failing or misconfigured.

## Decision

Option A (repair): repair the existing configuration with the smallest necessary changes and lint both application and relevant test files.

## Alternatives

Replacing the entire configuration, disabling rules and broadly weakening lint settings are excluded unless the configuration cannot reasonably be repaired.

## Consequences

Actual lint, type-check, test and build results are reported, and `npm audit` runs if packages change.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified
- Evidence and what remains: `eslint .` exit 0 (1 existing warning).

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 827-851 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 827-851 sha256 7e7907baa6fad3df5f49f2a25d81037dd9753d0b3c50886811b82afc7006532a -->
**Decision 25 — Backend ESLint configuration: APPROVED — Option A (repair).**

Repair the existing backend ESLint configuration with the smallest necessary changes.

**Implementation requirements:**

1. Inspect the backend ESLint configuration, `package.json`, lockfile, TypeScript configuration, and existing lint scripts.
2. Identify the exact cause of the current ESLint failure or misconfiguration.
3. Preserve the existing Node.js and TypeScript conventions and appropriate project rules.
4. Ensure backend application source files and relevant test files are linted.
5. Resolve missing, incompatible, or incorrectly configured ESLint plugins and parsers.
6. Do not disable existing rules or broadly weaken lint settings merely to achieve a passing result.
7. Avoid replacing the entire configuration unless the current configuration cannot reasonably be repaired.
8. Run the backend lint command and report actual results.
9. Run backend type-checking, tests, and build where available.
10. Review dependency changes and run `npm audit` if packages are added, removed, or upgraded.

**Coordination:**
- Backend Engineer owns the repair.
- QA Engineer verifies that linting works across the intended source and test files.
- Security Engineer reviews any security-related rule changes.

**Boundaries:** Backend application configuration only. No CI/CD, infrastructure, deployment, or production operations.

**Report:** Explain the original problem, changed configuration and dependencies, files covered by linting, rules preserved or changed, command results, and any remaining warnings.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: none yet
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
