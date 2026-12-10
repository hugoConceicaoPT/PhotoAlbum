# Rate limiting and upload security

How request volume, client IP identity and upload abuse are limited. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- In-memory, per-replica limiters keyed on the verified user id (authenticated) or the client IP (unauthenticated) return 429 when exceeded. Values, variables and routes: [rate limits](../api/rate-limits.md). The approved values are recorded in the [Decision 6 values report](../reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md), and the general per-IP backstop stays at 300 per 15 minutes ([ADR-006](../adr/ADR-006-per-user-rate-limiting.md), [ADR-028](../adr/ADR-028-general-per-ip-rate-limit-stays-at-300.md)).
- Express `trust proxy` defaults to 0 with a startup warning (decision 8, step B; implemented and verified locally; [ADR-008](../adr/ADR-008-trusted-proxy-topology.md)).
- Upload limits and content validation are in [image processing](../api/image-processing.md) ([ADR-007](../adr/ADR-007-multer-limits-and-content-validation.md)).

## Intended

Approved direction that is not yet implemented.

- Step C of decision 8: refuse to start in production when the verified trusted-proxy setting is missing or invalid, after the owner answers the seven topology questions ([ADR-008](../adr/ADR-008-trusted-proxy-topology.md)).
- A shared rate-limit store only with separate approval ([ADR-006](../adr/ADR-006-per-user-rate-limiting.md)).

## Planned or unresolved

- Limits are per replica and not globally consistent; production rate limiting is not confirmed until the topology is confirmed.
- The image-content limiter is not built because the route does not exist ([Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decision 6).

## Sources

- docs/api/rate-limits.md
- docs/api/image-processing.md
