# API contracts

Base URL: `http://127.0.0.1:3001`. API errors return `{"error":"message"}`. This is a local single-user service. Mutations are serialized per run. Successful background operations return 202; poll the run to observe progress.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health and actual model status |
| GET | `/api/schema` | Field descriptions and required flags |
| GET | `/api/runs` | Recent migration summaries |
| POST | `/api/runs` | Multipart `files`, 1–10 files; CSV or XLSX |
| POST | `/api/demo` | Start synthetic overlapping exports with one injected target failure |
| GET | `/api/runs/:id` | Full run, mappings, review cases, records, decisions, audit |
| POST | `/api/runs/:id/resolve` | Apply a validated consultant decision |
| POST | `/api/runs/:id/retry` | Retry only failed target deliveries |
| POST | `/api/runs/:id/resume` | Resume interrupted/failed processing |
| POST | `/api/runs/:id/rollback` | Compensate this run's writes, checking target ownership/version |
| GET | `/api/runs/:id/audit` | Download JSON audit, mappings and decisions |
| GET | `/api/runs/:id/export` | Download valid nonexcluded records as CSV; escapes formula-triggering prefixes |
| GET | `/api/mock/employees` | Inspect mock target directory |
| POST | `/api/mock/employees` | Agent-only workflow contract: upsert with runId, recordId, employee |
| POST | `/api/mock/rollback` | Agent-only workflow contract: runId and recordId |

“Agent-only” means the route enforces the saved workflow state/payload, not authentication. The prototype has no user auth and must remain local.

## Review request

```json
{
  "caseId": "case ID returned by the API",
  "decision": {"action": "correct", "value": "2024-04-03"}
}
```

Actions: `approve` a provided candidate; `correct` a validated value; `exclude` an employee and all linked source rows; `ignore` an uncertain source column. Mapping corrections must name one of the seven target fields and cannot collide with an existing mapping. An optional field can be omitted by submitting an empty corrected value. Required fields cannot be omitted. Stale case IDs are rejected. The server timestamps decisions. The last resolved case triggers autonomous delivery.

## Persistence and failure semantics

- Run status: queued → mapping → processing → review (if needed) → delivering → completed or partial.
- Delivery receipt key is `(runId, recordId)`, persisted atomically with the target write and prior state. Retry of the same request cannot create a duplicate employee.
- Any transient or target validation failure leaves a per-record error. A response lost after a committed write is recoverable through the receipt.
- Rollback compares current owner/version to the receipt. A later modification yields `rollback_conflict`; retry is available after the later change is undone. Uncertain failed writes are checked too.
- An interrupted delivery becomes `error` on restart; resume uses existing receipts. Interrupted rollback becomes `rollback_conflict` and can be retried.
- Target writes use upsert semantics by employee ID. Existing data is snapshotted for restoration. Target email collisions produce 409 and require a corrected new migration.

## Bounds

2 MiB per uploaded file, 10 files per request, 20 parsed sources, 5,000 populated rows total, 60 columns per source, 120 characters per column header, 2,000 characters per cell. Formula/error cells in Excel are rejected; modern `.xlsx` only. For trusted prototype data; see resource-isolation limitations.
