# Malanka Marketplace

A plugin marketplace for Claude Code, providing a curated collection of plugins for enhanced development workflows and specialized domain expertise.

## Overview

This marketplace serves as a centralized catalog for distributing Claude Code plugins. Plugins can be added to this marketplace and distributed to teams and communities via GitHub.

## Available Plugins

Add the marketplace once:

```bash
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
```

Then install the plugins you want:

| Plugin | What it does | Install |
|--------|--------------|---------|
| [note-taker](plugins/note-taker) | Turns meeting and lecture transcripts into structured notes | `/plugin install note-taker@malanka-marketplace` |
| [git](plugins/git) | `commit` skill: commits on request without a preview, explains why in the message, checks the files for secrets; `/git:review` for background code review of branches, PRs and MRs: picks its depth from what the change touches and checks findings | `/plugin install git@malanka-marketplace` |
| [anki](plugins/anki) | Makes illustrated Anki cards that fit your collection; AnkiConnect MCP | `/plugin install anki@malanka-marketplace` |
| [yt-dlp](plugins/yt-dlp) | Downloads video, audio, playlists, subtitles and metadata | `/plugin install yt-dlp@malanka-marketplace` |
| [mermaid](plugins/mermaid) | One `mermaid-cli` skill: renders Mermaid diagrams locally with `mmdc` to PNG, SVG or PDF, checks syntax, explains options, configs and errors | `/plugin install mermaid@malanka-marketplace` |
| [learn](plugins/learn) | Explains a concept in a short structured chat answer, or a topic as an illustrated explainer page; keeps every answer simple and structured | `/plugin install learn@malanka-marketplace` |
| [explainer](plugins/explainer) | `/explainer:visual-explainer`, by command only: explains a thing or a task analysis essence first, as a chat answer or one offline HTML page with pictures, self-playing diagrams and interactive animations (phone and Safari). Brings `illustrate` and `animate` with it; in Codex install both separately | `/plugin install explainer@malanka-marketplace` |
| [animate](https://github.com/cth9191/animate) | Draw short animations in code, with seven styles. Preview in one HTML file or export MP4 with FFmpeg | `/plugin install animate@malanka-marketplace` |
| [illustrate](plugins/illustrate) | Makes one picture that lets people get one idea at a glance, in the look of the place it goes to: to scale for a formal document, a worked example for numbers and days, one scene for a slide, a small story for a README or an article. Uses the image generator when the session has one (Codex does) and draws SVG otherwise; looks at the result and improves it | `/plugin install illustrate@malanka-marketplace` |
| [database-core](plugins/database-core) | Read-only SQL reviewer agent, general database principles, and `db-setup`: finds which database the project uses and offers the matching database plugin after you agree | `/plugin install database-core@malanka-marketplace` |
| [database-postgres](plugins/database-postgres) | PostgreSQL playbook: column types, indexing, RLS, lock-safe migrations, query plans, diagnostics and pooling, with safety rules for live databases | `/plugin install database-postgres@malanka-marketplace` |
| [google](plugins/google) | Google Chat MCP: list chats, read and search messages; sending is an opt-in setting. NotebookLM: notebooks, sources, audio overviews, quizzes | `/plugin install google@malanka-marketplace` |
| [linux](plugins/linux) | Creates, checks and debugs cron jobs and systemd timers on your machine, avoiding the traps that make them fail silently | `/plugin install linux@malanka-marketplace` |
| [guardrails](plugins/guardrails) | Checks Claude's tool calls before they run: refuses git check bypasses and edits to protected files, makes Claude look around before a first edit or a destructive command, and follows your project's own rules, such as "fix the code, not the test". Works in any language | `/plugin install guardrails@malanka-marketplace` |
| [verify-yourself](plugins/verify-yourself) | Before Claude finishes work that changed something, sends it back once to check every point of your request against real evidence, finish what was missed and say what is still unchecked. Stays silent when nothing was changed | `/plugin install verify-yourself@malanka-marketplace` |
| [session-memory](plugins/session-memory) | Keeps short notes for every session (your requests, edited files, a summary of what was decided and what failed). A new session in the same folder gets a list of the earlier ones, and Claude reads the notes of the one your task needs; `/session-memory:save-session` writes a detailed handoff | `/plugin install session-memory@malanka-marketplace` |
| [self-learn](plugins/self-learn) | Claude gets better with every session: after a session closes, a background review saves the habits you repeated (to Claude's memory) and writes skills for the problems you solved, one per tool, merging its own twins once a week; `/self-learn:learn` saves a skill on request, `/self-learn:manage` lists and removes them | `/plugin install self-learn@malanka-marketplace` |
| [sonarqube](plugins/sonarqube) | SonarQube MCP: Claude reads issues, quality gates and measures of your SonarQube Server projects and pull requests; read-only by default | `/plugin install sonarqube@malanka-marketplace` |
| [hindsight](plugins/hindsight) | Shared long-term memory on your own Hindsight server: Claude recalls what you and your other agents told it, loads your standing rules at session start, and saves what is worth keeping when a session ends | `/plugin install hindsight@malanka-marketplace` |
| [obsidian-knowledge](plugins/obsidian-knowledge) | Uses your Obsidian vault as long-term knowledge: Claude looks there when a task depends on people, processes or past decisions, and proposes what is worth keeping; works next to the official Obsidian skills | `/plugin install obsidian-knowledge@malanka-marketplace` |
| [skill-finder](plugins/skill-finder) | `suggest` looks at your project, new or existing, names the few plugins of this marketplace that fit, with the reason for each, and installs them after a yes; `find` searches the findskills.org catalog for a ready-made skill (SKILL.md) or MCP server and shows each result with its link and author | `/plugin install skill-finder@malanka-marketplace` |
| [code-core](plugins/code-core) | Base plugin for code in any language: `conventions` loads when Claude works on source files and keeps code readable and well structured (names, functions, comments, errors, design, tests), in the project's own style and the language's idioms. Replaces `java-core` | `/plugin install code-core@malanka-marketplace` |
| [java-spring](plugins/java-spring) | Spring and Spring Boot conventions for any version, works next to `code-core`: `conventions` loads on Spring code with five facts about how Spring works and the rules that follow, and opens a short file only when the code needs it (REST controllers, HTTP clients, tests); every rule links to the official docs | `/plugin install java-spring@malanka-marketplace` |
| [api-design](plugins/api-design) | REST API contracts for any language: `rest-api-design` designs a new API from what its users need, reviews an OpenAPI file, and shows which changes would break existing clients, including the silent ones | `/plugin install api-design@malanka-marketplace` |
| [framing](plugins/framing) | Frames an idea before anyone builds it: `clarify` asks up to five questions, one at a time, and retells the idea; `write` records it as a one-page `intent.md`, when you ask or agree to the offer | `/plugin install framing@malanka-marketplace` |
| [spec](plugins/spec) | Agrees how one task should work before it is coded: `write` puts it on one page in `spec/`. `adr` records a costly decision with its options and reasons, in your project's own ADR template or in a short or detailed one, and checks an existing ADR. Both run only when you ask | `/plugin install spec@malanka-marketplace` |
| [architecture](plugins/architecture) | Designs a system and shows how it is built. `design` starts from what must not go wrong, compares options from the simplest one up, and tries to break the result: transactions, messages, failures, boundaries, data, caching. `c4` finds its parts and links in the code, checks the list with you, and draws C4 diagrams (SVG or PNG) with Structurizr from one text model that is easy to update. Needs Docker or Java 21 for the pictures | `/plugin install architecture@malanka-marketplace` |
| [presentation](plugins/presentation) | Leads a talk from the first idea to the day you give it: `brief`, `research`, `idea`, `plan`, `slides`, `check`. You decide at every step; slides are built only after your "yes" to the plan, in your template or a minimal style, as Google Slides or a `.pptx` file, whichever you choose. Needs the `pptx` skill, and Google connectors for Google Slides | `/plugin install presentation@malanka-marketplace` |
| [playwright](plugins/playwright) | A real browser through Microsoft's Playwright CLI: Claude opens and reads pages or your local app, clicks, fills forms, takes screenshots and PDFs, checks console and network; costs tokens only when used | `/plugin install playwright@malanka-marketplace` |
| [playwright-mcp](plugins/playwright-mcp) | Microsoft's Playwright MCP server: browser tools for long, exploratory sessions; settings for headless, browser, extra tools and a kept or isolated profile | `/plugin install playwright-mcp@malanka-marketplace` |
| [penpot](plugins/penpot) | Penpot's own MCP server for the Penpot cloud: Claude reads, checks and changes the design file you have open in the browser. Needs a Penpot account; you sign in once, no key is stored in the plugin | `/plugin install penpot@malanka-marketplace` |
| [skill-authoring](plugins/skill-authoring) | Makes a new skill or improves one by Anthropic's best practices: `create` first shows where Claude fails without the skill, writes only what fixes that, checks the files with a script and compares the results with and without it. The test runs use your Claude plan or API credit | `/plugin install skill-authoring@malanka-marketplace` |
| [impeccable](https://github.com/pbakaus/impeccable) | Frontend design skill by Paul Bakaus, linked from its own repo: `/impeccable audit`, `critique`, `polish` and other commands for websites and app UI. Its hooks check UI files after edits and download a checker program from the author's GitHub on first use | `/plugin install impeccable@malanka-marketplace` |
| [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | UI design system by product type, linked from its own repo: finds a style, palette, font pairing and UX rules in a local database for web, mobile and desktop apps; also has skills for brand, banners and slides. Its search scripts need Python 3 | `/plugin install ui-ux-pro-max@malanka-marketplace` |
| [taste-skill](https://github.com/Leonxlnx/taste-skill) | Distinctive landing pages, portfolios and promo sites, linked from its own repo; includes a copywriting skill. Its scripts need Node 22+ and Chrome, Edge or Chromium. While the design skill is in use, a hook runs when Claude stops and checks builds made with the skill's older full kit | `/plugin install taste-skill@malanka-marketplace` |
| [hallmark](https://github.com/Nutlope/hallmark) | Start a new website or page from a ready-made visual theme, linked from its own repo: `/hallmark:hallmark <what to build>` picks a theme and a page shape, builds the page and checks it for typical AI-design mistakes; `redesign` and `audit` work on an existing page. Its scripts need Node, and the browser check needs Chrome. It can generate images through Together AI only if you set `TOGETHER_API_KEY` | `/plugin install hallmark@malanka-marketplace` |
| [awwwards](https://github.com/juliobsz/skills) | Build an award-level website from one line, linked from its own repo: concept, design, motion, then browser checks and an independent critic, with fixes until every category scores 8/10. A run is long and uses many tokens. Needs Node 20+ and adds Playwright and axe-core to the site's project | `/plugin install awwwards@malanka-marketplace` |
| [jury](https://github.com/juliobsz/skills) | Score any website the way an Awwwards jury would, linked from its own repo: takes screenshots and measurements, gives a score card and a ranked list of fixes, and does not change the site. Needs Node 20+; installs Playwright once into `~/.cache/jury` | `/plugin install jury@malanka-marketplace` |
| [site-clone](https://github.com/cth9191/site-clone) | Study or rebuild an existing website from its URL, linked from its own repo: `/site-clone:clone-site <url> --analyze-only` measures the page in a browser and writes how it is built; without the flag it also rebuilds the page locally and compares the pixels, and `/site-clone:remix-site` turns the copy into your own design. Scroll settings of a GSAP library bundled into the site's code cannot be read. Needs Node 18+ and a browser tool such as `playwright`. Do not publish other people's texts, logos or licensed fonts | `/plugin install site-clone@malanka-marketplace` |

## Codex

All plugins also work in OpenAI Codex, from the same files. Add the marketplace once, then install what you need:

```bash
codex plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
codex plugin add git@malanka-marketplace
```

Call a skill with `$`, for example `$git:commit`, not with `/git:commit`.

### What the two tools share

| What | How |
|---|---|
| Your own skills and a project's skills | `self-learn` links `.claude/skills` and `.agents/skills` to each other at each start, so each tool sees the skills of the other from the next session on. It only makes links, and only when both tools are on the machine. Setting: `share_skills` |
| Learned skills and habits | One store for both. In Codex the habits and the project's Claude memory are shown at the start |
| Session notes | One folder for both: a session of one tool can be found and continued in the other (`session-memory`) |
| Long-term memory | The same Hindsight bank (`hindsight`) |
| Guardrails of a project | The same `.claude/guardrails.json` |
| Project instructions | Not by these plugins. To let Codex read `CLAUDE.md`, put `project_doc_fallback_filenames = ["CLAUDE.md"]` into `~/.codex/config.toml` |

### Hooks need your approval

Codex runs a plugin's hooks only after you allow them: open `/hooks` once after installing, and again after an update that changes them. Until then the plugin's automatic part is silently off. This concerns `anki`, `learn`, `guardrails`, `verify-yourself`, `session-memory`, `self-learn`, `hindsight` and `impeccable`. Unattended runs with `codex exec` use the same approval; `--dangerously-bypass-hook-trust` skips it for one run.

### Settings

Codex has no settings for plugins. Write them to `~/.config/malanka-marketplace/<plugin>.json`, with the option names of the plugin's README:

```bash
mkdir -p ~/.config/malanka-marketplace
(umask 077; cat > ~/.config/malanka-marketplace/sonarqube.json) <<'EOF'
{"url": "https://sonar.example.com", "token": "<your token>"}
EOF
```

What is missing there comes from the settings you gave Claude Code, except secrets, and then from the defaults. `hindsight` reads its own file only, so that each tool has its own key and name. `anki` and `learn` have one switch each and no file: turn their hook off in `/hooks`.

### Other differences

- Codex does not load the agents of a plugin. `git:review` and `database-core` follow the agent's instructions themselves, in the same session.
- Background summaries and reviews of a Codex session run through Codex, with the model set there.
- `skill-finder:suggest` installs for the user, not for one project: Codex has no project scope.

## Adding Plugins to This Marketplace

### Option 1: Plugins in Same Repository (Recommended for Small Collections)

1. Create your plugin in the `plugins/` directory:

```bash
mkdir -p plugins/my-plugin/.claude-plugin
# Add your plugin files
```

2. Add the plugin entry to `.claude-plugin/marketplace.json`:

```json
{
  "plugins": [
    {
      "name": "my-plugin",
      "source": "./plugins/my-plugin",
      "description": "Brief description of what the plugin does",
      "version": "1.0.0",
      "author": {
        "name": "Your Name"
      },
      "category": "productivity",
      "keywords": ["keyword1", "keyword2"]
    }
  ]
}
```

### Option 2: Reference External GitHub Repositories (Recommended for Large Plugins)

Add plugin entries that reference external repositories:

```json
{
  "plugins": [
    {
      "name": "external-plugin",
      "source": {
        "source": "github",
        "repo": "owner/plugin-repo"
      },
      "description": "Plugin hosted in separate repository",
      "version": "2.0.0"
    }
  ]
}
```

### Option 3: Reference Other Git Repositories

```json
{
  "plugins": [
    {
      "name": "gitlab-plugin",
      "source": {
        "source": "url",
        "url": "https://gitlab.com/team/plugin.git"
      },
      "description": "Plugin from GitLab"
    }
  ]
}
```

## Plugin Entry Schema

### Required Fields

- `name`: Kebab-case identifier (e.g., "my-plugin")
- `source`: Path or repository reference

### Optional Metadata Fields

- `description`: Brief description
- `version`: Semantic version (e.g., "1.0.0")
- `author`: `{ "name": "...", "email": "..." }`
- `homepage`: Documentation URL
- `repository`: Source code URL
- `license`: SPDX identifier (MIT, Apache-2.0, etc.)
- `keywords`: Array of search tags
- `category`: Plugin category
- `tags`: Additional searchability tags

### Optional Component Paths

- `commands`: Custom command file paths
- `agents`: Custom agent file paths
- `hooks`: Hook configuration object
- `mcpServers`: MCP server configurations
- `lspServers`: LSP server configurations

## Validation

Validate your marketplace structure:

```bash
# Repo checks (also run in CI on every push and pull request)
node .github/scripts/validate.js

# Using Claude Code
/plugin validate .

# Or using CLI
claude plugin validate .
```

## Publishing Workflow

1. **Create plugins** in `plugins/` directory or reference external repos
2. **Update** `.claude-plugin/marketplace.json` with plugin entries
3. **Validate** marketplace structure
4. **Commit and push** to GitHub
5. **Users add** your marketplace via `/plugin marketplace add owner/repo`
6. **Users install** plugins via `/plugin install plugin-name@malanka-marketplace`

## Resources

- [Claude Code Plugin Documentation](https://code.claude.com/docs/en/plugins)
- [Plugin Marketplace Documentation](https://code.claude.com/docs/en/plugin-marketplaces)
- [Plugin Development Guide](https://code.claude.com/docs/en/plugin-development)

## License

MIT License - see [LICENSE](LICENSE) file for details
