# Wave 1a Security review (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1195-1216 sha256 0aaa87fbca7aee2c1023b400236a2b8731cdf43741791a06d11a1fe481b72559 -->
## Wave 1a Security review (2026-11-17, read-only; code reading, local `npm audit`/`npm ls`, a 21-URL experiment; no tests re-run)

Result: no Critical or High findings in the Wave 1a code. No bypass found in the env parsing, the error handler or the test-harness URL validator.

| ID | Severity | Finding | Status |
|---|---|---|---|
| M-A | Medium (carry-over) | Runtime advisories unchanged from Phase 0 M2: `proxy-addr` 2.0.7 (critical, fixed in 2.0.8; matters only if CIDR trust is chosen), `path-to-regexp` 8.3.0 (high, fixed in 8.4.0; fixed route patterns only), `lodash` (via `cloudinary`, goes away in Wave 5). Proposed fix: targeted `npm update proxy-addr path-to-regexp`, not `--force`. | Needs owner approval. |
| L-1 | Low | Migrate guard matches host (or host:port) only, not the database name; cannot catch "right server, wrong database". Fix: also accept `host:port/database`. | Open. |
| L-2 | Low | Percent-encoded hosts (for example `localhost%2Eevil.example`) print differently from the host the driver connects to. Accidental-only. Fix: reject `%` in the host or decode before display and comparison. | Open. |
| L-3 | Low | A lost advisory lock only prints a warning; remaining migrations continue unprotected (disclosed in docs). `pg.Client` has no connect timeout. Fix: abort on lost lock, add a timeout. | Open. |
| L-4 | Low | `MIGRATE_EXPECT_HOST` is also read from `backend/.env` (the DB module loads dotenv), so setting it there makes the guard confirm itself. Fix: document that it must be set on the command line or shell only. | Open. |
| L-5 | Low | `MAX_UPLOAD_BYTES` still uses the lenient parser (accepts 0 and half-parsed values, no ceiling). Fix in Wave 3 with the Multer limits work, strict digits-only parser with a cap. | Scheduled for Wave 3. |
| L-6 | Low | `positiveIntFrom` has no upper bound, so a huge value effectively disables a limiter. Optional cap. | Open, optional. |
| I-7 | Info | Backend audit 11 to 21: 18 are dev-tooling only (typescript-eslint tree, the vitest/vite/picomatch chain, `brace-expansion`, `minimatch`, `js-yaml`, `flatted`, `ajv`, `diff`, `@humanfs/node`); only the three M-A advisories are runtime. The automatic fix for the vitest chain is a major downgrade to `vitest@3.1.4`: do not apply it. No advisory is in the `sharp` tree. | Recorded. |
| I-8 | Info | `docs/dependency-vetting-phase1.md` is accurate on `sharp`, but imprecise in four places: "one line added" counts only the sharp increment (HEAD also differs by three devDependencies and two scripts); the 11 to 21 note can now be closed; it lists `tslib` and `detect-libc` licenses though neither was newly added; OCI SDK claims were not re-verified (the doc itself marks install scripts as not fully verified). | Doc corrections pending. |

Lockfile: the `sharp` part is exactly 29 packages (`sharp`, `@img/colour`, `@emnapi/runtime`, 10 libvips platform packages, 16 `@img/sharp-*`); `semver` 7.7.3 to 7.8.6 confirmed; every added package resolves to registry.npmjs.org with an integrity hash; none has an install script; licenses Apache-2.0, MIT, BlueOak-1.0.0 and LGPL-3.0-or-later (libvips platform packages), no GPL. The `@img/sharp-wasm32` package embeds LGPL code statically; relevant only if that variant is ever shipped (the Linux target uses the shared libvips packages). Not legal advice; owner to confirm obligations.

Pre-existing, out of scope (noted by Security): no `res.headersSent` guard in `errorHandler`; the 500 path logs the full error object (database errors can carry row detail); other 4xx statuses (for example 431) still return 500; 400/415 are no longer logged, so malformed-body abuse leaves no trace except the limiters.

Not reviewed: routes, `lib/stackAuth.ts`, frontend, models, test file contents, `userRateLimit.ts`, any live run, Neon, OCI.

<!-- END VERBATIM part 1 -->
