# Architecture decision records

One ADR per owner decision, recording why a choice was made. ADR-001 to ADR-027 correspond to Decisions 1 to 27 in [`../decisions.md`](../decisions.md), which remains the owner's original record and is unchanged. ADR-028 to ADR-035 record later owner decisions that were not numbered in `decisions.md`.

Rules: an ADR says why; the how is in [concepts](../concepts/README.md), what is open is in the task ledger (`docs/agent-work/current-tasks.md`), what was checked is in [reports](../reports/README.md). **Accepted** means the owner approved the direction; it does not mean the work is implemented (each ADR quotes the implementation status of 2026-11-18). **Proposed** means no approval to implement is implied. IDs are never reused.

| ADR | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-temporary-photo-url-strategy.md) | Temporary photo URL strategy | Accepted |
| [ADR-002](ADR-002-existing-cloudinary-photos.md) | Existing Cloudinary photos | Accepted |
| [ADR-003](ADR-003-image-processing-with-sharp.md) | Image processing with sharp | Accepted |
| [ADR-004](ADR-004-oci-values-and-permissions.md) | OCI values and permissions | Accepted |
| [ADR-005](ADR-005-f5-and-f4.md) | F5 and F4: owner-scoped image and collection operations | Accepted |
| [ADR-006](ADR-006-per-user-rate-limiting.md) | Per-user rate limiting | Accepted |
| [ADR-007](ADR-007-multer-limits-and-content-validation.md) | Multer limits and content validation | Accepted |
| [ADR-008](ADR-008-trusted-proxy-topology.md) | Trusted proxy topology | Accepted |
| [ADR-009](ADR-009-targeted-body-parser-security-update.md) | Targeted body-parser security update | Accepted |
| [ADR-010](ADR-010-database-migrations.md) | Database migrations | Accepted |
| [ADR-011](ADR-011-aggregate-albums-endpoint-defaults.md) | Aggregate albums endpoint defaults | Accepted |
| [ADR-012](ADR-012-retiring-legacy-image-fields.md) | Retiring legacy image fields | Accepted |
| [ADR-013](ADR-013-sample-photo-licensing.md) | Sample photo licensing | Accepted |
| [ADR-014](ADR-014-existing-files-in-frontend-public.md) | Existing files in frontend/public | Accepted |
| [ADR-015](ADR-015-upload-flow.md) | Upload flow | Accepted |
| [ADR-016](ADR-016-empty-tile-style.md) | Empty-tile style | Accepted |
| [ADR-017](ADR-017-optional-alt-field-on-images.md) | Optional alt field on images | Accepted |
| [ADR-018](ADR-018-playwright-and-axe-in-package-json.md) | Playwright and axe in package.json | Accepted |
| [ADR-019](ADR-019-email-verification.md) | Email verification | Accepted |
| [ADR-020](ADR-020-password-recovery-proposal.md) | Password recovery proposal | Proposed (deferred) |
| [ADR-021](ADR-021-terms-and-privacy.md) | Terms and Privacy | Accepted |
| [ADR-022](ADR-022-signed-in-header-and-mobile-account-menu.md) | Signed-in header and mobile account menu | Accepted (subject to design review) |
| [ADR-023](ADR-023-stack-auth-owner-checks.md) | Stack Auth owner checks | Accepted |
| [ADR-024](ADR-024-remove-unused-stackframe-stack.md) | Remove unused @stackframe/stack | Accepted |
| [ADR-025](ADR-025-backend-eslint-configuration.md) | Backend ESLint configuration | Accepted |
| [ADR-026](ADR-026-deprecated-user-specific-routes.md) | Deprecated user-specific routes | Accepted |
| [ADR-027](ADR-027-three-uploaded-files-in-git-history.md) | Three uploaded files in Git history | Proposed (deferred) |
| [ADR-028](ADR-028-general-per-ip-rate-limit-stays-at-300.md) | General per-IP rate limit stays at 300 per 15 minutes | Accepted |
| [ADR-029](ADR-029-figwright-is-the-exclusive-figma-integration.md) | Figwright MCP is the exclusive Figma integration | Accepted |
| [ADR-030](ADR-030-agent-operating-model.md) | Agent operating model: two-stage orchestration, routing, ledger and unified report | Accepted |
| [ADR-031](ADR-031-agent-safeguards-permissions-and-hooks.md) | Agent safeguards: permission rules and hooks | Accepted |
| [ADR-032](ADR-032-agent-model-routing.md) | Agent model routing | Accepted |
| [ADR-033](ADR-033-caveman-agent-communication-only.md) | Caveman for agent communication only | Accepted |
| [ADR-034](ADR-034-ponytail-pilot-frontend-and-backend.md) | Ponytail pilot for Frontend and Backend only | Accepted (pilot, reversible) |
| [ADR-035](ADR-035-figma-design-direction-decisions-2026-11-15.md) | Figma design direction decisions of 2026-11-15 | Proposed |
