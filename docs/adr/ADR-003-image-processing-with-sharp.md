# ADR-003: Image processing with sharp

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 3: Image Processing with `sharp` — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 82-142 (the decision section stays in that file, unchanged) |

## Context

Image processing is required for the approved thumbnail strategy and for protection of photo privacy.

## Decision

Option A: use `sharp` for server-side image processing, subject to dependency, compatibility and license verification. It generates the 320 x 320 thumbnails and 960 px previews, re-encodes to WebP, corrects EXIF orientation before removing metadata, and strips EXIF, GPS, IPTC, XMP and other unnecessary metadata from generated outputs.

## Alternatives

Additional image-processing services or external image-hosting providers must not be introduced without approval. The other options are not recorded in the original decision.

## Consequences

Before installation the exact `sharp` and libvips packages and their bundled licenses (Apache-2.0, LGPL and others) must be inspected and notices recorded. Upload validation, pixel and size limits, decompression-bomb protection, controlled concurrency and temporary-file cleanup are required. A failed processing run must not leave a partially registered or accessible photo.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial
- Evidence and what remains: `sharp` 0.35.5 installed and vetted and verified loading; pipeline module built (320x320 thumbnail, 960 px preview, sanitized original, metadata removal). Developer tests only; independent Security and QA review of Wave 3a incomplete. Not wired to storage or the database.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 82-142 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 82-142 sha256 5df68dc4b37f404c31b03af2ee42ebb184f798c163ddbb9dc09d5c9186592421 -->
**Decision: Image Processing with `sharp` — APPROVED**

I approve **Option A: use `sharp` for server-side image processing**, subject to dependency, compatibility and license verification.

Image processing is part of the initial implementation because it is required for the approved thumbnail strategy and protection of photo privacy.

### 1. Approved responsibilities
Use `sharp` to:
- Generate square thumbnails for album mosaics (initial target: 320 × 320 px).
- Generate larger preview variants (initial target: 960 px longest edge).
- Re-encode images into efficient formats, initially WebP.
- Correct image orientation using EXIF orientation information before removing metadata.
- Strip EXIF, GPS, IPTC, XMP and other unnecessary metadata from generated outputs.
- Ensure preview and full-resolution delivery do not unintentionally expose location metadata.

Do not retain or serve an unprocessed upload containing GPS metadata as a publicly accessible or directly downloadable image. Original-resolution downloads must also follow the metadata-removal policy.

### 2. Upload and processing security
The Backend Engineer must:
- Validate actual file content, not just filename extensions or client-provided MIME types.
- Allow only explicitly supported image formats.
- Enforce upload size, pixel-dimension and processing limits.
- Protect against malformed images and decompression/resource-exhaustion attacks.
- Process uploads safely, with controlled concurrency and cleanup of temporary files.
- Store processed outputs in private OCI Object Storage.
- Ensure failed processing does not leave partially registered or accessible photos.
- Keep processing separate from the HTTP request where processing time or resource usage makes asynchronous jobs more appropriate.

### 3. Licensing and dependency approval
Before installation:
- Verify the selected `sharp` version and Node.js compatibility.
- Inspect the exact `sharp` and platform-specific libvips packages and their bundled third-party licenses.
- Record Apache-2.0, LGPL and other applicable notices.
- Check maintenance status, vulnerabilities and compatibility with the existing backend.
- Preserve the lockfile and avoid forced dependency upgrades.

The Apache-2.0 license of `sharp` does not remove the need to review the licenses of its bundled native dependencies. Record any applicable redistribution and notice obligations.

### 4. Integration with the approved photo strategy
The image-processing pipeline must integrate with:
- Private OCI Object Storage.
- Backend-authorized streaming and short-lived photo tokens (previous decision).
- The approved 320 × 320 px thumbnail and 960 px preview variants.
- Original-resolution photo access, with metadata privacy preserved.
- Album summary responses and the approved 2×2 photo mosaic layout.

Do not introduce Cloudinary or public image URLs.

### 5. Agent responsibilities
- **Backend Engineer:** implement secure upload validation, image processing, metadata removal, thumbnail generation and OCI storage integration.
- **Security Engineer:** review upload validation, resource limits, metadata stripping, dependency licenses and vulnerabilities, and photo privacy.
- **Frontend Engineer:** consume thumbnail and preview variants without changing the approved Figma composition.
- **QA Engineer:** test supported formats, invalid files, oversized images, EXIF orientation, GPS removal, metadata removal, thumbnail dimensions, processing failures and unauthorized access.
- **Orchestrator:** coordinate implementation and record dependency versions, license findings, API changes and test results.

### 6. Approval boundary
`sharp` is approved for the application-level image-processing implementation, subject to the checks above.

Do not introduce additional image-processing services or external image-hosting providers without approval.

**Decision status: Approved — Option A (`sharp`).**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [security/2026-11-18-wave-3a-review-outcome-security](../reports/security/2026-11-18-wave-3a-review-outcome-security.md); [qa/2026-11-18-wave-3a-review-outcome-qa](../reports/qa/2026-11-18-wave-3a-review-outcome-qa.md)
- Concepts: [Photo upload and processing](../concepts/photo-upload-and-processing.md); [Rate limiting and upload security](../concepts/rate-limiting-and-upload-security.md)
- Bugs: [BUG-004](../bugs/BUG-004.md) Image header check has no time limit; [BUG-005](../bugs/BUG-005.md) Timeout does not reliably cancel processing; [BUG-010](../bugs/BUG-010.md) Ownership checked after the upload is parsed
- Ledger tasks (`docs/agent-work/current-tasks.md`): `UP-01` (upload pipeline acceptance)
