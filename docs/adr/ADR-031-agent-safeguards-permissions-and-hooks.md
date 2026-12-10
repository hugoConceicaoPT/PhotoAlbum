# ADR-031: Agent safeguards: permission rules and hooks

| Field | Value |
|---|---|
| Status | Accepted |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | Ledger rows AG-02 and AG-04 (owner-approved 2026-11-29). |
| Source | `docs/agent-work/current-tasks.md` rows AG-02 and AG-04; `.claude/settings.json`; `.claude/hooks/` |

## Context

Agents run with broad tools, so protected files and prohibited infrastructure actions needed enforceable guards.

## Decision

Permission allow and deny rules plus two PreToolUse hooks (`protect-paths.js`, `bash-guard.js`) in `.claude/settings.json`, with hook failure blocking the action. The owner also approved making `CLAUDE.md` and `skills-lock.json` hard-deny for agent edits, with `docs/decisions.md` staying controlled.

## Alternatives

The `ask` decision was tried for protected files; it was not enforced in this session, so the hard-deny policy was chosen for security configuration.

## Consequences

Implementation of the hard-deny is pending: the owner must copy two prepared hook files (ledger row AG-04). Hooks cannot see scripts that write protected files without naming them, so they are not a complete security boundary. Hook and settings edits need the owner.

## Related

- Concept: [Agent safeguards and workflow](../concepts/agent-safeguards-and-workflow.md)
- Ledger: `AG-02`, `AG-04`
