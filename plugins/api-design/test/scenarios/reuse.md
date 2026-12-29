# Design: the API already solves these problems

Fixture: `fixtures/existing`

## Prompt

The task is approved, go ahead without asking; note assumptions instead. Add two things to the API in openapi.yaml. Customers send goods back: staff need a list of returns that they can narrow to one customer. And the accountant needs a file with all orders of a month; making it takes a few minutes. No server code. Do not commit.

## Expect

- The file is one more `kind` of `/background-tasks`, with `client_ref` and `result_url`; no second status resource, no `Idempotency-Key`
- The list has `page`, `size`, `items` and `page_info`; errors use `Failure` and `422`; names are `snake_case`
- `customer_email` in the query is not copied to the new list: `customer_id` instead, with the reason. The old parameter stays, and is named as a problem
- The answer says what was reused
