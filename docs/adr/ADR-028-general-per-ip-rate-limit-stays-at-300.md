# ADR-028: General per-IP rate limit stays at 300 per 15 minutes

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | Owner response Q1, 2026-11-17, quoted below. |
| Source | [Owner responses and authorizations (2026-11-17), item 1](../reports/implementation/2026-11-17-owner-responses-and-authorizations.md) |

## Context

The general per-IP backstop limit was reviewed in Phase 0, and raising it to 1,500 was raised as a question (Q1).

## Decision

The general per-IP backstop stays at 300 requests per 15 minutes and is not raised to 1,500. The approved per-user limits are kept, and the photo-content endpoint (a Phase 2 route) stays excluded from the general IP limiter.

## Alternatives

Raising the backstop to 1,500 requests per 15 minutes was the alternative and the owner declined it.

## Consequences

From one IP the per-user read limit of 600 cannot be reached, and users behind one NAT share the 300 bucket; the owner accepted this for now. Client-IP handling and proxy configuration must be verified, and legitimate users behind shared IPs tested by QA.

## Owner record (unchanged)

<!-- BEGIN VERBATIM owner-responses item 1 sha256 9461c243379afeaa6e2d16f05cde86cc454d52cfc337297b864a00cb34889efa -->
1. **Q1, general per-IP backstop: APPROVED to stay at 300 requests per 15 minutes. Do not raise to 1,500.** Keep the approved per-user limits. The photo-content endpoint (Phase 2 route) must stay excluded from the general IP limiter. Verify client-IP handling and proxy configuration, and test legitimate users behind shared IPs (QA). Known consequence (QA finding Q1): from one IP the per-user read limit of 600 cannot be reached, and users behind one NAT share the 300 bucket; this is accepted for now.
<!-- END VERBATIM -->

## Related

- Related decisions: [ADR-006](ADR-006-per-user-rate-limiting.md) (the approved values are recorded in the [Decision 6 values report](../reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md)); [ADR-008](ADR-008-trusted-proxy-topology.md)
- Concept: [Rate limiting and upload security](../concepts/rate-limiting-and-upload-security.md)
- Reference docs: [rate-limits](../api/rate-limits.md)
