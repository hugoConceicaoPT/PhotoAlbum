# ADR-004: OCI values and permissions

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 4: OCI Values and Permissions — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 144-196 (the decision section stays in that file, unchanged) |

## Context

The OCI Object Storage bucket is not created yet, and the infrastructure owner has not provided the namespace, bucket, region, workload identity or IAM permissions.

## Decision

Option B now: a storage abstraction (upload, retrieve, delete, check existence) with a local in-memory adapter for development and tests, selectable by configuration, plus preparation of an OCI adapter that uses the official OCI SDK. Option A (real OCI configuration) is followed when the infrastructure owner provides the values and permissions.

## Alternatives

Option A (real OCI integration) is deferred until the infrastructure owner supplies the OCI configuration.

## Consequences

In-memory storage is temporary, loses data on restart and is not a production solution. OCI namespace, bucket, region, identity, IAM and credentials must not be assumed or invented. OCI integration must not be claimed as tested until a real development bucket exists. Real OCI testing stays a tracked dependency.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial, Blocked on owner for real OCI
- Evidence and what remains: Storage interface, in-memory adapter, OCI adapter (simulated tests only), OCI SDK 2.145.0 installed; verified by QA. Real OCI untested; owner must supply namespace, bucket, region, identity, IAM. Key layout and variable names need owner confirmation. Storage not wired to uploads.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 144-196 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 144-196 sha256 d8ead65925aea7f5031bfb0fd22fc36e2ea0c7ac693730ca32e01fa736952199 -->
**Decision: OCI Values and Permissions — APPROVED**

I do not have the OCI Object Storage bucket created yet, and the infrastructure owner has not provided the namespace, bucket, region, workload identity or IAM permissions.

I approve **Option B: use a local in-memory storage adapter for development and testing now**. Option A will be followed when the infrastructure owner provides the required OCI configuration and permissions.

### 1. Immediate implementation
The Backend Engineer should:
- Define a storage abstraction/interface for uploading, retrieving, deleting and checking the existence of photo objects.
- Implement an in-memory storage adapter for local development and automated tests.
- Integrate the image-processing pipeline (`sharp`) with this storage abstraction.
- Ensure thumbnails, previews and sanitized originals can be stored and retrieved through the same interface.
- Keep photo authorization and short-lived token validation in the backend, independent of the storage adapter.
- Make the storage adapter selectable through application configuration.
- Clearly document that in-memory storage is temporary and data is lost when the application process restarts.

### 2. OCI integration preparation
Prepare the OCI Object Storage adapter using the official OCI SDK and documented application interfaces, but do not assume or invent:
- OCI namespace
- Bucket name
- Region
- Workload identity configuration
- IAM policies or permissions
- Credentials or secret values

Do not create OCI resources or modify infrastructure.

The OCI adapter must use private Object Storage access and the agreed backend authorization model. Do not introduce public buckets, permanent public URLs or PAR-per-photo delivery.

### 3. When OCI configuration becomes available
Once the infrastructure owner provides the required values and permissions:
- Configure the development bucket.
- Configure the approved workload identity or other owner-provided authentication mechanism.
- Verify the minimum IAM permissions required for object creation, retrieval and deletion.
- Test upload, thumbnail generation, retrieval, deletion and failure handling against the real development bucket.
- Verify private access and the backend-authorized short-lived token flow.
- Confirm that application configuration contains no committed credentials or secrets.

### 4. Agent responsibilities
- **Backend Engineer:** implement the storage abstraction, in-memory adapter and OCI adapter preparation.
- **Security Engineer:** review storage permissions, identity handling, private-object access and authorization boundaries.
- **QA Engineer:** test the in-memory adapter, storage abstraction, upload/processing flows and failure scenarios. Clearly distinguish simulated storage tests from real OCI integration tests.
- **Frontend Engineer:** continue integration against the agreed backend API without depending on OCI-specific details.
- **Orchestrator:** record missing infrastructure inputs and keep real OCI integration testing as a tracked dependency.

### 5. Restrictions
- Do not create OCI buckets, policies, identities or other infrastructure.
- Do not invent placeholder credentials or configuration values that could be mistaken for real ones.
- Do not claim that OCI integration has been tested until a real development bucket is available.
- Do not use in-memory storage as a production solution.
- Do not block unrelated application development while waiting for OCI.

**Decision status: Approved — Option B now; Option A when OCI infrastructure is ready.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [security/2026-11-17-waves-2a-2b-security-review](../reports/security/2026-11-17-waves-2a-2b-security-review.md); [qa/2026-11-17-waves-2a-2b-qa-verification](../reports/qa/2026-11-17-waves-2a-2b-qa-verification.md)
- Concepts: [Storage and OCI integration](../concepts/storage-and-oci-integration.md)
- Bugs: [BUG-006](../bugs/BUG-006.md) Memory-storage production guard fails open; [BUG-007](../bugs/BUG-007.md) StorageError.cause prints provider text; [BUG-008](../bugs/BUG-008.md) Memory head() returns a mutable timestamp
- Ledger tasks (`docs/agent-work/current-tasks.md`): `ST-01` (storage hardening)
