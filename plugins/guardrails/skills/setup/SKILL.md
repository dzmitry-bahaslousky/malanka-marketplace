---
name: setup
description: Create or update this project's guardrails list (.claude/guardrails.json) — which files Claude may not edit, which are sensitive, and which folders skip the checks. Use when the user asks to set up, configure or tune guardrails, wants to protect a file from being edited by Claude, or says a guardrails check blocks too much or too little.
---

# Set up guardrails for this project

The guardrails plugin checks tool calls before they run. The plugin names no language and no language's tools. Everything specific to a project lives in one file, `.claude/guardrails.json`. Your job is to propose that file's content for this project and write it once the user agrees.

## The file

```json
{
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
| `protectedFiles` | Claude cannot edit an existing file that matches. Creating a new one is allowed |
| `sensitive` | Added to the built-in sensitive list. The first edit of a matching file always gets the full questions, with no shortcuts |
| `exempt` | Matching files skip the look-before-edit check. Sensitive files are never exempt |
| `dangerousCommands` | Extra regular expressions. A terminal command that matches is stopped once, like `rm -r` |
| `maxDenials` | A budget per request: after this many stopped first edits since the user's last message, other files pass. The user's next message starts a new count. Sensitive files are always checked |

Patterns work like `.gitignore`: a name with no slash (`checkstyle.xml`, `auth`) matches at any depth, and a folder name covers everything inside it. A pattern with a slash is matched from the project root. `**` crosses folders. Upper and lower case are ignored.

Already sensitive without any configuration: `.env` files, `*.pem`, `*.key`, SSH keys, `credentials*`, `secrets.*`, the folders `auth`, `security`, `secrets`, `payment(s)`, `billing`, `migrations`, `.github/workflows`, and `.claude/guardrails.json` itself.

## Steps

1. Read `.claude/guardrails.json` if it exists. Keep what is there unless the user asks to change it.
2. Look at the project and find candidates:
   - **Protected files**: files that hold the rules the project's work is judged by. These are the settings of code checkers and formatters, their ignore lists, and shared style settings. An agent under pressure is tempted to weaken these instead of fixing its work. Include the ignore lists: one added line there silences a check without touching the rules.
   - Do **not** propose files that are changed in ordinary work, even when they also hold some checker settings. A file that lists the project's dependencies is the usual example: protecting it would block adding a library. Build and test settings are ordinary work too.
   - **Exempt**: generated output, vendored copies of other people's code, scratch folders.
   - **Sensitive**: folders specific to this project where a mistake is expensive and that the built-in list does not cover, such as deployment or infrastructure definitions.
   - **Dangerous commands**: destructive commands of the tools this project really uses. Leave empty unless you find one.
3. Show the user the proposed file, with one short reason per entry. Ask them to confirm or change it. Do not write before they answer.
4. Write `.claude/guardrails.json`. The first edit of an existing file will be stopped once with questions, because the file is sensitive. Answer them and retry.
5. Tell the user the file should be committed, so the whole team gets the same lists.

## When a check blocks too much

- Many first-edit stops in a large change: add the folder to `exempt`, or set `maxDenials`.
- One whole check is unwanted: each of the four checks has its own switch in the plugin's settings (`/plugin`, then guardrails, then configure). Say which switch; do not edit the plugin.
- A protected file must really change: the user removes it from `protectedFiles` or edits it themselves. Do not work around the block with a terminal command.
