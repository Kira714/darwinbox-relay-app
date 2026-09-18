# Verification results

Verified on 2026-09-18 using Node 26.6.0 and Chromium installed by Playwright.

| Check | Actual result |
| --- | --- |
| `npm run format:check` | Pass; readable, consistently formatted source |
| `npm run typecheck` | Pass; strict TypeScript checks across UI, API, scripts and tests |
| `npm test` | **15 passed, 0 failed, 0 skipped** |
| `npm run build` | Pass; production client generated and served by Express |
| `npm audit` | 0 known vulnerabilities after patched dependency overrides |
| `npm run model:check` | Pass; actual local q8 MiniLM inference |
| `npm run test:browser` | Pass; real desktop/mobile workflow and real semantic mapping |

## Engine cases (10)

1. Unique dates normalize, ambiguous dates retain both valid choices, impossible dates cannot be silently fixed.
2. Demo: 14 rows reconcile to 12 employees with precisely three cases; invalid correction rejected; all three resolve independently; original values remain in lineage; reprocessing does not duplicate automatic events.
3. Unknown mappings and competing source columns cannot overwrite established target fields.
4. Equal names/emails with different IDs never silently merge; duplicate identity corrections rejected.
5. Missing IDs remain separate; corrections cannot collide with existing employee IDs.
6. Exclusion clears all cases for that employee while other employees remain blocked.
7. CSV quoting/BOM accepted; repeated/blank headers, extra fields and unsupported extensions rejected.
8. XLSX retains dates, IDs and Unicode; formula cells rejected.
9. CSV physical start-line provenance survives blank lines and multiline cells.
10. Excluded duplicate groups retain consolidated lineage.

## HTTP and persistence cases (5)

1. Review barrier, invalid correction rejection, automatic delivery, one 503 failure, retry, no duplicate successful writes, audit export and complete rollback.
2. Newer migration writes block older rollback. Rolling back the newer run restores prior ownership and allows retrying the older rollback.
3. Unknown runs, forged target writes and nonlocal browser origins rejected; actual multipart upload delivers a clean file.
4. SQLite reopens with decisions/audit intact; interrupted work is recovered into an actionable state.
5. A simulated lost write response reuses the original persisted receipt; rollback also restores committed writes whose local delivery outcome is uncertain.

## Browser evidence

`artifacts/browser-verification.json` records the actual completed checks. The browser script:
- Loads the sample, inspects mappings, resolves date/conflict/missing-email cases through UI controls.
- Observes one failed employee; retries, checks complete status and inspects original row lineage.
- Downloads the audit, confirms rollback and checks no run-owned target rows remain.
- Tests a 390px mobile layout, horizontal overflow and a review decision.
- Uploads unfamiliar semantic headers, confirms actual model candidates exist, resolves their mappings and verifies delivery.
- Checks for JavaScript page errors. Captures a real WebM recording and screenshots.

These are targeted prototype checks, not a production penetration test, comprehensive accessibility audit, cross-browser certification or statistical model evaluation. Persistence recovery simulates an interrupted state rather than killing the OS process at every transaction boundary. See `known-limitations.md`.
