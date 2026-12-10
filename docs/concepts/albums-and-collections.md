# Albums and collections domain model

The data model users work with: albums contain collections, collections contain images, all owned by one user. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- Endpoints for albums, collections and images, with ownership rules, are listed in the [auth contract](../api/auth-contract.md) section 3. Albums and collections are returned only for the authenticated user, and `404` is returned for resources that are not the caller's.
- `GET /albums/summaries` is documented in the [summaries contract](../api/albums-summaries-contract.md) (status in that file: implemented 2026-11-15 and tested with mocked models and URL signer, not verified against a real database). Its definitions are marked as assumptions the owner has not confirmed.
- Images are still stored through the Cloudinary-based route; only sanitized copies are uploaded now ([Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decisions 2 and 3).

## Intended

Approved direction that is not yet implemented.

- The aggregate albums endpoint follows the approved defaults: newest-N covers with a tie-breaker, `lastActivityAt`, pagination 50 default and 100 maximum, 320 x 320 and 960 px variants ([ADR-011](../adr/ADR-011-aggregate-albums-endpoint-defaults.md); [proposal](../api/albums-aggregate-proposal.md)).
- Legacy fields `image_url`, `public_id` and `signed_url` are deprecated, then removed only with owner approval ([ADR-012](../adr/ADR-012-retiring-legacy-image-fields.md)).

## Planned or unresolved

- Reconcile: the summaries contract says the endpoint is implemented, while the 2026-11-18 status table lists decision 11 as pending ("Not changed"). The two documents describe different scopes and were not reconciled in this migration.

## Sources

- docs/api/auth-contract.md
- docs/api/albums-summaries-contract.md
- docs/api/albums-aggregate-proposal.md
