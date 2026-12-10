# Phase 1 execution plan and status (2026-11-17)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1022-1049 sha256 9b34384187c638e23b18d903b819da8968c0603138a3ab8b287fffa5916a18c8 -->
## Phase 1 execution plan (waves; one Backend agent per wave where files overlap)

| Wave | Task | Decisions | Owner agent | Depends on | Review |
|---|---|---|---|---|---|
| 1a | Cleanup fixes L1, L2, L4, L3 guard, Q2, with tests | 6, 8, 10 | Backend | none | Security, QA |
| 1a | Vet `sharp` and the OCI SDK (version, Node and platform compatibility, bundled libvips and other licenses, advisories); install `sharp` only if clean | 3, 4 | Backend | none | Security |
| 1b | Inspect how Stack Auth exposes email-verification status (read-only; no dashboard changes) | 19 | Security | none | Orchestrator |
| 2a | Storage interface plus in-memory adapter; OCI adapter prepared with no invented values and no claim of OCI testing | 4 | Backend | 1a vetting | Security, QA |
| 2b | Consent plumbing (versioned records, history kept, no enforcement, no auto-acceptance) | 21 | Backend | none (parallel with 2a) | Security, QA |
| 3 | Multer limits, content validation and the `sharp` pipeline (320 thumbnail, 960 preview, sanitized original, EXIF/GPS removal) | 3, 7 | Backend | 2a | Security, QA |
| 3 | Private photo-delivery token and revocation DESIGN document (no implementation) | 1 | Backend, then Security agreement | 2a | Security |
| 4 | Email-verification enforcement on uploads | 19 | Backend | 1b, 3 | Security, QA |
| 5 | Remove Cloudinary integration and dependency (never delete external resources) | 2 | Backend | 3 verified by QA | Security, QA |

Frontend has no Phase 1 task (Phase 3). QA verifies each wave independently before the next dependent wave starts.

## Phase 1 status

| Wave | Status |
|---|---|
| 1a | Implemented and reviewed 2026-11-17 (unstaged). Independent QA: no defects, no contradictions with the developer's report. Security: no Critical or High; small open items (L-1 to L-6, M-A) awaiting owner approval. See "Wave 1a results", "Wave 1a Security review" and "Wave 1a QA verification". |
| 1b | Inspection complete 2026-11-17 (read-only); see "Decision 19 findings" below. Enforcement (wave 4) not started and gated on an owner choice. |
| 2a | Implemented 2026-11-17 (unstaged); Reviewed 2026-11-17: QA reproduced the developer's results and found one Low defect (D1); Security found no Critical or High (M-1, M-2 Medium). See "Wave 2a results", "Waves 2a and 2b Security review" and "Waves 2a and 2b QA verification". Owner confirmation needed on the object-key layout. Real OCI integration is NOT tested and not claimed. |
| 2b | Implemented 2026-11-17 (unstaged); Reviewed 2026-11-17: QA reproduced the developer's results (91 of 92 of its own independent tests passed; the one failure is the Wave 2a defect D1); Security found no Critical or High (M-3 Medium needs an owner decision). See "Wave 2b results", "Waves 2a and 2b Security review" and "Waves 2a and 2b QA verification". Follow-up done 2026-11-17: `PRIVACY_VERSION` setting added to `config/env.ts` (no default; unset, blank or invalid means not configured, invalid warns without echoing the value) and wired at `app.ts`; developer reports integration 4 files / 37 tests on the final consent test file, `tsc` clean, `eslint` 0 errors, full `vitest` 19 files / 391 tests. Not set in any real environment. |
| 3a | Implemented (unstaged) but NOT ACCEPTED: Security and QA reviews were stopped early at the end of the day, see "Wave 3a review outcome" (blocker F-A, plus F-B, F-D, F-E, F-F). See also "Wave 3a results". One approved value does not work: Multer's `headerPairs: 20` has no effect (F1), owner and Security decision needed. Not wired to storage or the database; Cloudinary still the upload target. |
| 3b | Design proposal written 2026-11-17 and amended the same day for Security R1 to R8: `docs/api/photo-delivery-token-design.md` (no code). Security confirmed Revision 2 (approved for implementation subject to owner answers, the M-1 and R4 prerequisites and findings N1 to N11); Revision 3 written 2026-11-17 applying N1 to N11 (stream pools 16 per user plus a bounded wait queue, 128 global, originals a separate pool of 2 per user and about 16 global, 48 per IP after Step C; deadlines 60 s and 300 s; replay cap 30 per photo with a 9,000 uid-only backstop; claims all required; `uid` restricted to `[A-Za-z0-9_-]{1,64}` so minting fails closed otherwise; 5 s lifetime tolerance), Security confirmation of Revision 3 not yet requested. Open caveats: the Stack user-id format is unverified against the restricted `uid` charset, and IPv6 /64 keying in the installed express-rate-limit is unverified. All numbers are assumptions to tune under load. Not approved; no delivery implementation until the owner answers the open questions (now OQ-1 to OQ-21; new: OQ-20 replay-limiter choice, OQ-21 stream-cap and deadline numbers) and Backend and Security agree. Three numbers in the amendment are the author's assumptions needing approval: per-user stream cap 8, replay cap 60 for option (b), and the uid-only backstop for option (a). |
| 4 to 5 | Not started |

<!-- END VERBATIM part 1 -->
