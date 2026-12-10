# Decision status as of 2026-11-18

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1258-1290 sha256 c1f1829f4ed63902f043f6f30379aa28f506d77a864fe63d04839f7a00c7b301 -->
## Decision status as of 2026-11-18 (Orchestrator; approval does not mean implementation is complete)

Legend: Implemented (code present and reported passing; "verified" means an independent QA re-run), Partial, Pending (not started), Blocked (waiting on someone), Owner action.
| # | Decision | Status | Evidence and what remains |
|---|---|---|---|
| 1 | Photo delivery by short-lived tokens, thumbnails | Partial (design only) | Token design Revision 3 written; Security approved Revision 2 conditionally. No code. Needs owner answers (OQ-1 to OQ-21), storage guard fix M-1, `StorageError` fix R4, Security check of Revision 3. |
| 2 | Discard Cloudinary photos | Pending | Cloudinary still in `package.json` and the upload route (only sanitized copies are uploaded now). Removal planned for Wave 5 after the new pipeline is verified. No external Cloudinary deletion. |
| 3 | `sharp` image processing | Partial | `sharp` 0.35.5 installed and vetted and verified loading; pipeline module built (320x320 thumbnail, 960 px preview, sanitized original, metadata removal). Developer tests only; independent Security and QA review of Wave 3a incomplete. Not wired to storage or the database. |
| 4 | OCI values (in-memory now) | Partial, Blocked on owner for real OCI | Storage interface, in-memory adapter, OCI adapter (simulated tests only), OCI SDK 2.145.0 installed; verified by QA. Real OCI untested; owner must supply namespace, bucket, region, identity, IAM. Key layout and variable names need owner confirmation. Storage not wired to uploads. |
| 5 | F5 and owner-scoped `addImage` / `insertCollection` | Implemented, verified locally | QA: 40 HTTP checks on a local PostgreSQL. Not run on Neon. F5 test 6 not applicable until a storage adapter and outbox exist. |
| 6 | Per-user rate limiting | Partial | Verified for existing routes; backstop stays 300 (owner-approved). Image-content limiter not built (route does not exist). |
| 7 | Multer limits and content validation | Partial, Owner action | Implemented with approved values; `headerPairs: 20` cannot be enforced (F1) and needs an owner decision; independent QA and Security of Wave 3a incomplete. |
| 8 | Trusted proxy | Partial, Blocked on owner | Step B implemented and verified. Step C (refuse to start) needs the seven topology answers. Production rate limiting not confirmed. |
| 9 | `body-parser` update | Implemented, verified | 2.2.0 to 2.4.0; advisories gone from audit. |
| 10 | Migrations run manually | Implemented locally, Owner action | Ordered, tracked, guarded, locked; no run on startup. Verified on local scratch PostgreSQL only; Neon, shared, production not run. |
| 11 | Aggregate albums endpoint defaults | Pending | Not changed. Depends on token design, pipeline and storage wiring. |
| 12 | Retire legacy image fields (deprecate only) | Pending | Deprecation planned in the token design; no code or docs marking yet. No removal without owner approval. |
| 13 | Sample photo licensing | Pending | Not started (Frontend, Phase 3). |
| 14 | Remove `frontend/public` files | Implemented, verified | Six files deleted (unstaged); history untouched. |
| 15 | Upload flow (API first, then Criar coleção) | Partial | API hardening in Wave 3a (developer-tested); no Criar coleção frontend; real browser-to-backend upload not verified. |
| 16 | Empty-tile style | Pending | Not started. |
| 17 | Generated `alt` text | Pending | Not started. |
| 18 | Playwright and axe | Implemented, verified | 16 e2e tests passed; zero axe violations (Chromium; stubbed Stack and mocked API). |
| 19 | Email verification for uploads | Pending, Owner action | Inspection done (signed `email_verification` claim likely available, unconfirmed). Owner smoke test and a go-ahead on timing needed. |
| 20 | Password recovery proposal | Pending, Blocked | Figma page not created (Figma tooling unreliable). No UI. |
| 21 | Terms and Privacy consent | Partial (plumbing done), Owner action | Migration 006 and API verified locally; no enforcement. Owner must supply text, versions, effective dates, re-acceptance rules; M-3 placeholder decision pending. |
| 22 | Signed-in header and mobile menu | Pending | Figma proposal frames not built; nothing implemented. |
| 23 | Stack Auth owner checks | Owner action | Unverified; owner has not reported results. |
| 24 | Remove `@stackframe/stack` | Implemented, verified | Audit 43 to 40 reproduced. |
| 25 | Backend ESLint repair | Implemented, verified | `eslint .` exit 0 (1 existing warning). |
| 26 | Remove deprecated `/user/:userId` routes | Pending | Not started; needs frontend migration first. |
| 27 | Three files in Git history | Pending, Owner action | Inspection done; owner to view the files; no rewrite. |

<!-- END VERBATIM part 1 -->
