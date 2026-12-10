# ADR-030: Agent operating model: two-stage orchestration, routing, ledger and unified report

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | Ledger row AG-01; `CLAUDE.md` sections 13 and 14; `.claude/agents/orchestrator.md`. |
| Source | `CLAUDE.md` section 13 (task flow) and section 14 (communication and standard report); `.claude/agents/orchestrator.md` |

## Context

The agent system needed a consistent way to plan, delegate, track and report work.

## Decision

The Orchestrator works in two stages: Stage 1 plans without implementation, Stage 2 delegates by a routing table to the smallest capable set of agents. `docs/agent-work/current-tasks.md` is the single source of truth for active tasks and only the Orchestrator edits it. Every agent uses the same standard report (Objective, Changes made, Files modified, Verification, Outstanding issues or risks).

## Alternatives

Not recorded.

## Consequences

No implementation starts before Stage 1 is complete. A task is not DONE without fresh verification evidence. The owner decided on 2026-12-10 to keep the ledger at `docs/agent-work/current-tasks.md` rather than move it.

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
- Ledger: `AG-01`
