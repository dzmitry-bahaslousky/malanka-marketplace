# Transactions and consistency

Question: what must be true at every moment, and what may become true a little later?

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. One database transaction | all the data is in one database | none worth naming: start here |
| 2. Transaction plus a protection against simultaneous change | two people can touch the same thing | conflicts to handle or waiting |
| 3. Local transaction plus a reliable message | the rest may happen later | a delay users can see; see [messaging.md](messaging.md) |
| 4. Saga: a chain of local transactions, each with a way to undo it | steps live in different systems and a late one can fail | no isolation, undo logic, states to watch |

If two pieces of data must always agree, the cheapest solution is to keep them in one database under one owner. Needing a transaction across two services is a reason to join them, not to add a saga.

A distributed transaction (two-phase commit) needs support from every participant, and ties them together; many brokers and external APIs do not take part in one.

## Two at once

A transaction alone does not prevent every race. PostgreSQL's default, Read Committed, lets two transactions read the same "1 left" and both act on it. Choose one:

- **A constraint**: `UNIQUE (show, seat)`. The database refuses the second one. Best when the rule can be written this way.
- **A condition in the write**: `UPDATE ... SET left = left - 1 WHERE id = ? AND left > 0`, then check that a row changed.
- **A version number**: write only if the version is the one you read. Good when conflicts are rare and a person can retry.
- **A lock** (`SELECT ... FOR UPDATE`): good when conflicts are common and the work is short. Never hold it during a network call or while a person thinks.
- **Serializable isolation**: when the rule spans many rows. The application must retry refused transactions.

For "hold it while the person pays", store a reservation with an expiry time. It is data, not a database lock. Decide what happens when payment arrives after the expiry.

## Saga

Write the steps in a table before choosing technology: step, owner, how it is undone, what the user sees meanwhile.

- Find the **point of no return** (money taken, parcel sent). Checks that can fail go before it. After it, steps are only retried until they succeed.
- Undo is a new action with business rules (refund minus a fee), not a rollback. It can fail too: make it repeatable, record progress, and alert a person when it is stuck.
- Others see intermediate states. Give them names ("awaiting payment") and decide what is allowed in them.
- **Orchestration** (one part leads and stores the state) when there are more than a few steps or someone will ask "where is my order?". **Choreography** (each reacts to events) for short, stable chains; the whole flow is then written nowhere.
- Sometimes stopping is better than undoing: offer another hotel before cancelling the flights.

An external call never belongs inside a database transaction: record the intention, commit, call with an idempotency key, record the result. After a timeout the result is unknown, not failed: ask the other system before repeating or undoing.

## Check

- Which rule is broken for how long, and who can see it?
- What does a person see if the process dies between two steps?
- Is there a regular comparison with the outside system, for money at least?

Sources: [PostgreSQL, transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html); [Saga](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga) and [Compensating Transaction](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction), Azure Architecture Center; *Software Architecture: The Hard Parts*, chapters 7, 9, 12.
