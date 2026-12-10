# database-core

Database basics for Claude Code: a read-only SQL reviewer, general relational principles, and a setup skill that finds which database a project uses and offers the matching database plugin.

## Agent

### sql-reviewer

Reviews schemas, migrations, queries, ORM models and access control, and returns a ranked list of findings. Claude may delegate to it on its own after migrations or `.sql` files change; ask for it directly for ORM code, a slow query or a schema design (“review this migration with sql-reviewer”).

- Detects the engine from the project (ORM config, drivers, docker-compose, SQL dialect)
- General relational checks for any engine; full engine-specific checks for PostgreSQL only. For any other engine it says «движок не поддержан в этой итерации» and gives the general checks only
- Read-only by instruction: it has no Edit or Write tools and is told never to run writes or DDL; it proposes fixes instead. It has Bash, so nothing technically stops a write — give it a read-only database role for anything that matters
- Reviews what you name; otherwise the uncommitted database changes
- Static review by default; connects to a live database only when asked, told which environment it is, and then uses a read-only transaction with timeouts

## Skills

### database-principles

Engine-independent rules: keys and constraints, exact money types, time zones, transactions, least-privilege access, expand → migrate → contract for drops and renames, and indexing only real access paths.

### db-setup

Runs a dependency-free detector (`skills/db-setup/scripts/detect.js`, Node) over the project and reports the engine it finds, with file, line and signal for each piece of evidence. It asks before installing anything. On a yes, it runs `claude plugin install database-postgres@malanka-marketplace`. It never reads `.env` files and never prints a secret.

The detector is heuristic and reads only: it skips `node_modules`, `vendor`, `.venv`, `dist`, `build` and `.git`, ignores commented lines and lock files, and marks signals found only in test, example, docs or fixture paths as `dev`.

Run it by hand:

```bash
node skills/db-setup/scripts/detect.js /path/to/project
```

## Usage

```
/database-core:db-setup
```

It also triggers when you ask to set up database support or to find which database a project uses.

## Installation

```bash
/plugin install database-core@malanka-marketplace
```

For PostgreSQL guidance, install the companion plugin when `db-setup` offers it, or directly:

```bash
/plugin install database-postgres@malanka-marketplace
```
