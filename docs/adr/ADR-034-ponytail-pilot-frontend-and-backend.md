# ADR-034: Ponytail pilot for Frontend and Backend only

| Field | Value |
|---|---|
| Status | Accepted (pilot, reversible) |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | Ledger row AG-03; section "Minimal implementation (Ponytail pilot)" in `.claude/agents/frontend-engineer.md` and `.claude/agents/backend-engineer.md`; approval 2026-11-29. |
| Source | `.claude/agents/frontend-engineer.md`, `.claude/agents/backend-engineer.md` |

## Context

A minimal-implementation guideline might reduce unnecessary code.

## Decision

Run a reversible pilot of the Ponytail section in the Frontend and Backend agent files only.

## Alternatives

Not recorded.

## Consequences

After the next three real Frontend or Backend tasks the owner decides keep, change or remove, from diff size, test completeness, rework and token usage. Removal is deleting that section from the two files.

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
- Ledger: `AG-03`
