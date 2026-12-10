> **Moved 2026-12-10.** Original location: `docs/end-of-day-report-2026-11-18.md`. The content below this notice is unchanged, including file paths that were valid when it was written (old-to-new path map: [reports README](../README.md)). 

# End-of-day report, 2026-11-18

Covers work since the previous report (`docs/end-of-day-report-2026-11-15.md`): Phase 0 (2026-11-16), Phase 1 waves 1a to 3b (2026-11-17), and the end-of-day wrap-up. Source of truth for decisions and evidence: `docs/decisions.md` (status table "Decision status as of 2026-11-18" and the per-wave sections). Nothing is staged, committed or pushed. Everything below that says "passed" was actually run; "developer-reported" means not independently re-run.

## 1. Work completed

Frontend
- Font changed to Plus Jakarta Sans, amber to `#E39A3B`, and font sizes, line heights and letter spacing moved to centralized tokens from the Figma frames (Home, Login, Registar desktop and mobile where read). Visual comparison against `assets/` at 1280 and 390 was not done.
- `@stackframe/stack` removed (unused; audit 43 to 40 reproduced). Six unreferenced files deleted from `frontend/public/`.
- Playwright and axe added (`@playwright/test` 1.65.1, `@axe-core/playwright` 4.14.0): 16 e2e tests passed (Chromium, desktop and mobile, axe clean) with a stubbed Stack package and a mocked API.
- No frontend work on Phase 1 (frontend tasks start in Phase 3).

Backend
- Phase 0: owner-scoped SQL for delete image, add image and insert collection; per-user rate limiters; trusted-proxy Step B (warning); `body-parser` 2.2.0 to 2.4.0; ESLint repaired; ordered, tracked, guarded and locked migrations.
- Phase 1: cleanup fixes (rate-limit values, `TRUST_PROXY_HOPS` parsing, test-harness check, migrate guard and lock, bad gzip 400); `sharp` 0.35.5; storage abstraction, in-memory adapter and OCI adapter with the OCI SDK 2.145.0; consent plumbing (migration 006, API, `PRIVACY_VERSION`); upload limits, content validation and the image pipeline (Wave 3a, not accepted).

Authentication
- Read-only inspection of Stack Auth email verification: a signed `email_verified` claim is likely available but unconfirmed against a real token; nothing implemented. Non-secret Hexclave configuration recorded (section 5).

OCI Object Storage preparation
- `PhotoStorage` interface, in-memory adapter (blocked in production by name only, see M-1), OCI adapter using put, get, head and delete only (no pre-authenticated requests, no public URLs), configuration only from environment variables with no defaults. OCI tests are SIMULATED. Real OCI untested.

Figma
- No Figma writes this period. Figwright connected only intermittently. The password-recovery page (decision 20) and the signed-in header and mobile menu frames (decision 22) were not built.

Security
- Reviews of Phase 0, Wave 1a, Waves 2a and 2b, the token design (and its Revisions 2 and 3), and a partial review of Wave 3a; the Decision 27 Git-history inspection; the email-verification inspection.

QA
- Independent re-runs for Phase 0, Wave 1a, Waves 2a and 2b; a partial run for Wave 3a; the Playwright and axe setup.

## 2. Current project status

- What works (verified by an independent re-run): the backend type-check, lint, unit tests and local-database integration tests as of Waves 2a and 2b (391 unit tests, 37 integration tests); ownership isolation; rate limits on existing routes; migrations on throwaway local PostgreSQL databases; consent API; `sharp` loads; frontend type-check, lint, 123 unit tests, build and 16 e2e tests.
- Developer-reported only (not independently verified): Wave 3a (518 unit tests, upload limits, image pipeline, memory numbers).
- Incomplete: private photo delivery (design only), storage wiring into uploads and the database, thumbnails and previews stored, Cloudinary removal, aggregate albums endpoint changes, Criar coleção, email-verification enforcement, password recovery, signed-in header and mobile menu, demo assets, empty tiles, alt text, deprecated-route removal.
- Frontend and backend integration is NOT verified end to end. The e2e tests use a stubbed Stack package and a mocked API. Backend tests use a test verifier and either mocks or a local PostgreSQL through a `pg` adapter, because the app's Neon HTTP driver cannot reach a plain local PostgreSQL. No real browser to real backend to real database run, no real Stack token, no Neon, no real OCI, no Cloudinary call by any test.

## 3. Decisions

See the table "Decision status as of 2026-11-18" in `docs/decisions.md` (27 rows with status and evidence). Summary: implemented and independently verified: 5, 9, 14, 18, 24, 25 (and 10 locally); partial: 1 (design only), 3, 4, 6, 7, 8, 15, 21; pending: 2, 11, 12, 13, 16, 17, 20, 22, 26; owner action: 19, 23, 27 (and 4, 7, 8, 10, 21 parts).

## 4. Outstanding issues and risks

- Authentication / Hexclave: configuration not confirmed (API base URL, project ownership, publishable key, trusted domains, callbacks); `email_verified` claim unverified; `STACK_API_URL` default is the old Stack Auth URL.
- Database migrations: 006 and the earlier ones run only on local scratch databases; Neon dev status unknown; deploy 006 together with the matching backend (old consent code fails with 500 after 006, new code fails before 006); `lock_timeout` advisable; consent history is deleted on account deletion (retention decision).
- Photo uploads and processing (Wave 3a, not accepted): F-A header-check availability issue (blocker), F-B timeouts and disconnects, F-C memory (535 MB peak measured by Security; size containers about 1.5 to 2 GiB or run one job), F-D unbounded shared queue, F-E ownership check after Multer, F-F output size cap, F-G crash leftovers, F1 `headerPairs` not enforceable (accept and document recommended), QA D2 doc mismatch; most content, bomb, polyglot and metadata checks never independently run by QA.
- Private photo access: design Revision 3 approved by Security conditionally for Revision 2; Revision 3 not yet re-confirmed; no code; 21 open owner questions; prerequisites M-1 and R4 not done; ingress must not log the token query parameter (owner infrastructure item).
- OCI adapter: real behavior untested (authentication, permissions, 404 versus not-authorized, streaming, early destroy, stream-length handling); key layout and variable names unconfirmed; M-1 memory-driver guard fails open; M-2 overwrite permission.
- Rate limiting: per-replica memory limiters; general IP backstop stays 300, so per-user read limit 600 is unreachable from one IP; image-content limiter not built.
- Proxy configuration: `TRUST_PROXY_HOPS` 0 with a warning; Step C needs the seven topology answers; production IP limits unreliable behind a load balancer until then.
- Security: runtime advisories `proxy-addr` (critical, CIDR case), `path-to-regexp`, `lodash` (via Cloudinary); backend audit 21 (3 runtime), frontend audit 40 (27 runtime-tree, untriaged); `.mcp.json` runs `@figwright/mcp@latest` unpinned (Playwright MCP already pinned at 0.0.85); M-3 `placeholder-0` consent counts as accepted; migrate-guard findings L-1 to L-4 open; Windows PostgreSQL service on this machine is not an agent's process.
- Accessibility: axe clean on four pages in two viewports with mocks only; no keyboard, focus, screen-reader or real-data checks; decisions 16, 17 and 22 not implemented.
- Responsive design: e2e checks for horizontal overflow at 1280 and 390 only; the new font runs wider than the old one, wrapping not visually compared.
- Missing routes and screens: Criar coleção, password recovery (Stack handler pages exist), signed-in header and mobile menu, photo viewer and delivery route, email-verification UI, demo assets, consent screens beyond the existing gate; the dashboard has no design.

## 5. Hexclave configuration (non-secret, supplied by the owner)

- Project ID: `6d19fd56-4dcf-4587-b815-974931992f19`
- Frontend URL: `http://localhost:5173`
- Backend API URL: `http://localhost:5000`
These were recorded only; no `.env` file or code was changed. Remaining non-secret values to provide or confirm: the authentication API base URL (backend `STACK_API_URL`) and issuer/JWKS pattern; that the project ID belongs to the service `@stackframe/react` talks to; the publishable client key for the frontend (`VITE_STACK_PUBLISHABLE_CLIENT_KEY`, entered by the owner); trusted domains and redirect, OAuth and email-verification callback URLs; `CORS_ALLOWED_ORIGINS=http://localhost:5173`; `TERMS_VERSION` and `PRIVACY_VERSION`; OCI namespace, bucket, region, identity and IAM permissions; proxy-topology answers. Never share secret server keys, client secrets or tokens.

## Dependencies

Added: backend `sharp` 0.35.5 (+29 packages, `semver` 7.7.3 to 7.8.6), `oci-objectstorage` and `oci-common` 2.145.0 (+45), `typescript-eslint` 8.73.0, `@eslint/js` 9.39.5, `globals` 17.14.0; frontend `@playwright/test` 1.65.1, `@axe-core/playwright` 4.14.0 (`axe-core` 4.14.1). Updated: `body-parser` 2.2.0 to 2.4.0 (with `http-errors` 2.0.1, `iconv-lite` 0.7.3, `raw-body` 3.0.2, `type-is` 2.1.0). Removed: frontend `@stackframe/stack` (with `next` 16.0.1 and `sharp` 0.34.4 transitive). `cloudinary` still present.

## Git state

Branch `dev`, latest commit `6dc45aa`, nothing staged. Working tree: 33 modified, 6 deleted (`frontend/public` files), 36 untracked entries (new backend modules, tests, docs, `frontend/e2e/`, `frontend/playwright.config.ts`, `docs/decisions.md`, two Figma skill folders). The owner's changes to `CLAUDE.md`, `.mcp.json`, agent and skill files are preserved. `backend/uploads` holds only `.gitkeep`. Scratch PostgreSQL clusters were stopped; their data directories remain in the session scratchpad.
