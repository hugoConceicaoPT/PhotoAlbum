# ADR-027: Three uploaded files in Git history

| Field | Value |
|---|---|
| Status | Proposed (deferred) |
| Original decision | Decision 27: Three uploaded files in Git history: DEFERRED pending inspection. |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 889-920 (the decision section stays in that file, unchanged) |

> **Deferred: no approval to implement is implied.**

## Context

Three uploaded image files exist in Git history, and the owner has authorized inspection only.

## Decision

Deferred pending inspection. Phase 1 inspects the files locally and reports findings without reproducing the images; Phase 2 recommends either leaving history unchanged or proposing a rewrite. The owner has not authorized Git history rewriting.

## Alternatives

Leaving history unchanged and proposing a history rewrite are the two outcomes the recommendation chooses between. Neither is chosen yet.

## Consequences

Deferred: no approval to implement is implied. No history rewrite, force-push, remote-branch change or destructive Git command is allowed. If a rewrite is recommended, work stops and explicit owner approval is requested first.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Pending, Owner action
- Evidence and what remains: Inspection done; owner to view the files; no rewrite.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 889-920 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 889-920 sha256 58f71bf8736fbf7d049ce11f8bc1ebd7c696dd2fc3c24202eb0201a694f32ed2 -->
**Decision 27 — Three uploaded files in Git history: DEFERRED pending inspection.**

The owner authorizes inspection but has not yet authorized Git history rewriting.

**Phase 1 — Inspect**

1. Identify the exact three files and their historical paths.
2. Inspect their file types, metadata, thumbnails, and contents locally.
3. Determine whether they contain:
   - Real personal photographs.
   - Identifiable people.
   - Private or sensitive information.
   - Brand imagery or other potentially problematic content.
4. Check the files' commit history and whether they are present in the current working tree or remote branches.
5. Report findings without reproducing potentially sensitive images in reports or external services.

**Phase 2 — Recommend**

Provide an explicit recommendation:
- Leave history unchanged if there is no material privacy, security, or licensing concern.
- Propose history rewriting if the files contain personal photographs, sensitive information, or other material that should not remain accessible.

**Important restrictions:**
- Do not rewrite Git history.
- Do not force-push.
- Do not delete or modify remote branches.
- Do not run destructive Git commands.
- Do not assume that deleting the files from the current working tree removes historical copies.

**If rewriting is recommended:** Stop and request explicit owner approval. Before any rewrite, explain the affected branches, commits, remote repository implications, collaborator coordination, backup requirements, and force-push consequences.

**Report:** Exact file paths, findings, historical presence, privacy/licensing assessment, and a clear recommendation for owner decision.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: none yet
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): none
