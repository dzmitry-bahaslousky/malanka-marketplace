# database-postgres

PostgreSQL guidance for Claude Code: column types, indexing, query patterns, row-level security, lock-safe migrations, reading query plans, diagnostics, connection pooling and server settings. The safety rules for live databases come first in the skill.

## Skill

### postgres

Practical PostgreSQL guidance with production safety rules up front.

- Column types and indexing, each with the reason behind it; RLS, upsert, keyset pagination, `SKIP LOCKED` queues
- Lock-safe migrations: `CREATE INDEX CONCURRENTLY`, `NOT VALID` constraints, `lock_timeout`, batched backfills, expand → contract for drops and renames
- Reading a query plan: what each warning sign in `EXPLAIN (ANALYZE, BUFFERS)` means and what to try
- Read-only diagnostics: unindexed foreign keys, slow queries, unused indexes, dead rows, blocking locks, long transactions
- Connection pooling (PgBouncer transaction mode caveats)
- Configuration that says which settings need a reload and which need a restart

The skill is instructions only. It has no database access of its own. Claude runs queries through whatever you give it, for example `psql` with `PG*` environment variables, or a PostgreSQL MCP server. Use a read-only role for anything in production.

For a full review of schemas, migrations or queries, use the `sql-reviewer` agent from the `database-core` plugin, if it is installed. This plugin does not depend on it.

## Usage

```
/database-postgres:postgres [question or SQL]
```

It also triggers on requests like “design this schema”, “why is this query slow”, or “write a migration”.

## Installation

```bash
/plugin install database-postgres@malanka-marketplace
```

Usually installed by the `db-setup` skill of `database-core`, after you agree.
