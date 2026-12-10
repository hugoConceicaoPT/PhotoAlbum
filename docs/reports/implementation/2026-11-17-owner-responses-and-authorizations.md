# Owner responses and authorizations (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1011-1021 sha256 b524eb466214488216a0a9b248f42e41ec68f4159972f23410f8609493632a61 -->
## Owner responses and authorizations (2026-11-17)

Original decisions above are unchanged. These responses answer the open items from the Phase 0 report.

1. **Q1, general per-IP backstop: APPROVED to stay at 300 requests per 15 minutes. Do not raise to 1,500.** Keep the approved per-user limits. The photo-content endpoint (Phase 2 route) must stay excluded from the general IP limiter. Verify client-IP handling and proxy configuration, and test legitimate users behind shared IPs (QA). Known consequence (QA finding Q1): from one IP the per-user read limit of 600 cannot be reached, and users behind one NAT share the 300 bucket; this is accepted for now.
2. **`.mcp.json`: the owner made the change; preserve it.** Owner approved pinning the Playwright MCP server to a specific tested version. Orchestrator inspection (2026-11-17): the Playwright entry is ALREADY pinned (`@playwright/mcp@0.0.85`, which is also the npm `latest` tag). `npx -y @playwright/mcp@0.0.85 --version` printed `Version 0.0.85` and exited 0. No change made. The only unpinned server is Figwright (`@figwright/mcp@latest`; npm shows 0.7.0). Pinning Figwright was NOT part of the owner's approval and was not done; owner to say whether to pin it.
3. **Backend cleanup fixes: APPROVED, narrowly scoped.** Security L1 (rate-limit value 0), L2 (`TRUST_PROXY_HOPS` parsing and cap), L4 (test-harness host check), the optional `npm run migrate` target confirmation guard (L3), and QA Q2 (bad gzip body returns 500 instead of 400), each with tests. Security reviews; no unrelated refactoring.
4. **Decision 27: inspection only; no history rewrite or force-push without explicit approval.** Inspection result stands (see status table): the three files are byte-identical to `frontend/public/image1.jpg` and `image5.png` as committed in 9054ca4; no metadata; present on `origin/main` and `origin/feature/frontend_page_Albuns`; removed from `origin/dev` tip. Orchestrator check: no Git tags exist; branches are `dev`, `main`, `feature/frontend_page_Albuns` and their `origin/` counterparts. Pixel content (people, brands, privacy) has NOT been assessed, because viewing the images would send them to a model service. The owner must view the files locally. Current recommendation: leave history unchanged unless that check shows personal or sensitive content. A detailed rewrite plan is prepared only if the owner's check or a later decision calls for it.
5. **Phase 1: APPROVED.** See the Phase 1 plan below. Backend and Security must agree the photo-delivery token design before it is implemented (delivery itself is Phase 2).
6. **Execution rules:** no staging, commits or pushes; preserve all uncommitted work; no Kubernetes, OCI provisioning, IAM, GHCR, deployment, CI/CD or production operations; no migration against a non-local database or external service configuration change without explicit owner authorization.

<!-- END VERBATIM part 1 -->
