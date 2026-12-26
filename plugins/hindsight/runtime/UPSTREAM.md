# Bundled upstream runtime

These files are copied unchanged from the npm package
[`@vectorize-io/hindsight-coding-agents`](https://www.npmjs.com/package/@vectorize-io/hindsight-coding-agents)
(source: https://github.com/vectorize-io/hindsight, `hindsight-integrations/coding-agents`), MIT license (see `LICENSE`).

| | |
|---|---|
| Version | 0.9.1 |
| npm integrity | `sha512-sy0bT3SmDUp5QwZJkVVkV46cJfPJR2g0R6yS3XkJazxDDaR3dYiEPNGpRszTgIP/zjFc/uN0d+NsH5ZlqQKjIw==` |
| Files | `dist/claude-hook.js`, `claude-sessionstart-hook.js`, `claude-stop-hook.js`, `codex-hook.js`, `codex-sessionstart-hook.js`, `codex-stop-hook.js`, `mcp-server.js`, `deepen.js`, `survey-supervisor.js`, `hindsight-seed.js`, `status.js` |

`package.json` here is not upstream's: it only marks the files as ES modules.
The skill in `../skills/hindsight-coding-agent` is upstream's `skill/hindsight-coding-agent/SKILL.md`, unchanged.

## Updating

1. `npm pack @vectorize-io/hindsight-coding-agents@<version>` and compare its sha512 with `npm view <pkg>@<version> dist.integrity`.
2. Copy the files listed above from its `dist/` here, and its skill to `../skills/`.
3. Update the version and integrity in this file, bump the plugin version, and run the tests.
