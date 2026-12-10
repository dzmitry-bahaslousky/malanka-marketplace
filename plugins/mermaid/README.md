# mermaid

Render and check Mermaid diagrams on your own machine with [mermaid-cli](https://github.com/mermaid-js/mermaid-cli) (`mmdc`, npm package `@mermaid-js/mermaid-cli`). Claude writes or takes the diagram code, renders it and gives you the path to the file. Nothing is sent to an external diagram service or MCP server.

## Skill

One skill, `mermaid-cli` (`/mermaid:mermaid-cli`):

- a quick workflow: diagram text or a `.mmd`/`.md` file → choose PNG, SVG or PDF → run `mmdc` → check the file → return its path;
- the mmdc reference: syntax checks, all options (`-t`, `-b`, `-s`, `--size`, `-c`, `-p`, `-e`, …), Mermaid and puppeteer config examples, common errors and fixes.

It loads when you ask for a Mermaid diagram as an image, want to validate a diagram, ask how to use mmdc, or an mmdc run fails.

## Features

- Flowcharts, sequence, class, ER, state, Gantt and other Mermaid diagrams
- Input: diagram text from the chat, a `.mmd` file, or a Markdown file with `mermaid` blocks
- Output: PNG (default), SVG or PDF; theme, background, size and scale options
- Syntax check of a diagram or of every mermaid block in a Markdown file
- Uses an installed `mmdc`, or runs it with `npx -y @mermaid-js/mermaid-cli`
- Explains common failures: syntax errors, missing Chrome or its system libraries, blocked Chrome sandbox

## Requirements

- Node.js 18+ with `npx`
- mermaid-cli: optional global install `npm i -g @mermaid-js/mermaid-cli`; otherwise `npx` downloads it on first use
- Headless Chrome for puppeteer (downloaded to `~/.cache/puppeteer`; if missing: `npx -y puppeteer browsers install chrome-headless-shell`)
- On Linux, Chrome's system libraries (`libnss3`, `libatk1.0-0`, …): `sudo npx -y puppeteer browsers install chrome-headless-shell --install-deps`

## Installation

```
/plugin install mermaid@malanka-marketplace
```

## Usage

Ask Claude for a diagram, or run `/mermaid:mermaid-cli`:

- "Create a flowchart for the login process and save it as login.png"
- "Render docs/architecture.mmd to SVG"
- "Draw a sequence diagram for the API auth flow, dark theme"
- "Generate an ER diagram for my database schema as a PDF"
- "Check that the mermaid blocks in docs/design.md are valid"
- "How do I render diagrams with mmdc in CI with a custom theme?"

## Links

- mermaid-cli: https://github.com/mermaid-js/mermaid-cli
- Mermaid: https://github.com/mermaid-js/mermaid (docs: https://mermaid.js.org)

## Changes

- 1.1.0: replaced the remote `mcp.mermaid.ai` MCP server with one local `mermaid-cli` skill: render workflow, options, configs, validation, errors.
