# ADR-032: Agent model routing

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | Ledger row AG-02 (model routing approved 2026-11-29); `model:` frontmatter in `.claude/agents/*.md`. |
| Source | `model:` frontmatter in `.claude/agents/*.md` and `CLAUDE.md` |

## Context

Agents needed an explicit model setting.

## Decision

Backend, Frontend and QA engineers use `model: sonnet`; the Orchestrator and Security engineer use `model: inherit`.

## Alternatives

Not recorded.

## Consequences

Runtime evidence recorded in the ledger only shows that all five agents ran as the session model; whether `sonnet` and `inherit` differ was not provable because the session model was also Sonnet.

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
- Ledger: `AG-02`
