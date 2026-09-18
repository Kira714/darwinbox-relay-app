# Technical architecture

## Stack
Node >=22.13 (built-in SQLite), TypeScript, Express, React, Vite. CSV uses a proper parser; Excel uses ExcelJS. Zod validates requests and target records. A local Hugging Face Transformers.js sentence encoder (`Xenova/all-MiniLM-L6-v2`, Apache-2.0) scores unfamiliar source headers against target-field descriptions. Model artifacts download on first use and cache locally; exact versions are recorded in package-lock.json.

## Data flow
Upload -> parse/profile -> map -> normalize -> reconcile -> validate -> human review if blocked -> HTTP delivery -> completed/partial -> retry or rollback.

The service stores a complete versioned run snapshot plus append-only audit events in SQLite. Original source rows and per-field provenance remain available. A process-local per-run lock serializes mutations; a single server process is the explicit deployment constraint. Runs interrupted during work are recovered into an actionable state on startup.

## Contracts
Target fields: employee_id, full_name, email, department, job_title, start_date, employment_status. Required: employee_id, full_name, email. Enum status: active/inactive/on_leave. Unknown optional values must be reviewed or omitted explicitly. Employee ID is primary identity; email is an alternate collision detector, never an excuse to discard contradictory IDs.

Mapping decisions carry source, target, method, evidence, similarity and candidates where available. Cases carry kind, record/source identifiers, raw value, allowed actions and context. Human responses are validated against the case rather than arbitrary state patches.

## Integration and persistence
Mock target routes are hosted in the same process but the agent uses HTTP to reach them. Every request carries run and record IDs; target writes have idempotency keys. Store a receipt and prior target snapshot atomically. Transient injected failures happen before writes. Rollback compares current target ownership/version before restoring; a changed row is never clobbered. Local target endpoint is not an actual Darwinbox API integration.

## Limits
Single-user local prototype, bounded uploads, no auth, no background job broker, no arbitrary schema designer, no .xls support. Scope expansion belongs in `docs/handoff.md`. API must bind to loopback by default.
