# PhotoMemory documentation

| Area | Where | What it answers |
|---|---|---|
| Decisions | [`decisions.md`](decisions.md) (the owner's original record, Decisions 1 to 27) and [`adr/`](adr/README.md) | Why a choice was made, and whether it is Accepted or Proposed |
| Concepts | [`concepts/`](concepts/README.md) | How a part of the system works: Current, Intended, Planned or unresolved |
| API documents | [`api/`](api/auth-contract.md) | Contracts, designs and plans for the backend API (canonical; not duplicated elsewhere) |
| Design | [`design/`](design/figma-reference.md) | Figma frame inventory, verified design values, photography plan |
| Bugs | [`bugs/`](bugs/README.md) | Confirmed defects only, with evidence |
| Tasks | [`agent-work/current-tasks.md`](agent-work/current-tasks.md) | The task ledger: what is open, who owns it, what blocks it. Only the Orchestrator edits it |
| Reports | [`reports/`](reports/README.md) | What was checked or reported at a point in time (QA, Security, implementation) |
| Archive | [`archive/`](archive/ai-team-assessment.md) | Historical documents kept for reference, not current guidance |

## Where does a new document go?

- A decision the owner made: record it in `decisions.md`, then add an ADR with the next free number (IDs are never reused).
- How something works: update the matching concept; keep API contracts in `docs/api/`.
- A confirmed defect: add `BUG-NNN` under `bugs/` and list it in the bug register.
- Work to do, status or an owner question: the task ledger.
- A review, test run or day summary: a dated file under `reports/`. Do not edit old reports; add a new one.

## Not covered here

- `docs/end-of-day-report-2026-11-15.md` is outside this structure (it is ignored by Git).
- `docs/decisions.md` keeps the owner's decision text unchanged; its former tracking appendix now lives in [`reports/`](reports/README.md).
