---
name: db-setup
description: Use when a project works with a database, or the user asks to set up database support or find which database the project uses. Finds the engine from project files (drivers, ORM config, compose images, SQL syntax, example env files) and, only with the user's agreement, installs the matching database plugin.
---

# Database Setup

Find out which database the project uses, show the evidence, and offer the matching plugin. Install only after the user agrees.

## What this skill never does

- Never read `.env` or any other real env file. The detector reads `.env.example` for the URL scheme only, and you must not open `.env` files yourself to look for a database.
- Never print a connection string, password, or any value from a config file. Quote only file paths, line numbers and signal names.
- Never install a plugin without the user's explicit yes.

## Steps

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

1. Run the detector on the project root:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/skills/db-setup/scripts/detect.js" "$PWD"
   ```

   It prints JSON: `engine` (`postgresql` or `null`), `confidence` (`high`, `medium`, `low` or `none`), and `evidence` (a list of `file`, `line`, `signal`, `strength`, `scope`). It skips `node_modules`, `vendor`, `.venv`, `dist`, `build` and `.git`, and ignores commented lines and lock files.

2. Read the result:
   - `engine: postgresql`, `confidence: high` — PostgreSQL is in use in production code or config.
   - `confidence: medium` — PostgreSQL is likely, but the evidence is weaker. Say so.
   - `confidence: low` — every signal sits in a test, example, docs or fixture path (`scope: dev`). Say the database is probably for tests or examples only.
   - `engine: null` — no database signal was found. Say so, and stop. Do not install anything.

3. If the engine is found, show the user the top evidence, at most five lines, each as `file:line — signal`. Then ask this question, in the user's language, and wait for the answer:

   > Нашёл PostgreSQL (`<файлы>`). Установить плагин `database-postgres` — PostgreSQL-справочник с правилами безопасности для живых баз и миграций? Установка меняет только настройки Claude Code, на базу она не действует. Установить? (да/нет)

   Use the English form if the user writes in English: "I found PostgreSQL (`<files>`). Install the `database-postgres` plugin — a PostgreSQL playbook with safety rules for live databases and migrations? It changes only the Claude Code setup and does not touch any database. Install? (yes/no)"

4. Only if the user says yes, run:

   ```bash
   claude plugin install database-postgres@malanka-marketplace   # in Codex: codex plugin add database-postgres@malanka-marketplace
   ```

   Report the result. If the command fails, show its output and stop. Do not retry silently.

5. If the user says no, or the engine is not PostgreSQL, do nothing else. Other engines have only the general checks in this plugin (`database-principles` and the `sql-reviewer` agent).

## Notes

- `sql-reviewer` works without `database-postgres`. The PostgreSQL-specific checks are better with it, so mention it when the user asks for a review of PostgreSQL code.
- The detector is heuristic. If the user knows the engine, use what they say and skip detection.
