# ADR-023: Stack Auth owner checks

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 23: Stack Auth owner checks: APPROVED — Option A. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 760-797 (the decision section stays in that file, unchanged) |

## Context

The real Stack Auth development configuration needs to be verified by the owner.

## Decision

Option A: the owner verifies Google sign-in, the trusted domains and redirect configuration for the development frontend and backend origins, and performs one real development-token smoke test (valid token accepted, invalid or expired token rejected).

## Alternatives

The other options are not recorded in the original decision.

## Consequences

The owner never shares tokens, credentials or secrets with agents, and agents report only outcomes. Checks stay unverified until the owner reports actual results. Agents do not change Stack Auth dashboard or OAuth configuration.

## Authoritative record

The non-secret development configuration the owner supplied on 2026-11-18 is recorded in [Hexclave / Stack Auth development configuration](../reports/implementation/2026-11-18-hexclave-stack-auth-development-configuration.md). It is context for this decision; the decision's checks remain unverified until the owner reports their results.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Owner action
- Evidence and what remains: Unverified; owner has not reported results.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 760-797 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 760-797 sha256 af6a6535ce471db316feaeebc0369bca0245d389e5a08065fda040033a21d707 -->
**Decision 23 — Stack Auth owner checks: APPROVED — Option A.**

The owner will verify the real Stack Auth development configuration and perform one authenticated smoke test.

**Owner actions:**

1. **Google authentication**
   - Confirm Google sign-in is enabled in the correct Stack Auth development project.
   - Verify the OAuth provider configuration and authorized callback URLs.
   - Report whether Google sign-in works.

2. **Trusted domains**
   - Confirm the development frontend and backend origins/domains required by the current architecture.
   - Verify the relevant Stack Auth trusted-domain and redirect configuration.
   - Do not add speculative production domains.

3. **Real development-token smoke test**
   - Obtain a real development authentication token through the normal Stack Auth sign-in flow.
   - Make one authenticated request to the local development backend.
   - Verify that the backend validates the token and resolves the correct authenticated user.
   - Verify that an invalid or expired token is rejected.

**Security requirements:**
- The owner must never share the real token, credentials, client secrets, or private keys with agents.
- Do not commit tokens or credentials.
- Do not print tokens in logs, terminal output, screenshots, or reports.
- Report only the test outcome and non-sensitive configuration findings.
- Do not use production credentials or production user accounts.

**Agent responsibilities:**
- Backend Engineer documents the expected authentication request and response.
- Security Engineer reviews token validation, identity resolution, and failure behavior.
- QA Engineer documents the smoke-test procedure and expected results.
- Orchestrator records the owner-reported results.

**Boundaries:** Agents may implement and test application-side authentication logic locally. They must not modify Stack Auth dashboard settings or external OAuth configuration without explicit owner authorization.

**Report:** Record Google sign-in status, trusted-domain verification, smoke-test outcome, environment tested, and any remaining blockers. Mark checks as unverified until the owner confirms their actual results.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [implementation/2026-11-18-hexclave-stack-auth-development-configuration](../reports/implementation/2026-11-18-hexclave-stack-auth-development-configuration.md)
- Concepts: [Authentication and authorization](../concepts/authentication-and-authorization.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
