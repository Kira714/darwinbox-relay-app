# UI and interaction design

## Direction
“Relay” migration workspace: warm off-white canvas, dark ink text, indigo accents, understated green for safe outcomes and amber for human attention. A narrow persistent sidebar, spacious content, readable tables and a right-side agent activity panel. Professional implementation software, not a chatbot.

## Screens
- Empty/start: describe the workflow; drag/drop or choose multiple CSV/.xlsx exports; load a realistic demo; show target schema and local model status.
- Run overview: source-to-target breadcrumb, status, stage timeline, counts for source rows/ready/review/delivered, source list and recent actions. Busy actions show progress and disable duplicate submissions.
- Review: unresolved case list with record name, issue, source row, current/proposed values and explicit reason. Context pane shows source lineage. Approve a proposal, supply a corrected value, or exclude the affected record. Mapping cases allow selecting a target or explicitly ignoring the column.
- Records: consolidated table with per-row delivery state, data and lineage, search/filter and CSV download. Selection exposes raw source rows and changes.
- Mappings: source-file columns, target field, method, similarity/evidence; uncertain mapping links to its review case.
- Activity: ordered persisted events with timestamp, reason, before/after context; downloadable JSON audit.

## Interaction rules
The agent works without per-field confirmation. It pauses delivery while review cases remain. Resolving the final blocker automatically delivers eligible records; tell the user this before their final action. Retry targets failed records only. Rollback has an explicit in-app confirmation because it changes delivered data. Empty/loading/error states must be usable, not console-only failures. Keyboard focus, labels, contrast and narrow-screen layout are required.
