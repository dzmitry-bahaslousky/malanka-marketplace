# Drawing a picture as SVG

What makes a code-drawn picture look made by a person, not by a program.

## Plan before coordinates

- Choose the canvas for the place: 1200 x 560 for a README or an article, 1920 x 1080 for a slide, the text width of the page for a document.
- Split it: the main thing takes about a third of the canvas and sits off the centre. The rest is smaller and quieter.
- Before and after: two panels only if the difference is the idea. Same place, same size, same viewpoint; only the thing that matters changes. One scene is stronger when it can tell both.

## What makes it pleasant

- **Three planes.** Background (one large soft shape: a hill, water, a wall, a sun), the action, something small in front. Things that overlap look like a place; things in a row look like a table.
- **Few colours.** Two or three from the place, plus lighter and darker steps of them, plus one accent. The accent belongs only to the main thing.
- **One light.** A darker step on the lower or right side of each body, a soft ellipse as a shadow on the ground. No blur filters and no gradients on everything.
- **One line style.** Either outlines of one width with round ends everywhere, or no outlines at all.
- **Curves.** Bodies are paths with curves, not rectangles and perfect circles put together.
- **A crowd varies.** Draw one figure in `<defs>`, repeat it with `<use>`, and change size, lean, height, colour step and face. Nobody stands exactly like the neighbour.
- **Movement.** Lean the body, lift a foot, add two or three short speed lines or splashes. Upright and symmetrical means asleep.

## Characters

- Large head, small body; eyes low and wide apart, with a small white highlight. That is what makes them likeable.
- The feeling is in the eyebrows, the eyelids and the tilt of the head more than in the mouth.
- The animal or thing must be recognisable as a filled shadow. Give it the two or three features that only it has: an otter has a long body, small round ears, a broad light muzzle with whiskers and a thick tail.
- Arms and legs start inside the body and are drawn as thick strokes with round ends. Draw what is behind first.
- If a character does not come out well after two rounds, choose a simpler one or an object with a face. A simple thing done well beats a clumsy animal.

## Worked examples with numbers

- Work out every number again from the text before drawing, and the coordinates from the numbers. Parts have to add up to the total that is named.
- Show only the days and amounts the example needs. Bars start at zero; a line may start higher if the axis says so.
- Colour is the story: grey for what was there before, one accent for what changes, a second one only for the result. The same colour for the line or bar and its label.
- Solid is what holds, dotted or only outlined is what was assumed, added or replaced.
- Labels stand at the mark. A legend only when the same colour comes back many times; then it carries the sums.
- Two lines with the same value run side by side, a few units apart, so that both are seen.
- Few thin grey grid lines, only at values that occur in the example.

## Words

- SVG text does not wrap and the font of the reader may be wider than yours: leave a fifth of free room, never put a word closer than 24 units to the edge.
- A font of the project comes first in `font-family`, then a common one, then `sans-serif` or `serif`. A web font is not loaded inside an image.
- Smallest text at the width where it is shown: 14 px for a README or a document, 28 px for a slide of 1920. Work it out: units x shown width / width of the viewBox.

## So that it works everywhere

- `viewBox`, `width` and `height`, a `<title>` that says the idea, `role="img"`.
- No scripts, no `foreignObject`, no links to outside files or fonts: GitHub and `<img>` drop them.
- Paint the background, or check it on white and on black: GitHub has a dark theme.
- Escape `&` and `<` in the words.
