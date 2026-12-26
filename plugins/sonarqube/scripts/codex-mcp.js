#!/usr/bin/env node
'use strict';

// Starts an MCP server of this plugin in OpenAI Codex. Usage: node codex-mcp.js <server>
//
// Codex does not fill in ${CLAUDE_PLUGIN_ROOT} and ${user_config.<key>} in .mcp.json.
// This program does: it takes the server's entry from .mcp.json, puts the plugin's
// folder and the user's settings into it, and runs the command. The settings come
// from ~/.config/malanka-marketplace/<plugin>.json (see lib/codex-settings.js), then
// from the defaults in the plugin's manifest. codex.mcp.json starts it.
//
// The copies of this file in the plugins are identical; the repository's validator
// checks it.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { prepare, readJson, settingsFile, PLUGIN_DIR } = require('./lib/codex-settings');

function fill(text, manifest, env) {
  return String(text)
    .replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, PLUGIN_DIR)
    .replace(/\$\{user_config\.(\w+)\}/g, (_, key) => {
      const set = env[`CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`];
      if (set !== undefined) return set;
      const option = (manifest.userConfig || {})[key] || {};
      return option.default === undefined ? '' : String(option.default);
    });
}

function main() {
  const name = process.argv[2];
  const manifest = readJson(path.join(PLUGIN_DIR, '.claude-plugin', 'plugin.json'));
  const server = (readJson(path.join(PLUGIN_DIR, '.mcp.json')).mcpServers || {})[name];
  if (!server) throw new Error(`no MCP server "${name}" in .mcp.json`);

  const env = { ...process.env };
  prepare({ env });
  for (const [key, option] of Object.entries(manifest.userConfig || {})) {
    if (option.required && !env[`CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`]) {
      throw new Error(`"${key}" is not set: add it to ${settingsFile(manifest.name, env)}`);
    }
  }
  const serverEnv = {};
  for (const [key, value] of Object.entries(server.env || {})) serverEnv[key] = fill(value, manifest, env);

  // Codex starts the server in the plugin's own folder. Files the server writes
  // do not belong there.
  const cwd = path.join(os.tmpdir(), `${manifest.name}-${process.getuid ? process.getuid() : 'mcp'}`);
  fs.mkdirSync(cwd, { recursive: true, mode: 0o700 });

  const child = spawn(server.command, (server.args || []).map(arg => fill(arg, manifest, env)), { cwd, env: { ...process.env, ...serverEnv }, stdio: 'inherit' });
  child.on('error', error => fail(error));
  child.on('exit', (code, signal) => process.exit(signal ? 1 : code));
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
}

function fail(error) {
  process.stderr.write(`codex-mcp: ${error && error.message}\n`);
  process.exit(1);
}

try {
  main();
} catch (error) {
  fail(error);
}
