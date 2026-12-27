---
name: setup
description: Create or update this project's guardrails list (.claude/guardrails.json) — the project's own rules (such as "fix the code, not the test"), which files Claude may not edit, which are sensitive, and which folders skip the checks. Use when the user asks to set up, configure, check or tune guardrails, wants to protect tests or any file or command from Claude, wants a reason before something is changed, or says a guardrails check blocks too much or too little.
---

# Set up guardrails for this project

The guardrails plugin checks tool calls before they run. The plugin names no language and no language's tools. Everything specific to a project lives in one file, `.claude/guardrails.json`. Your job is to propose that file's content for this project and write it once the user agrees.

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead. The file is the same for both tools.

## The file

```json
{
  "rules": [
    {
      "name": "tests",
      "when": { "files": ["test"], "change": "existing" },
      "say": "Fix the code, not the test. A test changes only when the requirement changed."
    }
  ],
  "protectedFiles": ["checkstyle.xml", ".editorconfig"],
  "sensitive": ["deploy"],
  "exempt": ["**/build/**"],
  "dangerousCommands": ["terraform\\s+destroy"],
  "maxDenials": 20
}
```

Every key is optional.

| Key | What it does |
|---|---|
| `rules` | The project's own rules, see below |
| `protectedFiles` | Claude cannot edit an existing file that matches. Creating a new one is allowed |
| `sensitive` | Added to the built-in sensitive list. The first edit of a matching file always gets the full questions, with no shortcuts |
| `exempt` | Matching files skip the look-before-edit check. Sensitive files are never exempt |
| `dangerousCommands` | Extra regular expressions. A terminal command that matches is stopped once, like `rm -r` |
| `maxDenials` | A budget per request: after this many stopped first edits since the user's last message, other files pass. The user's next message starts a new count. Sensitive files are always checked |

A rule has a unique `name`, a `when`, an optional `do` and an optional `say`, the text Claude reads when it is stopped.

- `when.files`: patterns; `when.except`: patterns left out; `when.change`: `existing` (changing or deleting), `new` or `any` (the default)
- `when.commands`: regular expressions, compared with each command of a line on its own
- `do`: `block` refuses every time, `explain` (the default, used when `do` is left out) refuses once per file or command and user message until Claude gives the reason, `report` only names it at the end

Patterns work like `.gitignore`: a name with no slash (`checkstyle.xml`, `auth`) matches at any depth, and a folder name covers everything inside it. A pattern with a slash is matched from the project root. `**` crosses folders. Upper and lower case are ignored.

Already sensitive without any configuration: `.env` files, `*.pem`, `*.key`, SSH keys, `credentials*`, `secrets.*`, the folders `auth`, `security`, `secrets`, `payment(s)`, `billing`, `migrations`, `.github/workflows`, and `.claude/guardrails.json` itself.

## Steps

1. Read `.claude/guardrails.json` if it exists. Keep what is there unless the user asks to change it.
2. Look at the project and find candidates:
   - **Rules**: read `references/rules.md` and take the sets that fit, with this project's real folders and commands. Offer the rule for tests whenever the project has tests.
   - **Protected files**: files that hold the rules the project's work is judged by. These are the settings of code checkers and formatters, their ignore lists, and shared style settings. An agent under pressure is tempted to weaken these instead of fixing its work. Include the ignore lists: one added line there silences a check without touching the rules.
   - Do **not** propose files that are changed in ordinary work, even when they also hold some checker settings. A file that lists the project's dependencies is the usual example: protecting it would block adding a library. Build and test settings are ordinary work too.
   - **Exempt**: generated output, vendored copies of other people's code, scratch folders.
   - **Sensitive**: folders specific to this project where a mistake is expensive and that the built-in list does not cover, such as deployment or infrastructure definitions.
   - **Dangerous commands**: destructive commands of the tools this project really uses. Leave empty unless you find one.
3. Show the user the proposed file, with one short reason per entry. Ask them to confirm or change it. Do not write before they answer.
4. Write `.claude/guardrails.json`. The first edit of an existing file will be stopped once with questions, because the file is sensitive. Answer them and retry.
   Then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/preview.js" <project-folder>` and look at the files each rule covers. A rule that covers nothing, or ordinary source files, has a wrong pattern: fix it. Tell the user how many files each rule covers.
5. Tell the user the file should be committed, so the whole team gets the same lists.

## When a check blocks too much

- Many first-edit stops in a large change: add the folder to `exempt`, or set `maxDenials`.
- One whole check is unwanted: each of the four checks, and the rules together, has its own switch in the plugin's settings (`/plugin`, then guardrails, then configure). Say which switch; do not edit the plugin.
- A rule stops too often: narrow its `files`, add `except`, or lower `explain` to `report`.
- A protected file must really change: the user removes it from `protectedFiles` or edits it themselves. Do not work around the block with a terminal command.
