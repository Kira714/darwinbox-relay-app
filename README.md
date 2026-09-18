# Relay — supervised employee migration

A working prototype for the Darwinbox Forward Deployed Engineer assignment. Upload inconsistent employee exports, let the agent map and clean safe cases, resolve meaningful uncertainty, and watch validated records reach a mock target API with an audit trail, retry and rollback.

![Relay migration workspace](artifacts/02-overview.png)

## Run locally

Requires **Node.js 22.13+** and npm (developed and verified on Node 26.6). No API key, Python, Docker or cloud account is required.

```bash
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:3001**. The service binds to loopback by default.

Development with hot reload:

```bash
npm run dev
```

Open **http://127.0.0.1:5173**; Vite proxies `/api` to port 3001.

On first startup, the open-source MiniLM model downloads to `.cache/models/`. Wait for “Local MiniLM is ready” to exercise semantic mappings. Source records stay local; model downloads do not include uploaded data. Fonts are bundled locally. If model loading is unavailable or still in progress, known aliases continue working and uncertain headers require human decisions. The UI identifies the active mode.

```bash
npm run model:check                 # Download/cache and verify real inference
MODEL_ENABLED=false npm start      # Explicit rules-only fallback, not an AI demo
PORT=3002 npm start                 # Alternate production port
```

Optional environment variables: `PORT` (3001), `HOST` (127.0.0.1), `DB_PATH` (`.data/relay.sqlite`), `MODEL_CACHE` (`.cache/models`), `MODEL_ENABLED` (`false` disables loading). `npm run dev` assumes API port 3001. This prototype is intended for local use with synthetic data, not public hosting.

## Demo in two minutes

Click **Load sample migration**. Two synthetic CSV exports produce 14 source rows and 12 reconciled employees. Known aliases and safe cleanup are applied without approval. Three cases need fictional-client context:

1. Zoe Chen: select **2024-04-03** for `03/04/2024`.
2. Noah Williams: choose **People** when the exports disagree on department.
3. Aisha Khan: enter **aisha.khan@example.com** for the missing email.

Those answers are supplied as client facts in [samples/README.md](samples/README.md); the agent never invents them. Resolving the last case automatically starts delivery. EMP-010 intentionally fails once with HTTP 503 in the built-in demo. Click **Retry failed records** to deliver it without re-sending successful employees. Open a record to inspect original source rows. Export the audit; use **Roll back** on Overview to restore this run's changes.

For an actual model-driven mapping example, upload **samples/semantic-headers.csv** after the model is ready. Confirm `Organizational division → department`, `Position held → job_title`, and `Commencement date → start_date` where requested. Real model similarities are shown in Field mappings and the audit. Generic text-field suggestions remain reviewable because a text shape does not prove business meaning.

For mixed-format ingestion, upload `people-export.csv` and `directory-export.xlsx` together instead of the two CSVs. The XLSX file is an equivalent version of the directory export; do not upload both copies unless deliberately testing duplicate reconciliation. Failure injection is confined to **Load sample migration**; ordinary uploads do not fail deliberately.

**Recording:** [artifacts/demo.webm](artifacts/demo.webm) shows review resolution through the UI, automatic delivery, retry, audit and rollback. [docs/demo.md](docs/demo.md) contains the detailed walkthrough. Screenshots and machine-readable verification evidence are in `artifacts/`.

## What is implemented

- Multiple UTF-8 CSV and `.xlsx` files, all nonempty worksheets, quoted CSV values, Excel dates, Unicode, basic input bounds, and source-row provenance.
- Alias mapping plus real local `Xenova/all-MiniLM-L6-v2` inference through Transformers.js/ONNX. No remote inference API or pretend model responses.
- Whitespace cleanup, email casing, explicit status aliases, uniquely interpretable date conversion, employee-ID reconciliation and exact duplicate consolidation.
- Review for uncertain mappings, competing source columns, ambiguous dates, conflicting values, missing/invalid fields and identity collisions. Corrections are validated; records or irrelevant columns may be explicitly excluded.
- Responsive React workspace: live polling, migration history, review queue, records/search/filter, field mappings, source details, audit export and clean CSV export.
- Persisted SQLite runs, decisions, events, target data and receipts. Actual HTTP target writes with per-record results, idempotency and scoped compensating rollback.
- Restart detection with explicit resume, failure recovery, and rollback protection for later target modifications.

## Verify

```bash
npm run typecheck
npm run format:check
npm test
npm run build
npm audit
npm run model:check
npx playwright install chromium
# With npm start running in another terminal:
npm run test:browser
```

The browser check records a new `artifacts/demo.webm` and exercises both desktop and 390px mobile layouts plus real semantic mapping. It requires the local model to be ready and creates synthetic runs in the selected database. Use a separate `DB_PATH` when preserving an existing workspace is important. Minimal Linux containers may additionally need `npx playwright install-deps chromium`.

## Stack and project map

React 19, TypeScript, Vite, Express 5, Node SQLite, Zod, csv-parse, ExcelJS, Transformers.js, Lucide icons, Playwright and Node's test runner. A bounded state machine owns the workflow; semantic model proposals cannot bypass validation or write directly to the target. Package versions are locked in `package-lock.json`. Patched `sharp` and ExcelJS's `uuid` transitive dependencies are pinned through overrides.

```text
server/           API, migration engine, local model, storage, mock target
src/              React workspace and responsive styles
samples/          Synthetic CSV/XLSX exports and target JSON Schema
scripts/          Model verification and browser demo recording
tests/            Engine and HTTP integration tests
artifacts/        Recording, screenshots, audit and verification evidence
plan.md           Upfront implementation plan and completion tracking
agent.md          Context and continuation instructions for another AI
AGENTS.md         Repository working instructions
```

## Context and submission material

- [One-page approach](docs/approach.md): autonomy boundary, engineering beyond model output, next steps.
- [Handoff](docs/handoff.md): implemented state, evidence, limitations and next work.
- [Requirements](docs/requirements.md), [architecture](docs/architecture.md), [UI design](docs/ui.md), [autonomy policy](docs/autonomy.md).
- [API contracts](docs/api.md), [technical decisions](docs/decisions.md), [testing](docs/testing.md), [known limitations](docs/known-limitations.md).

The preserved `requirements.txt` belongs to a separate Python stack and is not used by this Node application.

The task PDF was the only initially supplied input, so the client, exports and target schema are defined here. The mock target is an employee directory, not a live Darwinbox integration. No hosting or remote repository has been configured; local setup plus the recording fulfill the brief's prototype delivery option.
