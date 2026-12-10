# Phase 0 Security review (2026-11-16)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 965-981 sha256 f56913d017f20fab137d97dacb41a83467273bddd039cb9bf955b8869223aa0f -->
## Phase 0 Security review (2026-11-16, read-only; code reading and local `npm audit`/`npm ls`, no live runs)

Result: no Critical or High findings in the Phase 0 code. Ownership SQL (5), per-user rate-limit keying and ordering (6), trust-proxy handling (8 Step B), migration gating (10), dependency lockfile diffs (9, 18, 24, 25), e2e isolation (18) and the six deletions (14) were confirmed by reading the code. Not verified by Security: live behavior, test counts, `frontend/src`, `lib/stackAuth.ts`, album routes.

| ID | Severity | Finding | Status |
|---|---|---|---|
| M1 | Medium | `.mcp.json` runs `npx -y @figwright/mcp@latest` (unpinned, with Figma write tools). CLAUDE.md section 16 needs owner approval for MCP changes. | Owner action: confirm approval and pin a version. Not touched by agents. |
| M2 | Medium | Remaining runtime advisories, backend: `proxy-addr` (critical, only relevant if CIDR trust is chosen), `path-to-regexp` (high, ReDoS, fixed route patterns only), `lodash` (high, via `cloudinary`, goes away with Cloudinary removal). Frontend: 27 runtime-tree advisories in the Stack Auth SDK tree, browser relevance untriaged. | Open. Needs targeted updates, not `--force`. |
| L1 | Low | A rate-limit env var set to `0` disables that limiter (fail-open on misconfiguration). | Open. Proposed fix: require 1 or more, else use the default. |
| L2 | Low | `TRUST_PROXY_HOPS` accepts loose values such as `2abc` and has no upper bound. | Open. Proposed fix: strict digits and a small cap. |
| L3 | Low | `npm run migrate` loads `.env` implicitly with no target confirmation and no advisory lock. | Open, optional. |
| L4 | Low | Integration-test harness host check can be bypassed through connection-string query parameters (for example `?host=`). | Open. Proposed fix: reject `host`/`hostaddr`/`socket` parameters. |
| L5 | Low | Upload and delete leave orphaned Cloudinary objects if the owner-scoped DB step fails. | Transitional. Resolve with the storage adapter and outbox (Phase 1/2). |
| I1 | Info | `GET /images/:id` is in the Decision 6 table but the route does not exist. | No action; table is ahead of code. |

Outstanding risks: limiters are per replica and reset on restart (accepted); IP limits are not trustworthy behind a load balancer until Decision 8 Step C and the owner's topology answers.

<!-- END VERBATIM part 1 -->
