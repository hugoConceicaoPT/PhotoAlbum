# Agent safeguards and workflow

How the five-agent team plans, delegates, is restricted and reports. This document describes how things work; decisions and their reasons are in the [ADRs](../adr/README.md), open work is in the task ledger (`docs/agent-work/current-tasks.md`), and the canonical API documents are linked rather than copied.

## Current

Confirmed by the cited documents. Nothing here was re-verified in the 2026-12-10 migration.

- The Orchestrator plans in Stage 1 and delegates in Stage 2 by a routing table; active tasks are tracked in `docs/agent-work/current-tasks.md`, edited only by the Orchestrator ([ADR-030](../adr/ADR-030-agent-operating-model.md)).
- Permission allow and deny rules and two PreToolUse hooks guard protected files and prohibited infrastructure commands, with hook failure blocking the action ([ADR-031](../adr/ADR-031-agent-safeguards-permissions-and-hooks.md)). Hooks are not a complete security boundary: they cannot see scripts that write protected files without naming them, and `ask` decisions were not enforced in this session.
- Models: Backend, Frontend and QA use `sonnet`; Orchestrator and Security use `inherit` ([ADR-032](../adr/ADR-032-agent-model-routing.md)). Caveman is for agent communication only ([ADR-033](../adr/ADR-033-caveman-agent-communication-only.md)). A reversible Ponytail pilot runs in the Frontend and Backend agent files ([ADR-034](../adr/ADR-034-ponytail-pilot-frontend-and-backend.md)).

## Intended

Approved direction that is not yet implemented.

- `CLAUDE.md` and `skills-lock.json` become hard-deny for agent edits once the owner copies two prepared hook files (ledger row AG-04).

## Planned or unresolved

- Figwright version pin and `MCP_TIMEOUT` await owner approval (ledger row AG-05).
- The Ponytail pilot is evaluated after the next three real Frontend or Backend tasks (ledger row AG-03).

## Sources

- CLAUDE.md sections 12 to 17
- .claude/agents/*.md
- .claude/settings.json
