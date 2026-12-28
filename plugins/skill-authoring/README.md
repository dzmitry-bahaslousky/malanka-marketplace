# skill-authoring

Makes a new agent skill, or improves one you have, by Anthropic's [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices).

```bash
/plugin install skill-authoring@malanka-marketplace
```

Claude can write a `SKILL.md` without help, and the article says so itself. This plugin adds what is usually skipped: seeing where Claude fails without the skill, and checking that the skill changes it.

## `create`

Runs when you ask for a skill in plain words, in any language ("make a skill for our release notes", "this skill never loads"), or with `/skill-authoring:create`.

1. Looks for a skill that already does the job, and reads the rules of your project.
2. Asks what is missing, one question at a time.
3. Writes three test tasks and runs them without the skill, to see what goes wrong. If nothing does, it advises against writing the skill.
4. Writes a short skill that fixes those failures.
5. Checks the files with a script.
6. Runs the same tasks with the skill, in a fresh session.
7. Shows the difference, and what was not tested.

A small edit gets the check and one task. A review changes nothing. It does not commit.

**Cost.** The test runs are real Claude sessions and count against your plan or API bill. Claude names the number of runs and a cost limit before it starts. Say "no paid runs" to get the tasks as files instead.

**Needs.** Node.js for the script. The comparison uses `claude plugin eval` of Claude Code. Without that command, for example in Codex, the skill describes how to compare by hand.

**Models.** Tested on Opus, Sonnet and Haiku. Haiku often skips the search for an existing skill and writes a second one, so write skills with Opus or Sonnet.

**With self-learn.** The [self-learn](../self-learn) plugin depends on this one: it takes the writing rules and the script from here when it saves a skill from a session. Those skills get no test tasks, because the session showed the way working.

## The script

Works without Claude, on any skill folder, and only reads:

```bash
node skills/create/scripts/check-skill.js path/to/my-skill
```

- **Errors:** missing or wrong name or description (limits, reserved words, tags), an empty body, links that lead nowhere.
- **Warnings:** over 500 lines, a description without "when", long reference files without contents, references found only through another file, files nobody names, Windows and personal paths, dates that will pass.

It cannot judge whether a skill is useful. That is what the test tasks are for.

## Testing this plugin

`node --test test/*.test.js` checks the script. `evals/` holds three tasks: a new skill, a skill that already exists, and ordinary work where `create` must stay out. Run them from this folder after changing the skill:

```bash
claude plugin eval . --scaffold --allow-tools Write Edit --runs 2 -j 3 --max-cost-usd 5 --no-publish
```

That is twelve runs, about $2 at list prices.
