---
name: plan
description: Agree a talk slide by slide as text before any slide is made - one thought, the words and the minutes for every slide - or change a plan that exists. Use when someone asks, in any language, for the outline, structure or plan of a talk or presentation, brings their own outline, wants to shorten or reorder it, or types /presentation:plan. Not for a development or project plan, nor for building slides from an agreed plan (that is slides).
---

# Plan the slides

The result is a plan the person has said "yes" to. Changing a line in it takes seconds, rebuilding a finished slide does not. This skill makes no slides.

Read `plan.md` of the talk. If there is none, collect the brief with the `brief` skill first; when the request already answers it, both happen in one turn. The format is in `${CLAUDE_PLUGIN_ROOT}/skills/brief/references/plan-file.md`. Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

## 1. The message

If `Idea` is empty, propose the main message and what the listener gets in the same message as the plan. One sentence that says something, not a topic. If the material allows two really different talks, name the other one in a line.

## 2. The slides

- **One thought per slide,** written as a full sentence. No thought: drop the slide. Two thoughts: split it.
- **Order serves the main message.** Start from a problem or a question the audience knows, not from definitions and not from a slide about the speaker. A list of features is not a story: say what connects them.
- **Show where showing is stronger than telling:** a demo, code, a before and after, a number. List what the person has to prepare for it.
- **Time adds up.** Every slide has minutes, demos included. Add up the numbers, do not estimate the total, and compare it with the length without the questions. Leave a tenth of the time free when there is a live demo. Mark what to cut first; never the ending.
- **It ends with conclusions** that return to the main message. Contacts and "thank you" come after them and do not replace them.
- **Little text on the slides.** What is said aloud goes into the notes, as short points and not as a script.
- **Facts** come from the person's material or from `research.md`; everything else gets *(check)*.

An outline they bring stays as it is: put it into the format, keep its order and its slides, and say what does not work, for example that the minutes do not fit. Propose the change, do not make it quietly.

## 3. Agree

Write `plan.md`; `plan` stays `open`. Show in chat the main message, the slides as a short list with minutes, your assumptions, and what you doubt most. Then one question: is the plan right?

- Corrections: change only what they touch, keep the rest word for word, count the time again, show what changed.
- A clear "yes": set `plan` to `done`, and `idea` too if it was open. Offer to build the slides, and wait until they want it.
- A comment, a question or silence is not a "yes".
