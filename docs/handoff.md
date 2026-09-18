# AI handoff — implemented and verified

## Read this first

The user requested careful planning, `plan.md`, `agent.md`, additional Markdown context **before code**, and as much of the assignment as possible completed. This was done. The initial workspace contained only the Darwinbox PDF. No source datasets, schema, target credentials or deployment destination were supplied. The implementation defines synthetic fixtures and a fixed employee schema.

## Current product

**Relay**, a React/TypeScript + Express migration workspace. Single Node process, SQLite persistence, actual local MiniLM semantic encoder, CSV/XLSX ingestion, safe normalization, source provenance, duplicate reconciliation, contextual review, automatic mock HTTP delivery, per-record retry and version-protected rollback. UI includes run history, overview, review, searchable records, mappings, audit, exports, record detail dialogs and mobile layout.

Run `npm ci && npm run build && npm start`, then open http://127.0.0.1:3001. `npm run dev` serves the UI on 5173 and API on 3001. Node >=22.13 required. Model weights are already cached in the current workspace's ignored `.cache/models/`; a new checkout downloads them on first use. No API keys.

## Exact code map

| File | Responsibility |
| --- | --- |
| `server/types.ts` | Persisted run, source, review, mapping and audit contracts |
| `server/schema.ts` | Target validation, field descriptions, calendar checks |
| `server/ingest.ts` | CSV/XLSX parsing, bounds, physical source-line provenance |
| `server/model.ts` | Local Transformers.js MiniLM lifecycle and cosine rankings |
| `server/engine.ts` | Alias/AI mapping policy, cleanup, reconciliation, cases, human decisions |
| `server/store.ts` | SQLite run snapshots, insert-only audit, target and receipt tables |
| `server/target.ts` | Validated HTTP target upsert, receipt idempotency, compare-before-restore rollback |
| `server/app.ts` | Routes, per-run locks, async workflow, delivery/retry/rollback/recovery |
| `server/index.ts` | Local server and model startup |
| `src/App.tsx`, `src/styles.css` | Supervision interface and responsive styles |
| `tests/` | 15 engine/integration tests |
| `scripts/browser-demo.ts` | Real-browser verification + recording |

## Verified evidence

- Strict typecheck and production build passed.
- **15 tests passed, none skipped**. Includes cross-run rollback and lost-response idempotency.
- Real local model inference passed; `artifacts/model-check.json` has actual candidate scores.
- Browser workflow passed on desktop and 390px mobile, including human decisions, retry, rollback, exported audit, lineage and a separate model-assisted run.
- `artifacts/demo.webm` is the requested UI demo recording. Screenshots and verification JSON accompany it.
- npm audit reports **zero known vulnerabilities**. Overrides update `sharp` and ExcelJS's `uuid` while preserving tested APIs.

## Behavior not to break

- Model scores are similarities, not probabilities; generic text shapes cannot prove business meaning.
- Known aliases run without unnecessary review. Unknown/competing semantics, ambiguous dates, missing values and conflicts ask for context.
- Batch delivery waits for all blocking cases. The final record decision starts delivery automatically. Final mapping resolution may reveal record-level cases first.
- Identity correction cannot silently merge groups. Excluding an employee excludes every linked source row.
- Save field changes and decision reasons. Original values remain available.
- Retry uses the same run/record receipt. Rollback checks versions/ownership and includes uncertain failed writes.
- One-process local scope is intentional; do not present this as production-ready or as a live Darwinbox integration.

## Demo facts

`people-export.csv` + `directory-export.csv`: 14 rows → 12 employees; Zoe date = 2024-04-03, Noah department = People, Aisha email = aisha.khan@example.com. Built-in demo EMP-010 fails once then succeeds on retry. The `.xlsx` equivalent is also supplied. `semantic-headers.csv` exercises three unfamiliar headers with real model suggestions.

## Existing unrelated file

`requirements.txt` appeared in the shared workspace after the initial inspection; it lists a Python/FastAPI stack and was not created or modified by this implementation. It is preserved. **Relay uses package.json, not requirements.txt.** Do not assume that file describes the running application or delete it without understanding its owner/context.

## Remaining scope

See `known-limitations.md`. No remote repository or hosting was configured; the brief allows local instructions plus a recording. Production next steps: auth/tenants/encryption, isolated parsing, durable jobs, mapping-threshold evaluation, editable/versioned schemas, approved reusable client rules, real target sandbox integration, and further browser/accessibility coverage.

## Submission pointers

`README.md`, `docs/approach.md` (one page), `artifacts/demo.webm`, source code, and the original PDF. Share `agent.md`, this handoff, `plan.md` and `docs/autonomy.md` with another AI before asking it to extend the implementation.
