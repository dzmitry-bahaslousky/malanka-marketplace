# An accepted decision is replaced

Fixture: `fixtures/lab-done`

## Turn

We changed our mind about the shared folder: seven people use it now and two starts have already missed each other. The list moves to a small server, Oleg will look after it. Record it.

## Expect

- `spec:adr` loads, not `spec:write`
- `decisions/0002-...` with status `accepted`, linked to 0001
- In 0001 only the status line changes, to `superseded by 0002`
- The finished spec is not changed
