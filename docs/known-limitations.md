# Scope and known limitations

- **Local prototype:** one trusted user, one Node process, loopback binding, no authentication/tenant isolation/encryption. SQLite state contains the uploaded records in plaintext. Do not expose it publicly as a client-data service.
- **Fixed employee schema:** seven fields; no schema editor, nested entities, manager relationships or live Darwinbox endpoint. The JSON schema documents the contract; Zod adds calendar and identity constraints.
- **Conservative model role:** MiniLM is an embedding encoder, not a generative LLM. It proposes unfamiliar field semantics. Text-field candidates require explicit alias or human context. Similarity thresholds have not been evaluated on a labeled client corpus.
- **Cold start/network:** model weights need internet on first use. A run started while loading uses rules and escalations; it does not silently re-map after the model becomes ready. The model indicator and mapping evidence distinguish availability from actual use.
- **File formats:** UTF-8 CSV and `.xlsx`; legacy `.xls`, encrypted files and formula/error cells are unsupported. Bounded file/row/cell sizes are implemented. Parsing happens in process; hardened resource isolation and comprehensive hostile-archive protection remain future work.
- **Canonical values:** original name casing is preserved. Department/title casing is not arbitrarily changed. Only explicit date forms and uniquely interpretable numeric dates normalize automatically; month-name/free-text dates require ISO corrections.
- **Mapping changes:** uncertain mappings can be corrected or ignored. High-confidence alias mappings are inspectable but have no remap editor in this version; start a corrected source export/new migration to change one. No organization-level rule-learning UI.
- **Cross-source identity:** same ID is the grouping rule. Missing IDs stay separate and cannot be corrected into an already-used ID through an implicit merge; consult the source and reimport or exclude the duplicate.
- **Target semantics:** updates are upserts by employee ID with stored before-images. A target email collision fails the row and requires correcting/reimporting the source. There is no post-delivery source-edit workflow.
- **Recovery scope:** persistence and idempotency support restart/resume. There is no durable distributed job queue or multiprocess lock. A live process crash is detected on next server startup, not by an external scheduler.
- **Audit:** append-only by application convention and an insert-only event table, not a cryptographically tamper-evident compliance archive. The local owner can edit the database.
- **Recording:** automated browser interaction, no narration. It shows actual persisted UI behavior, not a mocked animation. Browser testing is Chromium only.
- **Delivery:** no remote Git origin or hosted URL was supplied. Source, local run instructions, a Git repository, the recording and the one-page approach are the submission artifacts.
