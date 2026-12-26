---
name: brief
description: Start preparing a talk or presentation, or show where the preparation stands and go on from there. Collects the topic, audience, length and template, and opens the talk folder for the other steps. Use when someone wants to prepare, make or continue a presentation, talk, meetup, lecture or demo session, in any language, also when they name only a topic or ask for the slides at once and there is no plan yet, or types /presentation:brief. Not for reading, converting or editing a presentation file that has nothing to do with a talk being prepared.
---

# Start or continue a talk

Six steps lead from a topic to a talk that is ready to give:

| Step | Ends with | The person decides |
|---|---|---|
| 1. `brief` | Topic, audience, length, template | The conditions |
| 2. `research` | Sources that were read, a list of interesting topics | What to take, what to try out |
| 3. `idea` | One main message and what the listener gets | What the talk is about |
| 4. `plan` | One thought and the minutes for every slide | What stays, what goes |
| 5. `slides` | A presentation they can edit by hand | Google Slides or a file, how it looks |
| 6. `check` | Time, readability, a fallback for the demo | Whether it is ready |

**The result of a step is fixed. The way to it depends on the talk.** The person studies the material, tries things out and decides: they will stand in front of people and answer questions. You search, propose, build and point at weak spots.

These rules hold in every step:

- **Stop only where the decision is theirs,** with one question. Between such points go on without asking.
- Any step can be skipped, and work can start in the middle. An outline they bring goes straight to `plan`.
- Never invent their experience, their numbers, or a story that "happened" to them. Leave a marked place and say what is needed.
- A statement from your own memory gets *(check)* until a source confirms it.

## Is there a talk already?

List `talks/*/plan.md` in the current folder. If the request is about one of them, say in two or three lines which steps are done and what is next, and go on with the first open step. Do not collect the brief again.

## Collect the brief

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

Read what is there first: the request and the notes, files and links they named. Done when these are known:

| | What | If nobody said |
|---|---|---|
| Topic | What the talk is about, and which parts they have chosen | Ask |
| Audience | Who listens and what they already know | Ask |
| Length | Minutes, and whether questions are inside them | Ask |
| Own experience | What they have done with the topic themselves | Ask, when the talk needs it |
| Template | A `.pptx` file, a Google Slides link, or none | Assume none, say so |
| Language and style | Of the slides | Their language, minimal style; say so |
| Speaker | The name for the title slide | Leave the name off and say so; an account or Git name is only a guess |

- Ask for everything that is missing **in one short message**, four questions at most, each with your best guess, so that "yes" is an answer. Leave out a question that would not change the talk.
- **A word you cannot place** (a rare abbreviation, something that looks misheard or mistyped): quote it as they wrote it and ask what it means, first of all the questions. You may name a guess, but do not work on with it.
- If they say that they want Google Slides or a `.pptx` file, write it into `Format`. If they do not, do not ask here: the `slides` step does, when it knows what is possible.
- "You decide" is an answer: choose, and list it under `Assumptions`.

Only when topic, audience and length are known, create the talk folder and `plan.md` by `${CLAUDE_PLUGIN_ROOT}/skills/brief/references/plan-file.md`. Before that write no files.

## Choose the way

Say in one line which steps you will take and why, then start the next one in the same turn:

- **They know what they want to say** (they named the parts, or brought an outline): mark `research` and `idea` as `skipped` and go to the `plan` skill, which also words the main message.
- **They have a topic and not yet a story:** go to the `research` skill.
- **They know the subject well but have no angle:** mark `research` as `skipped` and go to the `idea` skill.
