---
name: create
description: Use before writing or changing any SKILL.md. Creates a new agent skill or improves an existing one by Anthropic's best practices, comparing Claude's results with and without it. For requests, in any language, to make, write, improve, shorten, review or test a skill, or when a skill does not load or loads at the wrong time. Not for saving a way of working that this session has just found, when a skill for that exists, and not for hooks, MCP servers or plugins without a skill.
argument-hint: "[what the skill should do, or the folder of an existing skill]"
---

# Create or improve a skill

Claude writes a well-formed `SKILL.md` without help. What goes wrong is the rest: a skill that repeats what Claude knows, loads at the wrong time, or was never tried. So the order here is: see the failure, write the least that fixes it, compare.

Choose the path first:

- **New skill, or a rewrite:** all steps.
- **Small edit** (a sentence, a description, a link): step 1, make the edit, step 5, then one test task that touches the edit. A wording fix that changes no behaviour needs no test task.
- **Writing down a way that has just worked** (another skill, such as `self-learn:learn`, sends you here for that): read [references/writing.md](references/writing.md), then go back to that skill. It says what to write, in which form and where to save it. The session is the test, so there are no test tasks.
- **Review only:** steps 1 and 5, then read the skill against [references/writing.md](references/writing.md). Report, change nothing.

Copy the steps into your task list and tick them off.

## 1. Look before asking

- Read the project's own rules for skills and plugins (`CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`): language, folder, naming, versions, catalogue entries. They win over this skill.
- List every `**/SKILL.md` of the project, and look at the skills this session names. Read the text of each one that could be close, not only its description: a vague description hides the job. If one already does this job, under any name, improve that one, do not add a second, and say so.
- Ask whether a skill is the right form. A rule for every task belongs in `CLAUDE.md`. Something that must happen every time, without judgement, is a hook or a script.

## 2. Agree on the job

Find out, from the conversation and the files first: what the skill does, what a user would say to start it, what it must stay out of, what a good result looks like, where it lives. Ask only for what is missing and would change the skill, one question at a time. If the user said not to ask, choose and name your assumptions.

## 3. Write three test tasks and run them without the skill

Read [references/testing.md](references/testing.md) for the format and the commands. Write the tasks before the skill:

1. an ordinary request, in the words a user would use, without naming the skill;
2. a harder one, where you expect Claude to go wrong;
3. a near miss: close in words, but the skill must stay out.

Run them without the skill. The runs cost real usage: name the number of runs and the cost limit, and go on unless the user objects or asked for no paid runs. Then show in a few lines what went wrong.

- **Nothing went wrong:** say so and recommend not to write the skill. Continue only if the user still wants it.
- **You could not run them:** keep the tasks as files, and say in the final answer that the skill is untested.

## 4. Write the least that fixes it

Read [references/writing.md](references/writing.md), then write. Every line has to answer one of the failures from step 3, or state a fact Claude cannot know: a path, a name, a rule of this team, a trap. Delete the rest, however true.

## 5. Check with the script

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-skill.js" <skill-folder>
```

Outside Claude Code, use the folder of this `SKILL.md` instead of `${CLAUDE_SKILL_DIR}`. The script only reads. Fix every `ERROR`. Fix each `WARN` or say why it stays. Run it again until it is clean, then run the project's own validator, if it has one.

## 6. Run the same tasks with the skill

Use a fresh session, never this one: you know what you meant, and that hides gaps. Compare with step 3 and read the answers, not only the scores.

| What you see | What to change |
|---|---|
| The skill did not load | The description: add the words of the request |
| It loaded on the near miss | The description: name what it is not for |
| It loaded and a rule was missed | Move the rule up, or make it a step or a check |
| No better than without it | Cut the skill, or drop it |

Change one thing at a time and repeat the task that failed. After three rounds without progress, stop and show the user what still fails.

## 7. Show the result

Keep it short: where the skill is, one before-and-after example from the runs, the scores with and without it, what was not tested (other models, scripts, real data) and what you assumed. Say "works" only about what ran. Commit or publish only if asked.
