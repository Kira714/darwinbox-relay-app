# Agent autonomy policy

The model proposes semantics; deterministic code enforces authority. Similarity thresholds are conservative heuristics, not calibrated probabilities.

| Situation | Agent action | Reason |
| --- | --- | --- |
| Recognized unambiguous alias | Map automatically | Explicit semantic equivalence |
| Unfamiliar header, strong model score and separation, compatible sample values | Map automatically | Multiple independent checks; audit evidence |
| Weak/close model scores or source columns competing for one target | Ask consultant | Meaning or precedence is not established |
| Leading/trailing/repeated whitespace, email casing, explicit enum aliases | Normalize and audit | Semantics preserved in this prototype |
| ISO date or numeric date where only one interpretation is calendar-valid | Normalize and audit | Unique interpretation |
| Date where month/day interpretations both valid and different | Ask consultant | Locale cannot be inferred safely |
| Identical records with same employee ID | Consolidate, preserve all lineage | Proven same identity and values |
| Same ID with complementary fields | Combine nonconflicting values | No information is overwritten |
| Same ID, differing nonempty field | Ask consultant per conflict | Source precedence unknown |
| Same email, different IDs | Ask consultant / exclude or correct | Never merge identity by name or email alone |
| Missing required field / invalid value after bounded cleanup and validation | Ask consultant | Do not fabricate data; no unbounded repair loops |
| Target transient failure | Surface record failure; user retry | Explicit demonstration of recovery and idempotency |
| Rollback after another run changed target | Refuse conflicting restoration | Preserve later work |

Model calls only use column names and field descriptions, not full personal records. Uploaded data cannot grant the model tool permissions. No arbitrary code execution, fuzzy person matching or externally sent messages.
