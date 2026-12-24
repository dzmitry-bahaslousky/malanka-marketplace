# skill-finder

Two ways to get the right tools for your work: `suggest` picks from your own plugin marketplace for the current project, `find` searches the public [findskills.org](https://findskills.org) catalog for one task.

## Skills

### `suggest`

Ask "which plugins fit this project?" in any language, or type `/skill-finder:suggest`. Claude looks at the project and names at most five plugins: what to install now, what to add later and when, and which technology no plugin covers. Each one comes with its reason: a file, an accepted decision or your own words.

| Project | What it goes by |
|---|---|
| New, nothing agreed | Nothing to go by yet: only plugins that help to agree on the idea |
| New, stack chosen | Accepted decisions and specs (`decisions/`, `spec/`, `intent/`). A decision that is still `proposed` does not count |
| Existing | Build files, dependencies, migrations, code |
| Changed since last time | The same; what is already on is not offered again |

It installs only after you say yes, and only for this project on this machine (`--scope local`). It never starts by itself during ordinary work.

The list of plugins comes from `claude plugin list --available --json`, so there is no table to keep up to date: a new plugin is judged by its description. `scripts/catalog.js` cuts that output down to one marketplace, `malanka-marketplace` unless you name another: `/skill-finder:suggest <marketplace>`. A plugin that was published recently appears after `/plugin marketplace update`. Needs `node`.

To play the test scenarios: `test/run-scenario.sh <name>`, with the names in `test/scenarios/`. They start real Claude sessions, but install nothing.

### `find`

Turns your task into a few keywords, sends **one** search request to the findskills.org API with `curl`, and shows the matches. Each result keeps its findskills.org link and its author, as the API terms require, and the list ends with `Источник: FindSkills.org — https://findskills.org`.

Examples:

- "is there a skill for making Anki cards?"
- "найди MCP-сервер для Google Calendar"
- `/skill-finder:find convert pdf to markdown`

It only searches. It installs nothing, stores nothing and runs nothing in the background. It needs **curl 8.3 or newer** (for `--variable`; check with `curl --version`) and `node` to format the list (without `node` Claude writes the list itself in the same shape).

The request is one line:

```
curl -sS -G --max-time 20 -w "\n%{http_code}" --variable "%FINDSKILLS_API_KEY=" --expand-header "Authorization: Bearer {{FINDSKILLS_API_KEY:trim}}" --data-urlencode "q=anki flashcards" --data-urlencode "limit=5" https://findskills.org/api/v1/search | node "${CLAUDE_PLUGIN_ROOT}/skills/find/scripts/format.js"
```

This command is all the skill may run without asking you: `allowed-tools` in its `SKILL.md` spells it out, with only the search words left open. Any other command goes through your normal permission prompt, including a lookup of one skill by its id. When you change the command, change the rule too; a test compares them.

curl takes the key from the environment itself, so the command has no shell-specific parts. When `FINDSKILLS_API_KEY` is not set, the header goes out empty and the API answers as for a guest.

### On Windows

- **cmd**: the same line works as is (`curl.exe` ships with Windows 10 1803+ and 11; older builds have curl 7.x, which lacks `--variable`).
- **PowerShell 7**: the same line works as is.
- **Windows PowerShell 5.1**: `curl` there is an alias for `Invoke-WebRequest`, so write `curl.exe` instead of `curl`. Its pipe may also break non-Latin text; use cmd or PowerShell 7 if names come out garbled.
- To try it by hand outside Claude Code, replace `${CLAUDE_PLUGIN_ROOT}` with the plugin folder path.

## API key (optional)

The skill reads the key only from the environment variable `FINDSKILLS_API_KEY`. Put it in the environment, never in the chat, a file in this repo or a command line you share. A free key: GitHub login at https://findskills.org/developers. Restart Claude Code after setting it.

- **Linux** (bash): add `export FINDSKILLS_API_KEY=<your key>` to `~/.bashrc`
- **macOS** (zsh): add `export FINDSKILLS_API_KEY=<your key>` to `~/.zshrc`
- **Windows cmd** (saved for new windows): `setx FINDSKILLS_API_KEY "<your key>"`
- **Windows PowerShell** (saved for new windows): `[Environment]::SetEnvironmentVariable("FINDSKILLS_API_KEY", "<your key>", "User")`

### Authors

The API does not send the `author` field for now: on 2026-12-12 the search answered without it both with and without a key in the environment. Each result then says `автор не передан API` instead of dropping the line. When the API starts sending authors, the list shows them with no change to the plugin.

### Limits

- Without a key: 30 requests a minute, 200 results a day.
- With a key (tier `registered`): 300 a day.

That is why the skill makes one search of 5 results per request, at most one more if nothing was found, and stops on 429 without retrying.

### API terms

The findskills.org API terms require keeping the source link and author names: no removing or changing attribution. So every result shows its `https://findskills.org/skills/<id>` link and author (or `автор не передан API`), and the list ends with `Источник: FindSkills.org — https://findskills.org`.

## Why not MCP

The plugin does not use MCP or the `findskills-mcp` package. One `curl` request covers the need; an MCP server would run a separate process for every user, and `findskills-mcp` would be downloaded and run through `npx`, which is third-party code on the user's machine.

## The findskills.org API as checked

Checked with `curl` against the live API on 2026-12-12, without a key.

### `GET https://findskills.org/api/v1/search`

Parameters (from `/api/v1/openapi`):

- `q` (or its alias `query`): 2–200 characters, required
- `limit`: 1–50, default 20
- `offset`: default 0
- `sort`: `relevance` (default), `quality`, `safety`, `stars`, `name`, `added`, `updated`

Search is keyword-weighted, not semantic: name ×10, tags ×4, author ×3, description ×1.

Live guest answer (`q=mcp server&limit=3`, HTTP 200):

```json
{
  "skills": [
    {
      "id": "smitambalia-mcp-server",
      "name": "Mcp Server",
      "description": "MCP Servers",
      "tags": [],
      "category": "integration",
      "safety_label": "community",
      "_hint": "Get your free API key at https://findskills.org/developers for full details (url, author, stars)."
    }
  ],
  "total": 9908, "limit": 3, "offset": 0,
  "query": "mcp server", "sort": "relevance",
  "next": "/api/v1/search?q=mcp+server&limit=3&offset=3"
}
```

By the OpenAPI schema (`SkillCompact`) a keyed answer also has `author`, `url` (source repository), `source` (`clawhub`, `github`, `smithery`, `manual`) and `stars`; a live search with a key on 2026-12-12 still came back without them (see Authors above). 12 daily "featured" skills come with full fields even without a key and carry `"_featured": true`.

Errors seen live:

- `q` missing → 400 `{"error":"Missing required parameter: q"}`
- `q=a` → 400 `{"error":"Search query must be at least 2 characters."}`

Response headers seen live: `x-auth-status: no-key`, `x-ratelimit-limit: 30`, `x-ratelimit-remaining`, `x-quota-limit: 30`, `x-quota-remaining`, `x-quota-reset` (Unix time). Each result returned lowers `x-quota-remaining` by one.

### `GET https://findskills.org/api/v1/skills/{id}`

Without a key it answered **429** on the live API, for real ids and unknown ids alike:

```json
{"error":"Service temporarily unavailable for anonymous requests. Please register for a free API key at https://findskills.org/developers to continue.","retry_after_seconds":3600}
```

with header `retry-after: 3600`. The skill does not call it unless you ask about one skill.

### `GET https://findskills.org/api/v1/openapi`

Returns the OpenAPI 3.0.3 spec (HTTP 200, JSON). It also lists `/stats`, `/skills` (list with filters) and `/tags`; the skill does not use them.

### Skill pages

`https://findskills.org/skills/{id}`: this format comes from the site's `sitemap-skills.xml`. Opening a page with `curl` answered the same 429 for anonymous requests; in a browser it is the normal page.

### Limits in the API's own docs (they disagree)

- `llms.txt`: guest 30 searches/10 min, 30 detail lookups/5 min, **200 results/day**; 30 requests/min per IP.
- OpenAPI description: guest 15 detail lookups/5 min, 30 searches/10 min, **30 results/day**.
- OpenAPI 429 description: guest **10 results/day**.
- Live headers: `x-quota-limit: 30`.

The skill assumes the strictest: one search of 5 results per request, at most one more if nothing was found, no retry on 429.

### robots.txt

`https://findskills.org/robots.txt` has `Disallow: /api/` for `User-agent: *` and for `Claude-User`, `ChatGPT-User` and the search engines, while `llms.txt` and the OpenAPI spec tell agents to use the Search API.

## Install

```
/plugin install skill-finder@malanka-marketplace
```
