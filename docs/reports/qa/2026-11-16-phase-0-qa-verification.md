# Phase 0 independent QA verification (2026-11-16)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 982-1010 sha256 b4994c0887cf1a7726ee54355d9ad125e65b1029e0eb769ecb18eb8926180929 -->
## Phase 0 independent QA verification (2026-11-16)

QA re-ran everything itself (no source, test or doc changes; local scratch PostgreSQL only; `backend/.env` not read; no command rejected).

Executed and passed:
- Backend: `tsc --noEmit` exit 0 (tests excluded from tsconfig); `eslint .` exit 0, 0 errors, 1 warning, 45 files linted (17 under `tests/`); `vitest run` 11 files / 256 tests; `test:integration` 2 files / 19 tests (8 migration, 11 ownership); `npm ls body-parser` 2.4.0; `npm audit` 11 (1 low, 2 moderate, 7 high, 1 critical).
- Frontend: `tsc` exit 0; lint exit 0; `npm test` 15 files / 123 tests; `npm run build` exit 0 (chunk-size warning only); `npm run test:e2e` 16 passed, 0 failed (Chromium, desktop and mobile, axe clean); `@stackframe/stack` absent, `@stackframe/react@2.8.48` present.
- Decision 5: 40 HTTP checks against a real migrated local PostgreSQL, 0 failed (Bob cannot create, upload to, or delete in Alice's data even with forged owner fields; unauthenticated requests get 401; Alice's own operations work).
- Decision 6: 44 checks, 0 failed; defaults match the approved table; 429 with `RateLimit`, `RateLimit-Policy` and `Retry-After`; window reset; second user on the same IP unaffected; no shared anonymous bucket.
- Decision 8 Step B: built server really prints the warning at 0 hops and not at 1 hop.
- Decision 10: fresh DB applies 5, second run applies 0, legacy DB adopted with data kept, failure then resume works, server startup creates 0 tables. A mid-sequence failure is covered only by the developers' integration test.
- Decision 9: 413 for oversized JSON, 400 for malformed JSON.
- Decision 14: six files gone, no code references.

Not run by design: Neon, shared, staging or production databases, real OCI, real Stack sign-in, Google OAuth, exploit tests for the three body-parser advisories.

QA observations:
| ID | Severity | Observation | Status |
|---|---|---|---|
| Q1 | Medium (design) | The IP backstop of 300 per 15 min counts all requests, so the per-user read limit of 600 is unreachable from one IP (first 429 at request 301). Users behind one NAT share the 300 bucket. Summaries 120, writes 60, consent 20 and uploads 30 are reachable. | Owner decision needed: the plan ties raising the backstop to a verified proxy IP. |
| Q2 | Low | Bad gzip body (and other body-parser errors carrying status 400/415) returns 500 instead of 400. | Open. |
| Q3 | Low | `TRUST_PROXY_HOPS` parsing is lenient (same as Security L2). | Open. |
| Q4 | Low | `RATE_LIMIT_*=0` blocks every request (QA observed 429 on the first call); Security observed fail-open in an isolated check. Either way it is misconfiguration-sensitive (Security L1). | Open; the two reports differ on direction, to be settled by the fix and a test. |
| Q5 | Info | Auth-failure limiter is per IP: 20 bad tokens block a valid user on that IP. | Known design. |
| Q6 | Info | express-rate-limit logs an X-Forwarded-For `ValidationError` on each request behind a real proxy at 0 hops. | Resolves with Step C. |
| Q7 | Info | Gaps: tests excluded from `tsc`; no automated test of the real startup warning, body-parser error mapping, hop-count bounds, or the default 120/600/300 interplay. | Open. |

---

<!-- END VERBATIM part 1 -->
