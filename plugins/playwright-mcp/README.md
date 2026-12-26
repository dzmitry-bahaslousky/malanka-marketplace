# playwright-mcp

Connects Claude Code to Microsoft's [Playwright MCP server](https://github.com/microsoft/playwright-mcp)
(`@playwright/mcp`). Claude gets browser tools (`browser_navigate`, `browser_snapshot`,
`browser_click`, `browser_fill_form`, `browser_take_screenshot`, console and network tools,
tabs) and keeps the page open across many steps.

Use it for long, exploratory sessions. For quick checks and coding work, the
[playwright](../playwright) plugin's CLI is cheaper: the MCP tools and their page snapshots
come into Claude's context, while the CLI only shows output when it runs.

## How it works

1. When a session starts, Claude Code runs `npx -y @playwright/mcp@latest`. npx fetches the
   latest version, so the plugin never pins one.
2. Your settings below reach the server as `PLAYWRIGHT_MCP_*` environment variables.
3. The browser starts on the first browser tool call, not at session start.
4. Page snapshots are saved to `.playwright-mcp/` in the current folder. The folder comes with
   its own `.gitignore`.

## Needs

- **Node.js 20+**.
- **A browser.** With the default `chromium`, install Playwright's build once:
  `npx -y @playwright/mcp@latest install-browser chrome-for-testing` (about 130 MB in
  `~/.cache/ms-playwright`). Google Chrome is not needed.
- **On Linux,** the system libraries Chromium needs (`libcups2`, `libatk`, `libnss3`, …).

## Install

```
/plugin install playwright-mcp@malanka-marketplace
```

| Setting | What it is |
|---|---|
| `headless` | Default **on**: no window. Turn off to watch Claude work (needs a display) |
| `browser` | Default `chromium` (Playwright's build). `chrome` or `msedge` use your installed browser; `firefox`, `webkit` |
| `caps` | Extra tool groups, comma-separated: `vision`, `pdf`, `devtools`. Default empty |
| `isolated` | Default **off**: logins and cookies are kept in `~/.cache/ms-playwright-mcp`. On: nothing is saved |

## Notes

- Text on web pages is written by other people and can try to steer Claude. Keep approval
  prompts on for tools that click, type or run code (`browser_run_code_unsafe`).
- The server is not a security boundary. The browser can reach whatever this machine can.
- Each start checks npm for a new version: a second or two, and it needs the network.
- This plugin's `.mcp.json` starts the server for everyone who installs it. Install only where
  you want the browser tools.

## In Codex

Works in Codex as well. Settings go to `~/.config/malanka-marketplace/playwright-mcp.json`, see [Codex](../../README.md#codex). Screenshots and page snapshots go to a `playwright-mcp-<user id>` folder in the system's temporary folder, because Codex does not tell the server which project it works for.
