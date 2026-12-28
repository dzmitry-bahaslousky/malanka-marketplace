# Testing a skill

Claude Code compares a plugin with and without itself: `claude plugin eval` ([docs](https://code.claude.com/docs/en/plugin-evals)). Check that it is there with `claude plugin eval --help`. If it is not, see "Without the command" below.

## Contents

- A test task
- Where the tasks live
- Run
- Limits of a run
- Without the command

## A test task

One folder per task, in `evals/` of the plugin:

```text
evals/
└── ordinary-request/
    ├── prompt.md
    └── graders/
        ├── result.md
        └── skill-loads.md
```

`prompt.md` holds the request as a user would type it:

```markdown
---
description: "Ordinary request"
max_turns: 30
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Write the release notes for these changes: ...
```

Each grader is one check. Prefer the ones that need no judgement:

| `type` | Checks | Fields |
|---|---|---|
| `file_exists` | A file is there, or not | `path`, `exists: false` |
| `regex` | Text in the answer or in a file | `pattern`, `target: { source: file, path: notes.md }` |
| `tool_used` | A tool was called | `tool`, `input_match`, `min`, `max` |
| `llm` | Another model decides | `focus: files` or `{ source: file, path: notes.md }`; the text below the fields says what is PASS and what is FAIL |

Did the skill load:

```markdown
---
type: tool_used
tool: Skill
input_match: "my-plugin:my-skill"
---
```

For the near miss add `min: 0`, `max: 0` and `arm: both`.

Test files for a task are created by a script: `case.yaml` next to `prompt.md`, with `schema_version: "1.1"`, `name: <folder name>` and `context: { scaffold_script: project.sh }`. The script runs in the empty folder of the task.

Check what the skill is for, not its wording: "no ticket numbers in the notes", not "mentions the word format".

## Where the tasks live

- **Skill of a plugin:** `<plugin>/evals/`. Keep `evals/results/` out of git.
- **Personal or project skill:** keep them in `<skill>/evals/`. To run them, build a throwaway plugin around the skill:

```bash
P="$(mktemp -d)/trial" && mkdir -p "$P/.claude-plugin" "$P/skills"
echo '{"name":"trial","version":"0.1.0","description":"trial"}' > "$P/.claude-plugin/plugin.json"
cp -r <skill-folder>/evals "$P/evals"
cp -r <skill-folder> "$P/skills/" && rm -r "$P/skills/<skill-name>/evals"   # with the skill, not for the first run
```

The skill is then called `trial:<skill-name>`.

## Run

Before the skill exists (the plugin has no such skill yet), one run per task shows the failures:

```bash
claude plugin eval <plugin> --runs 1 -j 3 --ablation none --scaffold --allow-tools Write Edit --no-publish --max-cost-usd 3
```

To improve an existing skill, run this on a copy of the plugin without that skill.

With the skill, compare both sides, three runs each because answers vary:

```bash
claude plugin eval <plugin> --runs 3 -j 3 --scaffold --allow-tools Write Edit --no-publish --max-cost-usd 6
```

- `Δ` is the gain over Claude without the skill. Near zero: the skill adds nothing, or did not load.
- One task again: add `--case <name> --runs 1`.
- Another model: add `--model haiku` or `--model sonnet`. Test each model that will use the skill. A smaller one may need more detail.
- `--no-publish` keeps the report on this computer. Without it, the report may go to claude.ai.
- Reports hold paths of this computer. Add `--output-dir <folder outside the repository>` if the project checks its files or does not ignore `evals/results/`.
- The first run in a folder asks whether you trust the plugin. Add `--trust-plugin` only for a plugin whose files you wrote or read.

A failed check may be a bad check. Read the answer in `report.html` or `aggregate-result.json` (in `evals/results/<time>/` or your `--output-dir`) before you change the skill.

## Limits of a run

- A run cannot write to `.claude/`: let the test project use another folder.
- Nobody answers questions. Put the facts into the request, or accept "asks for the missing fact" as a pass.
- `Bash` needs `--allow-tools Bash` and, on Linux, `bubblewrap` and `socat`. If they are missing, test the script by hand and say so.

## Without the command

In Codex or an old Claude Code, run each request twice in a fresh session, in a temporary copy of the project: once with the skill, once without. A separate agent that has not seen this conversation also works. Give it the request only, not what you expect. Compare the results against the PASS and FAIL lines yourself.
