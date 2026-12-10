# ADR-006: Per-user rate limiting

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 6: Per-user Rate Limiting — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 243-281 (the decision section stays in that file, unchanged) |

## Context

Expensive endpoints, especially album-summary and photo-related queries, need protection. The design is proposed in `docs/api/oci-object-storage-plan.md`.

## Decision

Option A: the documented design with a temporary in-memory, per-replica limiter. Authenticated routes key on the verified server-side user ID, unauthenticated routes on the client IP, and exceeded limits return HTTP 429 with rate-limit headers. The exact limits, windows and endpoints are recorded in the approved values record.

## Alternatives

A shared store such as Redis may be considered when multi-replica deployment needs globally consistent limits, but only with separate approval. The other options are not recorded in the original decision.

## Consequences

Limits are enforced independently on each replica and are not globally consistent; this is not to be presented as global protection. IP extraction must not trust spoofable forwarding headers, and trusted proxies must be configured explicitly.

## Authoritative record

The authoritative record of the approved values is [Decision 6: approved rate-limit values](../reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md).

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial
- Evidence and what remains: Verified for existing routes; backstop stays 300 (owner-approved). Image-content limiter not built (route does not exist).

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 243-281 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 243-281 sha256 2700b5b79f577e889942382b53d01d490b99ed23d010f55858d274397403e68d -->
**Decision: Per-user Rate Limiting — APPROVED**

I approve **Option A: the rate-limiting design proposed in `docs/api/oci-object-storage-plan.md`**, including its temporary in-memory, per-replica implementation.

### 1. Rate-limiting strategy
- Authenticated routes must use the verified server-side user ID as the rate-limit key.
- Unauthenticated routes must use client IP-based limits.
- Never trust a user ID supplied by the client as the rate-limit identity.
- Apply the limits to expensive endpoints, especially album-summary and photo-related queries.
- Return HTTP 429 when a limit is exceeded, with appropriate rate-limit response headers and retry information where applicable.

### 2. Approved initial architecture
- Use an in-memory rate limiter per backend replica.
- Keep the implementation modular so a shared store can be introduced later if necessary.
- Document that limits are enforced independently on each replica and are not globally consistent.
- Do not claim that per-replica limits provide global protection across multiple replicas.

### 3. Security requirements
- Ensure IP extraction is safe and does not blindly trust spoofable forwarding headers.
- Configure trusted proxies explicitly according to the application's actual deployment environment.
- Avoid logging sensitive authentication information.
- Ensure rate-limit keys cannot be manipulated through client-controlled identity fields.
- Review how unauthenticated requests and invalid authentication attempts are handled.

### 4. Rate-limit values
Use the thresholds documented in `docs/api/oci-object-storage-plan.md`.

Before implementation, the Orchestrator must record the exact limits, time windows and affected endpoints in the decision report. Do not silently invent or change the documented numbers.

### 5. Agent responsibilities
- **Backend Engineer:** implement the middleware and apply limits to the agreed endpoints.
- **Security Engineer:** review identity-based keys, IP extraction, proxy trust and bypass risks.
- **QA Engineer:** test limits, reset windows, HTTP 429 responses, different users, shared IPs and spoofed forwarding headers.
- **Orchestrator:** record the exact approved thresholds and document the per-replica limitation.

### 6. Future improvement
A shared rate-limit store may be considered when multi-replica deployment requires consistent global limits. Do not introduce Redis or another infrastructure dependency now without separate approval.

**Decision status: Approved — Option A, with the documented per-replica limitation accepted for now.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [implementation/2026-11-16-decision-6-approved-rate-limit-values](../reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md)
- Concepts: [Rate limiting and upload security](../concepts/rate-limiting-and-upload-security.md)
- Bugs: [BUG-002](../bugs/BUG-002.md) RATE_LIMIT=0 blocked every request
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
