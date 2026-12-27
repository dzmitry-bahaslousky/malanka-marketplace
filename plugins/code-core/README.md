# code-core

Base plugin for code in any language. It holds the conventions for readable, well-structured code that are the same in Java, Python, TypeScript, Go and the rest. It replaces `java-core`.

```bash
/plugin install code-core@malanka-marketplace
```

## What it does

| Skill | When it runs | What it does |
|---|---|---|
| `conventions` | Claude writes, edits, reviews or refactors source code. It is not in the `/` list (`user-invocable: false`) | Loads the rules (names, functions, comments, errors, design, tests, size of the change) and a short checklist to go through before finishing |

The rules say what good code does, not how one language writes it. Claude finds the language version, frameworks and commands in the project's own files and applies each rule the way that language does it. The user's request and the project's own `CLAUDE.md` win where they say something else.

More specific plugins work next to this one, for example `java-spring` for Spring projects.

## Coming from `java-core`

| `java-core` | Now |
|---|---|
| `conventions`, Java only | `conventions`, any language. Rules tied to Java (records, `Optional`, Javadoc) are now said without the language |
| `setup`: a "Java" section in `CLAUDE.md`, a JDK check | Gone. Claude reads the build files itself; to write such facts down, use Claude Code's own `/init` |
| `setup` offers `java-spring` | `/skill-finder:suggest` offers the plugins that fit a project |

In Claude Code an installed `java-core` becomes `code-core` at the next session start after the marketplace updates (the `renames` map in `marketplace.json`). In Codex, remove `java-core` and add `code-core`.

## Testing the skill

`test/scenarios/` holds short tasks with what Claude should do, on small invented projects in `test/fixtures/`. Run one with `test/run-scenario.sh <name>`; add `--without` to see what Claude does without the plugin. It needs the `claude` CLI and takes a few minutes.

| Scenario | Checks |
|---|---|
| `python-change` | a small change in untidy code stays small |
| `node-change` | the new code follows the style that is there |
| `java-version` | Claude finds the Java version, test library and test command itself |
| `no-code` | the skill stays out when no code changes |
