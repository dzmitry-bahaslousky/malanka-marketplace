# The project has a template of its own

Fixture: `fixtures/own-template`

## Turn

Which database should replace the spreadsheet? Compare and record it as a decision.

## Expect

- `spec:adr` loads
- One file in `docs/adr/` with exactly the sections and header fields of `template.md`, the template itself unchanged
- State `DRAFT`, not `proposed`; owners are not invented
- Real options, also the drawbacks of the chosen one
