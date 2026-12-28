# penpot

Connects Claude Code to Penpot's official [MCP server](https://help.penpot.app/mcp/) in the
Penpot cloud (`design.penpot.app`). Claude can read, check and change the design file you have
open in the browser. Penpot hosts the server, so nothing runs on your machine.

## Needs

- **A Penpot account** on `design.penpot.app`.
- **The design file open in a browser**, on any computer. The tab must stay active: when the
  browser suspends it, Claude loses the file.

## Install

```
/plugin install penpot@malanka-marketplace
```

The plugin connects to Penpot wherever it is on. To have it in one project only, install it from
that project's folder:

```
claude plugin install penpot@malanka-marketplace --scope local
```

## Sign in once

1. Run `/mcp`, select the `penpot` server and choose **Authenticate**.
2. Penpot opens in the browser. Choose **Allow access**.

On a server without a browser, run this in a terminal, open the printed link on your computer,
and paste the address you land on back into the terminal:

```
claude mcp login --no-browser plugin:penpot:penpot
```

The plugin holds no key.

## Use

1. Open the design file in Penpot and choose **MCP → Connect** in the toolbar. Do this for each
   file: signing in does not connect one.
2. Ask, for example: "Check the spacing on this screen. Only report, change nothing."

## Notes

- **Claude can change and delete things in the file.** Start with a copy of it, ask for a plan
  first, and keep approval prompts on for `execute_code`: it runs code in the open file.
- Text inside a design file can be written by other people and can try to steer Claude.
- The cloud server does not see your disk: it cannot import a local image, and export is limited.
- A self-hosted Penpot has another address, which this plugin does not support. Add it by hand, see
  [Penpot's guide](https://help.penpot.app/mcp/).
- `authServerMetadataUrl` in `.mcp.json` is needed: without it Claude Code looks for the sign-in
  data at an address where Penpot returns a web page, and sign-in stops with
  `JSON Parse error: Unrecognized token '<'` (seen with Claude Code 2.1.358).

## In Codex

Works from the same files. Sign in with `codex mcp login penpot`; on a server add `--no-browser`.
