---
name: visual-explainer
description: Explain any thing (a concept, a rule, a tool, a process, a whole system or project, from any field) or a colleague's analysis of a task on one self-contained offline HTML page - essence first, then one mechanism as a labelled example, with self-playing step-by-step diagrams and demos that work on a phone and in Safari, in a fast or a full mode. Use when the user directly asks for it, in any language, typed or spoken, with no command needed - names the visual explainer, asks for an explainer page or a visual explanation ("make an explainer page about X", "explain this visually", "run the visual explainer on this file"), agrees to your offer of a page, or types /explainer:visual-explainer. A page takes time, so never start it on your own initiative. Not for a plain "explain X" or "I don't get it" (that is explain), one picture (illustrate), flashcards, slide decks, video or pptx.
argument-hint: "[topic, file or pasted analysis] [fast|full]"
---

# Visual Explainer

Explain something so that this reader really understands it: **simple in language, deep in content,
and about the essence of the thing before any of its mechanics**.

The skill is topic-neutral. It must work the same for a law, a recipe, a bridge, a disease, a
software system or a single setting. Nothing below assumes software; where an example names a
field, it is only an example.

This skill is a fork of two MIT projects (see `reference/what-came-from-where.md`):
the *process* of html-explainer (one mental model, playable demos, anti-template checklist, the
build → screenshot → critique → fix loop) and the *diagram kit* of visual-explainer (animated stepped
diagrams you describe, the kit draws). `SKILL_DIR` below is the folder that holds this SKILL.md;
run the scripts by their full path from there.

The skill runs when the user asks for it, in plain words or with `/explainer:visual-explainer <topic>`.
Take the topic, a file or a pasted analysis, and `fast` or `full` if given, from the request or the text
after the command. "Explain this visually" with no topic means what the conversation is about. A request
for a page or a visual explanation is a request for the page, not for the chat answer.

Section 0 is the order of every explanation. Sections 1–4 apply to every explanation. Section 5 is
the chat answer, 5a an analysis of a task. Sections 6–11 are the page (8a, always alive, is mandatory
for every page). Section 9a is the one-time setup of the browser the checks need.

## 0. The essence ladder: the order of every explanation

When someone says "explain X", they ask **what X is for and why it is the way it is**. They do not
ask for a tour of the part of X that is easiest to draw. Every explanation, in chat or on a page,
climbs these four rungs in this order:

1. **Why it exists.** The problem that X solves, in one or two sentences, with no terms. What goes
   wrong, for whom, when X is absent. A reader who stops here can already say what X is.
2. **What it gives.** The abilities that the person or organisation using X gains: what they can
   now do, or do faster, cheaper or more safely. Each ability comes with its reason ("because …").
3. **What it consists of.** The large parts, **all of them**, each with one line on what it is
   responsible for and how it serves the purpose from rung 1. This is an overview across the whole,
   never a deep look at one part.
4. **One mechanism, as an example.** Only now one process or one part is taken apart step by step.
   It is labelled on the page in plain words: **"this is one case, not the essence of the whole"**,
   with a sentence on why this case was chosen and which rung-2 abilities it shows in action.

At every rung, answer two questions the reader would otherwise have to ask: **"why is it built
this way?"** (what was the alternative and what would it cost) and **"what does that give us?"**.
"How it is built" alone is not an explanation.

A small topic (one term, one setting, one rule) climbs the same ladder in miniature: what goes wrong
without it → what it lets you do → the pieces it has (every option, every setting) → one worked case.

### Three things that are forbidden

- **Do not open with mechanics.** The first screen, the title picture and the first section are
  never a mechanism, a special case or the inner structure. They are rungs 1 and 2.
- **Do not present one function as the essence of the whole.** A part, however important or well
  documented, is a part. The mental model (section 6) is a model of *why X exists*, not of how one
  of its processes runs.
- **Do not build the page around what is easy to draw.** Having a good diagram, rich source
  material or working code for one part is not a reason to give that part the page. Choose what to
  show from the ladder; then find a way to show it.

### Completeness: nothing named is left hanging

- If the page lists the parts of a whole, **every listed part** either gets shown (how it works, at
  least briefly) or is marked in plain words as outside this page. No part is only named.
- The same holds for any list the page introduces: options, settings, modes, roles, cases, steps.
  If the text names four settings, all four are explained and all four appear in the example or the
  demo, or the page says which are not shown and why.
- **Examples and demos cover what was named.** A demo that exercises one of three named options
  either grows to cover all three or carries a visible line: "this demo shows only …".
- Outcomes count too: when a rule can refuse or fail, the page shows the refusal, not only the
  happy path.

### Two self-tests (run both before delivery; in full mode an outside reader runs them)

- **(a) Text-only test.** Remove every diagram, picture and demo. The text that is left must still
  explain the essence: a reader of the text alone can say why X exists, what it gives and what it
  consists of. `node SKILL_DIR/scripts/textonly.mjs <name>.html` writes that text to `<name>.text.md`.
  If the text only makes sense next to a picture, the picture was carrying the explanation and the
  ladder is missing from the prose.
- **(b) Transfer test.** Retell the page about **another thing of the same class** (another system
  of the same kind, another law of the same type, another tool for the same job). Rungs 1–3 should
  survive with the names swapped, because they are about the essence of this class of thing; what
  does *not* survive must be exactly what makes X special, and the page should say so in plain
  words. If almost nothing survives, the page was a description of this one thing's internals. If
  everything survives, the page never said what distinguishes X.

## 1. Pick the form

- **Chat answer** (default): one concept, term, step or "why" question, especially one asked in the
  middle of other work.
- **Page**: the user asks for a page, explainer, deep dive or breakdown; or shares material to turn
  into an explanation; or the topic has several parts that depend on each other.

A plain "explain X" that turns out big: give the chat answer for its essence (rungs 1–2 and a
one-line list of parts) and offer the page. Do not build a page nobody asked for.

**Page mode** — the user says which; if not, pick by this rule and say which you picked:

- **fast** — "быстро", "набросок", "черновик", a small topic, or a page for the user's own eyes.
- **full** — "как следует", a page that will be shared or reread, any page with more than one
  diagram or demo, or when unsure.

## 2. Gather the source — and do not interview

- The user's material is the main source. Read what they point at in full. For a topic that lives
  in documents, records or code, those are the source; verify claims against the primary source
  where you can and say what you could not verify.
- **Read for the ladder, not for the richest part.** Before going deep anywhere, find in the source
  the answers to rungs 1–3: the stated purpose, the benefits, the full list of parts. Sources are
  usually thickest where the mechanics are and thinnest on purpose; the thickness of the material
  must not decide the shape of the explanation. If the source does not state the purpose, say so
  and ask, or state your reading of it as a reading.
- Thin material: fill gaps from well-established knowledge only. Never invent specifics (numbers,
  dates, names) to look complete. Something in the material looks wrong: say so, on the page too.
- **No scoping interview.** The session is often unattended. Take the defaults below, and put what
  you would have asked into the final report as "questions for the user", each with the default you
  took. Ask a question before building only when the topic itself is ambiguous (which "Mercury"?).

Defaults in place of html-explainer's seven questions:

- grounding — the user's material and primary sources; the web only for a topic that changes;
- audience — a smart beginner; the page is still built around the question the user came with;
- format — one scrolling page (never a slide deck, video or pptx);
- how bold — "straight with one strong subject-derived idea": theme as an accent, not a costume.
  Go fully bold only when asked;
- visual style — derived from the subject (section 8);
- quiz — no separate quiz; 2–4 "predict first" questions instead (section 7);
- AI chat, review overlay — never.

## 3. Know the reader

Work out what they already know (their wording shows it) and what they are trying to answer. Take
the request at the level it was asked: "explain the project" is a question about the whole project,
not about its best-documented flow; "explain this setting" is about that setting, all of it. A
**page** is always written for a smart beginner, because it gets shared and reread.

## 4. Language and voice

- **The page or answer is in the language of the material or the request.** Russian material or a
  Russian request → Russian. Keep standard technical terms in their usual form; explain each at its
  first use. Interface words on the page (buttons, "Step 3 of 9", "Fig.") are in the page's language.
- **Fonts must have the page's alphabet.** The kit's register fonts are Latin-first; several have no
  Cyrillic. Name fonts with `<meta name="explainer-fonts" …>` (section 9); the build reports a family
  that lacks the alphabet. Known to carry Cyrillic: Golos Text, Onest, Manrope, IBM Plex Sans / Serif
  / Mono, PT Serif, Literata, Lora, Source Serif 4, JetBrains Mono, Unbounded.
- Plain words, short sentences, active voice, one idea per sentence, paragraphs of 1–3 sentences.
- "Simple" is simple *words*, never shallow *content*. Do not drop a hard part; find a plainer way.
- Ground each abstract idea in something concrete: a small worked example with real-looking values,
  a picture, or a comparison. Grow one example through the page instead of switching.
- No filler. No "not X — it is Y" flourish, no aphorism to close a section, no rhetorical question
  as a transition, at most one or two dashes per paragraph.

## 5. Chat answer

The ladder in miniature. Bold labels in the reader's language, in this order:

1. **In short.** One or two sentences, everyday words, no new terms: what it is for.
2. **The problem.** A concrete case that goes wrong without it.
3. **What it gives.** What becomes possible with it, one line each, each with its reason.
4. **What it consists of.** Every piece (part, option, setting), one line each. Skip only when the
   thing truly has one piece.
5. **One case, step by step.** One small example with real-looking values as a numbered list; each
   step adds exactly one thing. Say that it is one case.
6. **Careful.** One common misconception, or where a comparison stops being true.

Then one line offering the next move (simpler, deeper, another example, a page).

Rules: cover less, not denser · one idea per sentence · at most three new terms, each explained in
everyday words where it first appears · never explain a term with an unexplained term · no skipped
step ("simply", "just", "obviously" mark one) · a small table or text diagram when the thing has
that shape. Before sending, reread as a newcomer and recompute the example.

## 5a. An analysis of a task

The user pastes someone's breakdown of a task, a bug, a failed test, an incident or a log ("why did
step 22.1 fail") and wants to understand it. Signs: a long text with a conclusion, steps, statuses,
error codes or log lines, or "a colleague wrote this". Retelling it in the same words does not help;
translate it, on the same ladder:

1. **Why it matters** (rung 1): what was supposed to happen, for whom, and what went wrong, in
   everyday words, no codes. "The cash desk exchanged the money fine, but crediting the client's
   account failed, so the whole operation failed."
2. **What the conclusion gives** (rung 2): what the reader can now decide or do because of it.
3. **How it normally works** (rung 3): the normal path, **every** part the failure depends on, one
   line each with its reason. A reader who does not know the normal path cannot see what broke.
4. **Where it broke** (rung 4, the one case): the same path, the failed step marked, its effect on
   the later steps; every status, code and log line explained where it appears.
5. **Proved / not proved**: what the analysis shows with evidence (a log line, a status, code that
   was read), one line each; then what is still a guess, what speaks against it, and the open
   question with who can answer it if the source says so. Never present a "most likely" as a fact.

Use **only** the facts in the analysis and in code or logs you actually read. A guess of your own is
labelled as a guess; general background is fine when well established ("usually"). Do not add details
that make the story smoother but are not in the source. Before sending, find each fact of steps 3–4
in the source sentence by sentence. In chat the same five parts are short bold-labelled blocks; an
analysis that has several dependent steps gets a page, with "proved" and "not proved" as their own
visible blocks before the sources. When the reader has to answer someone about the analysis, end
with a short summary and a draft reply that the page supports.

## 6. Page: think before any HTML (silent)

Do this in your head; output at most one scope line, then write the file.

**Fill the ladder first.** Write, for yourself, one line per rung of section 0: the problem; the
abilities gained; the full list of parts; the one case you will take apart and why that one. If
rung 1 or 2 comes out as a description of structure ("X is a set of services that…"), it is not
done: say what a person could not do before X.

**Map what it rests on.** List every concept the topic rests on, and what each of those rests on,
down to ground (things any adult knows). Everything above ground gets explained on the page: a
small term in the sentence where it first appears (a diagram label, table cell or caption counts as
a first appearance), a concept the whole page rests on in its own early section, a concept one
section needs at the start of that section.

**Find the one mental model, and make it a model of the essence.** One way of seeing the subject
that the reader can restate in a sentence after finishing. It must answer rung 1 ("X exists so
that…"), not describe a mechanism ("in X a request goes through…"). The first screen states it; the
figures, the demos and the recurring motif reinforce the same one.

*The metaphor rule* — this settles the conflict between the two sources (visual-explainer bans
metaphors, html-explainer builds on one):

- The **model** may be a comparison, when an honest one exists. It is introduced once, in its own
  section, and the page says in a marked note **where it stops being true**.
- The `<h1>` plainly names the topic. The comparison is never the title.
- **Inside a diagram, labels name the real things** (a node carries the part's real name, an arrow
  is a verb that really happens). A diagram may place real things in the model's layout, but never
  renames them into the comparison. This is the part of the "no metaphors" rule that is kept.
- After the model's section the prose is literal. No second comparison. A model that only half fits
  is dropped: some topics (a reference matrix, a list of rules) have none, and a forced one is worse.

**Too big for one page?** Keep the ladder whole and cut depth, never breadth: rungs 1–3 stay
complete (every part named and given its line), and rung 4 takes one case instead of several. End
with a short "not covered here" list. Do not replace the whole with its most detailed part, and do
not make a thinner copy of the source.

**Choose the figures — after the ladder, to serve it.** First decide what each rung has to get
across; only then pick a form for it:

| The thing to show | Build it as |
|---|---|
| The essence itself: the same thing behaving differently when its settings change, with and without X | **your own demo**, hand-written HTML/CSS/JS, one pure `model(settings)` function |
| The situation: who is in trouble without X, what is different with it | **a picture** (section 7a) |
| A physical change the reader needs to follow forward and backward, such as two pads closing on a brake disc | **an interactive scene** with `animate` (section 7b) |
| The parts of the whole and how they relate | a kit diagram without steps, or a part map where every part is one block |
| A process, a path, a sequence, a state changing over time (rung 4) | **a kit diagram**, stepped (`.ve-steps`): you say which part lights at which step, the kit animates |
| "Feel the parameter": drag or click something and see a result recomputed | your own demo |
| A comparison of a few items by a few properties | a small table |
| Numbers: a share, a ranking, a before/after | kit data tags (`<ve-bars>`, `<ve-waffle>`, `<ve-stack>`) |

Floor: **at least two things the reader operates** (stepped diagrams and demos both count; a toggle
that only shows or hides text does not), **and at least one of them shows the essence (rungs 1–2),
not a mechanism**. A stepped kit diagram is used when rung 4 has a process. Fewer only when the
topic cannot support them, said on the page. Brainstorm three demo ideas and build the most vivid
one that is also true: a demo where the reader can try the forbidden move and get refused teaches
more than a slider. Every demo obeys the completeness rule of section 0.

**Sequence.** The four rungs, in order, are the page's skeleton:

1. why it exists (first screen: the purpose in one sentence plus one picture of the purpose);
2. what it gives (each ability with its "because");
3. what it consists of (all parts; each shown briefly or marked out of scope);
4. one case taken apart, under a visible label that it is one case;
5. what to remember → what is not covered → sources.

Mark the rungs in the source so the build can check them: `data-rung="why"`, `"gives"`, `"parts"`,
`"case"` on the four sections (in this order), each named part as `data-part="id"`, each place that
shows a part as `data-shows="id"` (several ids allowed), and a part that the page only names as
`data-part="id" data-scope="out"` with visible words saying it is outside this page. The case
section contains an element with class `one-case` holding the "this is one case" sentence.

Each section assumes only what earlier ones taught. Headings state the takeaway ("A new rule is a
setting, not a rebuild"), not the topic ("Configuration").

## 7. Page: content rules

- First screen = the answer to "what is it for": the essence in one sentence plus one picture of
  the essence. No decorative hero, no mechanism.
- Every section answers "why this way" and "what it gives" for its subject, not only "how".
- One idea per sentence, at most two new terms per paragraph, numbered lists for anything ordered,
  each step with its reason.
- A product, tool or proper name is a term: say what kind of thing it is at first use.
- **Predict first.** At 2–4 turning points ask the reader to predict; the answer is hidden in
  `<details>`. Only questions the page has prepared them to reason out.
- **Where the model breaks**: one marked note.
- **Sources** in a visible last `<section class="sources">`: what each fact rests on, and a plain
  list of what was simplified or not verified. Facts cite the documents they came from; public
  facts link official sources you actually opened. No link you could not open.
- Demo numbers are labelled illustrative unless they come from the source.

## 7a. Page: pictures

Words in boxes are not a picture. Where the page tells of a situation, the reader should see it.
The pictures come from the **`illustrate` skill** (plugin `illustrate`, a dependency of this one):
load it (`illustrate:illustrate`) before the first picture and follow it for the idea, the scene and
the drawing or generating.

| Where | What |
|---|---|
| First screen, always | One scene of the purpose: the moment that goes wrong without X, or that goes right with it |
| The model's section, if it uses a comparison (section 6) | One small scene of the comparison, honest to its limit |
| A worked example with amounts or days | The example to scale, drawn as code; its numbers are the ones in the text |

At most two scenes on a page: more of them compete with the explanation. A stepped diagram, a demo and
the overview of the parts stay what they are; a scene never replaces them. The text-only test still
holds: the page is complete without its pictures.

What the page asks of a picture, beside what `illustrate` says:

- **Give `illustrate` the page's place:** the palette and the background from section 8, the column
  width, the language, "article for a general reader". So choose the palette before you draw.
- **Keep the opening short.** At 390 px wide, aim to fit the title, the point, the scene and its caption
  on the first screen. Cut repeated wording and extra space above the title before shrinking the picture.
- **A scene has no words inside.** The words stand in the `<figcaption>` and beside the picture: an
  `<img>` does not get the page's fonts, and a label shrinks to nothing on a phone. The main thing
  must be recognisable at 358 px. A scene wider than 2:1 gets too small there.
- **Embed a scene as a file** next to the source: `<figure><img src="scene.svg" alt="the idea in one
  sentence"><figcaption>…</figcaption></figure>`. The build writes it into the page. A generated scene
  is saved as JPEG or WebP, at most 1600 px wide.
- **A worked example with numbers goes into the page as `<svg class="ve-svg">`,** drawn portrait
  (section 8). Use `illustrate` for the scale and labels, even if the example is a stepped diagram.
  The labels get the page's fonts and the check sees them.
- **Look at every scene, in fast mode too,** before it goes into the page:
  `node SKILL_DIR/scripts/picture.mjs scene.svg --bg "<page background>"`, and read the PNG it writes.
  It shows the desktop and the phone width and needs only the browser of section 9a, so
  `illustrate`'s own render package is not needed here.

**`illustrate` is not there** (Codex does not install dependencies): build the page without scenes, as
the table in section 6 says, and add one line to the report: the pictures are missing because the
plugin `illustrate` is not installed, and how to add it (`codex plugin add
illustrate@malanka-marketplace`). Do not install it yourself.

## 7b. Page: motion

Use the **animate plugin** when the motion itself explains the idea. For a brake, let the reader
move the pads up to the disc and see the disc slow down. Keep the diagram for a sequence of named
steps and a regular demo for a calculation. The scene counts towards the two-scene limit.

Find the installed plugin's `animate` skill and use its style examples and drawing kit. Use the
plugin's copy (`animate:animate` in Claude Code), even if a personal skill has the same name.
This is a silent scene in a page. Use the drawing tools directly, without starting the standalone
video workflow. There is no MP4 export, sound, external service or FFmpeg requirement here.

1. Make a local piece beside the page. Read the chosen style's `STYLE.md`, `kit.js` and demo.
   In `piece.json` set `"build": ["src/head.html", "kit/core.js", "style", "src/scenes.js", "kit/morph.js", "src/end.html"]`.
   In the head start a single `<script>` and declare `W`, `H`, `FPS`, `CX` and `NFRAMES` before
   the kit. The last file just closes the script and page. Use the demo's timeline and scene
   conventions. Draw from time alone. Use a single era and `BRIDGES = []` for one action.
   No preview loop, audio, assets or network calls in the piece.
2. Run `node ANIMATE_SKILL_DIR/tools/build.mjs piece`. In the browser, call
   `renderFrame(n / FPS, canvas)` on its `index.html` for the first, middle and last frames
   (last is `NFRAMES - 1`). Save a representative frame as a PNG for the static preview.
   Look at the frames at phone width, even in fast mode. Include the author's MIT notice in
   the page source when embedding the kit.
3. Use this markup, translating the labels and choosing the frame numbers for this scene.
   Keep the script last inside the demo. The build inlines the renderer and the still.

```html
<div data-demo>
  <img data-still src="contact.png" alt="The pads grip the disc from both sides">
  <canvas hidden width="1080" height="840" aria-label="The pads close and the disc slows"></canvas>
  <p data-caption>The pads grip the disc. It slows down.</p>
  <div data-controls hidden>
    <input type="range" min="0" step="1" aria-label="Braking sequence">
    <button type="button" data-pause="Pause" data-resume="Resume">Pause</button>
  </div>
  <div hidden>
    <span data-frame="0">The disc spins freely.</span>
    <span data-frame="60">The pads grip the disc. It slows down.</span>
    <span data-frame="120">The wheel stops.</span>
  </div>
  <noscript>Open in a browser to play the scene.</noscript>
  <script data-ve-motion="piece/index.html"></script>
</div>
```

Match the canvas dimensions to the piece. Set the image and canvas to the column width with
automatic height, keep controls at least 44 px tall and leave room for the longest caption.
The scene starts on load. Scrubbing pauses it. Test forward and backward, pause and resume,
and compare the same frame reached from both directions. Check the still with scripts off.

If animate is absent, use a regular demo or stepped diagram. In Codex mention the missing
plugin in the report and give `codex plugin add animate@malanka-marketplace`.

## 8. Page: look

The look is **derived from the subject**, and the kit is recoloured to match — this settles the
"four fixed styles vs style from the topic" conflict. The kit's four registers are only a starting
skeleton (spacing, type scale, figure styles). On top of it the page sets its own palette and fonts
in `:root`, and because the kit reads the same variables, every kit diagram takes the page's colours.

- Pick the register closest in structure (`paper` for explainers, `blueprint` for systems), then
  override in the page's `<style>`: `--bg --surface --border --border-bright --text --text-dim
  --accent --accent-dim --ok --warn --risk --info --font-body --font-display --font-mono --stage`.
  Set `color-scheme: light` (or dark) when you define one scheme only, so a reader's dark mode does
  not mix half of the kit's dark tokens into your palette.
- Derive at least one colour, the type pairing and one recurring motif from what the subject *is*
  (paper and ink for record keeping; a schematic grid for hardware; field-guide plates for
  biology). A look you could move to another topic unchanged is not finished.
- Colour is semantic and consistent: one accent for "look here", status colours only for status,
  the same colour for the same state in the diagram, the demo and the prose.
- Never: emoji as icons; decorative gradients; a grid of identical shadowed cards as the answer to
  every section; cream + a lone rust accent; Inter or system fonts alone; drop shadow on everything.
- Give the page rhythm: sections that look different from each other, and one inverse (dark) band.
- Use the width: prose stays ~65ch, but figures, demos and tables take the full column, and a
  section may put a small diagram beside its text on a wide screen.
- **Phone is a first-class reader** (many readers open the page on one). A stepped diagram that matters
  is drawn **portrait** (a viewBox about 360–380 units wide, labels 15–17 units, `style="--ve-min:
  0px"`) so it fits a 390 px screen without sideways scrolling; on a wide screen it sits beside its
  captions. Controls are at least 40 px tall. A table with three or more columns becomes stacked
  blocks on a narrow screen. Fixed or sticky bars must not cover what they describe.
- Contrast at least 4.5:1 for text on every surface it sits on.

## 8a. Page: always alive, everywhere (mandatory)

The reader opens the page on a phone, in Safari, by double-clicking a file, sometimes inside a file
preview (a messenger on iPhone, the Files app) where scripts do not run at all. What they see must
work in every one of those cases.

**1. Everything that moves starts by itself.** A stepped diagram plays from the moment the page
opens and loops for ever. A demo shows its effect without one press: it runs a short tour of its own
settings (one change at a time, the changed control marked) until the reader touches it. Forbidden
as a *condition for seeing* motion or content: a Play button, a click, a hover, a focus, scrolling
to a place, an `IntersectionObserver`, a scroll-driven animation, an entrance animation that hides
blocks until they are reached.

**2. Buttons only pause, repeat or step.** The kit's `[data-play]` button is a pause/resume button
(the kit starts playing on load); arrows and the slider step by hand and pause the loop. A demo's
own controls take over from its tour, and a "show again" button restarts it. No control is the only
way to see something.

**3. Without the script the page is the finished picture.** Scripts off (a file preview, a blocked
or failed script) must leave no blank place: a stepped diagram shows its final state with every
caption listed in order (the kit does this: its stepped look applies only under `.is-live`, which
its script adds); a demo has its default state written **in the HTML**, not filled in by script,
with a `<noscript>` line saying the controls come alive in a browser. Page CSS that dims or hides
parts of a stepper is scoped to `.ve-steps.is-live` as well; nothing sticky may hold a full list.

**4. It works in Safari 16, in Chrome, on a phone, from `file://`, offline.** One file, no network
(section 9). Do not use, in the page's own CSS and script: `:has()`, `color-mix()` / `oklch()` /
`light-dark()` (write the colour out), `@container`, `@scope`, `@starting-style`, CSS anchors,
`animation-timeline`; `structuredClone`, `findLast`, `.at()`, `.replaceAll()`, `??=`,
`Object.groupBy`, `toSorted`, regex lookbehind; modules, `fetch`, `localStorage` (blocked or odd
on `file://`). Plain `setInterval`, class toggles and CSS transitions are enough for everything here.

The build lints rule 4 and the scroll triggers; `check.mjs` proves rules 1 and 3 on every build: it
loads the page, touches nothing, and fails if any stepped figure or demo looks the same at 2 s and
at 6 s (`auto-N-at-2s.png`, `auto-N-at-6s.png`); then it removes the scripts and fails on hidden,
faint or empty content (`nojs-phone.png`). The check has no Safari engine, so rule 4 is kept by the
lint and by restraint, not by a run: say so in the report.

## 9. Page: build

Write `<name>.src.html`, a normal HTML file with:

```html
<html lang="ru" data-register="paper">
<head>
<title>…</title>
<meta name="explainer-fonts" content="family=Golos+Text:wght@400..700&family=IBM+Plex+Mono:wght@400;600">
<link rel="stylesheet" href="kit.css" data-ve-kit>
<style>/* this page's tokens and CSS */</style>
</head>
<body><main>
  <header> … h1, the essence in one sentence … </header>
  <section data-rung="why"> … </section>
  <section data-rung="gives"> … </section>
  <section data-rung="parts"> … <li data-part="a">…</li> … </section>
  <section data-rung="case"> <p class="one-case">…</p> … </section>
  <section class="sources"> … </section>
</main><script>/* demos */</script></body></html>
```

Kit markup and rules: `reference/kit/kit.md` (parts, `<ve-flow>`, data tags), `diagrams.md`
(hand-drawn SVG with kit classes), `motion.md` (steppers: `data-s`, `.ve-tok`, `.ve-at`, `.ve-vals`,
the `.ve-player`). Mark every demo container `data-demo`. The stepper plays by itself (section 8a); its button pauses and
resumes, in the page's words: `<button data-play data-pause="Пауза">Пуск</button>` (shown as "Пауза"
while it plays).

Then build (`SKILL_DIR` is this skill's folder):

```bash
node SKILL_DIR/scripts/build.mjs <name>.src.html --fast                      # fast mode: build + mechanical check
node SKILL_DIR/scripts/build.mjs <name>.src.html --states <name>.states.json   # full mode
node SKILL_DIR/scripts/textonly.mjs <name>.html                              # text without figures, for self-test (a)
```

The build inlines the kit and the pictures, inlines the fonts as data URIs (only the alphabets the page uses), turns
"Fig." into the page's word, lints, and writes `<name>.html` — **one self-contained file** that asks
the network for nothing. It never opens a browser window. A source error writes nothing: fix it.

The lint includes the ladder: the four `data-rung` sections exist and come in order; no stepped
diagram stands before the `case` rung; the case carries its `one-case` label; every `data-part` is
either shown somewhere (`data-shows`) or marked `data-scope="out"`. The lint checks the marks, not
the meaning: a page can pass it and still explain the wrong thing, which is what the two self-tests
are for.

## 9a. Setup: the browser the checks need (once per machine)

The build itself needs only Node.js 18+ (and the network once, to fetch fonts into the page; without
it the build warns and the page falls back to system fonts). `check.mjs`, `shoot.mjs`,
`textonly.mjs` and the kit's sheet need **playwright-core** and a **headless Chrome**:

- playwright-core is looked up in `EXPLAINER_NODE_MODULES` (a `node_modules` folder), then beside
  this skill, then in `~/.cache/visual-explainer`. If none has it, the scripts print the one command that
  installs it (`npm install --prefix ~/.cache/visual-explainer playwright-core`). Installing it is a
  change to the user's machine: ask before running it.
- Chrome is looked up in `EXPLAINER_CHROME`, then the usual system paths, then Playwright's cache
  (`~/.cache/ms-playwright`, the headless shell first: it needs fewer system libraries).
- On Linux without root, a browser may lack shared libraries (`error while loading shared libraries:
  libatk-1.0.so.0`, `libcups.so.2`). Set `EXPLAINER_LIBS` to a folder of unpacked `.so` files; the
  scripts add it to the browser's `LD_LIBRARY_PATH` only. Never install system packages or ask for
  sudo on your own: tell the user which libraries are missing.
- The browser runs with `--no-sandbox` (containers and WSL have no sandbox).

When no browser starts, the build still writes the page (`--no-check`), but nothing was checked:
say so plainly in the report, name what is missing, and do not call the page checked.

**Where to save.** If your instructions name a folder for files the user receives, put the final
`<name>.html` there (only that file and the screenshots you hand over); keep `<name>.src.html`, the
states file and the rest of the shots next to it in a working folder. Otherwise a folder the user
named, or the system temp folder (`/tmp/visual-explainer/`). Name the file after the topic in short Latin
words (`dns-resolution.html`).

## 10. The two modes

### Fast mode

Write the source → `build.mjs --fast` → fix every `✗` and lint line → reread the source once against
the checklist in section 11, including both self-tests done by yourself on `<name>.text.md` →
deliver. `--fast` builds and runs the **mechanical check only** (about 6 seconds, text output). It
takes no screenshots of the page and you look at none (a scene is looked at on its own, section 7a); there is no critique round and no fresh-eyes agent. Say
in the report: *fast mode: checked by script, page not looked at*.

The mechanical check stays in fast mode for a measured reason: a trial page written blind and
built without it shipped two diagram defects (overlapping arrow labels) that the check finds in
seconds.

**Fast mode shortens the looking, never the ladder.** A fast page is short because each rung is
short, not because rungs or named pieces are dropped. (The first fast trial page named four
settings and two methods and let its demo exercise one of them; "short" had been read as "partial".)
Fast mode keeps: the source gathering, the four rungs, completeness, one thing to operate, sources.
To stay safe without eyes, fast mode restricts itself: `<ve-flow>` and kit parts for diagrams (the
kit lays them out) instead of hand-placed coordinates, with straight arrows only (boxes in the same
row or column), and for a phone reader all boxes in one column, because a two-column `<ve-flow>`
scrolls sideways inside its frame at 390 px and the check does not flag that; demos with native
controls; the kit register's layout without custom grids.

### Full mode — the loop that must not be lost

```
build → mechanical check → screenshots → READ them → critique → fix the source → build again
```

1. `build.mjs` (full) runs `check.mjs` and `shoot.mjs`:
   - **check** — the kit's own check (SVG labels under 12 px, overlapping labels, labels crossed by
     lines, text past its drawing, every stepper step) plus the HTML check at 1440 and 390 (sideways
     scroll, text under 12 px, clipped text, text sticking out of its box, overlapping text, text
     past the screen edge, empty canvas, script errors, contrast, tap targets, network requests), plus
     the alive check of section 8a (moves by itself between 2 s and 6 s; complete with scripts removed).
   - **shoot** — `desktop-NN.png` (1440×900 screens), `phone-top.png`, `phone-sheet-NN.png` (four
     390-wide screens per image), and one `state-<name>-{desktop,phone}.png` per interactive state
     listed in `<name>.states.json` (every demo in at least two states, the stepper at two steps).
   - the kit also writes `<name>.sheet*.png`: every step of every stepper side by side.
2. Fix every `✗`. A `⚠` is fixed or consciously left.
3. **Read the images yourself** — all phone sheets, the stepper sheet, the demo states, and the
   desktop screens. (This is where visual-explainer's "never take screenshots yourself" is
   overruled: its sheet is kept, and the page-level screenshots are added, because the hand-made
   parts are outside what its check sees.) The mechanical check finds what a script can find; the
   eyes look for what it cannot: a sticky bar over content, a table unreadable on the phone, a void
   beside a figure, a step whose picture does not match its caption, a demo message that
   contradicts the picture, a look that could belong to any topic.
4. Critique as a person seeing it cold; write the findings down; fix the source; build again; look
   again at what changed. **At least one full round after the first build.** Stop when a fresh look
   finds no blocker.
5. **Fresh eyes, and the two self-tests done by an outsider.** When sub-agents are available:
   - one agent that did not write the page and is **not told the topic's inner workings** gets only
     `<name>.text.md` and answers from it: why does the thing exist, what does it give, what are
     its parts, which part of the page is only an example. Then it retells rungs 1–3 for another
     thing of the same class and lists what survived and what did not (tests (a) and (b) of
     section 0). Its answers are compared with your ladder from section 6; a mismatch is a blocker.
   - one agent reads the source and the screenshots as a newcomer and as an editor: terms used
     before they are explained, skipped steps, numbers that disagree, named things left hanging
     (completeness), a first screen that shows mechanics, template look, filler.
   Fix the blockers and rebuild.
6. Recompute every number in the examples and demos.

## 11. Before delivery (both modes; fast mode does it from the source)

Essence:

- [ ] The first screen says why the thing exists and what it gives. No mechanism above the fold.
- [ ] The four rungs are present, in order; each also says "why this way" and "what it gives".
- [ ] No single part or function is presented as the whole; the case is labelled as one case.
- [ ] Completeness: make the list of everything the page names in a list (parts, options, settings,
      outcomes). Each is shown or marked out of scope. Each demo covers what its section named, or
      says what it leaves out.
- [ ] Self-test (a): the text alone (`<name>.text.md`) explains the essence.
- [ ] Self-test (b): rungs 1–3 can be retold for another thing of the same class, and the page says
      what is special about this one.

Craft:

- [ ] The reader can restate the one model in a sentence; it appears once; its limit is stated.
- [ ] `<h1>` names the topic.
- [ ] Every term, abbreviation and proper name is explained at or before first use, diagram labels
      and table cells included. Make the list; do not judge by rereading.
- [ ] No step where the reader asks "wait, why?".
- [ ] The first screen has a scene, not words in boxes; every scene was looked at, has an `alt` and no words
      inside (or `illustrate` is missing and the report says so).
- [ ] At least two things to operate; at least one shows the essence.
- [ ] Each step's caption says what changed and why; something visibly changes at every step.
- [ ] Always alive (8a): every diagram and demo moves by itself from load; no click, hover or scroll
      is needed to see anything; with scripts off nothing is blank; no feature newer than Safari 16.
- [ ] Diagram labels are the real names; colours mean the same thing everywhere.
- [ ] Numbers recomputed; demo values labelled illustrative or sourced.
- [ ] Sources section present; unverified and simplified points listed plainly.
- [ ] The look has a subject-derived element; none of the "never" list.
- [ ] Interface words are in the page's language; the fonts carry its alphabet (no build warning).
- [ ] Full mode only: no `✗`; phone sheets and states were read; at least one fix round done.

## 12. Deliver and report

Hand over the `.html` path (and 2–3 screenshots when the user reads on a phone). The report, in the
user's language, short: what the page covers; mode used and what that means; the result of the two
self-tests; what was verified and what was not; **questions for the user with the default taken
for each**; where the page is weak. Never describe a check that did not run as done.

## 13. Follow-ups

- After a chat answer: "simpler", "deeper", "another example" rework the same explanation and keep
  its example. A request for the page builds on what the answer established.
- After a page: edit the same `.src.html` and rebuild; a restyle is a change of tokens in `:root`,
  not a rewrite. After any visual change in full mode, run the loop again.
- "This explains the wrong thing" means a rung is missing or out of order: go back to section 0,
  refill the ladder, and rebuild the page's skeleton. Do not patch the old skeleton.
