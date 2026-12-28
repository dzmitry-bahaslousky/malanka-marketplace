# Writing a skill

Condensed from Anthropic's [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), with additions for Claude Code from [its skills page](https://code.claude.com/docs/en/skills). Open those pages when a detail is missing here.

## Contents

- Name and description
- What goes in and what stays out
- How strict to be
- Files
- Scripts
- Review list

## Name and description

The description is all Claude sees when it chooses a skill, among a hundred others.

- Two parts: what the skill does, then when to use it. Main use first: long lists of skills get cut.
- Third person: "Extracts tables from PDF files", not "I can help you".
- The words a user would say: file types, tool names, symptoms, error texts.
- If a smaller model does the job itself instead of loading the skill, start with the moment: "Use before writing any migration. Creates ...".
- What it is not for, when a neighbouring skill or an ordinary request is close.
- At most 1,024 characters, no `<tags>`.
- Name: lowercase words with hyphens, at most 64 characters, naming the activity (`writing-release-notes`, `release-notes`). Not `helper` or `utils`, no `claude` or `anthropic`. Follow the pattern of the neighbouring skills.

| Weak | Better |
|---|---|
| Helps with documents | Extracts text and tables from PDF files and fills in forms. Use when the user mentions a PDF, a form or a scanned document. |

A skill with side effects that must never start by itself gets `disable-model-invocation: true` in Claude Code.

## What goes in and what stays out

Claude is already capable. For each paragraph ask: would Claude do worse without it? If not, delete it.

- **In:** facts of this team or system, the order that matters, traps met in the test runs, the format of the result.
- **Out:** what a PDF is, how to write clean code, advice that fits any task, the history of the skill.
- One default, with an exception where needed. Not a list of five libraries.
- One word for one thing throughout.
- A short example of input and output where the style matters. It says more than a description.
- No dates that pass ("until August"). Describe the current way.
- Say why a rule exists, in half a sentence, when that helps to apply it to a case you did not foresee.

## How strict to be

| Task | Write |
|---|---|
| Many good ways, depends on context (a code review) | Goals and what to look at |
| One preferred way, details vary (a report) | A template or a script with parameters |
| Fragile, order matters, hard to undo (a migration) | The exact command, and "do not change it" |

For a task of several steps, number them, and give each a result one can check. Where quality matters, add a loop: check, fix, check again. Before a batch or destructive change: write the plan to a file, check the plan, then execute.

## Files

- `SKILL.md` stays under 500 lines, and shorter is better: it is loaded whole on each use.
- What only some uses need goes to `references/<topic>.md`. Say in `SKILL.md` when to read it.
- Link every reference from `SKILL.md` itself. Claude may read a file found through another file only in part.
- A reference over 100 lines starts with a list of its contents.
- Forward slashes, names that say what is inside (`refund-rules.md`, not `doc2.md`).

## Scripts

Write one when the work is mechanical and the result must be the same each time.

- Say whether to run it or to read it.
- Handle the expected errors, with a message that says what to do next.
- Explain every number that is not obvious.
- Name the packages it needs. Do not assume that they are installed.
- Test it on a real input before you hand it over.
- Name MCP tools in full, with their server.

## Review list

The script checks lengths, names, links and paths. You check:

- [ ] Someone who reads only the description knows when to use the skill, and when not
- [ ] No paragraph that Claude would do fine without
- [ ] Every step has a result one can check
- [ ] Strict where a mistake is costly, free elsewhere
- [ ] Examples are real cases, without private data
- [ ] No two rules that disagree
