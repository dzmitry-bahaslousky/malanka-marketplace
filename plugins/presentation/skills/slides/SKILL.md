---
name: slides
description: Build the slides of a talk from its agreed plan, in the person's template or in a minimal style, as Google Slides they can edit, or change slides built that way. Use when someone asks, in any language, to make, build, fill in or update the slides of a talk whose plan exists or may exist (usually talks/<name>/plan.md), or types /presentation:slides. Without a plan, use the brief skill of this plugin. Not for a one-off edit of a presentation that has no talk plan.
---

# Build the slides

The result is a presentation in the person's own Google Drive that they can edit by hand: real text and shapes, not pictures of slides.

The way there: a `.pptx` file built on this machine with the `pptx` skill, one upload that turns it into Google Slides, and a look at every slide after it.

## 1. Before building

1. **The plan.** Find and read it (`talks/*/plan.md`, or where they say). No plan: go to the `brief` skill. `plan` is `open`: show the main message and the list of slides, ask only whether the plan is right, and stop. An outline they wrote and hand over for building counts as agreed; put it into a `plan.md` by `${CLAUDE_PLUGIN_ROOT}/skills/brief/references/plan-file.md` without changing what it says.
2. **`Slides:` already has a link:** the presentation exists. Go to section 5.
3. **The `pptx` skill** makes and checks the file. It is listed as `document-skills:pptx`, `anthropic-skills:pptx` or `pptx`. If it is missing, say how to get it and stop:
   ```
   /plugin marketplace add anthropics/skills
   /plugin install document-skills@anthropic-agent-skills
   ```
4. **The template** named in the plan. A `.pptx` file: use it. A Google Slides link: ask for the file (File > Download > Microsoft PowerPoint). If it cannot be opened, say so and stop; do not quietly build without it.

Load the `pptx` skill and follow it for how the file is made. **For what stands on the slides and how they look, this skill and the plan win:** its advice on bold palettes, and on a picture or an icon for every slide, does not apply here.

Then read `references/template.md` or, without a template, `references/minimal-style.md`.

## 2. Three slides first

Build the title, an ordinary slide and the hardest one (code, a diagram, a comparison) in `build/` of the talk folder. Turn them into pictures, look at them (section 3) and fix them. Then tell the person where the three pictures are and end with one question: go on in this style? Whatever else is open (a missing script, a name, the upload) is not a second question: say what you will do unless they object. Skip the stop only if they asked for everything at once.

Then build the rest into `slides.pptx` in the talk folder:

- One slide of the plan is one slide of the presentation, in the same order. Add no slides and no claims. If a slide does not work, say so and propose a change to the plan.
- Take the words from "On the slide". The title of the slide is its title in the plan. Notes go into the speaker notes.
- **Readable from the back row.** On a slide 10 inches wide: 18 pt or more for text, 14 pt or more for code; on a wider slide more in proportion. This holds even if the template has smaller text. If it does not fit, use fewer words or propose two slides, not a smaller font.
- **Code** is one text box, never one box per line and never a picture, so that it can be copied and edited.
- **The name on the title slide** is the one after `Speaker` in the plan. If there is none, leave it off and say so; do not take it from Git or an account.
- **Pictures:** use files the person gave. For a picture, a recording or a number that is still missing, put a labelled empty place on the slide and list it in the report.
- *(check)* in the plan is not a fact yet: keep the mark in the notes, leave it off the slide, and list these lines in the report.

## 3. Look at every slide

"The file is valid" does not mean that it looks right. Run the check of the `pptx` skill, turn every slide into a picture in `build/` (pictures outside the project folder may not open) and look at each one, not only at an overview:

- text cut off, wrapped where it should not be, too close to an edge, or on top of something else;
- text over a photo: every word needs a calm, contrasting background. If part of it runs over a light or busy area, move or narrow the box;
- things that should be level and are not: labels, icons, columns;
- a font, size or colour that differs from the neighbouring slides;
- text left from a template: sample words, someone else's names, contacts, clients.

Compare the text with the plan as well: every slide is there, none is hidden, notes are in place. Fix and look again.

## 4. Upload to Google Slides

1. **Tools.** You need one that creates a file in Google Drive and ones that read a Google Slides presentation, usually the Google Drive and Google Slides connectors. They may be deferred: search before you decide that they are missing. If they are missing, stop here and hand over `slides.pptx`: they can drag it into Google Drive and open it with Google Slides. Say how to connect the tools (claude.ai connector settings, or `/mcp`).
2. **Consent.** The upload puts a file into their Drive. If they asked for Google Slides or for the upload, that is the consent for this one file. Otherwise ask. Upload only the built file, never the template, and never change who has access.
3. **Upload** `slides.pptx` as a new file and let Drive convert it. Some tools take a file only from the current working folder: then make a copy there, in a place git ignores, and delete it afterwards.
4. Write the link into `Slides:` at once. From now on the presentation is the original, and `slides.pptx` is only what it was made from.
5. **Look again,** by section 3, now at the pictures Google makes: get the thumbnail of every slide, download it, open it. Read back the fonts and the notes. Conversion can move text by a few points or replace a font. Fix what is broken in the presentation itself. If you cannot get thumbnails, say that nobody has seen the slides in Google Slides yet.

Set `slides` to `done` when they accept the slides.

## 5. When the presentation already exists

They edit it by hand, and **their edits win**. Never upload the file again over it and never rebuild it.

- Read the presentation before every change, and change it in place with the Google Slides tools.
- Change only the slides they named, or those the plan changed. If a slide differs from the plan, it is their edit: leave it, or ask when it is in the way.
- To keep the style of a text, insert the new text at the start of the box and then delete the old text behind it: an emptied box can lose its style.
- A new picture can only come from a public address here. Never publish a person's file to get one; ask them to put it in.
- Look at the changed slides afterwards.

If they only have the `.pptx` and edited that, the same rules hold for the file.

## 6. Report

The link or the file first. Then what needs their eye: empty places for pictures and demos, facts to check, slides whose text you had to shorten, anything you could not see or do. Say what you created in their Drive. Then offer the last step, `check`.
