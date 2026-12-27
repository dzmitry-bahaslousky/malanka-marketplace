'use strict';

// scripts/codex-mcp.js starts the plugin's MCP server in Codex with the settings
// filled in. Tested on a copy with a server that only prints what it was given.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

function setup(manifest = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-mcp-')));
  const plugin = path.join(root, '.codex', 'plugins', 'cache', 'market', 'demo', '1.0.0');
  fs.mkdirSync(path.join(plugin, '.claude-plugin'), { recursive: true });
  fs.cpSync(path.join(__dirname, '..', 'scripts'), path.join(plugin, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'demo', userConfig: { write: { default: false }, caps: { default: '' }, url: {} }, ...manifest }));
  fs.writeFileSync(path.join(plugin, 'server.js'), 'console.log(JSON.stringify([process.env.WRITE, process.env.CAPS, process.argv[2], process.cwd()]))');
  fs.writeFileSync(path.join(plugin, '.mcp.json'), JSON.stringify({ mcpServers: { demo: {
    command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server.js', '--url=${user_config.url}'], env: { WRITE: '${user_config.write}', CAPS: '${user_config.caps}' },
  } } }));
  return { root, plugin };
}

const start = env => spawnSync('node', ['scripts/codex-mcp.js', 'demo'], { cwd: env.plugin, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: env.root } });

test('fills in the folder and the defaults, then the settings of the user', () => {
  const env = setup();
  const first = JSON.parse(start(env).stdout);
  assert.deepStrictEqual(first.slice(0, 3), ['false', '', '--url=']);
  assert.ok(!first[3].startsWith(env.plugin), 'the server must not write into the plugin folder');
  fs.mkdirSync(path.join(env.root, '.config', 'malanka-marketplace'), { recursive: true });
  fs.writeFileSync(path.join(env.root, '.config', 'malanka-marketplace', 'demo.json'), '{"write": true, "url": "http://a"}');
  assert.deepStrictEqual(JSON.parse(start(env).stdout).slice(0, 3), ['true', '', '--url=http://a']);
});

test('says which setting is missing and where it goes', () => {
  const result = start(setup({ userConfig: { url: { required: true } } }));
  assert.strictEqual(result.status, 1);
  assert.match(result.stderr, /"url" is not set: add it to .*malanka-marketplace\/demo\.json/);
});
