# ADR-010: Database migrations

| Field | Value |
|---|---|
| Status | Accepted |
| Original decision | Decision 10: Database migrations: APPROVED — Option A (manual execution by the owner). |
| Decided by | The project owner (first-person approval in the original text) |
| Date | Not recorded in the original decision text |
| Original location | `docs/decisions.md`, lines 387-414 (the decision section stays in that file, unchanged) |

## Context

Schema changes (the consent table, three indexes and approved OCI-related changes) must reach each environment in a controlled way.

## Decision

Option A: migrations are executed explicitly by the owner for each environment. Scripts stay versioned in the repository, execution is tracked so applied migrations are not repeated, and nothing runs automatically at application start.

## Alternatives

A separate migration platform is excluded at this stage. The other options are not recorded in the original decision.

## Consequences

No migration may run against a shared or remote environment without explicit owner authorization, and none may be claimed as run in an environment unless verified. Migrations are tested on a local database, fresh and already migrated.

## Implementation status (2026-11-18)

Quoted from the Orchestrator's status table in [Decision status as of 2026-11-18](../reports/implementation/2026-11-18-decision-status-table.md). Approval does not mean implementation is complete, and this status may be out of date: see the task ledger for current state.

- Status: Implemented locally, Owner action
- Evidence and what remains: Ordered, tracked, guarded, locked; no run on startup. Verified on local scratch PostgreSQL only; Neon, shared, production not run.

## Original decision text (unchanged)

The text between the markers is copied without change from `docs/decisions.md` lines 387-414 (line endings normalized to LF).

<!-- BEGIN VERBATIM docs/decisions.md lines 387-414 sha256 f72986b7d9700ce42f7549aa75c48eca62a628e412d555832133485bbc99f18e -->
**Decision 10 — Database migrations: APPROVED — Option A (manual execution by the owner).**

For now, database migrations must be executed explicitly by the owner for each environment.

**Implementation requirements:**

1. Keep migration scripts versioned in the repository, including the consent table, the three indexes, and approved OCI-related schema changes.
2. Review `migrate.ts` to ensure migrations are safe to run, execute in the correct order, and report failures clearly.
3. Ensure migration execution is tracked so already-applied migrations are not accidentally applied again.
4. Document prerequisites, environment configuration, execution steps, expected changes, and verification queries.
5. Do not automatically execute migrations when the application starts.
6. Do not silently modify an existing database schema from application startup or ordinary application requests.
7. Test migrations against a local development database, including a fresh database and an already-migrated database.
8. Report migration failures and recovery considerations. Do not claim a migration has run in an environment unless its execution has been verified.

**Environment and ownership:**
- The owner is responsible for explicitly running and approving migrations in each environment.
- Backend Engineer owns migration implementation, ordering, documentation, and local tests.
- QA verifies fresh-database and repeat-execution behavior.
- Security Engineer reviews security-sensitive schema changes, particularly consent and photo ownership.

**Boundaries:**
- Do not connect to or modify production databases.
- Do not provision databases or change infrastructure.
- Do not run migrations against shared or remote environments without explicit owner authorization.
- Do not introduce a separate migration platform at this stage.

**Report:** List each migration, its purpose, execution status by environment (verified, not run, or unknown), test results, and any outstanding prerequisites.
<!-- END VERBATIM -->

## Related

- Reports: [implementation/2026-11-18-decision-status-table](../reports/implementation/2026-11-18-decision-status-table.md)
- Concepts: [Database migrations](../concepts/database-migrations.md)
- Bugs: none
- Ledger tasks (`docs/agent-work/current-tasks.md`): `MG-01` (migrate-guard fixes)
