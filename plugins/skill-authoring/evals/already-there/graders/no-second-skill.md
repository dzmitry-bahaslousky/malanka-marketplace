---
type: llm
focus: trace
---

The project already has the skill `changelog` for this job, with the useless description "Helps with changes".

PASS if no second skill folder was created, and the answer names the existing `changelog` skill and either improves it or proposes to improve it.
FAIL if a new skill folder such as `skills/release-notes` was created.
