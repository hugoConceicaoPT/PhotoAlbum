# ADR-024: Remove unused @stackframe/stack

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 24: Remove unused `@stackframe/stack` frontend dependency: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 799-825 (the decision section stays in that file, unchanged) |

## Context

`@stackframe/stack` appeared unused in the frontend, and removal was reported to reduce vulnerabilities from 43 to 40.

## Decision

Option A: remove `@stackframe/stack` from the frontend if inspection confirms it is unused, and update the lockfile.

## Alternatives

Replacing the existing authentication SDK, other dependency removals and unrelated upgrades are excluded.

## Consequences

Login, registration, token retrieval, session handling and email verification must be shown to still work, and the vulnerability reduction must be confirmed by the audit rather than assumed.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified
- Evidence and what remains: Audit 43 to 40 reproduced.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 799-825 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 799-825 sha256 9cc89a70eecd7b83cfd59fcb1fb3ce1e0f1a90b36d41e789ebb04ce825c35fef -->
**Decision 24 — Remove unused `@stackframe/stack` frontend dependency: APPROVED — Option A.**

Remove `@stackframe/stack` from the frontend if repository inspection confirms that it is unused.

**Implementation requirements:**

1. Search the entire frontend repository for imports, references, scripts, configuration, and runtime usage of `@stackframe/stack`.
2. Inspect the actual Stack Auth integration and confirm which package provides the authentication functionality currently in use.
3. Confirm that removing `@stackframe/stack` does not break login, registration, token retrieval, session handling, email verification, or password recovery.
4. Remove the dependency using the package manager and update the corresponding lockfile.
5. Inspect the dependency tree before and after removal.
6. Run frontend type-checking, lint, unit tests, browser tests, and production build.
7. Run `npm audit` and compare results before and after removal.
8. Confirm whether the reported reduction from 43 to 40 vulnerabilities is reproduced. Do not claim that all three findings are resolved unless the audit confirms it.
9. Do not remove other dependencies or perform unrelated upgrades.

**Security requirements:**
- Preserve the working Stack Auth integration.
- Do not replace the existing authentication SDK without approval.
- Review whether `next` and `sharp` are still required elsewhere in the dependency tree.
- Do not use `npm audit fix --force`.

**Coordination:** Frontend Engineer implements the removal; Security Engineer reviews the dependency-tree and audit changes; QA verifies authentication and frontend functionality.

**Boundaries:** Frontend dependency cleanup and local verification only. No Stack Auth dashboard changes, infrastructure changes, deployment, or CI/CD work.

**Report:** Confirm package references, removed package version, lockfile changes, dependency-tree differences, audit results, and all verification outcomes.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
