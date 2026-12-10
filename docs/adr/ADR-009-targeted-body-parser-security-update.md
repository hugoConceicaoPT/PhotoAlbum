# ADR-009: Targeted body-parser security update

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 9: Targeted `body-parser` security update: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 368-385 (the decision section stays in that file, unchanged) |

## Context

`body-parser` 2.2.0 had three identified advisories.

## Decision

Option A: update `body-parser` from 2.2.0 to a patched version, targeting 2.4.0, with `npm update body-parser` inside the existing dependency range, changing `package.json` only if the range prevents it.

## Alternatives

`npm audit fix --force`, an unnecessary override and unrelated upgrades are excluded. The other options are not recorded in the original decision.

## Consequences

The lockfile diff must be limited to the intended dependency, the resolved version verified with `npm ls`, and tests, lint, type-check and `npm audit` run and reported.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified
- Evidence and what remains: 2.2.0 to 2.4.0; advisories gone from audit.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 368-385 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 368-385 sha256 0cc09ee0f96216548b029d5eecdaf943991167aa5c5a21de5904782fcf264f0c -->
**Decision 9 — Targeted `body-parser` security update: APPROVED — Option A.**

Update `body-parser` from 2.2.0 to a patched version, targeting 2.4.0, using the existing dependency range.

**Implementation requirements:**
1. Run `npm update body-parser` from the backend project directory.
2. Do not change `package.json` unless the existing range prevents the patched version from being selected.
3. Review the `package-lock.json` diff and confirm the update is limited to the intended dependency and necessary dependency metadata.
4. Verify the resolved version with `npm ls body-parser` and check that no vulnerable installed copy remains in the relevant dependency tree.
5. Review the advisories and confirm that the targeted update addresses all three identified advisories.
6. Run backend tests, lint, type-check/build where available, and `npm audit`. Report any remaining vulnerabilities separately.
7. Do not use `npm audit fix --force`, add an unnecessary override, or perform unrelated dependency upgrades.

**Security and QA:** Security Engineer reviews the advisory remediation and dependency-tree results. QA verifies existing request parsing, multipart upload behavior, and relevant API tests.

**Boundaries:** Application dependency update and local verification only. No infrastructure, deployment, CI/CD, or production operations.

**Report:** Previous and resolved versions, advisory IDs and severity, changed files, lockfile scope, test results, audit results, and any remaining risks.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: none yet
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `DEP-01` (dependency update)
