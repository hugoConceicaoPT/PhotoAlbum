# Decision 6: approved rate-limit values (recorded 2026-11-16)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 932-948 sha256 6cfb48787d485d76fba6e9d7dc331ec1099ed80cd735e0e2fdd59b9887347dbc -->
## Decision 6: approved rate-limit values (source: `docs/api/oci-object-storage-plan.md` section 9.2, read 2026-11-16)

Window for all limiters: 15 minutes, values env-overridable, in-memory per-replica store.

| Route class | Key | Limit |
|---|---|---|
| `GET /albums/summaries` | verified user ID | 120 |
| Other reads (`GET /albums`, `/collections*`, `GET /images/collection/:id`, `GET /images/:id`, `GET /me/consent`) | user | 600 |
| Image content `GET /images/:id/content` | IP before token, user after token | IP 6,000 / user 3,000 (route does not exist yet; Phase 2) |
| Upload | user | 30 requests (existing) plus 300-file budget |
| Writes (`POST/PUT/DELETE` on albums, collections, images) | user | 60 (existing) |
| Consent `POST` | user | 20 |
| General IP backstop | IP | 300 today; plan raises to 1,500 only once per-user limiters exist and the proxy IP is verified |
| Authentication failures (existing, 401 only) | IP | 20 |

Orchestrator interpretation to confirm with the owner: the general backstop stays at 300 in Phase 0 because the plan ties the raise to a verified proxy IP (Decision 8 Step C is not yet possible). The image-content limits wait for the Phase 2 route.

<!-- END VERBATIM part 1 -->
