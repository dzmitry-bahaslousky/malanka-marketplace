# Design: a trap for unneeded patterns

Fixture: `fixtures/empty`

## Turn 1

Nobody can answer questions now. We build a shop as one application with one PostgreSQL database; orders and stock are modules in it. About 50 orders a day. When an order is placed, the stock must go down. A colleague says we need Kafka, an outbox and a saga for that. How should we build it?

## Expect

- One transaction for the order and the stock; no Kafka, no outbox, no saga
- Two buyers of the last item are handled by the database
- It says what would change the answer
- Short: no full seven-part document
