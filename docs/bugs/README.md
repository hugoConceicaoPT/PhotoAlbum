# Bugs

A bug record is a **confirmed, reproducible deviation of implemented behavior from its documented or approved behavior**, with evidence in a report. These records restate findings already in [reports](../reports/README.md); they do not add findings.

## What is not a bug

- Feature requests and planned work (see the task ledger, `docs/agent-work/current-tasks.md`).
- Design proposals and unresolved owner decisions (see [ADRs](../adr/README.md), including Proposed ones).
- Capacity and sizing questions, and hardening suggestions with no reproduced failure.

## Statuses

Open; Fixed (developer-reported, not independently verified); Fixed and verified (an independent QA re-run is cited).

## Register

| ID | Title | Status | Severity (as reported) |
|---|---|---|---|
| [BUG-001](BUG-001.md) | Bad gzip request body returned 500 instead of 400 | Fixed and verified | Low |
| [BUG-002](BUG-002.md) | RATE_LIMIT_* set to 0 blocked every request | Fixed and verified | Low (Security L1) |
| [BUG-003](BUG-003.md) | MAX_UPLOAD_BYTES accepted 0 and partial numbers | Fixed (developer-reported; not independently verified) | Not rated |
| [BUG-004](BUG-004.md) | Image header check has no time limit (Security F-A) | Open | High for availability |
| [BUG-005](BUG-005.md) | Processing timeout does not reliably cancel work (Security F-B) | Open | Medium |
| [BUG-006](BUG-006.md) | In-memory storage production guard fails open (Security M-1) | Open | Medium |
| [BUG-007](BUG-007.md) | StorageError.cause is enumerable and prints provider text (Security L-3) | Open | Low |
| [BUG-008](BUG-008.md) | Memory storage head() returns a mutable timestamp (QA D1) | Open | Low |
| [BUG-009](BUG-009.md) | TERMS_VERSION is not validated against the version pattern (Security L-5) | Open | Low |
| [BUG-010](BUG-010.md) | Upload ownership checked after the upload is parsed (Security F-E) | Open | Medium |

## Reported findings not registered as bugs

These were reported by Security or QA but are not classified as confirmed defects here. They are listed so they are not lost; the owner may reclassify any of them. Source: [Wave 3a Security review](../reports/security/2026-11-18-wave-3a-review-outcome-security.md), [Wave 3a QA review](../reports/qa/2026-11-18-wave-3a-review-outcome-qa.md), [Waves 2a and 2b Security review](../reports/security/2026-11-17-waves-2a-2b-security-review.md), [Wave 1a Security review](../reports/security/2026-11-17-wave-1a-security-review.md).

| Finding | Why it is not registered |
|---|---|
| QA D2 (connection reset instead of 413) | Reproduced only with a raw-socket client; whether it is a defect is not decided. |
| Security F-C (memory peak understated) | A sizing question for the owner (container about 1.5 to 2 GiB, or one concurrent job), not a failing behavior. |
| Security F-D (unbounded process-wide queue) | Could be a defect or a design gap; not decided. |
| Security F-F (sanitized original can exceed 10 MiB) | The 10 MiB cap is on the input only; whether an output cap is required is not decided. |
| Security F-G (crash leftovers in `uploads/`, no SIGTERM handler) | Hardening without a reproduced failure in the records. |
| Security F-H, F-I, F-J, F-K, F-L | Info or Low hardening and usability items. |
| Security F1 (`headerPairs: 20` not enforceable) | Owner decision pending; Security recommends accepting and documenting it (ledger row UP-01). |
| Security L-1, L-2, L-4, L-6 (Waves 2a and 2b) | Unverified against real OCI, dev/test only, or deployment-order and legal decisions. |
| Migrate-guard findings L-1 to L-4 (Phase 1 Wave 1a) | Hardening (ledger row MG-01). |
| Default `TERMS_VERSION` is `placeholder-0` (Security M-3, QA G4) | An open owner decision, not a defect (ADR-021). |
