# ADR-001: Temporary photo URL strategy

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 1: Temporary Photo URL Strategy — APPROVED |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 1-60 (the decision section stays in that file, unchanged) |

## Context

Album summaries may display 250 to 500 photos. Creating an OCI Pre-Authenticated Request (PAR) for every image would add OCI operations, access grants and lifecycle complexity. The backend should remain the central authority for photo authorization, and the solution must support private OCI Object Storage buckets without permanent public URLs.

## Decision

Option C: backend-authorized photo streaming using short-lived, backend-signed tokens scoped to an individual photo with read-only access. Thumbnail variants are generated at upload (320 x 320 px square, 960 px longest edge, and the retained original), initially in WebP. The Backend Engineer proposes the exact API contract; the Backend and Security Engineers agree the detailed token and revocation design before photo delivery is implemented.

## Alternatives

Option D (hybrid) is deferred until performance measurements show a need. A PAR per image, a CDN, a public bucket and hybrid delivery are not to be introduced without a separate review and approval. The text of the other options is not recorded in the original decision.

## Consequences

Revocation behavior must be defined explicitly (recheck authorization when serving, or document the maximum exposure window). Tokens must be redacted from logs and kept out of referrers. The album-summary response must avoid N+1 queries and return only authorized photos. The stated goal is secure, temporary, efficient access to private photos, not necessarily OCI-generated access URLs.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Partial (design only)
- Evidence and what remains: Token design Revision 3 written; Security approved Revision 2 conditionally. No code. Needs owner answers (OQ-1 to OQ-21), storage guard fix M-1, `StorageError` fix R4, Security check of Revision 3.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 1-60 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 1-60 sha256 ee4d19d4906f8082a4684a60280b97f662b7d586ff3e3b081443019f4111b34c -->
**Decision: Temporary Photo URL Strategy — APPROVED**

I approve **Option C: backend-authorized photo streaming using short-lived, backend-signed tokens**. Option D (hybrid) is deferred until we have performance measurements demonstrating a need for it.

### 1. Why Option C
- PhotoMemory album summaries may display 250–500 photos.
- Creating an OCI Pre-Authenticated Request (PAR) for every image would add unnecessary OCI operations, access grants and lifecycle complexity.
- The backend should remain the central authority for photo authorization.
- The solution must support private OCI Object Storage buckets without exposing permanent public URLs.

### 2. Access and security requirements
- Keep the OCI Object Storage bucket private.
- Authenticate the user and verify album/photo ownership before issuing access.
- Use short-lived, backend-signed tokens scoped to an individual photo and read-only access.
- Validate token signature, expiry and resource scope before streaming.
- Define revocation behavior explicitly. For immediate revocation, recheck current authorization when serving the photo; otherwise document the maximum exposure window.
- Do not expose OCI credentials or permanent public object URLs.
- Redact tokens from application logs and prevent their leakage through referrers.
- Stream objects efficiently without loading entire original images into backend memory.
- Use private browser caching with a policy consistent with token expiry and revocation requirements.

### 3. Thumbnail strategy — part of the initial implementation
Generate and store thumbnail variants when photos are uploaded or processed.

Initial proposed variants:
- **320 × 320 px:** square thumbnails for album cards and the approved 2×2 photo mosaic.
- **960 px longest edge:** larger preview when a user opens a photo.
- **Original:** retain the uploaded image for full-resolution viewing and download.

Requirements:
- Preserve the original file.
- Use WebP initially, with fallback support where needed.
- Keep square crops for album mosaics; preserve aspect ratio for larger previews.
- Avoid cropping important subjects where possible.
- Load thumbnails first; request larger images only when needed.
- Use lazy loading, pagination and sensible caching.
- Do not use hardcoded external image URLs as substitutes for real album/photo data.

### 4. API coordination
The Backend Engineer should propose the exact API contract, following existing project conventions. The following are illustrative names, not pre-approved existing endpoints:

- `GET /api/albums/with-covers` — album metadata and thumbnail references.
- `GET /api/photos/:photoId/content?token=...` — validates access and streams the requested image.
- A separate preview/original delivery mechanism may be added if the existing API design requires it.

The album-summary response must avoid N+1 database queries and return only photos the user is authorized to access. The frontend and backend must agree on image field names and response formats before integration.

### 5. Agent responsibilities
- **Backend Engineer:** propose and implement the token, streaming, thumbnail-generation and API design.
- **Security Engineer:** review token scope, expiry, authorization, revocation, logging, caching and private-object access before approval.
- **Frontend Engineer:** integrate thumbnail references, lazy loading, pagination and larger previews while preserving the approved Figma layouts.
- **QA Engineer:** test authorization failures, expired tokens, revoked access, cross-user access, large images, missing thumbnails, caching and album pages containing hundreds of photos.
- **Orchestrator:** coordinate the API contract and agent dependencies; record decisions and unresolved risks.

### 6. Approval boundary
Option C and the thumbnail strategy are approved as the implementation direction. The Backend and Security Engineers should agree on the detailed token and revocation design before implementation of photo delivery.

Do not introduce a CDN, public bucket, PAR-per-image approach or hybrid delivery without a separate review and approval.

**The goal is secure, temporary, efficient access to private photos stored in OCI Object Storage — not necessarily OCI-generated access URLs.**
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md); [security/2026-11-17-wave-3b-token-design-review](../reports/security/2026-11-17-wave-3b-token-design-review.md)
- Concepts: [Private photo delivery](../concepts/private-photo-delivery.md); [Photo upload and processing](../concepts/photo-upload-and-processing.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `PD-01` (private photo delivery)
