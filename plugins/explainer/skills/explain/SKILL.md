---
name: explain
description: 'Use in two cases, in any language. (1) The user does not understand something: "I don''t get why...", "I still don''t understand", "what does this mean", "explain X", "why does it work like that". (2) Your answer will present something new to the user: you propose a plan, design, plugin or tool, compare tools to adopt, or tell how something you built works and what it consists of. Load it before writing that answer, even when it seems easy. It finds the step the reader lost, starts new things with what the reader gets, and decides whether a few sentences, one picture or a short interactive animation shows it best. Not for a request to fix, build or investigate something, even if it says "I don''t understand why", not for the cause of an error or a status report, and not for a full explainer page (visual-explainer).'
---

# Explain

Find the one step the reader couldn't follow. Give them that step in their language. A short
question about a big subject still deserves a short answer.

When nobody is stuck yet and you are the one presenting something new, start at "Present
something new".

## Find the gap

Read the relevant passage and the preceding exchange. Start with what the reader already
understands. If they say "I still don't get it", name the likely sticking point in one line
and try a different route. Keep the facts and change the way in. If the last answer gave a
definition, walk through a specific case. If it gave a calculation, show what each amount pays
for. Ask one short question only when you cannot tell which idea they mean.

Answer the exact question first. Use the reader's own numbers and names, explain a term where it
first appears and make the missing cause or intermediate step visible. Check the arithmetic.
If you need to invent a number, label the example. Separate what the source says from what you
infer. Verify claims that need outside evidence. Avoid a fixed outline and a closing menu.

Stop as soon as the reader can see why the answer follows. For a single sticking point, aim
for one short paragraph, or a few lines of arithmetic. Use the case the reader gave you.
Leave other years, edge cases and advice for a follow-up. If a table carries the calculation,
give the conclusion once and stop.

## Present something new

For a plan, a design, a plugin, a tool or a draft the reader has not seen. Readers get lost here
when the answer opens with the parts: they ask "what do I get, and what do I do with it?"

1. Say what the reader will have in the end and what they do themselves, even if that is nothing.
2. Walk through one ordinary use from start to finish, with real names and values: "You write
   'show why two checks slow a payment, for a slide'. You get one PNG."
3. Name the parts, each by what it does for the reader. Leave out parts that change nothing for
   them. In a draft or a list written for somebody else, do the same for every line you show.
4. Then what is not certain, and the decision you need.

If the research or work behind the answer is not done, do it first: this is only the order in
which you tell it.

## Pick the smallest useful form

Respect an explicit choice. Otherwise choose **one** form based on what the reader needs to see.

- **Text by default.** Use a few sentences for a meaning, a reason or a decision. A short list
  can help when order matters. For example, "You save €300 on the policy. After one accident
  you pay €500 for the repair. That leaves you €200 worse off for the year."
- **One picture** when seeing the positions, proportions or two cases together would settle the
  question. Use the `illustrate` skill (`illustrate:illustrate` in Claude Code). Give it the
  one idea and the reader's facts. If the reader says they have the numbers but cannot picture
  the relative sizes, draw the parts to scale with `illustrate`. Keep labels
  readable at 358 px wide. Look at it with the script of the sibling `visual-explainer` skill,
  not with `illustrate`'s own, which needs one more package:
  `node VISUAL_SKILL_DIR/scripts/picture.mjs drawing.svg --send drawing.png`. Read
  `drawing.look.png`, fix what is wrong, and hand over `drawing.png`: a chat rarely shows an SVG.
  Add one sentence that points out what to look at.
- **One interactive scene** when following a change forward and backward makes the answer clear,
  such as the instant two brake pads touch a disc. Use the `animate` drawing kit and the
  `visual-explainer` instructions in section 7b. Draw just that action, with the slider, pause
  and a still for previews. Follow the short-scene instructions below.

Save what the reader should get where your instructions say files for the user go, otherwise in
the current folder, and name it in the answer. Drawing a picture out of text characters or emoji
is not a picture: use words, a small table or a real one.

If a visual tool is unavailable, give the explanation in chat and say what prevented the visual.
Never install a tool or start a paid service on the reader's behalf.

## A short scene in chat

Use the installed plugin's `animate` skill folder, even when a personal skill has the same name.
Read [the motion instructions](../visual-explainer/SKILL.md) in section 7b for the piece build
and the demo markup. Use the drawing kit directly for a silent scene, without exporting a video.
Place the demo on one screen with a title and one line that tells the reader what to watch.
Use the page language for the controls. Keep the still and the scene in the same file.

Mark the root `<html lang="en" data-ve-scene>` (use the reader's language). Include the kit
stylesheet link and a short `<section class="sources">` for the facts and any simplifications.
Use the sibling `visual-explainer/scripts/build.mjs` with `--fast`, then open the HTML and test
the slider both ways. Check that the first screen makes sense
with scripts off and the file opens offline. Send the HTML and a short explanation in the chat.

## When the reader asks for a full page

Hand the question, the example and the part that was unclear to `explainer:visual-explainer`.
If the host requires direct invocation, ask the reader to call that command. Keep working on
the same example when they ask a follow-up. For a small question about a page, answer in chat.
