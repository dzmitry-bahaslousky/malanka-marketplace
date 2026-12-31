# CLAUDE.md

Claude Code plugin marketplace. `.claude-plugin/marketplace.json` lists the plugins; each one lives in `plugins/<name>/`. `.agents/plugins/marketplace.json` lists the same plugins for Codex, from the same files.

## Validate

```bash
node .github/scripts/validate.js
```

CI runs the same command on every push and pull request. Each check is a module in `.github/scripts/validate/`.

Plugins with scripts keep their tests in `plugins/<name>/test/*.test.js`. CI runs them too:

```bash
node --test "plugins/*/test/*.test.js"
```

## Adding or changing a plugin

Before building a new plugin or skill, look for ready-made ones and show Dima what you found.

1. Create `plugins/<name>/.claude-plugin/plugin.json` with `name` and `version` `0.1.0`. Pick a name that no folder in `plugins/` or entry in `marketplace.json` uses yet. A plugin keeps `0.1.0` until it is first merged to `main`; after that, bump the version with every behaviour change.
2. Add skills (`skills/<skill>/SKILL.md`), agents (`agents/*.md`), commands (`commands/*.md`), hooks (`hooks/hooks.json`) or MCP servers (`.mcp.json`) as needed.
3. Add an entry to `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`. Later, edit `marketplace.json` only when that entry changes.
   It also gets an entry in `.agents/plugins/marketplace.json` (Codex).
4. Add a row with `/plugin install <name>@malanka-marketplace` to the plugin table in `README.md`.
5. Bump `version` in `plugin.json` when files that ship behaviour change: `SKILL.md`, hooks, scripts, agents, commands, the manifest. Docs-only changes (README, design notes) keep the current version.
6. Run the validator.
7. Change only what the task names. A new plugin touches its own folder, its catalogue entry and its README row. Hooks, other plugins' files and their versions stay as they are unless the task names them. A hook runs on every prompt, so adding one is a product decision for Dima: propose it, do not ship it inside a skill change.
8. This repo is public. Examples and test data never come from a customer's or employer's system: leave such a file out and say so in the report. Name any new file over 200 KB before committing.
9. Write every file of a plugin in English: skills, descriptions, templates, README, examples and test data. To make a skill load on requests in other languages, write "in any language" in its description instead of adding translated phrases. Claude still answers in the user's language. Some older plugins have Russian text; translate it only when the task names that plugin.
10. Every skill starts from a plain request, typed or spoken, without its command. Dima mostly talks by voice and not directly in Claude, so a command is inconvenient (his rule, 2026-12-31). Put the words a person would say in the description. If a skill is costly or creates files, write there that it runs only when the person directly asks, as in `spec:write`. Make a skill command-only only when Dima asks for exactly that.

Read a plugin's current behaviour from its own README and code. Old design notes are history.

## Plugins linked from their author's repo

Pin every linked plugin the same way, in both catalogues:

- `sha`: always. It names the exact commit; a release tag can be moved by the author.
- `ref`: the release tag of that commit, when the author publishes releases. Leave it out when there are none.

Every Monday `.github/workflows/update-pins.yml` looks at all linked plugins and opens a pull request when there is a new release or, for a plugin without `ref`, when new commits change its files. Merge it to take the changes; close it to skip them. Read the changed scripts and hooks before merging. To see what it would propose now: `node .github/scripts/update-pins.js --dry-run`.

## Branches, pull requests, merging

- Bring every change to `main` through a pull request. Push normally and keep history as it is.
- Name new branches `feature/<name>`.
- Assign each pull request to @dzmitry-bahaslousky.
- Write the commit message in the style of `git log`: what changed, then the plugin and new version in brackets.
- Merge only when all checks are green, including "Validate marketplace". When a check fails, stop and report it with a log excerpt.
- Merge with a merge commit, as in earlier pull requests, then delete the remote branch.

## Plugin manifest rules

Claude Code often fails quietly on these: a plugin is skipped, a skill never loads, or the error is vague. Don't remove a validator check without reading the reason here first.

| Rule | Why | Enforced by |
|---|---|---|
| Every plugin has `plugin.json` with a semver `version` | Installed plugins are cached by version. Without one, the cache keys on the repo's commit hash, so every commit to the repo looks like a new release of that plugin | validator |
| Bump `version` whenever a plugin's behaviour changes | Updates are tracked by version; a change without a bump may never reach installed users. Docs-only changes don't need to reach users as a release | nobody: check it in review |
| `plugin.json` `name` matches the marketplace entry | The entry name is what users install; a mismatch breaks install | validator |
| Don't declare `"hooks": "./hooks/hooks.json"` | That file is loaded automatically; declaring it too causes "Duplicate hooks file detected" | validator |
| Don't add an `"agents"` field | `agents/` is found by folder name; ECC hit `agents: Invalid input` with it. Learned from ECC, may be outdated | validator |
| Hook commands reference files as `${CLAUDE_PLUGIN_ROOT}/...` | Installed plugins run from a versioned cache folder, not from this checkout | nobody: check it in review |
| Hooks exit 0 on their own errors, unless they are a safety check | A broken reminder must not block the user's work | nobody: check it in review |
| A plugin only uses files inside its own folder | Each plugin is copied into its own cache folder; paths into another plugin don't exist after install | nobody: check it in review |
| A plugin-root `.mcp.json` starts its servers for every user | Ship one only if everyone who installs the plugin should run those servers | nobody: check it in review |
| Skill `description` says *when* to use the skill | It is the only part always in context, so it decides whether the skill ever loads | validator checks it exists; wording is on you |
| Agent `tools` is a comma-separated string, not a YAML list | Lists are rejected | validator |
| No personal paths (`/Users/<name>`, `/home/<name>`) in shipped files | They break on every other machine | validator |
| A command-only skill has `disable-model-invocation: true`, and its description says it runs only on `/plugin:skill` | Without the flag the model may load it on its own; the description is what people read in the skill list | nobody: check it in review |
| A command-only skill also has `agents/openai.yaml` with `policy: allow_implicit_invocation: false` | Codex does not read `disable-model-invocation` | validator |
| A skill that uses `${CLAUDE_PLUGIN_ROOT}` says which folder to use outside Claude Code | Codex leaves the variable empty, so the path points nowhere | validator |
| A hook script that reads `CLAUDE_PLUGIN_OPTION_*` or `CLAUDE_PLUGIN_DATA` first calls `prepare()` of `scripts/lib/codex-settings.js` | Codex sets no options and has a data folder of its own; `prepare()` fills in both | validator |
| A `.mcp.json` with `${...}` has `.codex-plugin/plugin.json`, `codex.mcp.json` and `scripts/codex-mcp.js` next to it, with the same name, version and description | Codex does not fill in the variables | validator |
| The copies of `codex-settings.js`, `codex-session.js`, `codex-ask.js` and `codex-mcp.js` are identical in all plugins | A plugin may only use its own files, so each has a copy; change one, copy it to all | validator |
