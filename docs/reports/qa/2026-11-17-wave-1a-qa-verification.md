# Wave 1a QA verification (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1176-1181 sha256 5f86b072b4a6df38dd9e47458cdc9c56119bda2f0b80ab3846dcb57fc844e31b -->
## Wave 1a QA verification (2026-11-17, independent re-run)

Executed and passed: backend `tsc --noEmit` exit 0; `eslint .` 0 errors, 1 existing warning; `vitest run` 15 files / 312 tests; integration on QA's own scratch PostgreSQL (127.0.0.1:54332, stopped afterwards) 3 files / 23 tests; `npm ls sharp` 0.35.5; `npm audit` 21 (runtime-only 3, no sharp advisory). Independent checks: `RATE_LIMIT_*` bad values fall back to defaults (300/20/30/60/120/600/20/300) and 0 no longer blocks requests; default general limiter first returns 429 at request 301 (Q1 stands); `TRUST_PROXY_HOPS` matrix confirmed against the built server (0 to 5 honored, anything else gives 0 with the warning; `" 2 "` and `02` give 2); 51 hostile and 9 valid harness URLs, no bypass (three odd inputs accepted but all resolve to 127.0.0.1; uppercase `LOCALHOST` rejected, fail-safe); migrate CLI refusals (no confirmation, wrong expected host with `--yes`, `host=` parameter) with the password never printed; advisory lock (second acquire fails fast, released after the holder is killed); error handler (corrupt, truncated and header-only gzip 400, unknown encoding 415, valid gzip passes, oversized 413, malformed JSON 400, no leakage); `sharp` loads (libvips 8.18.7) and resizes a generated image; lockfile: 29 `sharp`-related packages, only sharp-driven version change is `semver`.
Could not run: `--status` and the full apply path through the CLI (the app's Neon HTTP driver cannot reach a plain local PostgreSQL; apply coverage rests on the developers' pg-shim integration tests), the lock through a pooler or on Neon, `sharp` on linux/arm64, any OCI behavior.
Observations (none blocking): `MAX_UPLOAD_BYTES=0` makes every upload fail with 413 and `10abc` becomes 10 bytes (scheduled for Wave 3); `007` is accepted as 7 for `RATE_LIMIT_*`; `tests/` is still excluded from `tsc`; the CLI refusal paths have no CLI-level automated test.

<!-- END VERBATIM part 1 -->
