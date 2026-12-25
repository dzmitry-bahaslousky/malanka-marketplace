# The talk folder

Everything about one talk lives in one folder: where the project already keeps such things, otherwise `talks/<short-name>/` in the current folder.

| File | Written by | What it holds |
|---|---|---|
| `plan.md` | all steps | The state of the talk, the brief, the idea, the slides |
| `research.md` | `research` | Sources and topics |
| `check.md` | `check` | What to fix, the demo sheet, likely questions |
| `slides.pptx`, `build/` | `slides` | The built file, and what it was built from |

`plan.md` is the only source of truth. Every step reads it first, writes its own part and leaves the other parts alone. A section whose step has not run yet is left out, except `Steps`.

Write the files in the language of the person, headings too. Only the names and states in `Steps` and the line `Slides:` stay as they are here: the other steps look for them.

## Rules for `Steps`

- `open`: not finished. `done`: its result is there **and** the person made the decision it needs. `skipped`: they did not want it, or already had the result.
- The plan is agreed when `plan` is `done`. Only the person's clear "yes" does that, or an outline of their own that they hand over for building.
- When something earlier changes in substance, the later steps it affects go back to `open`: a new main message reopens `plan`, a new order of slides reopens `slides` and `check`. A typo reopens nothing.

## Template of `plan.md`

```markdown
# <Title of the talk>

## Steps
- brief: open | done
- research: open | done | skipped
- idea: open | done | skipped
- plan: open | done
- slides: open | done
- check: open | done | skipped

Slides: <once they exist: the link, or slides.pptx>

## Brief
- Topic: <and the parts that were chosen>
- Audience: <who, what they already know>
- Speaker: <the name as it should stand on the title slide>
- Length: <minutes for the talk> + <minutes for questions>
- Template: <file or link, or "none">
- Format: <Google Slides, or .pptx file; only what the person chose, leave the line out until then>
- Language and style: <...>
- Own experience: <what the person has really done with it, in their words, or "none yet">

## Idea
- Main message: <one sentence>
- What the listener gets: <what they can do or decide afterwards>
- Left out: <what the talk does not cover>

## Slides

### 1. <Title as the audience will see it> - <N> min
- Thought: <the one thing this slide says, a full sentence>
- On the slide: <the few words, the code or the picture that are really there>
- Show: <demo, code, comparison; leave the line out if there is none>
- Notes: <short points to say>
- Cut first: <yes; leave the line out otherwise>

### 2. ...

## Time
<sum of the slides> of <length> min. Cut first: <slides, and how many minutes that frees>

## To prepare
- <Demo, example, picture or number that the person has to make or find>

## Assumptions
- <What you chose and they did not confirm>
```
