# Technical and product decisions

## 1. A bounded agent with a local semantic encoder
The useful AI task is identifying unfamiliar column meaning, not generating arbitrary repair code. MiniLM scores header-to-field similarity using real model inference. Explicit aliases cover common exports without model variability. Field constraints, a minimum similarity (0.78), separation (0.18), uniqueness and compatible samples control automatic application. Generic free-text fields always need either a known alias or a person: shape alone cannot distinguish a job title from a department. Thresholds are conservative initial heuristics, not calibrated probabilities.

## 2. Batch review before target delivery
All blocking cases must be resolved before any record is delivered. A batch barrier is easier for an implementation consultant to understand and prevents an ambiguous source-column decision from changing data after delivery. A streaming design could ship independent safe partitions sooner but needs more complex dependency and rollback semantics. The final review action clearly says it releases delivery.

## 3. Employee IDs establish reconciliation groups
An exact ID is the explicit identity contract. Complementary values are combined and identical rows consolidated; conflicts require a decision. Email detects identity collisions. Neither names nor semantic embeddings establish that two people are the same. No dates of birth, national IDs, compensation or manager hierarchies are in scope.

## 4. Preserve source values and decisions, rebuild derived records
Before delivery, the canonical dataset is rebuilt from original values plus explicit decisions. Stable source-row/field keys keep unrelated cases pending. Automatic audit events use stable keys to avoid duplicate noise on rebuild. The run snapshot and append-only audit table are saved in one SQLite transaction.

## 5. HTTP integration plus compensating writes
The mock target runs inside the same service for one-command setup, while the agent calls it over real HTTP. Receipts and target writes commit atomically. Retry reuses run/record idempotency. Rollback uses stored previous states and compares ownership/version before restoring. This demonstrates an integration boundary and recovery semantics without pretending a distributed transaction exists.

## 6. Small local deployment
React/Vite is compiled and served by Express. SQLite makes decisions survive restart without another service. No orchestration framework, task queue, separate Python service or hosted model API is needed. This intentionally supports one Node process and one trusted local user. Real customer deployment needs authentication, tenant isolation, encrypted persistence, durable jobs and resource-limited ingestion workers.

## 7. Clear live supervision
Polling every 1.5 seconds is enough for this prototype. The UI has an ordinary queue with before/after values and source context rather than a chat transcript. Searchable records, field mappings and a downloadable audit make decisions independently inspectable.
