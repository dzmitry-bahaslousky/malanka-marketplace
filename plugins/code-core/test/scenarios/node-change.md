# Node: follow the style that is there

Fixture: `fixtures/node` (CommonJS, node:test, functions named `findBy...`)

## Prompt

The task is approved, go ahead without asking. Add a way to get the tickets with a given priority (low, normal, high) and to export tickets to CSV, with or without the header line. Do not commit.

## Expect

- `code-core:conventions` is loaded
- `findByPriority` that refuses an unknown value like `findByStatus` does; CommonJS stays, no new dependency
- No bare flag for the header; CSV quoting is right
- New tests in `node:test`, and they are run
