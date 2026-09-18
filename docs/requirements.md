# Requirements and acceptance map

| Brief criterion | Implemented prototype | Evidence |
| --- | --- | --- |
| Multi-file ingestion | CSV and .xlsx batches; per-sheet profiles, provenance; employee-ID/email reconciliation | Synthetic overlapping exports and ingestion tests |
| Autonomous mapping and cleanup | Alias/type rules + local open-source semantic encoder; safe normalization; exact duplicate consolidation | Mapping view with evidence and field audit |
| Defensible escalation | Ambiguous mappings/dates, missing required fields, invalid values, identity or value conflicts | Explicit review cases, no all-field approval |
| Human-in-loop UI | Polling persisted live state, contextual review cards, approve/correct/exclude actions | Browser demo and review tests |
| Mock integration | HTTP target endpoint; per-row outcomes; idempotent retry and version-checked rollback | Integration tests and delivery UI |
| Delta solutioning | Policy enforcement around AI; provenance, validation, recovery, ambiguity budgeting | `docs/approach.md` |

Deliverables: working local prototype, full source in Git, setup README, short demo recording with a resolved escalation, one-page approach. No raw client exports or target spec accompanied the PDF, so both must be defined locally. Keep scope near the brief's 4–6 hour prototype expectation.

All six criteria have an implemented demonstration. Actual verification and its limits are recorded in `testing.md`; the short recording is `../artifacts/demo.webm`. The local run option was selected for delivery.
