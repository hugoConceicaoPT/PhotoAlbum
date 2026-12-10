# ADR-029: Figwright MCP is the exclusive Figma integration

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | `CLAUDE.md` sections 3 and 16; ledger row AG-01 (agent system Phase 1, applied 2026-11-28, owner review accepted 2026-11-29). |
| Source | `CLAUDE.md` section 3 ("Figma Integration") and section 16 ("MCP Usage Rules") |

## Context

Two Figma integrations existed. The design source is the single file PhotoMemory – Redesign.

## Decision

Figwright MCP (`.mcp.json`) is the only approved Figma integration. The old Figma MCP is retired and must not be used, restored, enabled or configured. If Figwright is unavailable or fails, Figma-dependent work stops and is reported; no fallback to another Figma MCP and no invented design specifications. The Frontend Engineer may write to PhotoMemory – Redesign under the safeguards in `CLAUDE.md` section 3.

## Alternatives

Falling back to another Figma MCP when Figwright is unavailable is excluded.

## Consequences

Figma-dependent frontend tasks block when Figwright is down (ledger row FE-01). Version pinning of `@figwright/mcp` is a separate open owner decision (ledger row AG-05).

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
- Ledger: `AG-01`, `AG-05`
