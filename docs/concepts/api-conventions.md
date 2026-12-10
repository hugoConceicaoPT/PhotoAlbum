# API conventions

Conventions the backend and frontend share for requests, errors and compatibility. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- Authentication, the error shape, CORS, configuration the frontend must fix and rate-limit classes are defined in the [auth contract](../api/auth-contract.md) sections 1, 2, 4, 5 and 6. Ids are UUID strings; resources that are not the caller's return 404.
- Legacy image fields are deprecated, not removed ([ADR-012](../adr/ADR-012-retiring-legacy-image-fields.md)).

## Intended

Approved direction that is not yet implemented.

- New API contracts are documented in `docs/api/` before frontend integration, and significant API changes are documented (`CLAUDE.md` section 4).

## Planned or unresolved

- `docs/api/images-contract.md` is referenced as a future document in the OCI plan and does not exist.
- The summaries contract marks its own definitions as assumptions to confirm.

## Sources

- docs/api/auth-contract.md
- docs/api/albums-summaries-contract.md
- CLAUDE.md section 4
