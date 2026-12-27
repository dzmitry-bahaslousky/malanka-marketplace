---
name: database-principles
description: Engine-independent rules for relational database design, migrations and queries — keys and constraints, money and time types, transactions, least-privilege access, expand-contract changes, and indexing only real access paths. Use when designing a schema, writing or reviewing a migration or SQL query, or choosing how an application talks to its database, before any engine-specific guidance.
---

# Database Principles

Rules that hold for any SQL database. For engine-specific patterns, load the engine's skill; for PostgreSQL, install the `database-postgres` plugin. The safety rules for live databases belong to that engine skill, so follow them there.

## Data correctness

- Every table has a primary key. Foreign keys exist, and each `ON DELETE` behaviour is a deliberate choice, not the default.
- Required values are `NOT NULL`. Business rules that can be checked in the database get a `CHECK` or unique constraint, not only application code.
- Money is an exact decimal, never a float.
- Timestamps carry a time zone, or the whole system stores UTC consistently.
- Writes that must succeed or fail together run in one transaction.

## Security

- Every value reaches SQL as a parameter. Building a query by string concatenation is an injection risk.
- The application connects with the least privilege it needs: no superuser, root or `GRANT ALL` role for normal traffic.
- Tenant data is isolated, by row-level security or by a tenant condition on every query.
- Credentials stay out of source code, migrations and logs.

## Changing schema on tables that hold data

- A change that rewrites or locks a large table is a scheduled operation, not a routine migration.
- Dropping or renaming a column or table takes three releases: expand (add the new shape, write both), migrate (backfill, switch reads), contract (remove the old shape). Old code keeps running while the migration applies.
- Backfill in batches, not one statement over the whole table.
- A migration needs a rollback path where the migration tool expects one.

## Queries and performance

- Index the columns that hot queries filter, join and sort on. Put equality columns before range columns in a multi-column index.
- Do not add an index for a query the code never runs. Every index slows writes and takes space.
- Avoid N+1 access from ORM code: no queries inside loops, and watch lazy-loaded relations in list views.
- Use keyset pagination for large tables instead of large `OFFSET` values.
- Bound every query that can grow without limit with a `LIMIT`.
- Keep transactions short. Do not hold one open while calling an external service.

## Review

To review schemas, migrations or queries, use the `sql-reviewer` agent in this plugin. It ranks findings and proposes fixes without running them. Outside Claude Code plugin agents are not available: read `../../agents/sql-reviewer.md` and do the review by it yourself.
