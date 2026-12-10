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

**Decision: F5 and F4 — APPROVED**

I approve **Option A: F5 plus owner-scoped `addImage` and `insertCollection`**.

### 1. F5 — `deleteImage`
Approved.

- Implement the owner-scoped SQL change documented in `docs/api/oci-object-storage-plan.md`.
- Verify that deletion is constrained by both the image ID and the authenticated owner's ID.
- Preserve the existing route-level authorization check as an additional protection.
- Ensure an unauthorized user cannot delete another user's image, even if they know its ID.
- Run and verify all six documented tests.

### 2. `addImage` and `insertCollection`
Also approved.

- Make both database operations owner-scoped.
- Derive the owner ID from the authenticated server-side identity, never from an untrusted client-supplied owner ID.
- Ensure images cannot be added to collections belonging to another user.
- Ensure collection creation and image association cannot result in cross-user ownership.
- Add or update tests for unauthorized access, mismatched ownership and valid owner operations.
- Review transaction handling and database constraints where appropriate.

### 3. F4 — Cloudinary-related change
F4 is no longer required as a separate implementation task because the project has decided not to migrate or retain existing Cloudinary photos.

- Do not implement Cloudinary migration functionality.
- Inspect and remove obsolete Cloudinary integration code and dependencies where safe.
- Check for remaining Cloudinary references in application code, configuration, environment variables and database usage.
- Do not delete external Cloudinary resources without separate owner approval.

### 4. Security and QA requirements
- Security Engineer reviews all ownership-sensitive SQL changes.
- QA Engineer verifies the six F5 tests and additional ownership tests for `addImage` and `insertCollection`.
- Include tests proving that one user's operations cannot read, modify or delete another user's data.
- Verify that existing legitimate owner operations continue working.
- Report the exact SQL changes, affected files and test results.

### 5. Approval boundary
Implement the approved ownership changes without unrelated database or API redesign.

Do not weaken existing authorization checks or introduce client-controlled ownership.

**Decision status: Approved — Option A.**

**Decision: Per-user Rate Limiting — APPROVED**

I approve **Option A: the rate-limiting design proposed in `docs/api/oci-object-storage-plan.md`**, including its temporary in-memory, per-replica implementation.

### 1. Rate-limiting strategy
- Authenticated routes must use the verified server-side user ID as the rate-limit key.
- Unauthenticated routes must use client IP-based limits.
- Never trust a user ID supplied by the client as the rate-limit identity.
- Apply the limits to expensive endpoints, especially album-summary and photo-related queries.
- Return HTTP 429 when a limit is exceeded, with appropriate rate-limit response headers and retry information where applicable.

### 2. Approved initial architecture
- Use an in-memory rate limiter per backend replica.
- Keep the implementation modular so a shared store can be introduced later if necessary.
- Document that limits are enforced independently on each replica and are not globally consistent.
- Do not claim that per-replica limits provide global protection across multiple replicas.

### 3. Security requirements
- Ensure IP extraction is safe and does not blindly trust spoofable forwarding headers.
- Configure trusted proxies explicitly according to the application's actual deployment environment.
- Avoid logging sensitive authentication information.
- Ensure rate-limit keys cannot be manipulated through client-controlled identity fields.
- Review how unauthenticated requests and invalid authentication attempts are handled.

### 4. Rate-limit values
Use the thresholds documented in `docs/api/oci-object-storage-plan.md`.

Before implementation, the Orchestrator must record the exact limits, time windows and affected endpoints in the decision report. Do not silently invent or change the documented numbers.

### 5. Agent responsibilities
- **Backend Engineer:** implement the middleware and apply limits to the agreed endpoints.
- **Security Engineer:** review identity-based keys, IP extraction, proxy trust and bypass risks.
- **QA Engineer:** test limits, reset windows, HTTP 429 responses, different users, shared IPs and spoofed forwarding headers.
- **Orchestrator:** record the exact approved thresholds and document the per-replica limitation.

### 6. Future improvement
A shared rate-limit store may be considered when multi-replica deployment requires consistent global limits. Do not introduce Redis or another infrastructure dependency now without separate approval.

**Decision status: Approved — Option A, with the documented per-replica limitation accepted for now.**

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

**Decision 8 — Trusted proxy topology: APPROVED — Option B now, then Option C once confirmed.**

Implement the following:

1. **Local development:** Keep Express `trust proxy` set to `0` (no trusted proxy hops).
2. **Startup warning:** Warn clearly when the application starts with `trust proxy = 0`, explaining that rate limiting may use the wrong client IP when the application is behind a load balancer or reverse proxy.
3. **No assumptions:** Do not guess the number of proxy hops, trust arbitrary `X-Forwarded-For` values, or enable broad proxy trust such as `true` without verified topology.
4. **Production hardening:** Once the infrastructure owner answers the plan's seven topology questions and confirms the actual proxy chain, configure the verified trust setting. Then implement Option C: refuse to start in production if the required trusted-proxy configuration is missing or invalid.
5. **Rate-limit verification:** Test direct requests, requests through the confirmed proxy chain, spoofed forwarding headers, and whether separate client IPs receive separate rate-limit buckets.

**Boundaries:**
- Backend and Security Engineers may implement and test application-level proxy configuration and validation.
- The Orchestrator must request the seven topology answers from the infrastructure owner.
- Do not inspect, modify, or create infrastructure, load balancers, Kubernetes configuration, or production networking.
- Do not claim production rate limiting is correctly configured until the real topology has been confirmed.

**Report:** Document the effective local setting, startup warning, production validation status, test results, and the seven unanswered topology questions.

**Decision 9 — Targeted `body-parser` security update: APPROVED — Option A.**

Update `body-parser` from 2.2.0 to a patched version, targeting 2.4.0, using the existing dependency range.

**Implementation requirements:**
1. Run `npm update body-parser` from the backend project directory.
2. Do not change `package.json` unless the existing range prevents the patched version from being selected.
3. Review the `package-lock.json` diff and confirm the update is limited to the intended dependency and necessary dependency metadata.
4. Verify the resolved version with `npm ls body-parser` and check that no vulnerable installed copy remains in the relevant dependency tree.
5. Review the advisories and confirm that the targeted update addresses all three identified advisories.
6. Run backend tests, lint, type-check/build where available, and `npm audit`. Report any remaining vulnerabilities separately.
7. Do not use `npm audit fix --force`, add an unnecessary override, or perform unrelated dependency upgrades.

**Security and QA:** Security Engineer reviews the advisory remediation and dependency-tree results. QA verifies existing request parsing, multipart upload behavior, and relevant API tests.

**Boundaries:** Application dependency update and local verification only. No infrastructure, deployment, CI/CD, or production operations.

**Report:** Previous and resolved versions, advisory IDs and severity, changed files, lockfile scope, test results, audit results, and any remaining risks.

**Decision 10 — Database migrations: APPROVED — Option A (manual execution by the owner).**

For now, database migrations must be executed explicitly by the owner for each environment.

**Implementation requirements:**

1. Keep migration scripts versioned in the repository, including the consent table, the three indexes, and approved OCI-related schema changes.
2. Review `migrate.ts` to ensure migrations are safe to run, execute in the correct order, and report failures clearly.
3. Ensure migration execution is tracked so already-applied migrations are not accidentally applied again.
4. Document prerequisites, environment configuration, execution steps, expected changes, and verification queries.
5. Do not automatically execute migrations when the application starts.
6. Do not silently modify an existing database schema from application startup or ordinary application requests.
7. Test migrations against a local development database, including a fresh database and an already-migrated database.
8. Report migration failures and recovery considerations. Do not claim a migration has run in an environment unless its execution has been verified.

**Environment and ownership:**
- The owner is responsible for explicitly running and approving migrations in each environment.
- Backend Engineer owns migration implementation, ordering, documentation, and local tests.
- QA verifies fresh-database and repeat-execution behavior.
- Security Engineer reviews security-sensitive schema changes, particularly consent and photo ownership.

**Boundaries:**
- Do not connect to or modify production databases.
- Do not provision databases or change infrastructure.
- Do not run migrations against shared or remote environments without explicit owner authorization.
- Do not introduce a separate migration platform at this stage.

**Report:** List each migration, its purpose, execution status by environment (verified, not run, or unknown), test results, and any outstanding prerequisites.

**Decision 11 — Aggregate albums endpoint defaults: APPROVED — Option B (accept defaults with the following changes).**

Implement the aggregate albums endpoint using these decisions:

1. **Cover selection:** Accept newest-N cover photos. Define deterministic ordering, including a tie-breaker, so pagination and cover selection are stable.
2. **`lastActivityAt`:** Include this field. Define it consistently as the latest relevant album activity, such as photo upload or album update. Do not count ordinary reads unless explicitly approved.
3. **Photo access:** Do not adopt a one-hour access URL by default. Follow the previously approved backend-authorized, photo-scoped, short-lived token strategy. Backend and Security Engineers must agree on token expiry, validation, revocation behavior, and cache policy before implementation. Do not expose permanent public object URLs.
4. **Pagination:** Accept 50 items by default and 100 as the maximum. Validate pagination inputs and use deterministic ordering.
5. **Image variants:** Do not return original-size images only. Decision 3 approved `sharp` processing. Use 320×320 thumbnails for album mosaics and 960px previews where appropriate. Original images should only be requested when the feature requires them and access is authorized.
6. **Rate limiting:** Do not introduce an additional dedicated limiter if the existing approved per-user album summaries limiter applies to this endpoint. Confirm the actual route mapping and ensure the endpoint is covered by the approved limit of 120 requests per user per 15 minutes. Do not leave it unprotected accidentally.

**Implementation requirements:**
- Follow the existing API conventions and document the final response contract before frontend integration.
- Return only albums and photos authorized for the authenticated user.
- Avoid database N+1 queries when retrieving album metadata and cover photos.
- Keep image URLs/tokens out of logs and prevent unintended browser or intermediary caching.
- Add tests for ownership isolation, cover ordering, pagination boundaries, `lastActivityAt`, token expiry/authorization, image variants, and rate-limit coverage.

**Coordination:** Backend Engineer proposes and documents the contract; Security Engineer reviews authorization, token handling, and caching; Frontend Engineer integrates against the agreed contract; QA verifies the end-to-end behavior.

Do not change the approved Figma 2×2 album-card composition. This decision concerns the data and image variants supplied to the existing design.

**Report:** Document the endpoint and response schema, cover-selection rules, timestamp definition, token lifetime decision, image variants, pagination, rate-limit coverage, query efficiency, tests, and outstanding issues.

**Decision 12 — Retiring legacy image fields: APPROVED — Option A.**

Deprecate `image_url`, `public_id`, and `signed_url` now. Do not remove them in this change.

**Implementation requirements:**

1. Identify every backend and frontend reference to these three fields, including API responses, database queries, upload handling, tests, and documentation.
2. Document the replacement contract for each field as part of the aggregate albums and private photo-delivery API.
3. Keep legacy fields temporarily where required for backward compatibility. Mark them as deprecated in API documentation and code comments.
4. Ensure the new frontend integration uses the approved private photo-access strategy and the appropriate generated image variants. Do not make the frontend depend on permanent public URLs.
5. Avoid adding new dependencies on legacy fields in newly implemented code.
6. Verify that the new aggregate endpoint and photo-delivery flow work without relying on the old N+1 loader.
7. Remove legacy fields only after:
   - Frontend integration has been completed and tested.
   - Existing consumers have been identified and migrated.
   - Relevant database references and stored data have been reviewed.
   - QA confirms that album covers, previews, uploads, and authorized photo access still work.
   - The owner approves the removal.

**Security requirements:**
- Do not expose `public_id` or permanent/public image URLs unnecessarily.
- Do not return expired or unauthorized signed URLs.
- Do not treat a legacy field as an authorization mechanism.
- Do not delete external Cloudinary resources; the owner previously decided that existing Cloudinary photos are not needed, but external cleanup was not authorized.

**Coordination:** Backend Engineer documents and implements compatibility; Frontend Engineer migrates to the new contract; Security Engineer reviews exposure and authorization; QA verifies both the transition and removal readiness.

**Report:** List each legacy field, its remaining consumers, its replacement, compatibility behavior, test results, and whether removal is safe. Do not remove any field until the owner explicitly approves the later cleanup.

**Decision 13 — Sample photo licensing: APPROVED — Option B (public-domain or CC0 images only).**

Use only photographs with clearly documented public-domain or CC0 status for bundled demo content.

**Implementation requirements:**

1. Source demo photographs only from reputable repositories that explicitly identify the individual image as public domain or CC0.
2. Verify the license and provenance of every selected image individually. Do not assume an entire website or collection has one license.
3. Record an asset inventory in the repository, including:
   - Local filename and intended demo use.
   - Original source page and source URL.
   - License classification (public domain or CC0).
   - Evidence or reference confirming the license.
   - Date verified.
4. Do not use images with unclear licensing, attribution-only licenses, non-commercial restrictions, or restrictions incompatible with bundling and redistribution.
5. Avoid identifiable people in demo photographs unless appropriate model-release evidence is available. Public-domain or CC0 copyright status does not itself establish a person's consent or resolve privacy, publicity, or other personality rights.
6. Prefer landscapes, nature, architecture, objects, travel scenes, and other images without identifiable people.
7. Do not download, bundle, or commit real user photographs or private photographs.
8. Keep demo assets separate from user-uploaded photos and ensure they cannot be mistaken for private user content.

**Alternative:** The owner may supply photographs for demo use, provided the owner confirms the necessary rights and permissions. Do not assume that owner-supplied images are automatically cleared.

**Coordination:** Frontend Engineer selects and integrates the demo assets; Security Engineer reviews provenance and privacy concerns; QA checks that the sample assets load correctly and are not confused with user uploads.

**Report:** Provide the asset inventory, source and license evidence, any images excluded, and unresolved rights or model-release concerns before adding the assets to the repository.

**Decision 14 — Existing files in `frontend/public/`: APPROVED — Option A (remove). Owner explicitly authorizes removal.**

Proceed with the cleanup, subject to these safeguards:

1. Inventory the approximately 19 MB of files in `frontend/public/`.
2. Inspect filenames, file types, dimensions, and thumbnails where possible. Do not unnecessarily reproduce or distribute potentially identifiable people's images.
3. Search the entire repository for references to each file, including source code, CSS, HTML, tests, documentation, and build configuration.
4. Confirm which files are genuinely unreferenced. Do not remove assets that the application still uses.
5. Remove the confirmed unreferenced files from the working tree and repository's current version.
6. Check whether any removed files contain identifiable people, brands, or other potentially sensitive material. Record the findings without copying the images into reports.
7. Run frontend tests, lint, type-check, and build to verify that removing the assets has not broken the application.
8. Review `git status` and the deletion diff. Do not stage, commit, push, rewrite history, or attempt to erase files from Git history.

**Important:** Removing files from the current version does not remove them from previous Git commits. Do not rewrite Git history or attempt historical cleanup without separate owner approval.

**Boundaries:** Remove only the confirmed unreferenced files covered by this decision. Preserve all source code, required assets, documentation, and unrelated files.

**Report:** List deleted filenames, total space reclaimed, reference checks, build/test results, and whether any potentially sensitive imagery was identified.

**Decision 15 — Upload flow: APPROVED — Option A.**

Proceed with API-level upload implementation and verification now. Build the **Criar coleção** frontend flow as the next feature.

**Phase 1 — Upload API verification**

1. Backend Engineer verifies the complete upload API using real multipart HTTP requests against the local development backend.
2. Verify authentication and server-side ownership checks.
3. Verify the approved Multer limits, accepted `images` field, file count, file size, MIME/signature validation, image dimensions, and malformed-file rejection.
4. Verify `sharp` processing:
   - 320×320 thumbnails.
   - 960px previews.
   - Sanitized/re-encoded originals.
   - EXIF/GPS metadata removal and correct orientation.
5. Verify temporary-file cleanup on success, failure, and rejected uploads.
6. Verify private storage behavior using the approved in-memory adapter for local development. Do not claim OCI integration is verified until real OCI configuration is supplied.
7. Verify database ownership, transaction behavior, and cleanup when an upload or database operation fails.
8. Security Engineer reviews authorization, validation, storage access, and resource-exhaustion risks.
9. QA Engineer records actual HTTP request/response results and tests successful and rejected uploads.

**Phase 2 — Criar coleção frontend**

After the API contract and upload behavior are verified:
1. Frontend Engineer implements the Criar coleção flow using the agreed backend contract.
2. Preserve the approved Figma design language and responsive behavior.
3. Support upload progress, validation errors, processing states, and success feedback.
4. Ensure the user can only upload to collections they own.
5. Integrate the new photo variants and private photo-access strategy.
6. QA verifies the complete browser-to-backend upload flow.

**Coordination and boundaries:**
- Backend and Security must agree on the upload contract before frontend integration.
- Do not invent UI details where the Figma design is missing; document proposals and request owner approval for material design decisions.
- Do not implement OCI provisioning, infrastructure, deployment, or production operations.
- Local development and testing only.

**Report:** Separate API-level verification from browser-level verification. List tested cases, actual results, security findings, API contract, outstanding OCI dependencies, and readiness to start Criar coleção.

**Decision 16 — Empty-tile style: APPROVED — Option A.**

Use neutral lavender tiles for unused positions in the existing 2×2 album photo grid.

Requirements:
1. Display actual album photos in their available positions.
2. Fill remaining positions with a neutral lavender background when an album contains fewer than four photos.
3. Do not use fabricated photos, unrelated sample images, or misleading placeholders.
4. Preserve the approved Figma 2×2 layout, dimensions, spacing, borders, and responsive behavior.
5. Albums with four or more photos continue displaying the selected four cover photos according to the approved cover-selection rules.
6. Treat the lavender empty-tile color as an approved engineering proposal, not a Figma-specified color. Document its chosen token/value.
7. Do not add icons, text, or other decorative elements to empty tiles without approval.

This approval concerns only the appearance of unused photo positions; it does not authorize changes to the album-card composition.

**Decision 17 — Optional `alt` field on images: APPROVED — Option A.**

Keep frontend-generated alternative text for user-uploaded photos. Do not add an `alt` field to the API or database in this implementation.

Requirements:
1. Generate contextual alt text using the photo's position and album name, for example: `Foto 2 do álbum Férias`.
2. Ensure generated text updates correctly when the album name or photo ordering changes.
3. Do not use filenames, storage keys, URLs, or internal identifiers as alternative text.
4. For purely decorative empty tiles and decorative image elements, use empty alt text (`alt=""`) so screen readers do not announce meaningless content.
5. Ensure album cover images and photo thumbnails have appropriate accessible names and do not produce duplicate announcements.
6. Keep the implementation compatible with adding user-provided or descriptive AI-assisted alt text in the future, but do not implement that functionality now.

QA must verify alternative text, empty decorative tiles, and screen-reader behavior.

This decision does not authorize changes to the API contract or database schema.

**Decision 18 — Playwright and axe in `package.json`: APPROVED — Option A.**

Add the browser-testing and accessibility-testing dependencies to the appropriate frontend project as development dependencies.

**Implementation requirements:**

1. Inspect the existing frontend `package.json`, lockfile, test setup and any existing browser-testing dependencies before adding packages.
2. Add compatible, maintained versions of:
   - Playwright, preferably `@playwright/test` if adopting its test runner.
   - `@axe-core/playwright` for automated accessibility checks.
3. Avoid duplicate or unnecessary Playwright packages. Review the dependency tree and peer dependencies before installation.
4. Move the existing scratch-folder browser and axe checks into version-controlled tests and reusable configuration.
5. Add documented scripts for running browser tests and accessibility checks locally.
6. Include coverage for the Home, Login, Register and signed-in Albums pages, at desktop and mobile viewport sizes.
7. Keep browser binaries separate from npm dependencies. Document the required Chromium installation step; do not commit browser binaries to the repository.
8. Run the tests locally and report actual results. Do not claim that a test passed merely because its configuration exists.
9. Run `npm audit` and review the dependency changes. Do not use `npm audit fix --force`.

**Coordination:**
- QA Engineer owns test configuration, browser tests and accessibility checks.
- Frontend Engineer supports testability and fixes verified frontend defects.
- Security Engineer reviews dependency risks where relevant.

**Boundaries:** Local development and testing only. Do not modify CI/CD pipelines, deployment configuration or infrastructure.

**Report:** Package names and versions, changed files, test commands, browser installation requirements, accessibility results, test results and remaining issues.

**Decision 19 — Email verification: APPROVED — Option A (uploads only).**

Require verified email addresses before allowing photo uploads. Do not require email verification merely to create albums or collections.

**Implementation requirements:**

1. Confirm how the existing Stack Auth integration exposes the authenticated user's email-verification status.
2. Verify that status on the backend using trusted authentication data. Never trust a frontend-supplied `emailVerified` value.
3. Enforce the verification requirement in the upload API, before accepting or processing uploaded files.
4. Return a clear, consistent error response when an authenticated user has not verified their email.
5. Allow authenticated but unverified users to create albums and collections, subject to the existing ownership and authorization rules.
6. Do not duplicate Stack Auth's verification-token or email-delivery functionality.
7. Do not assume Stack Auth enforces verification automatically. Inspect the actual project configuration and test its behavior.
8. If the current Stack Auth setup does not expose a trustworthy verification status, stop and report the limitation before implementing a workaround.

**QA requirements:**
- Verified user can upload.
- Unverified user cannot upload.
- Unverified user can create an album or collection.
- Missing or unavailable verification status fails closed for uploads.
- A client cannot bypass the restriction by modifying request data.

**Coordination:** Backend Engineer implements enforcement; Security Engineer reviews the trust boundary; QA verifies all cases.

**Report:** Document the Stack Auth verification configuration, how the backend obtains the verified status, upload enforcement, test results, and any email-delivery or configuration dependencies.

No changes to Stack Auth dashboard settings or external authentication configuration without owner approval.

**Decision 20 — Password recovery proposal: DEFERRED pending Figma design and owner review.**

The owner cannot locate `docs/design/figma-reference.md` and therefore cannot inspect the existing proposal. The owner explicitly requests a dedicated Figma page containing the password recovery design before making a decision.

**1. Locate and document the proposal**
- Check whether `docs/design/figma-reference.md` exists in the repository.
- If it exists, provide the exact repository path and identify the password recovery proposal section.
- If it does not exist, investigate the repository structure and restore or create the appropriate reference document without overwriting unrelated documentation.
- Ensure the document links to the new Figma page and clearly identifies the proposal as awaiting owner approval.

**2. Create a dedicated Figma page**
- Use the existing Figma file: **PhotoMemory – Redesign**.
- Create a separate page named **Password Recovery — Proposal**.
- Design the password recovery experience consistently with the existing approved Login and Register designs.
- Include the relevant states:
  - Request password recovery (email entry).
  - Confirmation that the recovery instructions have been sent, without revealing whether an account exists.
  - Reset-password screen reached through a valid recovery link.
  - Invalid, expired, or already-used recovery link.
  - Successful password reset.
  - Appropriate loading, validation, and error states.
- Include desktop and mobile layouts.
- Preserve the approved typography, palette, amber color, spacing, components, and visual language wherever verified.
- Do not modify existing approved Login or Register frames.
- Clearly label the new page and frames as **PROPOSAL — NOT YET APPROVED**.

**3. Security and implementation considerations**
- Use Stack Auth's supported password-recovery flow where compatible with the existing integration.
- Do not design a custom password-reset mechanism that bypasses Stack Auth.
- Avoid account enumeration in confirmation and error messages.
- Never display or store actual recovery tokens in Figma.
- Security Engineer must review the proposed flow before implementation.

**4. Figma access safeguards**
- Use the existing approved Figma file and Figwright workflow.
- Do not repeatedly retry or bypass Figma MCP rate limits.
- If the Figma write operation is unavailable, report the blocker and do not claim the page was created.
- Record the Figma page and frame references in `docs/design/figma-reference.md`.

**5. Owner review**
- Send the owner the exact Figma page link and the repository documentation path.
- Do not implement the password recovery UI until the owner reviews and approves the proposal.

**Decision status:** Pending owner review. No approval of the current undocumented proposal is implied.

**Decision 21 — Terms and Privacy: APPROVED — Option A (text first, enforcement later).**

The owner will supply or approve the Terms of Service and Privacy Policy text and their version identifiers before consent enforcement is activated.

**Phase 1 — Prepare consent functionality without blocking users**

1. Review the existing consent table, migrations, and API implementation.
2. Ensure the backend can record:
   - Authenticated user ID.
   - Document type (Terms of Service or Privacy Policy).
   - Exact document version.
   - Acceptance timestamp.
3. Use explicit, versioned identifiers, for example:
   - `terms-v1`
   - `privacy-v1`
   These are provisional examples pending owner approval.
4. Preserve an auditable record of previous acceptances; do not silently overwrite historical consent.
5. Do not mark users as having accepted documents automatically.
6. Do not block registration, login, album creation, collection creation, or photo uploads because the final legal text has not yet been supplied and approved.
7. Do not invent legal text or represent draft text as legally approved.

**Phase 2 — Owner supplies and approves legal content**

The owner must provide or approve:
- Complete Terms of Service text and version identifier.
- Complete Privacy Policy text and version identifier.
- Effective dates.
- Whether existing users must accept updated versions.
- Which application features require acceptance.

The documents must be reviewed appropriately before publication.

**Phase 3 — Enforcement, after separate approval**

Once the documents and enforcement rules are approved:
- Display the applicable documents to users.
- Record explicit acceptance server-side.
- Enforce acceptance using authenticated server-side checks, not frontend-only controls.
- Handle updated document versions and re-consent.
- Provide a clear user experience for users who have not accepted the current versions.

**Coordination:**
- Backend Engineer prepares the versioned consent API and migration.
- Frontend Engineer prepares the consent presentation only when the approved content is available.
- Security Engineer reviews consent integrity, ownership, and enforcement.
- QA verifies recording, version changes, duplicate requests, and historical records.

**Boundaries:** Do not activate consent enforcement or invent legal content without explicit owner approval.

**Report:** Document the current consent schema and API, migration status, supported document versions, implementation status, and outstanding owner decisions.

**Decision 22 — Signed-in header and mobile account menu: APPROVED — Option A, subject to design review.**

The owner approves both engineering proposals in principle:

1. Signed-in desktop header.
2. Mobile account menu.

**Design requirements:**
- Keep the signed-in experience visually distinct from the public Home page.
- Preserve PhotoMemory's approved visual language, typography, colors, spacing, and components.
- Keep navigation clear and consistent across desktop and mobile.
- Ensure the mobile account menu is usable on narrow screens and supports keyboard navigation.
- Include appropriate accessible names, focus handling, and Escape-to-close behavior.
- Do not implement a full profile-management feature; Profile remains deferred.
- Do not invent additional account functionality or routes.

**Figma/documentation:**
- Record these as engineering proposals, not existing Figma specifications.
- If the proposals are not already available for inspection, create desktop and mobile proposal frames in the existing PhotoMemory – Redesign Figma file.
- Do not overwrite approved Figma frames.
- Provide the owner with the relevant Figma links and document the final design references.

**Implementation:** Once the proposals are documented and available for owner inspection, Frontend Engineer may implement the approved header and mobile menu. QA must verify responsive behavior, navigation, accessibility, and interaction states.

**Scope:** This approval covers the signed-in header and mobile account menu only. Profile management remains deferred.

**Decision 23 — Stack Auth owner checks: APPROVED — Option A.**

The owner will verify the real Stack Auth development configuration and perform one authenticated smoke test.

**Owner actions:**

1. **Google authentication**
   - Confirm Google sign-in is enabled in the correct Stack Auth development project.
   - Verify the OAuth provider configuration and authorized callback URLs.
   - Report whether Google sign-in works.

2. **Trusted domains**
   - Confirm the development frontend and backend origins/domains required by the current architecture.
   - Verify the relevant Stack Auth trusted-domain and redirect configuration.
   - Do not add speculative production domains.

3. **Real development-token smoke test**
   - Obtain a real development authentication token through the normal Stack Auth sign-in flow.
   - Make one authenticated request to the local development backend.
   - Verify that the backend validates the token and resolves the correct authenticated user.
   - Verify that an invalid or expired token is rejected.

**Security requirements:**
- The owner must never share the real token, credentials, client secrets, or private keys with agents.
- Do not commit tokens or credentials.
- Do not print tokens in logs, terminal output, screenshots, or reports.
- Report only the test outcome and non-sensitive configuration findings.
- Do not use production credentials or production user accounts.

**Agent responsibilities:**
- Backend Engineer documents the expected authentication request and response.
- Security Engineer reviews token validation, identity resolution, and failure behavior.
- QA Engineer documents the smoke-test procedure and expected results.
- Orchestrator records the owner-reported results.

**Boundaries:** Agents may implement and test application-side authentication logic locally. They must not modify Stack Auth dashboard settings or external OAuth configuration without explicit owner authorization.

**Report:** Record Google sign-in status, trusted-domain verification, smoke-test outcome, environment tested, and any remaining blockers. Mark checks as unverified until the owner confirms their actual results.

**Decision 24 — Remove unused `@stackframe/stack` frontend dependency: APPROVED — Option A.**

Remove `@stackframe/stack` from the frontend if repository inspection confirms that it is unused.

**Implementation requirements:**

1. Search the entire frontend repository for imports, references, scripts, configuration, and runtime usage of `@stackframe/stack`.
2. Inspect the actual Stack Auth integration and confirm which package provides the authentication functionality currently in use.
3. Confirm that removing `@stackframe/stack` does not break login, registration, token retrieval, session handling, email verification, or password recovery.
4. Remove the dependency using the package manager and update the corresponding lockfile.
5. Inspect the dependency tree before and after removal.
6. Run frontend type-checking, lint, unit tests, browser tests, and production build.
7. Run `npm audit` and compare results before and after removal.
8. Confirm whether the reported reduction from 43 to 40 vulnerabilities is reproduced. Do not claim that all three findings are resolved unless the audit confirms it.
9. Do not remove other dependencies or perform unrelated upgrades.

**Security requirements:**
- Preserve the working Stack Auth integration.
- Do not replace the existing authentication SDK without approval.
- Review whether `next` and `sharp` are still required elsewhere in the dependency tree.
- Do not use `npm audit fix --force`.

**Coordination:** Frontend Engineer implements the removal; Security Engineer reviews the dependency-tree and audit changes; QA verifies authentication and frontend functionality.

**Boundaries:** Frontend dependency cleanup and local verification only. No Stack Auth dashboard changes, infrastructure changes, deployment, or CI/CD work.

**Report:** Confirm package references, removed package version, lockfile changes, dependency-tree differences, audit results, and all verification outcomes.

**Decision 25 — Backend ESLint configuration: APPROVED — Option A (repair).**

Repair the existing backend ESLint configuration with the smallest necessary changes.

**Implementation requirements:**

1. Inspect the backend ESLint configuration, `package.json`, lockfile, TypeScript configuration, and existing lint scripts.
2. Identify the exact cause of the current ESLint failure or misconfiguration.
3. Preserve the existing Node.js and TypeScript conventions and appropriate project rules.
4. Ensure backend application source files and relevant test files are linted.
5. Resolve missing, incompatible, or incorrectly configured ESLint plugins and parsers.
6. Do not disable existing rules or broadly weaken lint settings merely to achieve a passing result.
7. Avoid replacing the entire configuration unless the current configuration cannot reasonably be repaired.
8. Run the backend lint command and report actual results.
9. Run backend type-checking, tests, and build where available.
10. Review dependency changes and run `npm audit` if packages are added, removed, or upgraded.

**Coordination:**
- Backend Engineer owns the repair.
- QA Engineer verifies that linting works across the intended source and test files.
- Security Engineer reviews any security-related rule changes.

**Boundaries:** Backend application configuration only. No CI/CD, infrastructure, deployment, or production operations.

**Report:** Explain the original problem, changed configuration and dependencies, files covered by linting, rules preserved or changed, command results, and any remaining warnings.

**Decision 26 — Deprecated user-specific routes: APPROVED — Option A (remove after frontend migration).**

Retire:
- `/albums/user/:userId`
- `/collections/user/:userId`

Do not remove them until the frontend has migrated to the authenticated-user endpoints and QA has verified the replacement.

**Implementation requirements:**

1. Search the entire repository for references to both deprecated routes, including frontend code, backend code, tests, documentation, and API clients.
2. Identify and document the actual replacement endpoints. Do not assume endpoint behavior or naming without inspecting the current implementation.
3. Ensure replacement endpoints derive the authenticated user identity exclusively from validated backend authentication data (`req.auth` or the existing equivalent).
4. Never trust a client-supplied user ID to determine album or collection ownership.
5. Verify server-side ownership and authorization for listing, viewing, creating, updating, and deleting albums and collections.
6. Migrate all frontend consumers to the replacement endpoints.
7. Add or update tests verifying:
   - Authenticated users only receive their own albums and collections.
   - Alice cannot access Bob's albums or collections by changing request parameters.
   - Missing or invalid authentication is rejected.
   - The replacement routes preserve expected API behavior.
8. Remove the deprecated routes only after frontend migration and QA verification.
9. Search again to confirm no active consumers remain.
10. Document the removal and any API compatibility implications.

**Security requirements:**
- User identity must come from verified authentication.
- Route-level checks and database ownership constraints must remain consistent.
- Do not introduce client-controlled ownership identifiers in replacement endpoints.

**Coordination:** Backend Engineer owns route changes; Frontend Engineer migrates consumers; Security Engineer reviews ownership enforcement; QA verifies cross-user isolation and regression behavior.

**Boundaries:** Application API changes and local tests only. No infrastructure, deployment, or production operations.

**Report:** List old and replacement routes, migrated consumers, ownership checks, tests, removal status, and any remaining compatibility risks.

**Decision 27 — Three uploaded files in Git history: DEFERRED pending inspection.**

The owner authorizes inspection but has not yet authorized Git history rewriting.

**Phase 1 — Inspect**

1. Identify the exact three files and their historical paths.
2. Inspect their file types, metadata, thumbnails, and contents locally.
3. Determine whether they contain:
   - Real personal photographs.
   - Identifiable people.
   - Private or sensitive information.
   - Brand imagery or other potentially problematic content.
4. Check the files' commit history and whether they are present in the current working tree or remote branches.
5. Report findings without reproducing potentially sensitive images in reports or external services.

**Phase 2 — Recommend**

Provide an explicit recommendation:
- Leave history unchanged if there is no material privacy, security, or licensing concern.
- Propose history rewriting if the files contain personal photographs, sensitive information, or other material that should not remain accessible.

**Important restrictions:**
- Do not rewrite Git history.
- Do not force-push.
- Do not delete or modify remote branches.
- Do not run destructive Git commands.
- Do not assume that deleting the files from the current working tree removes historical copies.

**If rewriting is recommended:** Stop and request explicit owner approval. Before any rewrite, explain the affected branches, commits, remote repository implications, collaborator coordination, backup requirements, and force-push consequences.

**Report:** Exact file paths, findings, historical presence, privacy/licensing assessment, and a clear recommendation for owner decision.

---

# Implementation tracking (moved)

The implementation-tracking records that used to follow this line (status tables, review reports, results and owner responses of 2026-11-16 to 2026-11-18) were moved verbatim on 2026-12-10 into dated report files. The owner decisions above, Decisions 1 to 27, are unchanged.

- Reports and the old-to-new map: [`reports/README.md`](reports/README.md). Each report keeps the original text between `BEGIN VERBATIM` and `END VERBATIM` markers with its original line range and checksum.
- One ADR per decision: [`adr/README.md`](adr/README.md).
- Current task status: [`agent-work/current-tasks.md`](agent-work/current-tasks.md).
- Decision status as of 2026-11-18: [`reports/implementation/2026-11-18-decision-status-table.md`](reports/implementation/2026-11-18-decision-status-table.md).
- Approved rate-limit values for Decision 6: [`reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md`](reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md).
- Owner responses of 2026-11-17: [`reports/implementation/2026-11-17-owner-responses-and-authorizations.md`](reports/implementation/2026-11-17-owner-responses-and-authorizations.md).
