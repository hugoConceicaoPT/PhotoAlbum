# Documentation migration report (2026-12-10)

## 1. Objective

Organize the PhotoMemory documentation into `adr/`, `concepts/`, `bugs/`, `reports/` and `archive/` without changing application code, settings, hooks, MCP configuration, `CLAUDE.md` or Git history. Owner decisions that shaped the work: option B for the `decisions.md` appendix (moved verbatim, decision section kept); `docs/api/` kept; `docs/end-of-day-report-2026-11-15.md` excluded; the task ledger stays at `docs/agent-work/current-tasks.md` (decided 2026-12-10, so no `docs/tasks/` folder and no `CLAUDE.md` change were needed).

## 2. What changed

- `docs/decisions.md`: lines 1 to 923 (Decisions 1 to 27) are unchanged; the former tracking appendix (lines 924 to 1310) was replaced by a short pointer section. The appendix text now lives in 21 files under [`../README.md`](../README.md).
- `docs/adr/`: 35 ADRs and an index. ADR-001 to ADR-027 quote the original decision text unchanged; ADR-028 to ADR-035 are later owner decisions.
- `docs/concepts/`: 9 new concept documents, the relocated database migrations document, and an index.
- `docs/bugs/`: a README with classification rules, and 10 bug records.
- `docs/reports/`: 21 reports extracted from the appendix, three moved reports, and a README with the old-to-new path map.
- `docs/archive/`: two historical documents with notices.
- `docs/README.md`: entry point.
- Seven active documents had their file paths or section references updated (list in section 4).
- `docs/agent-work/current-tasks.md`: only the DOC-01 row was updated.

## 3. Files moved or archived (content unchanged below a notice)

| From | To |
|---|---|
| `docs/security/security-review-2026-11-15.md` | `docs/reports/security/2026-11-15-security-review.md` |
| `docs/end-of-day-report-2026-11-18.md` | `docs/reports/implementation/2026-11-18-end-of-day-report.md` |
| `docs/dependency-vetting-phase1.md` | `docs/reports/implementation/2026-11-17-dependency-vetting-phase-1.md` |
| `docs/ai-team-assessment.md` | `docs/archive/ai-team-assessment.md` |
| `docs/api/backend-proposals-2026-11.md` | `docs/archive/backend-proposals-2026-11.md` |
| `docs/database-migrations.md` | `docs/concepts/database-migrations.md` |

## 4. Active documents with updated references

`docs/api/albums-aggregate-proposal.md` (3 lines), `docs/api/consent.md` (1), `docs/api/oci-object-storage-plan.md` (2), `docs/api/photo-delivery-token-design.md` (4), `docs/api/rate-limits.md` (1), `docs/api/storage-abstraction.md` (1), `docs/design/figma-reference.md` (1). Historical text inside reports keeps its original paths; the path map in [`../README.md`](../README.md) gives the current ones.

## 5. ADR inventory

ADR-001 to ADR-027 follow Decisions 1 to 27. Status: Accepted, except ADR-020 and ADR-027, which are Proposed (deferred) with the note that no approval to implement is implied, and ADR-022, Accepted subject to design review. Each ADR also quotes the implementation status of 2026-11-18, which may be out of date.

Later decisions:

| ADR | Title | Status |
|---|---|---|
| 028 | General per-IP rate limit stays at 300 per 15 minutes | Accepted |
| 029 | Figwright MCP is the exclusive Figma integration | Accepted |
| 030 | Agent operating model: two-stage orchestration, routing, ledger and unified report | Accepted |
| 031 | Agent safeguards: permission rules and hooks | Accepted (hard-deny of `CLAUDE.md` and `skills-lock.json` not yet applied) |
| 032 | Agent model routing | Accepted |
| 033 | Caveman for agent communication only | Accepted |
| 034 | Ponytail pilot for Frontend and Backend only | Accepted (pilot, reversible) |
| 035 | Figma design direction decisions of 2026-11-15 | Proposed |

ADR-006 cites the Decision 6 values report as the authoritative record. ADR-028 cites the owner responses of 2026-11-17 only. ADR-023 and the authentication concept cite the Hexclave configuration report, because that report has no rate-limit content.

## 6. Verification actually performed

- Extraction: the 25 parts in 21 report files, read back from disk and sorted by original line, reproduce the original appendix byte for byte (LF-normalized SHA-256 `2b3e46b97f0a17b41e0883bb11eb831a5d7d7cb8f8ab80a7c4814260dad0a8d3`); coverage of lines 924 to 1310 is contiguous with no gap or overlap.
- `docs/decisions.md` lines 1 to 921 hash to the baseline value `e7b2adbd179a132ea17f1b1907fc443f797d5a862446423f916248cc9210fb99` before and after; 27 decision headings are still present.
- ADR-001 to ADR-027: each quoted decision text equals its original line range and matches its checksum; the 27 ranges are disjoint and only blank lines lie between them.
- ADR ids 001 to 035 and bug ids BUG-001 to BUG-010 are unique.
- Every file in the pre-migration backup is accounted for; the six moved files keep their original content below the notice.
- Reference check (657 references): the remaining unresolved references outside reports and archive are the template path in the ledger, two forward references to `docs/api/images-contract.md` (the file does not exist; annotated), two mentions of the old path of the migrations document in a notice and an index label, and two planned files in the photography plan. The reports and the excluded 2026-11-15 report keep historical paths.
- No file outside `docs/` was written (no file under `backend`, `frontend`, `.claude`, `.github` or the repository root is newer than the backup). Nothing is staged.
- Not done: no tests or builds were run, because no code changed. The concepts were written from the cited documents and were not re-verified against the running application.

A backup of `docs/`, `CLAUDE.md` and `.claude/agents/` with a SHA-256 manifest is at `C:\Users\carle\photomemory-docs-backup-2026-12-10` (outside the repository).

## 7. Unresolved items and decisions for the owner

1. ADR-035 is Proposed. Confirm that it matches your design decisions of 2026-11-15, or correct it.
2. The summaries contract says `GET /albums/summaries` is implemented, while the 2026-11-18 status table lists Decision 11 as pending. These likely describe different scopes; they were not reconciled (see [Albums and collections](../../concepts/albums-and-collections.md)).
3. Bug classification: the findings listed in the [bug register](../../bugs/README.md) under "not registered" are not registered as bugs; reclassify any you consider defects.
4. The ledger gained no new rows. Items without a row include the owner actions of Decisions 4, 8, 10, 21, 23 and 27 and the pending work of Decisions 11 to 13, 16, 17, 20, 22 and 26. Say whether to add them.
5. `docs/end-of-day-report-2026-11-15.md` (ignored by Git) still links to the old paths of files that moved.
6. The hard-deny hook files (ledger row AG-04) are still waiting for you to copy them. `CLAUDE.md` section 13 needs no change because the ledger path is unchanged.
7. Several statements in the old appendix, such as file paths and line numbers, may be out of date; they are preserved as written.
