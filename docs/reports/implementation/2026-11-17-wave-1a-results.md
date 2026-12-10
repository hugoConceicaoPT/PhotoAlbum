# Wave 1a results (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1182-1194 sha256 4789700a29a44c63036f9586dade65eb6cddb8dcaacebb9d18bd8eff91b90e4d -->
## Wave 1a results (Backend, 2026-11-17; developer's report, awaiting independent verification)

Cleanup fixes (owner approved 2026-11-17), each with tests:
- L1/Q4: `RATE_LIMIT_*` must be a digits-only integer of at least 1, otherwise the default is used. Before the fix a value of 0 BLOCKED every request (429, measured on the unfixed code), so QA's observation was right; Security's "fail-open" came from older express-rate-limit behavior and does not apply to the installed v8. The IP backstop stays at 300.
- L2/Q3: `TRUST_PROXY_HOPS` accepts digits only, 0 to 5 (cap of 5 is the agent's proposal); anything else gives 0 and the startup warning still prints. Step C is not implemented.
- L4: `validateAdminUrl` in the test harness allows only `postgres://` or `postgresql://`, local hosts, and the query parameters `sslmode`, `application_name`, `connect_timeout`; everything else (including `host`, `hostaddr`, `socket`, `service`, `options`) is rejected.
- L3: `npm run migrate` now needs `MIGRATE_EXPECT_HOST` matching the target, or `--yes`; a wrong expected host refuses even with `--yes`; it takes a transaction-level advisory lock so a second run fails fast. `--status` stays read-only. Names of the variable and flag are the agent's choice.
- Q2: body-parser errors with status 400 or 415 now return 400 "Bad request" or 415 "Unsupported content encoding or media type" with fixed messages (previously 500).
Dependencies: `sharp` 0.35.5 installed (`package.json` `^0.35.5`; 29 packages added, 0 removed; `semver` 7.7.3 to 7.8.6 because sharp requires `semver@^7.8.5`). OCI SDK NOT installed; vetting recommends `oci-objectstorage` and `oci-common` 2.145.0 in Wave 2a (51 packages, 0 audit findings in a scratch resolution, workload identity present in `oci-common`, nested `@types/node` 26 and old http libraries to check, no Node engines declared). Licenses: sharp Apache-2.0; libvips platform packages LGPL-3.0-or-later (dynamically linked; keep notices if node_modules is redistributed; a third-party notices file is advisable before shipping; not legal advice). Full write-up: `docs/dependency-vetting-phase1.md`.
Developer-reported checks: `tsc` exit 0; `eslint` 0 errors, 1 existing warning; `vitest` 15 files, 312 tests passed; integration (local scratch PostgreSQL 17, port 54331) 3 files, 23 tests passed; `sharp` smoke test on Windows x64 with Node 22.19.0 (libvips 8.18.7) used a generated image only; backend `npm audit` now reports 21 (the advisory database changed since Phase 0's 11; no advisory in the sharp tree; runtime-only 3: lodash via cloudinary, path-to-regexp, proxy-addr).
Not verified: `npm run migrate` apply path end to end (the app's Neon driver cannot reach a local PostgreSQL), the advisory lock through a pooler or on Neon, `sharp` on linux/arm64, any OCI behavior.
Other notes: `MAX_UPLOAD_BYTES` still uses the old lenient parser where 0 is accepted (out of scope, similar footgun). The seven `postgres.exe` processes seen running are the installed Windows service `postgresql-x64-17` (started 2026-11-16 23:39), not an agent's scratch cluster; leave them alone.

<!-- END VERBATIM part 1 -->
