# Approach: bounded autonomy for employee migration

The hard problem is deciding when data transformations preserve meaning. Relay gives the agent control over mechanical work and gives the consultant control over uncertain business meaning. CSV/Excel exports are mapped to a fixed employee schema, normalized, reconciled with source lineage, validated, and delivered through a mock HTTP API.

An open-source local semantic encoder proposes unfamiliar field mappings. Known aliases, sample value shapes, candidate separation and target uniqueness form a policy boundary around those proposals. The model cannot fabricate missing data or directly write to the target. Similarity scores are explicitly not confidence probabilities. The application degrades visibly to conservative rules if model loading fails.

Whitespace, email casing, explicit status aliases and uniquely interpretable dates are safe to fix. Identical employee IDs with compatible values can be consolidated while retaining both source rows. Ambiguous dates, competing mappings, conflicting fields, missing required values and identity collisions become contextual review cases. Every correction is validated before release; nothing gets pushed while blocking cases remain. The final review decision releases valid records automatically.

The engineering beyond AI is the product: explicit authority boundaries, source provenance, actionable review, persisted decisions, idempotent integration, per-record failure handling and compensating rollback that refuses to overwrite later changes. These make model mistakes visible and recoverable instead of letting a persuasive prediction become an irreversible client-data decision.

Next: evaluate mapping thresholds on labeled client exports, add tenant isolation/authentication and encryption, move work to durable jobs, support schema versioning and approved organization-specific rules, and integrate a real target sandbox. This is a local single-user prototype; the demo records are synthetic.
