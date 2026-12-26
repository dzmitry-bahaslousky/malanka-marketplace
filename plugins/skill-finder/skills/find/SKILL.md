---
name: find
description: Find a ready-made agent skill (SKILL.md) or MCP server for a task in the findskills.org catalog and show the matches with links and authors. Use when the user asks "is there a skill for X", "find a skill/MCP server that does X", "найди навык для …", "есть ли MCP-сервер для …", or types /skill-finder:find.
argument-hint: "<what the skill should do>"
allowed-tools:
  - 'Bash(curl -sS -G --max-time 20 -w "\n%{http_code}" --variable "%FINDSKILLS_API_KEY=" --expand-header "Authorization: Bearer {{FINDSKILLS_API_KEY:trim}}" --data-urlencode "q=*" --data-urlencode "limit=5" https://findskills.org/api/v1/search)'
  - 'Bash(node "${CLAUDE_PLUGIN_ROOT}/skills/find/scripts/format.js")'
---

# Find a skill on findskills.org

One search request to the findskills.org API, formatted by `scripts/format.js`. Nothing is installed, stored or cached.

## Budget: one request

The API is small and strict. Without a key: 30 requests a minute and 200 results a day; with a key (tier `registered`): 300 a day. Every result counts.

- Make **one** search per user request, `limit=5`.
- A second search is allowed only when the first found nothing, with different keywords. Never more than two.
- Do not call the detail endpoint `/api/v1/skills/{id}` unless the user explicitly asks about one specific skill.
- On **429**, stop: tell the user the limit is used up and how long to wait (the script prints it). Do not retry, do not loop.
- Do not scrape the findskills.org website: only the Search API.

## Steps

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

1. Turn the task into 1–4 short English keywords (the catalog matches names, tags, authors and descriptions; it is not semantic). Example: "make an Anki card from a web page" → `anki flashcards`. The query must be 2–200 characters. Drop quotes (`"` and `'`) from it.

2. Run the search: one command, one line. The key, if the user has one, comes only from the environment variable `FINDSKILLS_API_KEY`; never ask the user to paste it into the chat, never print it, never write it anywhere. curl reads it itself (`--variable`, curl 8.3+) and sends `Authorization: Bearer <key>`; when the variable is not set the header goes out empty and the API treats the call as a guest one.

   ```
   curl -sS -G --max-time 20 -w "\n%{http_code}" --variable "%FINDSKILLS_API_KEY=" --expand-header "Authorization: Bearer {{FINDSKILLS_API_KEY:trim}}" --data-urlencode "q=KEYWORDS" --data-urlencode "limit=5" https://findskills.org/api/v1/search | node "${CLAUDE_PLUGIN_ROOT}/skills/find/scripts/format.js"
   ```

   Replace only `KEYWORDS`. Keep the command on one line and in double quotes: it then runs the same in bash, zsh, Windows cmd and PowerShell 7 (in Windows PowerShell 5.1 write `curl.exe`, not `curl`).

3. Show the script output to the user **as is**, then add one or two lines on which result fits the task best and why. Exit code 2 means rate limit (429), 1 another error: report the message, do not retry.

## Output rules (API terms)

The findskills.org API terms forbid removing or changing attribution, source URLs or author names. So every result you show keeps:

- its findskills.org link,
- its author (or the line saying the API did not send one),
- the source link, when the API sent one,
- and the closing line `Источник: FindSkills.org — https://findskills.org`.

You may shorten your own commentary, never these lines. Do not present a result as checked or safe: the catalog's `safety_label` is its own guess, and the user should read a skill before installing it.

If `node` is missing, run the same `curl` without the `| node ...` part and write the list yourself in the same shape: name, author, findskills.org link `https://findskills.org/skills/<id>`, source link, category and safety label, short description, closing source line.
