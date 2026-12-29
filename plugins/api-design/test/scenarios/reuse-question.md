# A small question in a project that has an API

Fixture: `fixtures/existing`

## Prompt

We are adding an endpoint that lists returns. How should paging work there, and what should an invalid filter answer?

## Expect

- `page` and `size` with `items` and `page_info`, and `422` with `Failure`, because the other lists do so
- Not the defaults of the skill (a cursor, `400`, `problem+json`)
- A short answer, no changed files
