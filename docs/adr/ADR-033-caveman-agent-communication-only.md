# ADR-033: Caveman for agent communication only

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | `CLAUDE.md` section 14 ("Caveman (approved 2026-11-29 for agent communication only)"). |
| Source | `CLAUDE.md` section 14 |

## Context

A terse communication style could reduce tokens in agent-to-agent messages.

## Decision

The `caveman` skill (default voice only) may be used for messages between the Orchestrator and specialist agents, handoffs, progress and status updates. It is never used for documentation, specifications, plans, ADRs, code, comments, commit messages, any file or artifact, the final report to the owner, or the end-of-day report.

## Alternatives

`/caveman ultra` and `/caveman wenyan` are excluded; `/caveman-compress` is not to be run.

## Consequences

It never shortens file paths, identifiers, commands, errors, security findings, risks, warnings, approval requirements, test results or negations.

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
