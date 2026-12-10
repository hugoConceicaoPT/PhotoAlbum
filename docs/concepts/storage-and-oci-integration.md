# Storage and OCI integration

The application-level boundary between photo processing and the object store. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- A storage interface, an in-memory adapter and an OCI Object Storage adapter exist, with OCI SDK 2.145.0 installed. The OCI adapter has only been exercised against a simulated client, and the storage is not connected to any endpoint ([storage abstraction](../api/storage-abstraction.md); [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md), decision 4).
- Cloudinary is still present in `package.json` and the upload route ([ADR-002](../adr/ADR-002-existing-cloudinary-photos.md)).

## Intended

Approved direction that is not yet implemented.

- Private OCI Object Storage as the target, selected by configuration, with the in-memory adapter for development and tests only ([ADR-004](../adr/ADR-004-oci-values-and-permissions.md)). The full plan is in [oci-object-storage-plan](../api/oci-object-storage-plan.md), which includes forward references to documents that do not exist yet.
- Cloudinary is removed after the new pipeline is verified, with no external Cloudinary deletion ([ADR-002](../adr/ADR-002-existing-cloudinary-photos.md)).

## Planned or unresolved

- The owner must supply the OCI namespace, bucket, region, identity and IAM, and confirm the key layout and variable names; real OCI behavior is untested (ledger row ST-01). Agents do not create or configure OCI resources.
- Findings: [BUG-006](../bugs/BUG-006.md), [BUG-007](../bugs/BUG-007.md), [BUG-008](../bugs/BUG-008.md).

## Sources

- docs/api/storage-abstraction.md
- docs/api/oci-object-storage-plan.md
