# explainer

Explains any thing — a concept, a rule, a tool, a process, a whole system — or a colleague's analysis of a task, simple in language and deep in content. The result is a short chat answer, or one self-contained offline HTML page with self-playing step-by-step diagrams and demos that opens on a phone and in Safari.

## Skills

**`explain`** picks up a question in the middle of a conversation. Ask why a cheaper policy
can cost more after an accident. It walks through the difference using your numbers. If you
need to see the difference, it can draw one picture. If the motion matters, it can build a
short scene you control with a slider. It also loads when Claude presents
something new, such as a plan, a tool or a plugin: the answer starts with what you get and what
you do, walks through one ordinary use and only then names the parts. You can also call
`/explainer:explain` directly.

**`visual-explainer`** makes a complete page. Ask for it in your own words, typed or spoken, in any
language: "make an explainer page about DNS", "explain this visually". It never starts unless you ask.
The command works too:

```
/explainer:visual-explainer <topic, file or pasted analysis> [fast|full]
```

## What a full page keeps to

- **Essence first:** why the thing exists → what it gives → all its parts → only then one mechanism, labelled "one case, not the essence of the whole".
- **Completeness:** every part named on the page is shown, or marked as out of scope.
- **Always alive:** diagrams and demos play by themselves; with scripts off the page still shows all its content.
- **Safari 16, phone, `file://`, offline:** one file, no network; JavaScript and CSS newer than Safari 16 are rejected by the build.
- **Two modes:** `fast` — build plus a mechanical check (about 6 s); `full` — build, screenshots, critique and fixes in a loop.
- **Honest sources:** a visible sources section and a plain "what was not checked"; for a task analysis, what is proved and what is not.
- One scrolling page only: no slide decks, video or pptx.

## Pictures

**It brings [illustrate](../illustrate) with it.** visual-explainer decides what the page has to show; illustrate knows how a clear and pleasant picture is made. A page gets a scene on its first screen, one more if it explains by a comparison, and worked examples with numbers drawn to scale. The build writes the pictures into the page, so it stays one file.

**Motion comes from [animate](https://github.com/cth9191/animate).** When movement explains the idea, the page draws the scene frame by frame. A slider lets the reader stop and go back. The build embeds the renderer and a still for previews with scripts off. This uses the drawing kit directly. Exporting a standalone MP4 with animate requires FFmpeg.

Claude Code installs both dependencies with explainer. Removing either prevents explainer from loading. If explainer reports a dependency as not installed after an automatic update, run `claude plugin update explainer@malanka-marketplace`: it adds what is missing. In Codex install them separately with `codex plugin add illustrate@malanka-marketplace` and `codex plugin add animate@malanka-marketplace`. If one is missing, the page uses the regular diagrams and demos where needed and the report names the missing plugin.

## Requirements

- Node.js 18+ for the build.
- For the checks and screenshots: `playwright-core` and a headless Chrome. The scripts say what is missing and print the install command (`npm install --prefix ~/.cache/visual-explainer playwright-core`); they ask before changing your machine. Without a browser the page is still built, but reported as unchecked.

## Installation

```
/plugin install explainer@malanka-marketplace
```

## Credits

A fork of two MIT projects, html-explainer (the process) and visual-explainer (the diagram kit). Their licenses are in `skills/visual-explainer/upstream-licenses/`; what came from where is in `skills/visual-explainer/reference/what-came-from-where.md`.
