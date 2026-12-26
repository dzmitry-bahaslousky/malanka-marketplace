# hindsight

Shared long-term memory for Claude Code on your own [Hindsight](https://hindsight.ai) server. Every machine and agent that uses the same memory bank shares one memory: what you told one of them, the others can recall.

- **Session start:** loads what you list in *Loaded at session start*, for example a mental model with your standing rules.
- **Each prompt:** adds the memories that match it.
- **Session end:** sends the conversation to the server, which keeps what is worth remembering. Tool outputs are never sent; a tool call is sent as its name and the first line of its input.
- **Memory tools:** Claude can search or save on purpose during a session.

The plugin runs the official [`@vectorize-io/hindsight-coding-agents`](https://www.npmjs.com/package/@vectorize-io/hindsight-coding-agents) runtime, bundled in [`runtime/`](runtime/UPSTREAM.md) at a fixed version. Nothing is downloaded at run time.

## Install

```
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
/plugin install hindsight@malanka-marketplace
```

You need a running Hindsight server and Node.js. Then set the options in `/plugin` or from a shell:

```bash
claude plugin configure hindsight@malanka-marketplace --values-stdin <<'EOF'
{"api_url": "http://127.0.0.1:8888", "api_token": "<this machine's key>", "bank_id": "shared", "agent_name": "laptop", "session_context": "mental_model:owner-rules"}
EOF
```

Restart Claude Code afterwards. Until `api_url` is set the plugin does nothing.

## In Codex

The same plugin works in Codex, with the upstream runtime's own Codex files. It reads `~/.config/malanka-marketplace/hindsight.json` only, with the options below, and keeps the token there: make the file readable for you alone (`chmod 600`). Give Codex its own key and `agent_name`, and the same `bank_id`, to share one memory. Allow the hooks once with `/hooks`. The config is written to `coding-agent-codex.json` in the same data folder.

## Options

| Option | What it does | Default |
|---|---|---|
| `api_url` | Hindsight API address | empty: plugin off |
| `api_token` | This machine's key. Kept in Claude Code's secure credential store | empty |
| `bank_id` | Bank to read and write. Same bank everywhere = one shared memory | empty: one bank per git project |
| `agent_name` | Tags what this machine saves as `agent:<name>` | empty |
| `project_tags` | Tags what is saved as `project:<name>`: the git repository's name, or the folder's name outside a repository | on |
| `session_context` | Comma-separated `mental_model:<id>` or `page:<id>` loaded at session start | empty |
| `folder_context` | Extra items loaded at session start in a folder and everything inside it: `folder=item,item; folder=item`. The longest matching folder wins | empty |
| `auto_inject` | `recall` (matching memories, fast, free), `reflect` (written answer from the server's model, slower), `pages`, `none` | `recall` |
| `retain_context` | One sentence the server reads when saving a session | empty |
| `retain_sessions` | Save sessions when they end. Off: read-only memory | on |

## Per-project memory

Recall always searches the whole bank, so what one project learned can help another. Two options add project awareness on top:

1. `project_tags` tags every save with its project, for example `project:app`.
2. On the server, create a mental model limited to that tag (for example `app-conventions` with tags `["project:app"]`). It keeps a summary of that project's rules and refreshes itself.
3. `folder_context` loads it whenever a session starts in that project: `~/projects/app=mental_model:app-conventions`.

Filtering recall by tag is not offered: a tag filter would hide everything else in the bank, including your general rules.

## Safe defaults

The upstream runtime can do more than this plugin allows. These are always off here:

| Upstream feature | Why it is off |
|---|---|
| Rewriting the bank's settings (`manageBankConfig`) | It would replace the bank's own missions with coding-only ones, also for every other agent on that bank |
| Codebase survey (`codebaseSurvey`) | Runs `claude -p` with Haiku in the background, up to $2 a run |
| Git history import (`autoSeed`, `gitIngest`) | Fills a shared bank with commit messages |
| Self-update from npm (`autoUpdate`) | Code that runs on every prompt changes only through a reviewed plugin version |

Upstream tags `source:` and `harness:` are reserved by the runtime; it stamps `harness:claude-code` and `source:chat` itself.

## Files

| Path | What |
|---|---|
| `~/.claude/plugins/data/hindsight-malanka-marketplace/coding-agent.json` | Config written from your options on each run, without the token |
| `~/.hindsight/coding-agents-logs/` | Upstream runtime logs (`plugin.log`) |

## Coming from `npx @vectorize-io/hindsight-coding-agents install claude-code`?

Remove that install first, or both will run: `npx @vectorize-io/hindsight-coding-agents uninstall claude-code`.
