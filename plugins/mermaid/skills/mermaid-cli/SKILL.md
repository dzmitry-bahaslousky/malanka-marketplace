---
name: mermaid-cli
description: Render and check Mermaid diagrams locally with Mermaid CLI (@mermaid-js/mermaid-cli, the mmdc command) — turn diagram text or a .mmd/.md file into PNG, SVG or PDF and return the file path, validate Mermaid syntax, pick options (theme, background, size, scale, mermaid and puppeteer config files, output format), and fix mmdc errors (parse errors, missing Chrome or libraries, Chrome sandbox). Use when the user asks to draw, render, export or save a Mermaid diagram (flowchart, sequence, class, ER, state, Gantt) as an image, wants to validate a diagram, asks how to use mmdc or mermaid-cli, sets it up in a project, CI or script, or when an mmdc run fails.
allowed-tools:
  - Bash
  - Write
  - Read
---

# Mermaid CLI (mmdc)

[`@mermaid-js/mermaid-cli`](https://www.npmjs.com/package/@mermaid-js/mermaid-cli) is the official command-line tool for Mermaid. Its command is `mmdc`. It loads the diagram into headless Chrome (through puppeteer) and saves what Mermaid draws. Everything runs locally; no diagram service is involved. Use mmdc for all Mermaid rendering and checking, never an external MCP server or web API.

- mermaid-cli source, README and issues: https://github.com/mermaid-js/mermaid-cli
- Mermaid itself (diagram syntax, config, themes): https://github.com/mermaid-js/mermaid, docs at https://mermaid.js.org

## Quick workflow

For "render this diagram and give me the file". The sections below are the reference for each step.

1. **Command.** Pick `$MMDC` (see Getting mmdc). No `mmdc` and no `npx`: tell the user Node.js 18+ is required and stop.
2. **Input.**
   - A file path (`.mmd`, or `.md` with ```` ```mermaid ```` blocks): use it as is; check it exists.
   - Diagram text, or you write the diagram: save plain Mermaid code (no ```` ``` ```` fences) with the Write tool next to the requested output, or as `diagram.mmd` in the current directory. Pick a free name; don't overwrite the user's files.
3. **Format and output path.** Use the path the user gave, otherwise the input name with the new extension (`diagram.mmd` → `diagram.png`). The extension sets the format: **PNG** by default, SVG for docs/web, PDF when asked. Don't add `-e` (it overrides the extension). `mkdir -p` the output folder: mmdc does not create it.
4. **Run.** `$MMDC -i "$IN" -o "$OUT"`, adding options (`-t`, `-b`, `-s`, `--size`, `-c`, `-p`) only when asked or needed. On failure, look up the first error line in Errors.
5. **Check.** `test -s "$OUT" && ls -l "$OUT" && realpath "$OUT"`. A zero exit code is not enough. For PNG you may Read the image to catch an obviously wrong layout.
6. **Reply** with the absolute path. Never claim a file was created unless step 5 confirmed it.

## Getting mmdc

```bash
mmdc --version                                    # installed globally?
npm i -g @mermaid-js/mermaid-cli                  # global install
npx -y @mermaid-js/mermaid-cli --version          # no install: npx downloads it (needs network once)
npm i -D @mermaid-js/mermaid-cli && npx mmdc ...  # pinned per project, for CI and scripts
```

Pick the command once and reuse it:

```bash
if command -v mmdc >/dev/null 2>&1; then MMDC="mmdc"; else MMDC="npx -y @mermaid-js/mermaid-cli"; fi
```

Needs Node.js 18+. The first `npx` run downloads the package and the browser can take a minute: use a Bash timeout of at least 180000 ms.

**Check the version** (`$MMDC --version`) before using size options: mmdc 12 removed `-w/--width` and `-H/--height` and added `--size`. On 12, `-w` fails with `error: unknown option '-w'`.

## Render

The output extension sets the format. `-o` must end in `.svg`, `.png`, `.pdf` or `.md`; without `-o` the result is `<input>.svg`.

```bash
$MMDC -i diagram.mmd -o diagram.png      # PNG
$MMDC -i diagram.mmd -o diagram.svg      # SVG (scales, best for docs and web)
$MMDC -i diagram.mmd -o diagram.pdf      # PDF, page fitted to the diagram
$MMDC -i diagram.mmd -o diagram.pdf --pdf-paper-format A4
```

**Markdown input.** With a `.md` input, every ```` ```mermaid ```` (or `:::mermaid`) block is rendered:

```bash
$MMDC -i README.md -o out.png            # out-1.png, out-2.png, ... one per block
$MMDC -i README.md -o out.md             # out-1.svg, ... plus out.md with the blocks replaced by image links
$MMDC -i README.md -o out.md -e png      # same, but PNG images
$MMDC -i README.md -o out.md -a img/     # put the images in img/
```

**stdin / stdout.** `-i -` reads the diagram from stdin, `-o -` writes to stdout (then give the format with `-e`):

```bash
printf 'graph LR\n  A --> B\n' | $MMDC -i - -o - -e svg > diagram.svg
```

**Always check the result**: a file you did not see is not rendered. `test -s "$OUT" && ls -l "$OUT"`. For PNG you can Read the image and look at it.

## Validate syntax

mmdc has no "check only" flag. Render to a throw-away SVG; a parse error exits with code 1, prints `Parse error on line N` and writes no file:

```bash
tmp=$(mktemp -d) && $MMDC -q -i diagram.mmd -o "$tmp/check.svg"; echo "exit=$?"; rm -rf "$tmp"
```

Exit 0 means Mermaid accepted the code. For a Markdown file this checks every mermaid block in it. Fix the code at the reported line, then check again.

## Options

Verified against `mmdc --help` of mermaid-cli 12.2.0.

| Option | Effect |
|---|---|
| `-i, --input <file>` | Input `.mmd`, or `.md` (all mermaid blocks); `-` = stdin |
| `-o, --output <file>` | `.svg`, `.png`, `.pdf` or `.md`; `-` = stdout. Default: input + `.svg` |
| `-e, --outputFormat svg\|png\|pdf` | Image format. Needed for `-o -` and for `.md` output. **It wins over the extension**: `-o a.png -e svg` writes SVG into `a.png` |
| `-t, --theme <name>` | `default`, `dark`, `forest`, `neutral`, `base`; mmdc 12 also has `neo`, `neo-dark`, `redux`, `redux-dark`, `redux-color`, `redux-dark-color` |
| `-b, --backgroundColor <c>` | PNG/SVG background (not PDF): `transparent`, `white` (default), `'#F0F0F0'` |
| `-s, --scale <n>` | Puppeteer device scale; `-s 2` gives a PNG twice as sharp (and twice the pixels) |
| `--size <px>` | (mmdc 12+) PNG: max width/height; SVG: `max-width`; PDF: size in CSS px |
| `-w, --width` / `-H, --height` | (mmdc ≤ 11 only) page width/height, default 800×600 |
| `-c, --configFile <json>` | Mermaid config (theme, themeVariables, per-diagram settings) |
| `-C, --cssFile <css>` | Extra CSS, used as Mermaid's `themeCSS` |
| `-p, --puppeteerConfigFile <json>` | Puppeteer launch options (sandbox, Chrome path) |
| `-I, --svgId <id>` | `id` of the root `<svg>` element |
| `-a, --artefacts <dir>` | Where images from a `.md` input go |
| `-j, --jobs <n>` | Parallel renders for a `.md` input |
| `--pdf-paper-format A4\|Letter\|...` | Fixed paper size instead of fitting the diagram |
| `--no-font-embed` | Smaller SVG, but fonts must exist where it is shown |
| `--iconPacks <pkg...>` | Iconify icon packs, e.g. `@iconify-json/logos` (installed via npm) |
| `-q, --quiet` | No log output |

## Config files

**Mermaid config** (`-c mermaid.json`) — the same keys as `mermaid.initialize()`, see https://mermaid.js.org/config/schema-docs/config.html:

```json
{
  "theme": "base",
  "themeVariables": { "primaryColor": "#e8f0fe", "lineColor": "#5f6368", "fontFamily": "Inter, sans-serif" },
  "flowchart": { "curve": "basis", "htmlLabels": true },
  "sequence": { "showSequenceNumbers": true }
}
```

A diagram can also carry its own config in front matter, which needs no file:

```
---
config:
  theme: forest
---
flowchart LR
  A --> B
```

**Puppeteer config** (`-p puppeteer.json`) — passed to `puppeteer.launch()`, see https://github.com/puppeteer/puppeteer/blob/main/docs/api/puppeteer.launchoptions.md:

```json
{ "args": ["--no-sandbox"] }
```

```json
{ "executablePath": "/usr/bin/chromium", "args": ["--no-sandbox", "--disable-gpu"] }
```

Use `--no-sandbox` only when Chrome's sandbox is blocked (see Errors) and say that it was used. `executablePath` points mmdc at an existing Chrome/Chromium instead of the downloaded one. Keep throw-away configs in `mktemp -d`, not in the user's project.

## Errors

Act on the first matching line of the error output. Do not run `sudo` or install system packages yourself: give the user the exact command and stop.

| Error text | Cause | What to do |
|---|---|---|
| `Parse error on line N` / `Syntax error in text` / `Lexical error` | Invalid Mermaid code | Fix the code at that line: arrow syntax, unclosed `[`/`(`/`{`, unquoted labels with `()` `:` `;` (wrap them in `"..."`), reserved word `end` as a node id. Re-render. If the user wrote the code, show what changed |
| `error: unknown option '-w'` (or `-H`) | mmdc 12 dropped them | Use `--size <px>`, or `-s` for a sharper PNG |
| `Output file must be either md, svg, png, or pdf` | Wrong `-o` extension | Use one of those extensions; use `-e` for stdout |
| `Output directory "x/" doesn't exist` | mmdc does not create folders | `mkdir -p` the folder first |
| `Could not find chrome-headless-shell` / `Could not find Chrome (ver. X)` | Browser not downloaded | `npx -y puppeteer browsers install chrome-headless-shell`, retry. If it says `no zip archiver is available`, the user must install `unzip`. Or point `executablePath` at an installed Chrome |
| `error while loading shared libraries: libXXX.so` / launch fails with `Code: 127` | Chrome's system libraries missing (`libnss3`, `libatk1.0-0`, `libgbm1`, ...) | Tell the user: `sudo npx -y puppeteer browsers install chrome-headless-shell --install-deps`, or install the listed packages. Stop |
| `No usable sandbox!` | Ubuntu 23.10+ AppArmor or a container blocks the Chrome sandbox | Puppeteer config `{"args":["--no-sandbox"]}` with `-p`; tell the user the sandbox was disabled for this local render |
| `npm ERR!` / `ENOTFOUND` / `ETIMEDOUT` | No network for the first `npx` download | Install once while online: `npm i -g @mermaid-js/mermaid-cli` |
| `EACCES` | Output folder not writable | Write somewhere writable and say where |
| Timeout / hang | Browser did not start | Retry once with `--no-sandbox`; if it still hangs, show stderr |

Other problems: search or file an issue at https://github.com/mermaid-js/mermaid-cli/issues (mmdc, puppeteer, output) or https://github.com/mermaid-js/mermaid/issues (diagram syntax and layout).
