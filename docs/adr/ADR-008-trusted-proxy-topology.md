# ADR-008: Trusted proxy topology

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 8: Trusted proxy topology: APPROVED — Option B now, then Option C once confirmed. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 350-366 (the decision section stays in that file, unchanged) |

## Context

Rate limiting may use the wrong client IP when the application runs behind a load balancer or reverse proxy. The real proxy chain is not confirmed.

## Decision

Option B now, then Option C once the topology is confirmed. Locally, Express `trust proxy` stays at `0` and the application warns clearly at startup. Once the infrastructure owner answers the plan's seven topology questions, the verified setting is configured and the application refuses to start in production when the required trusted-proxy configuration is missing or invalid.

## Alternatives

Guessing the number of proxy hops, trusting arbitrary `X-Forwarded-For` values and enabling broad trust such as `true` are excluded. Option A is not recorded in the original decision.

## Consequences

Production rate limiting must not be claimed as correctly configured until the real topology is confirmed. The Orchestrator requests the seven answers from the infrastructure owner. No infrastructure is inspected, modified or created.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial, Blocked on owner
- Evidence and what remains: Step B implemented and verified. Step C (refuse to start) needs the seven topology answers. Production rate limiting not confirmed.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 350-366 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 350-366 sha256 0d325c67c3907372429d90765ab10077e1bc1742ce1b707f53efa727c5408127 -->
**Decision 8 — Trusted proxy topology: APPROVED — Option B now, then Option C once confirmed.**

Implement the following:

1. **Local development:** Keep Express `trust proxy` set to `0` (no trusted proxy hops).
2. **Startup warning:** Warn clearly when the application starts with `trust proxy = 0`, explaining that rate limiting may use the wrong client IP when the application is behind a load balancer or reverse proxy.
3. **No assumptions:** Do not guess the number of proxy hops, trust arbitrary `X-Forwarded-For` values, or enable broad proxy trust such as `true` without verified topology.
4. **Production hardening:** Once the infrastructure owner answers the plan's seven topology questions and confirms the actual proxy chain, configure the verified trust setting. Then implement Option C: refuse to start in production if the required trusted-proxy configuration is missing or invalid.
5. **Rate-limit verification:** Test direct requests, requests through the confirmed proxy chain, spoofed forwarding headers, and whether separate client IPs receive separate rate-limit buckets.

**Boundaries:**
- Backend and Security Engineers may implement and test application-level proxy configuration and validation.
- The Orchestrator must request the seven topology answers from the infrastructure owner.
- Do not inspect, modify, or create infrastructure, load balancers, Kubernetes configuration, or production networking.
- Do not claim production rate limiting is correctly configured until the real topology has been confirmed.

**Report:** Document the effective local setting, startup warning, production validation status, test results, and the seven unanswered topology questions.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Rate limiting and upload security](../concepts/rate-limiting-and-upload-security.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
