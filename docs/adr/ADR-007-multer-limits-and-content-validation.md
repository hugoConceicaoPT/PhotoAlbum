# ADR-007: Multer limits and content validation

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 7: Multer Limits and Content Validation — APPROVED (Option A) |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 283-348 (the decision section stays in that file, unchanged) |

## Context

The exact limits and validation rules are documented in `docs/api/oci-object-storage-plan.md`.

## Decision

Option A with the exact documented values: 10 MiB per file, 10 files, 11 parts, 0 text fields, field size 1 KiB, field name size 32 bytes, `headerPairs` 20, the field name `images`, and early rejection of aggregate `Content-Length` above `files x fileSize + 64 KiB`. Content is validated by magic bytes against the declared type, only JPG, JPEG, PNG, WebP and GIF are allowed, SVG is rejected, and images are limited to 8,000 pixels per side and 40 megapixels. Files are decoded and re-encoded with `sharp`, and processed sequentially from the existing disk-based temporary files.

## Alternatives

Streaming directly to OCI before validation and processing is excluded. The other options are not recorded in the original decision.

## Consequences

Limits must not be raised without separate approval. QA uses real multipart requests and does not mock Multer. Client filenames never appear in object keys or response headers. The status table of 2026-11-18 records that `headerPairs: 20` cannot be enforced (finding F1) and needs an owner decision.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial, Owner action
- Evidence and what remains: Implemented with approved values; `headerPairs: 20` cannot be enforced (F1) and needs an owner decision; independent QA and Security of Wave 3a incomplete.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 283-348 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 283-348 sha256 effd32d5f5fa127b430ca67548cb9ac2b36960295c29d04d59ede41d55acff3a -->
**Decision: Multer Limits and Content Validation — APPROVED (Option A)**

I approve the exact Multer limits and content-validation requirements documented in `docs/api/oci-object-storage-plan.md`.

### 1. Approved Multer limits

- `fileSize`: 10 MiB per file.
- `files`: 10 files per request.
- `parts`: 11 multipart parts.
- `fields`: 0 text fields.
- `fieldSize`: 1 KiB.
- `fieldNameSize`: 32 bytes.
- `headerPairs`: 20.
- Allowed multipart field name: exactly `images`.
- Aggregate request size: reject requests whose `Content-Length` exceeds `files × fileSize + 64 KiB`, before Multer processes them.

Keep the existing 10 MiB and 10-file contract. Do not increase these limits without separate approval.

### 2. Content validation

- Validate image magic bytes and compare detected content type against the declared MIME type.
- Store the detected content type, never trust the client-provided MIME type.
- Allow only JPG, JPEG, PNG, WebP and GIF.
- Reject SVG and other active formats.
- Enforce a maximum of 8,000 pixels per side and 40 megapixels total.
- Reject decompression-bomb images before full decoding.
- Use the approved `sharp` processing pipeline to fully decode and re-encode images, removing appended polyglot payloads.
- Derive stored file extensions from the detected image type.
- Never use client-provided filenames in OCI object keys or response headers.

### 3. Processing and resource protection

- Keep the existing disk-based temporary-file approach.
- Process files sequentially to avoid excessive simultaneous image decoding and memory consumption.
- Remove temporary files on every success and failure path.
- Reject oversized aggregate requests early when `Content-Length` is available.
- Ensure missing or invalid length information cannot bypass per-file and multipart limits.
- Do not switch to direct streaming into OCI before validation and processing.

### 4. QA requirements

Use real multipart requests; do not mock Multer.

Test:
- Every configured Multer limit.
- Too many text parts and unexpected fields.
- Oversized multipart headers.
- Wrong field names.
- MIME and magic-byte mismatches.
- Unsupported extensions and SVG rejection.
- Truncated and malformed images.
- Polyglot image samples.
- Decompression-bomb samples.
- EXIF/GPS stripping.
- Correct detected MIME type and object-key extension.
- Client filename never appearing in object keys or response headers.
- Temporary-file cleanup after successful and failed uploads.

### 5. Agent responsibilities

- **Backend Engineer:** implement the approved Multer limits, content validation and secure image-processing flow.
- **Security Engineer:** review multipart abuse protection, decompression limits, polyglot handling and upload resource consumption.
- **QA Engineer:** implement the real multipart tests and report actual results.
- **Orchestrator:** verify implementation against the plan and record any deviations.

**Decision status: Approved — Option A, using the exact documented values.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [security/2026-11-18-wave-3a-review-outcome-security](../reports/security/2026-11-18-wave-3a-review-outcome-security.md); [qa/2026-11-18-wave-3a-review-outcome-qa](../reports/qa/2026-11-18-wave-3a-review-outcome-qa.md)
- Concepts: [Photo upload and processing](../concepts/photo-upload-and-processing.md); [Rate limiting and upload security](../concepts/rate-limiting-and-upload-security.md)
- Bugs: [BUG-003](../bugs/BUG-003.md) MAX_UPLOAD_BYTES accepted 0 and partial numbers; [BUG-001](../bugs/BUG-001.md) Bad gzip body returned 500
- Ledger tasks (`docs/agent-work/current-tasks.md`): `UP-01` (upload pipeline acceptance)
