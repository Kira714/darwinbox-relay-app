# Implementation plan

## Goal and brief
Build a small, complete client-data migration agent for the Darwinbox FDE assignment. A nontechnical consultant uploads CSV/Excel exports for the same employee entity, watches safe decisions happen, resolves only uncertainty, and observes record-level target delivery, retry and rollback. The original PDF is the source of truth; `docs/requirements.md` maps its acceptance criteria.

## Scope decisions (before implementation)
- Employee entity; a documented fixed target JSON schema because no exports or schema were supplied.
- Synthetic multi-file demo is supplied, including ambiguous dates, duplicates, conflicting values, missing emails and one transient API failure.
- React + TypeScript UI, Express + TypeScript API, SQLite persistence, actual HTTP calls to a separately routed mock target API.
- Open-source local sentence-transformer model for semantic mapping proposals. Deterministic aliases, value shape and mapping uniqueness gate autonomous application. Model similarity is not a probability. Model download failure is visible and falls back to conservative rules.
- No invented personal data, fuzzy identity merges, silent source precedence, or date-locale guessing. Unknown mappings and contradictory records require review.
- Agent automatically pushes validated records once all blocking cases are resolved. A consultant can exclude a record. Failed deliveries can be retried; rollback restores only this run's owned target changes.

## Ordered work
1. [x] Read brief and create planning/context Markdown before application code.
2. [x] Scaffold scripts, target schema, synthetic fixtures and persistent storage.
3. [x] Implement ingestion, provenance, field mapping and optional local-model inference.
4. [x] Implement normalization, validation, reconciliation, decisions and append-only audit.
5. [x] Implement target delivery over HTTP, idempotency, deliberate failure simulation and compensating rollback.
6. [x] Build polished responsive supervision UI: overview, review, records, mappings and activity.
7. [x] Verify with meaningful API/engine tests and browser workflow; record an escalation resolution.
8. [x] Finish README, one-page approach, demo recording and AI handoff with honest remaining limitations.

## Verification gates
- Conflicting identity keys never silently merge; exact duplicate input has retained lineage.
- Dates such as 03/04/2024 escalate; dates such as 2024-04-03 or 18/04/2024 normalize safely.
- Human corrections are validated, audited, and cannot accidentally release unrelated blockers.
- Invalid model output / missing model causes conservative degradation, not invented mappings.
- Record retries do not duplicate target entities. Rollback is run-scoped and detects later modifications.
- Restart preserves runs, review decisions and audit. Mutation endpoints serialize per run.
- A browser demo resolves an escalation, observes delivery failure, retries, and rolls back.

## Completion tracking
Update this file and `docs/handoff.md` with actual verification, not assumptions. See `docs/architecture.md`, `docs/ui.md`, `docs/autonomy.md`, and `docs/testing.md` for concrete design.

## Final outcome
Implemented all scoped prototype steps. Strict typecheck, production build, 15 automated tests, real local-model inference and desktop/mobile browser verification pass. The demo recording and verification artifacts are in `artifacts/`. Local instructions satisfy the brief; remote hosting/repository publication and production hardening remain out of scope. Read `docs/handoff.md` for the full current state.
