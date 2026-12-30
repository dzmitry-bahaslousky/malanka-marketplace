# illustrate

One picture that makes one idea clear, in the look of the place it goes to.

![Five otters jump at a server at once and it tips over; when they come one by one, it stays up](docs/example.svg)

Drawn by Claude as SVG code from one paragraph of a made-up README: a server falls over when all clients retry at the same moment, and stays up when they come one by one.

## How to use it

Ask in your own words, in any language:

- "Make a picture for the 'Why jitter?' part of the README, people don't get it."
- "I need a picture for this slide: two inspections mean two waits."

Or call it: `/illustrate:illustrate <idea or file>`.

## What it does

1. Says the idea in one sentence, and looks where the picture will be shown: how formal, which colours, which language.
2. Chooses the image: things to scale for a formal document, a worked example with its real amounts when the idea lives in numbers or days, one large scene for a slide, a small story for a README or an article.
3. Makes it. If the session has an image generator (Codex has one, others can come from an MCP server), scenes are generated without text, and the words are put on top, so that they are spelt right. Without a generator, and for numbers and formal pictures, it draws SVG.
4. Looks at the result and improves it before you see it.

It does not make Mermaid diagrams, charts to explore a data set, whole pages or slide decks.

## Needs

- Node.js 18+ and the package `@resvg/resvg-js` (MPL-2.0) to look at drawings and to make PNG files. If it is missing, Claude shows the install command and asks; it goes only into `~/.cache/illustrate`. Without it you still get the SVG, with a note that nobody has looked at it.
- An image generator is not needed. With one, the description of the scene goes to the company behind it; the skill leaves names and figures out.

## Install

```
/plugin install illustrate@malanka-marketplace
```

## Credits

The idea of checking whether a picture is still clear without its words comes from [oil-visual](https://github.com/oil-oil/oil-visual) (MIT). No text or code was taken from it.

## Tests

`node --test "plugins/illustrate/test/*.test.js"` checks the script. `evals/` compares Claude with and without the skill, but its checks read the SVG as code: they show that the skill loads and stays out when it should, not whether a picture is pleasant. For that, open the pictures.
