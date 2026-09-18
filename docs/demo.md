# Demo walkthrough

Recording: **[../artifacts/demo.webm](../artifacts/demo.webm)**. It is an approximately 25-second real Chromium UI recording with synthetic data and no narration. Desktop and mobile screenshots accompany it.

## Before the demo

```bash
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3001. First-time model loading needs network; run `npm run model:check` beforehand to warm the cache. The built-in demo's known aliases work even if the model is unavailable. Use the separate semantic example to demonstrate actual AI inference.

## Main story

1. **Load sample migration.** 14 rows in two inconsistent exports become 12 employees; safe normalization and duplicate reconciliation are visible in the audit. Nine employees need no human data correction.
2. **Field mappings.** Show aliases such as Staff ID → employee_id, Date of Joining → start_date, Team → department. This run uses known aliases; the model-ready label does not imply inference was required.
3. **Review queue.** Zoe's `03/04/2024` has two valid meanings. Explain that a locale guess would be unjustified. The fictional client confirms **2024-04-03**.
4. **Resolve remaining business context.** Noah's department is **People**; Aisha's email is **aisha.khan@example.com**. Explain that the agent does not guess source precedence or invent an address.
5. **Automatic delivery.** Final confirmation releases the dataset. EMP-010 intentionally returns HTTP 503 once, leaving 11 delivered and 1 failed. This is a demo-only fault injected before the target write.
6. **Retry.** Retry failed records, then show 12 delivered. Only Ethan's attempt count increases; the target contains one row per employee.
7. **Lineage and audit.** Open Maya's record, inspect both original source rows, and download the JSON audit. Field changes, human decisions, target before/after values and outcomes are recorded.
8. **Rollback.** Confirm rollback on Overview. The run's target writes are reversed. Later changes by another run would be preserved with a visible conflict, as covered in integration tests.

## Show real open-source model use

Start a new migration with `samples/semantic-headers.csv` once MiniLM is ready. Unknown headers receive actual model candidates. Expected client mapping:

| Source | Target |
| --- | --- |
| Organizational division | department |
| Position held | job_title |
| Commencement date | start_date |

The observed model score for Organizational division → department is **0.632**. It is useful evidence, below the automatic threshold. The consultant confirms it. `artifacts/09-model-mappings.png` and `model-migration.json` preserve this actual run.

## Re-record

```bash
npx playwright install chromium
npm run test:browser
```

The script uses http://127.0.0.1:3001 unless `DEMO_URL` is set. For an isolated recording, start the server with a separate `DB_PATH` and `PORT`, then set `DEMO_URL` accordingly. The final verification was also rerun against a fresh, isolated local database. The browser script overwrites the supplied screenshots, demo audit and recording with new evidence.
