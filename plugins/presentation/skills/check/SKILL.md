---
name: check
description: Check a talk before it is given - whether it fits the time, can be read from the back row, says its main message, and has a fallback for the demo - and prepare for likely questions. Use when a presentation is prepared and someone asks, in any language, to check or rehearse it, whether it is ready, or what they will be asked, or types /presentation:check. Not for reviewing code or a document, nor for a presentation somebody else gives.
---

# Check before the talk

The result is a short list of what to fix, most important first, and one page to have at hand on the day. This step looks and reports; it changes neither the slides nor the plan until the person says what to fix.

## 1. What to look at

Read `plan.md`, then the slides **as they are now**: the presentation behind `Slides:`, or `slides.pptx`. The person may have edited them, so the slides count, not the plan. Look at them as pictures: put the pictures into `build/` of the talk folder and open each one, and do not reuse older pictures if the slides have changed since. If there is only a plan, or a picture does not open, check what you have, and say in the report what you did not see. Reading the text of a slide is not seeing it. If there is no talk folder, a presentation file or link they name is enough; ask for the audience and the length if they are not clear from it.

## 2. What to check

| | Question | How |
|---|---|---|
| Message | Can a listener say the main message after the last slide? | Read only the titles in order: do they tell the story? Does the ending return to the message? |
| Time | Does it fit without the questions? | Add up the minutes; then see whether the notes of each slide can be said in its minutes, at 120 words a minute, plus demos. A real number only comes from saying it aloud: ask for that |
| Readability | Can the back row read it? | Smallest text and code, contrast, amount of text, text over pictures |
| Demo | What if it fails? | Network, keys, versions, window size, login, long start: what each demo depends on, and what is shown instead |
| Facts | Would they stand by every statement? | Every *(check)*, numbers without a source, versions that are out of date |
| Leftovers | Is it finished? | Empty places, sample text, spelling, hidden slides, missing notes |

Do not say that a demo works unless you ran it. Run it only if they ask.

## 3. The page for the day

Write `check.md` in the talk folder by `references/check.md` before you report; it is part of the check, so do not ask whether to make it. It has to be usable in a hurry: exact commands, clock times counted from the start, no explanations. Leave a part out if the talk does not need it.

- **Questions:** the five they are most likely to be asked, the uncomfortable ones first. Give a short answer only where the material holds one; otherwise write what they need to find out. "I don't know, I'll look it up" is a good answer too.

## 4. Report

Start with the verdict: ready, or ready after which fixes. Then the findings: **fix before the talk** and **better, if there is time**, each with the slide number, what is wrong and a concrete repair. If nothing is wrong, say so, and do not search for small things to fill the list. End with one question: which of them should you fix?

Fix only what they choose: texts and order through `plan.md` and the `slides` skill. Set `check` to `done` when nothing is left under "fix before the talk", or when they say it is good enough.
