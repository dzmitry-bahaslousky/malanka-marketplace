# explainer

Explains any thing — a concept, a rule, a tool, a process, a whole system — or a colleague's analysis of a task, simple in language and deep in content. The result is a short chat answer, or one self-contained offline HTML page with self-playing step-by-step diagrams and demos that opens on a phone and in Safari.

## Skill

One skill, `visual-explainer`. It runs **only when you call it**:

```
/explainer:visual-explainer <topic, file or pasted analysis> [fast|full]
```

It never starts on its own and does not change how other answers look.

## What it keeps to

- **Essence first:** why the thing exists → what it gives → all its parts → only then one mechanism, labelled "one case, not the essence of the whole".
- **Completeness:** every part named on the page is shown, or marked as out of scope.
- **Always alive:** diagrams and demos play by themselves; with scripts off the page still shows all its content.
- **Safari 16, phone, `file://`, offline:** one file, no network; JavaScript and CSS newer than Safari 16 are rejected by the build.
- **Two modes:** `fast` — build plus a mechanical check (about 6 s); `full` — build, screenshots, critique and fixes in a loop.
- **Honest sources:** a visible sources section and a plain "what was not checked"; for a task analysis, what is proved and what is not.
- One scrolling page only: no slide decks, video or pptx.

## Requirements

- Node.js 18+ for the build.
- For the checks and screenshots: `playwright-core` and a headless Chrome. The scripts say what is missing and print the install command (`npm install --prefix ~/.cache/visual-explainer playwright-core`); they ask before changing your machine. Without a browser the page is still built, but reported as unchecked.

## Installation

```
/plugin install explainer@malanka-marketplace
```

## Credits

A fork of two MIT projects, html-explainer (the process) and visual-explainer (the diagram kit). Their licenses are in `skills/visual-explainer/upstream-licenses/`; what came from where is in `skills/visual-explainer/reference/what-came-from-where.md`.
