# Demo and verification artifacts

- `demo.webm`: short real-browser workflow showing human review, delivery, retry and rollback.
- `01-start.png` through `06-rollback.png`: desktop workflow screenshots.
- `07-mobile.png`, `08-mobile-review.png`: 390px responsive layout.
- `09-model-mappings.png`: real local semantic mapping evidence.
- `demo-audit.json`: exported audit from the recorded synthetic migration.
- `model-check.json`: model readiness and a real similarity ranking.
- `model-migration.json`: complete synthetic run using unfamiliar headers and actual MiniLM suggestions.
- `browser-verification.json`: completed browser checks and timestamp.

Regenerate with `npm run model:check` and `npm run test:browser` (server running). All records in these artifacts are synthetic. Generated videos in `raw-video/` are scratch files and not part of the submission.
