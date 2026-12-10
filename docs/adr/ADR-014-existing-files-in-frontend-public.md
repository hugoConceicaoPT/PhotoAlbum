# ADR-014: Existing files in frontend/public

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 14: Existing files in `frontend/public/`: APPROVED — Option A (remove). Owner explicitly authorizes removal. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 495-512 (the decision section stays in that file, unchanged) |

## Context

About 19 MB of files in `frontend/public/` were under review.

## Decision

Option A: remove the confirmed unreferenced files. The owner explicitly authorizes the removal, subject to inventory, a repository-wide reference search, sensitivity findings recorded without copying the images, and frontend tests, lint, type-check and build.

## Alternatives

The other options are not recorded in the original decision.

## Consequences

Removing files from the current version does not remove them from earlier Git commits. History is not rewritten and nothing is staged or committed without separate owner approval.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented, verified
- Evidence and what remains: Six files deleted (unstaged); history untouched.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 495-512 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 495-512 sha256 7bd0550315adb02670a2afa179f1ce4f0dd1be48917788d91b3a69d954d18632 -->
**Decision 14 — Existing files in `frontend/public/`: APPROVED — Option A (remove). Owner explicitly authorizes removal.**

Proceed with the cleanup, subject to these safeguards:

1. Inventory the approximately 19 MB of files in `frontend/public/`.
2. Inspect filenames, file types, dimensions, and thumbnails where possible. Do not unnecessarily reproduce or distribute potentially identifiable people's images.
3. Search the entire repository for references to each file, including source code, CSS, HTML, tests, documentation, and build configuration.
4. Confirm which files are genuinely unreferenced. Do not remove assets that the application still uses.
5. Remove the confirmed unreferenced files from the working tree and repository's current version.
6. Check whether any removed files contain identifiable people, brands, or other potentially sensitive material. Record the findings without copying the images into reports.
7. Run frontend tests, lint, type-check, and build to verify that removing the assets has not broken the application.
8. Review `git status` and the deletion diff. Do not stage, commit, push, rewrite history, or attempt to erase files from Git history.

**Important:** Removing files from the current version does not remove them from previous Git commits. Do not rewrite Git history or attempt historical cleanup without separate owner approval.

**Boundaries:** Remove only the confirmed unreferenced files covered by this decision. Preserve all source code, required assets, documentation, and unrelated files.

**Report:** List deleted filenames, total space reclaimed, reference checks, build/test results, and whether any potentially sensitive imagery was identified.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: none yet
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
