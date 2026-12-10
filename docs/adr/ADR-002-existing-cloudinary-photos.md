# ADR-002: Existing Cloudinary photos

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 2: Existing Cloudinary Photos — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 62-80 (the decision section stays in that file, unchanged) |

## Context

The existing Cloudinary photos are development data and are not required for PhotoMemory.

## Decision

Option B: discard the existing Cloudinary photos. Do not build a Cloudinary-to-OCI migration. Remove Cloudinary dependencies and integration code if no longer required, after checking imports, configuration, environment variables, database references and other usages. Upload, storage and retrieval move to OCI Object Storage under the approved photo-storage strategy.

## Alternatives

Migrating the photos to OCI is stated as not required and must not be implemented. The other options are not recorded in the original decision.

## Consequences

Existing development records that reference Cloudinary must be handled safely, with no broken image references. External Cloudinary resources must not be deleted, and no irreversible external cleanup is done, without explicit owner approval. Local sample or newly uploaded test photographs are used for development and QA.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending
- Evidence and what remains: Cloudinary still in `package.json` and the upload route (only sanitized copies are uploaded now). Removal planned for Wave 5 after the new pipeline is verified. No external Cloudinary deletion.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 62-80 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 62-80 sha256 187d6eeb9b48de73c0dd454272eef7d4755eaaa172333833e13224727bf86bfc -->
**Decision: Existing Cloudinary Photos — APPROVED**

I approve **Option B: discard the existing Cloudinary photos**.

The existing Cloudinary photos are development data and are not required for PhotoMemory. We do not need to migrate them to OCI Object Storage.

### Implementation requirements
1. Do not build a Cloudinary-to-OCI migration script.
2. Do not migrate existing Cloudinary images, URLs or assets into OCI.
3. Remove Cloudinary dependencies and integration code if they are no longer required. First check imports, configuration, environment variables, database references and other usages to avoid breaking unrelated functionality.
4. Update the photo upload, storage and retrieval implementation to use OCI Object Storage according to the approved photo-storage strategy.
5. Ensure existing development records referencing Cloudinary are handled safely. Do not leave broken image references in the application. Clean up or replace development data only where necessary and authorized.
6. Do not delete Cloudinary resources or perform irreversible external cleanup without explicit owner approval.
7. Use local sample photographs or newly uploaded test photographs for development and QA. Do not treat these as real user data.

### Approval boundary
Cloudinary photo migration is not required and must not be implemented. The target storage solution remains private OCI Object Storage, using the previously approved backend-authorized streaming and short-lived token strategy.

**Decision status: Approved — Option B.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Storage and OCI integration](../concepts/storage-and-oci-integration.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `CL-01` (remove Cloudinary)
