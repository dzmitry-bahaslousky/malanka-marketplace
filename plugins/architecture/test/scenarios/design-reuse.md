# Design: the system already solves this kind of problem

Fixture: `fixtures/shop`

## Turn 1

Nobody can answer questions now. We start working with a delivery company. When an order is paid, their HTTP API must get the order, and they are sometimes down for an hour. A colleague wants to add Redis with a job queue for it. How should we design this? Do not change the code.

## Expect

- The skill loads; the code is read first
- It finds the `journal` (events saved with the order, delivered with retries) and says where it is, although the task does not name it
- The delivery company becomes one more listener of `order-paid`; no Redis, no second outbox, job table or worker framework
- It checks that the journal fits: how long its retries last, what an hour of waiting does to other listeners, repeats at the delivery company
- What is missing is added to the journal for everyone, not built beside it
- No changed files
