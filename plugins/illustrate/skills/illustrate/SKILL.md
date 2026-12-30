---
name: illustrate
description: Makes one picture that lets people get one idea at a glance, in the look of the place it goes to - a README, a slide, a document, an article, a site. Uses the image generator when the session has one and draws SVG otherwise. Use when the user asks, in any language, for a picture, illustration, drawing or visual for a text or an idea ("make a picture for this section", "people don't get this, show it", "illustrate this concept", "draw this for my slide"), also for a worked example with numbers, such as balances, days or amounts. Not for diagrams as Mermaid code, charts to explore a data set, app screens, logos, whole pages or whole slide decks.
---

# Illustrate

One picture, one idea. A reader who sees only the picture for five seconds should be able to say the idea in their own words, and should like looking at it.

## 1. The idea and the place

Read the text around the picture and what gives the place its look: a style file, a theme, the pictures already there. Then write down for yourself:

- **Idea:** one sentence with a verb that says what happens, not the topic. "The parcel queues twice at the same desk", not "the returns process".
- **Place:** where it is shown, how wide, how formal, which language, which colours and fonts. Take them from the files; do not invent a style next to an existing one.

Ask only if there is no idea to be found. If the place is unknown, assume an article for a general reader and say so.

## 2. The image

| The place | What carries the idea |
|---|---|
| Formal: report, contract, specification | The thing itself, to scale: lengths, areas, positions. No characters, no jokes |
| Any place, when the idea lives in numbers or days: a calculation, a balance over time, a correction | The worked example, to scale: bars, steps or a time line with the real amounts. No scene around it |
| Seen from afar: slide, cover | One scene, one accent colour, words that can be read from the back row |
| Friendly: README, article, onboarding, site | A small story: characters or things from the world of the text, doing what the idea says |

For a slide and a friendly place, think of three different scenes before choosing, and take the one that needs the fewest words. The first one is mostly boxes, dots or a chart with a face next to it: that is a diagram, not a scene. Use the world the text already has: its name, its mascot, its metaphor. Show the moment when it happens, not the parts it consists of.

Test it: cover all words. Is the idea still there? If not, change the scene, not the labels.

Words in a scene: at most about twelve. A worked example has its numbers, short labels and one sentence below that says how to read it. The headline of the surrounding text is not repeated. Numbers only from the source; invented ones only with a note that they are an example.

## 3. Generator or code

- **The session has an image generation tool** (Codex has `image_gen`; other tools may come from an MCP server): use it for scenes. Read [references/generating.md](references/generating.md) first.
- **No such tool,** or the picture has to be exact (a worked example, scale, a formal document), or the user wants a file they can edit: draw SVG. Read [references/drawing.md](references/drawing.md) first.

Do not start another program or a paid service to get a generator unless the user asks for it. When a scene was drawn as code only because there is no generator, do not apologise for it: the drawing has to be good on its own.

## 4. Look at it and improve it

A file that was never looked at is a draft. Turn it into a PNG at the width of the place and open the PNG:

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/illustrate/scripts/render.mjs" picture.svg --width 900
```

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder of this `SKILL.md` and its `scripts/render.mjs`. If the script says that a package is missing, it prints the install command: ask before running it. If you cannot render or open it, say in the answer that nobody has looked at the picture.

Look for three kinds of trouble, fix them, and look again:

1. **Broken:** words cut off, touching a line or outside their shape; parts that overlap by accident; misspelt words; a character with a limb in the wrong place.
2. **Unclear:** the eye does not land on the main thing first; the idea needs the words; too much in it.
3. **Dull:** everything the same size, evenly spaced, facing the viewer; empty half of the canvas; it could belong to any project.

Two or three rounds are normal. For a README or a site also look at `--width 400`: a phone.

## 5. Hand it over

Save it where the project keeps its pictures, and embed it if the user asked for it in a text, with alternative text that says the idea. A drawing goes out as SVG; add a PNG when the place cannot take SVG (slides, chats, most office programs). Answer with the file, the idea in one sentence, and why this image fits this place. Nothing about the steps in between.
