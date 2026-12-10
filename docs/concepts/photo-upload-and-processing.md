# Photo upload and processing

How an uploaded image is limited, validated, sanitized and turned into stored variants. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- The upload route accepts the multipart field `images` only, with the approved limits and validation, and processes files through `sharp` 0.35.5 (thumbnail 320 x 320, preview 960 px, sanitized original, metadata removal). Details, limits and code locations: [image processing](../api/image-processing.md).
- Evidence is developer tests only; the independent QA and Security reviews of Wave 3a stopped early and Wave 3a is not accepted ([Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decisions 3, 7 and 15; ledger row UP-01).
- The pipeline is not wired to the storage abstraction or the database.

## Intended

Approved direction that is not yet implemented.

- Processed variants are stored in private storage through the storage abstraction and registered in PostgreSQL as object keys and metadata, with failure cleanup ([ADR-003](../adr/ADR-003-image-processing-with-sharp.md), [ADR-007](../adr/ADR-007-multer-limits-and-content-validation.md), [ADR-015](../adr/ADR-015-upload-flow.md)).
- The Criar coleção frontend flow follows once the upload contract is verified ([ADR-015](../adr/ADR-015-upload-flow.md)).

## Planned or unresolved

- Open findings: [BUG-004](../bugs/BUG-004.md), [BUG-005](../bugs/BUG-005.md), [BUG-010](../bugs/BUG-010.md); other Security findings are listed in the [bug register](../bugs/README.md).
- `headerPairs: 20` is not enforceable (finding F1); the owner decision is pending (ledger row UP-01).

## Sources

- docs/api/image-processing.md
- docs/decisions.md (decisions 3, 7, 15)
