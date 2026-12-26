# Data: owners, stores, history, growth

Question: for each kind of data, who may change it, and how is it read?

## Start with a table

| Data | Owner (the only one who writes it) | How it is read | Size and growth | May be stale? | Kept for how long, how private |
|---|---|---|---|---|---|

Two writers for one kind of data is the most common hidden problem. Either one of them asks the other, or the two parts are one.

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. One relational database | nearly always the start: relations, transactions, new questions later | |
| 2. Indexes, better queries, a stored summary | a measured slow query | slower writes, a summary to refresh |
| 3. A read replica or a reporting database | reports disturb daily work, or need another shape | a delay, a copying job |
| 4. A second kind of store for one job | search, files, time series, a cache | keeping two in step, one more thing to operate |
| 5. Splitting the data over machines (sharding) | one machine really cannot hold or write it | very hard to undo, queries and rules across shards |

Files (images, video, uploads) belong in file or object storage; the database keeps the address and the facts about them.

When data is copied, name the **source of truth** and how the copy is rebuilt from it. Fill it from an outbox or the database's change log; writing to both by hand ends with a difference nobody notices.

## Shape

- Put the rules the database can enforce into it: keys, unique, not null, checks. They hold for every program and every hand-made fix.
- Relational when things are connected and questions vary. A document when it is read and written whole. A schema-free column for the part that really varies, not for everything.
- Rows that must be correct together should be small in number and locked briefly. One "total" row that everyone updates is a queue in disguise.

## History

Ask: will someone ask "why is it so" or "what was it on that day"?

- Prices, rates, rules: keep versions with "valid from". Copy the price onto the order: later changes must not rewrite the past.
- Money and points: add entries, never edit a balance; corrections are new entries.
- Who changed what: an audit table written in the same transaction.
- **Event sourcing** (events are the only truth and the state is computed) gives full history, but changes how everything is stored, read and migrated, and is costly to leave. An audit table covers most needs.
- **CQRS** (separate models for reading and writing) for one part whose reads and writes truly differ, not for the system. A reporting database is often enough.

## Change and growth

- Change a used schema in steps: add the new, write both, move old data, read the new, remove the old. Every step can run with the previous version of the code.
- Estimate a year of data in rows and gigabytes. It usually fits one machine.
- A shard key spreads load evenly, never changes, and is present in most queries. Dates and counters send all writes to one place.
- Decide on deletion now: what the law or a person can ask you to delete, and where its copies are.

## Check

- The copy and the original differ. Who notices, and which one wins?
- Restore yesterday's backup: which outside systems now know more than you do?

Sources: [Database per service](https://microservices.io/patterns/data/database-per-service.html), Chris Richardson; [Reporting Database](https://martinfowler.com/bliki/ReportingDatabase.html), [CQRS](https://martinfowler.com/bliki/CQRS.html) and [Parallel Change](https://martinfowler.com/bliki/ParallelChange.html), martinfowler.com; [Event Sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing), [Sharding](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding) and [Choosing a data store](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/data-store-decision-tree), Azure Architecture Center; *Software Architecture: The Hard Parts*, chapters 9 and 10.
