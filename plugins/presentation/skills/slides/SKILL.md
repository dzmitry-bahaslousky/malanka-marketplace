---
name: slides
description: Build the slides of a talk from its agreed plan, in the person's template or in a minimal style, as Google Slides or a .pptx file they can edit, or change slides built that way. Use when someone asks, in any language, to make, build, fill in or update the slides of a talk whose plan exists or may exist (usually talks/<name>/plan.md), or types /presentation:slides. Without a plan, use the brief skill of this plugin. Not for a one-off edit of a presentation that has no talk plan.
---

# Build the slides

The result is a presentation that the person can edit by hand: real text and shapes, not pictures of slides. It is either a `.pptx` file on this machine or Google Slides in their own Drive; section 2 settles which.

Both start the same way: a `.pptx` file built here with the `pptx` skill. For Google Slides one upload follows, which converts it, and a second look at every slide.

## 1. Before building

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

1. **The plan.** Find and read it (`talks/*/plan.md`, or where they say). No plan: go to the `brief` skill. `plan` is `open`: show the main message and the list of slides, ask only whether the plan is right, and stop. An outline they wrote and hand over for building counts as agreed; put it into a `plan.md` by `${CLAUDE_PLUGIN_ROOT}/skills/brief/references/plan-file.md` without changing what it says.
2. **`Slides:` is filled in:** the presentation exists. Go to section 6. If it is empty but `slides.pptx` is there, an upload was missed or failed: do not build again, go on with that file from section 2.
3. **The `pptx` skill** makes and checks the file. It is listed as `document-skills:pptx`, `anthropic-skills:pptx` or `pptx`. If it is missing, say how to get it and stop:
   ```
   /plugin marketplace add anthropics/skills
   /plugin install document-skills@anthropic-agent-skills
   ```
4. **The template** named in the plan. A `.pptx` file: use it. A Google Slides link: ask for the file (File > Download > Microsoft PowerPoint). If it cannot be opened, say so and stop; do not quietly build without it.

## 2. Google Slides or a file

Look at what is there before you ask. Tools may be deferred: search for them before you decide that they are missing.

| Result | Available when | Good to know |
|---|---|---|
| Google Slides | a tool can create a file in Google Drive (usually the Google Drive connector) | Edited in the browser, one link. Puts a file into their Drive. The Google Slides connector is needed to look at the slides afterwards |
| `.pptx` file | always, once the `pptx` skill is there | Stays on this machine, nothing is uploaded. Can still become Google Slides later |

Take the first line that fits:

1. **They have already said it,** in this request or in `Format` in the plan: take that, do not ask.
2. **Only the file is possible:** do not ask. Say in one line that it will be a `.pptx` file, and what is missing for Google Slides (claude.ai connector settings, or `/mcp`).
3. **Both are possible:** ask, before you build anything. One line for each with what it means for them, your recommendation with its reason, one question. Then stop. Recommend the `Format` of their other talks (`talks/*/plan.md`) if there is one.

If they want Google Slides and the tool is missing, say so and build the file: they can drag it into Google Drive and open it with Google Slides.

Write a choice **they** made into `Format` in the plan. Do not write there what you took only because nothing else was possible: next time it may be. These two are the only ways; do not build slides directly in Google Slides.

## 3. Three slides first

Load the `pptx` skill and follow it for how the file is made. **For what stands on the slides and how they look, this skill and the plan win:** its advice on bold palettes, and on a picture or an icon for every slide, does not apply here.

Then read `references/template.md` or, without a template, `references/minimal-style.md`.

Build the title, an ordinary slide and the hardest one (code, a diagram, a comparison) in `build/` of the talk folder. Turn them into pictures, look at them (section 4) and fix them. Then tell the person where the three pictures are and end with one question: go on in this style? Whatever else is open (a missing script, a name, the upload) is not a second question: say what you will do unless they object. Skip the stop only if they asked for everything at once.

Then build the rest into `slides.pptx` in the talk folder:

- One slide of the plan is one slide of the presentation, in the same order. Add no slides and no claims. If a slide does not work, say so and propose a change to the plan.
- Take the words from "On the slide". The title of the slide is its title in the plan. Notes go into the speaker notes.
- **Readable from the back row.** On a slide 10 inches wide: 18 pt or more for text, 14 pt or more for code; on a wider slide more in proportion. This holds even if the template has smaller text. If it does not fit, use fewer words or propose two slides, not a smaller font.
- **Code** is one text box, never one box per line and never a picture, so that it can be copied and edited.
- **The name on the title slide** is the one after `Speaker` in the plan. If there is none, leave it off and say so; do not take it from Git or an account.
- **Pictures:** use files the person gave. For a picture, a recording or a number that is still missing, put a labelled empty place on the slide and list it in the report.
- *(check)* in the plan is not a fact yet: keep the mark in the notes, leave it off the slide, and list these lines in the report.

## 4. Look at every slide

"The file is valid" does not mean that it looks right. Run the check of the `pptx` skill, turn every slide into a picture in `build/` (pictures outside the project folder may not open) and look at each one, not only at an overview:

- text cut off, wrapped where it should not be, too close to an edge, or on top of something else;
- text over a photo: every word needs a calm, contrasting background. If part of it runs over a light or busy area, move or narrow the box;
- things that should be level and are not: labels, icons, columns;
- a font, size or colour that differs from the neighbouring slides;
- text left from a template: sample words, someone else's names, contacts, clients.

Compare the text with the plan as well: every slide is there, none is hidden, notes are in place. Fix and look again.

**For a `.pptx` file** this is the end: write `slides.pptx` into `Slides:` and go to section 7. Upload nothing.

## 5. Upload to Google Slides

Only if Google Slides was chosen.

1. **Consent.** Their choice of Google Slides is the consent to upload this one file. Upload only the built file, never the template, and never change who has access.
2. **Upload** `slides.pptx` as a new file and let Drive convert it. Some tools take a file only from the current working folder: then make a copy there, in a place git ignores, and delete it afterwards.
3. **If the upload fails,** say so with the error, and hand over `slides.pptx` with the way to drag it into Drive. Leave `Slides:` empty, so that the upload can be tried again. Do not report a link you did not get.
4. Write the link into `Slides:` at once. From now on the presentation is the original, and `slides.pptx` is only what it was made from.
5. **Look again,** by section 4, now at the pictures Google makes: get the thumbnail of every slide, download it, open it. Read back the fonts and the notes. Conversion can move text by a few points or replace a font. Fix what is broken in the presentation itself. If you cannot get thumbnails, say that nobody has seen the slides in Google Slides yet.

## 6. When the presentation already exists

`Slides:` says what the original is: a link, or the file. They edit it by hand, and **their edits win**. Never rebuild it, and never upload the file again over a presentation.

- Read it before every change, and change it in place: a presentation with the Google Slides tools, a file with the `pptx` skill.
- Change only the slides they named, or those the plan changed. If a slide differs from the plan, it is their edit: leave it, or ask when it is in the way.
- To keep the style of a text, insert the new text at the start of the box and then delete the old text behind it: an emptied box can lose its style.
- In Google Slides a new picture can only come from a public address. Never publish a person's file to get one; ask them to put it in.
- Look at the changed slides afterwards.

**From the file to Google Slides later:** upload the file as it is now, with their edits, by section 5, and change `Format`. Tell them that from then on only the presentation is kept up to date; the two are not synchronised.

## 7. Report

The link or the file first. Then what needs their eye: empty places for pictures and demos, facts to check, slides whose text you had to shorten, anything you could not see or do. Say what you created in their Drive, or that nothing was uploaded. Then offer the last step, `check`. Set `slides` to `done` when they accept the slides.
