# Synthetic client exports

All people and addresses are fictitious; `example.com` is used intentionally.

`people-export.csv` + `directory-export.csv`: 14 rows, 12 employees, 2 reconciled overlaps. Expected reviews: Zoe's ambiguous 03/04/2024 date, Noah's conflicting department, Aisha's missing email. Demo-only EMP-010 delivery fails once, then retry succeeds. Explicit demo ground truth: Zoe joined **2024-04-03**, Noah belongs to **People**, and Aisha's email is **aisha.khan@example.com**. These answers are provided by the fictional client, never inferred by the agent.

`semantic-headers.csv`: optional unfamiliar headers for exercising actual local model proposals. The model's scores may be insufficient for automatic application; that is intentional. Approve the target fields after checking context.

`directory-export.xlsx` is the equivalent Excel workbook for mixed-format uploads with `people-export.csv`. Failure injection applies only to the built-in sample-migration action, not uploaded files.
