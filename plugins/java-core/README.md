# java-core

Base plugin for every Java project. It holds the conventions shared by all Java code, and a setup skill that records what is specific to one project in that project's `CLAUDE.md`.

```bash
/plugin install java-core@malanka-marketplace
```

## What it does

| Skill | When it runs | What it does |
|---|---|---|
| `conventions` | Claude reads or edits a `.java` file (`paths: **/*.java`), or Java code is discussed, explained or reviewed. It is not in the `/` list (`user-invocable: false`) | Loads the rules for readable, well-structured Java code (names, methods, comments, errors, class design, tests) and a short checklist to go through before finishing a Java change |
| `setup` | Only when the user types `/java-core:setup`; it never starts on its own | Finds the build tool, Java version, framework, test stack and code checkers from the build files; checks the local JDK and build wrapper with `--version` commands; proposes a "Java" section with build and test commands for the project's `CLAUDE.md` and writes it only after the user agrees |

A plugin cannot ship a `CLAUDE.md`, so the shared rules live in the `conventions` skill and the project facts go into each project's own `CLAUDE.md` through `setup`. Where the project's `CLAUDE.md` is more specific, it wins over `conventions`.

`setup` never installs anything, never runs a build or the test suite, and never reads `.env` or other files with secrets.

More specific Java plugins (for example for Spring) can build on this one later; `setup` is the place that will offer them.
