# Private photo delivery

How an authorized user views a photo stored in a private bucket. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- Nothing is implemented. The only artifact is a design document, Revision 3, reviewed by Security (Revision 2 conditionally approved; Revision 3 awaits Security confirmation) ([design](../api/photo-delivery-token-design.md); [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decision 1).

## Intended

Approved direction that is not yet implemented.

- Backend-authorized streaming with short-lived, photo-scoped, read-only, backend-signed tokens from a private bucket, with a defined revocation behavior and thumbnails first ([ADR-001](../adr/ADR-001-temporary-photo-url-strategy.md), [ADR-011](../adr/ADR-011-aggregate-albums-endpoint-defaults.md)).
- No CDN, public bucket, PAR per image or hybrid delivery without a separate review.

## Planned or unresolved

- The owner's answers to the design's open questions OQ-1 to OQ-21, the storage guard fix [BUG-006](../bugs/BUG-006.md) and the `StorageError` fix [BUG-007](../bugs/BUG-007.md) are prerequisites (ledger row PD-01).

## Sources

- docs/api/photo-delivery-token-design.md
- docs/reports/security/2026-11-17-wave-3b-token-design-review.md
