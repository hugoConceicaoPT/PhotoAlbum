# Reports

Reports record what was actually checked or reported at a point in time. They are **historical records**: their text is not updated when the code changes, and file paths inside them were valid when they were written. For current behavior read the [concepts](../concepts/README.md); for why a choice was made read the [ADRs](../adr/README.md); for open work read the task ledger (`docs/agent-work/current-tasks.md`).

Folders: `qa/` (independent QA verification), `security/` (Security reviews), `implementation/` (developer and Orchestrator reports, owner records, status tables, day summaries).

## Reports extracted from `docs/decisions.md`

Until 2026-12-10 the "Implementation tracking" appendix of [`docs/decisions.md`](../decisions.md) (lines 924 to 1310) held these records. Each file below contains the original text unchanged between `BEGIN VERBATIM` and `END VERBATIM` markers, with its original line range and a SHA-256 checksum of the exact bytes. Concatenating all parts in line order reproduces the original appendix (verified on 2026-12-10).

| Report | Original lines in `decisions.md` | Original section |
|---|---|---|
| [implementation/2026-11-16-tracking-overview-and-phase-0-status.md](implementation/2026-11-16-tracking-overview-and-phase-0-status.md) | 924-927, 949-964 | Implementation tracking (maintained by the Orchestrator): introduction; Status table |
| [implementation/2026-11-16-owner-conditions-for-execution.md](implementation/2026-11-16-owner-conditions-for-execution.md) | 928-931 | Owner conditions for execution (2026-11-16) |
| [implementation/2026-11-16-decision-6-approved-rate-limit-values.md](implementation/2026-11-16-decision-6-approved-rate-limit-values.md) | 932-948 | Decision 6: approved rate-limit values |
| [security/2026-11-16-phase-0-security-review.md](security/2026-11-16-phase-0-security-review.md) | 965-981 | Phase 0 Security review |
| [qa/2026-11-16-phase-0-qa-verification.md](qa/2026-11-16-phase-0-qa-verification.md) | 982-1010 | Phase 0 independent QA verification |
| [implementation/2026-11-17-owner-responses-and-authorizations.md](implementation/2026-11-17-owner-responses-and-authorizations.md) | 1011-1021 | Owner responses and authorizations (2026-11-17) |
| [implementation/2026-11-17-phase-1-plan-and-status.md](implementation/2026-11-17-phase-1-plan-and-status.md) | 1022-1049 | Phase 1 execution plan; Phase 1 status |
| [implementation/2026-11-17-waves-3a-3b-initial-results.md](implementation/2026-11-17-waves-3a-3b-initial-results.md) | 1050-1067, 1107-1123 | Wave 3a results; Wave 3b initial summary (superseded) |
| [security/2026-11-17-wave-3b-token-design-review.md](security/2026-11-17-wave-3b-token-design-review.md) | 1068-1087, 1088-1106 | Wave 3b Security review of the token design; Wave 3b Security confirmation of the amended design |
| [security/2026-11-17-waves-2a-2b-security-review.md](security/2026-11-17-waves-2a-2b-security-review.md) | 1124-1143 | Waves 2a and 2b Security review |
| [qa/2026-11-17-waves-2a-2b-qa-verification.md](qa/2026-11-17-waves-2a-2b-qa-verification.md) | 1144-1153 | Waves 2a and 2b QA verification |
| [implementation/2026-11-17-waves-2a-2b-results.md](implementation/2026-11-17-waves-2a-2b-results.md) | 1154-1175 | Wave 2a results; Wave 2b results |
| [qa/2026-11-17-wave-1a-qa-verification.md](qa/2026-11-17-wave-1a-qa-verification.md) | 1176-1181 | Wave 1a QA verification |
| [implementation/2026-11-17-wave-1a-results.md](implementation/2026-11-17-wave-1a-results.md) | 1182-1194 | Wave 1a results |
| [security/2026-11-17-wave-1a-security-review.md](security/2026-11-17-wave-1a-security-review.md) | 1195-1216 | Wave 1a Security review |
| [security/2026-11-17-decision-19-email-verification-findings.md](security/2026-11-17-decision-19-email-verification-findings.md) | 1217-1242 | Decision 19 findings from Wave 1b |
| [implementation/2026-11-18-hexclave-stack-auth-development-configuration.md](implementation/2026-11-18-hexclave-stack-auth-development-configuration.md) | 1243-1257 | Hexclave / Stack Auth development configuration |
| [implementation/2026-11-18-decision-status-table.md](implementation/2026-11-18-decision-status-table.md) | 1258-1290 | Decision status as of 2026-11-18 |
| [implementation/2026-11-18-wave-3a-review-outcome-note.md](implementation/2026-11-18-wave-3a-review-outcome-note.md) | 1291-1292, 1310-1310 | Wave 3a review outcome: heading; Wave 3a review outcome: state at the end of the day |
| [qa/2026-11-18-wave-3a-review-outcome-qa.md](qa/2026-11-18-wave-3a-review-outcome-qa.md) | 1293-1293 | Wave 3a review outcome: Independent QA (partial) |
| [security/2026-11-18-wave-3a-review-outcome-security.md](security/2026-11-18-wave-3a-review-outcome-security.md) | 1294-1309 | Wave 3a review outcome: Security (partial), findings table, F1 recommendation |

The Wave 3a review outcome (original lines 1291 to 1310) mixed QA and Security content. It was split only at paragraph boundaries into [QA](qa/2026-11-18-wave-3a-review-outcome-qa.md) (line 1293), [Security](security/2026-11-18-wave-3a-review-outcome-security.md) (lines 1294 to 1309) and a [note](implementation/2026-11-18-wave-3a-review-outcome-note.md) holding the heading (1291) and the end-of-day state (1310). The reading order is 1291, 1293, 1294 to 1309, 1310.

## Other reports

- [Security review 2026-11-15](security/2026-11-15-security-review.md)
- [End-of-day report 2026-11-18](implementation/2026-11-18-end-of-day-report.md)
- [Dependency vetting, Phase 1](implementation/2026-11-17-dependency-vetting-phase-1.md)
- [Documentation migration report, 2026-12-10](implementation/2026-12-10-documentation-migration-report.md)

## Old-to-new path map

Reports keep the paths that were valid when they were written. Use this map to find the current location.

| Path used in historical text | Current location |
|---|---|
| `docs/security/security-review-2026-11-15.md` | `docs/reports/security/2026-11-15-security-review.md` |
| `docs/end-of-day-report-2026-11-18.md` | `docs/reports/implementation/2026-11-18-end-of-day-report.md` |
| `docs/dependency-vetting-phase1.md` | `docs/reports/implementation/2026-11-17-dependency-vetting-phase-1.md` |
| `docs/ai-team-assessment.md` | `docs/archive/ai-team-assessment.md` |
| `docs/api/backend-proposals-2026-11.md` | `docs/archive/backend-proposals-2026-11.md` |
| `docs/database-migrations.md` | `docs/concepts/database-migrations.md` |
| `docs/decisions.md`, section "Implementation tracking" and its subsections | the reports in the table above |
| `docs/agent-work/current-tasks.md` | unchanged (the task ledger) |

`docs/end-of-day-report-2026-11-15.md` was not part of this migration. It stays at its original path (it is ignored by Git through `.gitignore`), and the links inside it to the files above were not updated.
