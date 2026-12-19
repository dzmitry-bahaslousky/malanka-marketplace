# playwright

Gives Claude Code a real browser through Microsoft's
[Playwright CLI](https://github.com/microsoft/playwright-cli) (`@playwright/cli`). Claude can
open a page or your local app, read it, click, type, fill forms, take screenshots and PDFs, and
check console errors and network requests.

Microsoft recommends the CLI over the MCP server for coding agents: Claude sees a command's
output only when it runs one, so a session that does not use the browser costs nothing. For
long exploratory browsing, see [playwright-mcp](../playwright-mcp).

## How it works

1. The `browser` skill loads when a task needs a web page.
2. Claude runs `npx -y @playwright/cli@latest <command>`. npx fetches the latest version, so the
   plugin never pins one.
3. The skill sends Claude to the `SKILL.md` that ships inside the installed package for the
   full command list, so the instructions follow the version you run.
4. Page snapshots are saved to `.playwright-cli/` in the current folder. The folder comes with
   its own `.gitignore`.

## Needs

- **Node.js 20+**.
- **A browser.** The skill uses Playwright's own Chromium (`--browser chromium`), so Google
  Chrome is not needed. The first run may ask to install it: about 130 MB in
  `~/.cache/ms-playwright`.
- **On Linux,** the system libraries Chromium needs (`libcups2`, `libatk`, `libnss3`, …).
  `npx -y @playwright/cli@latest install-browser --with-deps chromium` installs them with sudo.

## Install

```
/plugin install playwright@malanka-marketplace
```

## Notes

- The browser is headless by default. Ask Claude to use a visible window if you want to watch
  (needs a display).
- Each start checks npm for a new version: a second or two, and it needs the network. Offline,
  npx uses the version it already has.
- The CLI is 0.x, so commands may change between releases. The skill reads the installed
  version's own help instead of a copy.
