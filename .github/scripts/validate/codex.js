'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT, error } = require('./report');
const { readJson, readFrontmatter } = require('./files');

// Files several plugins need for Codex. A plugin may only use files of its own
// folder, so each has a copy, and the copies must not drift apart.
const SHARED = ['scripts/lib/codex-settings.js', 'scripts/lib/codex-session.js', 'scripts/lib/codex-ask.js', 'scripts/codex-mcp.js'];

// .agents/plugins/marketplace.json is the catalogue Codex reads. It lists every
// plugin of the Claude Code catalogue, from the same files.
function checkCodex() {
  const claude = readJson(path.join(ROOT, '.claude-plugin', 'marketplace.json'));
  const file = path.join(ROOT, '.agents', 'plugins', 'marketplace.json');
  const codex = readJson(file);
  if (!claude || !codex) return;
  if (!Array.isArray(claude.plugins)) return;
  if (!Array.isArray(codex.plugins)) return error(file, '"plugins" must be an array');
  if (codex.name !== claude.name) error(file, `name "${codex.name}" differs from the Claude Code catalogue "${claude.name}"`);

  const known = new Map(claude.plugins.filter(p => p && p.source).map(p => [p.name, p.source]));
  const listed = new Set();
  const dirs = [];
  for (const entry of codex.plugins) {
    const name = entry && entry.name;
    if (listed.has(name)) error(file, `duplicate plugin name "${name}"`);
    listed.add(name);
    if (!known.has(name)) { error(file, `"${name}" is not in the Claude Code catalogue`); continue; }
    const source = known.get(name);
    const wanted = typeof source === 'string' ? { source: 'local', path: source } : source;
    if (!same(entry.source, wanted)) error(file, `"${name}" needs "source": ${JSON.stringify(wanted)}`);
    if (typeof source !== 'string') continue;
    const dir = path.resolve(ROOT, source);
    dirs.push(dir);
    checkCodexSkills(dir);
    checkCodexMcp(dir);
    checkCodexHooks(dir);
  }
  for (const name of known.keys()) if (!listed.has(name)) error(file, `"${name}" is missing: add it`);
  checkCopies(dirs);
}

function same(one, other) {
  const plain = value => JSON.stringify(Object.entries(value || {}).sort());
  return plain(one) === plain(other);
}

// What Claude Code does by itself and Codex does not.
function checkCodexSkills(pluginDir) {
  const skillsDir = path.join(pluginDir, 'skills');
  if (!fs.existsSync(skillsDir)) return;
  for (const name of fs.readdirSync(skillsDir)) {
    const file = path.join(skillsDir, name, 'SKILL.md');
    if (!fs.existsSync(file)) continue;
    const fields = readFrontmatter(file) || {};
    const settings = path.join(skillsDir, name, 'agents', 'openai.yaml');
    const commandOnly = fields['disable-model-invocation'] && fields['disable-model-invocation'].value === 'true';
    if (commandOnly && !(fs.existsSync(settings) && /^\s+allow_implicit_invocation:\s*false\s*$/m.test(fs.readFileSync(settings, 'utf8')))) {
      error(file, 'runs only on command: add agents/openai.yaml with "policy: allow_implicit_invocation: false" for Codex');
    }
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('${CLAUDE_PLUGIN_ROOT}') && !text.includes('Outside Claude Code')) {
      error(file, 'uses ${CLAUDE_PLUGIN_ROOT}: say which folder to use outside Claude Code');
    }
  }
}

// Codex does not fill in ${...} in .mcp.json. A plugin that uses it there brings
// .codex-plugin/plugin.json, which points at codex.mcp.json, which starts each
// server through scripts/codex-mcp.js.
function checkCodexMcp(pluginDir) {
  const mcp = path.join(pluginDir, '.mcp.json');
  if (!fs.existsSync(mcp) || !fs.readFileSync(mcp, 'utf8').includes('${')) return;
  const manifestFile = path.join(pluginDir, '.codex-plugin', 'plugin.json');
  if (!fs.existsSync(manifestFile)) return error(mcp, 'uses ${...}: add .codex-plugin/plugin.json and codex.mcp.json for Codex');
  const manifest = readJson(manifestFile);
  const claude = readJson(path.join(pluginDir, '.claude-plugin', 'plugin.json'));
  if (!manifest || !claude) return;
  for (const key of ['name', 'version', 'description']) {
    if (manifest[key] !== claude[key]) error(manifestFile, `"${key}" differs from .claude-plugin/plugin.json`);
  }
  if (manifest.mcpServers !== './codex.mcp.json') error(manifestFile, '"mcpServers" must be "./codex.mcp.json"');
  const codexFile = path.join(pluginDir, 'codex.mcp.json');
  const servers = Object.keys((readJson(mcp) || {}).mcpServers || {});
  const started = fs.existsSync(codexFile) ? (readJson(codexFile) || {}).mcpServers || {} : {};
  for (const name of servers) {
    const entry = started[name];
    if (!entry || JSON.stringify([entry.command, entry.args, entry.cwd]) !== JSON.stringify(['node', ['scripts/codex-mcp.js', name], '.'])) {
      error(codexFile, `"${name}" needs "command": "node", "args": ["scripts/codex-mcp.js", "${name}"], "cwd": "."`);
    }
  }
}

// A hook script that reads settings or the data folder gets neither from Codex.
function checkCodexHooks(pluginDir) {
  const hooks = path.join(pluginDir, 'hooks', 'hooks.json');
  const scripts = path.join(pluginDir, 'scripts');
  if (!fs.existsSync(hooks) || !fs.existsSync(scripts)) return;
  const texts = scriptFiles(scripts).filter(file => !path.basename(file).startsWith('codex-')).map(file => fs.readFileSync(file, 'utf8'));
  if (texts.some(text => /CLAUDE_PLUGIN_(OPTION|DATA)/.test(text)) && !texts.some(text => text.includes('codex-settings'))) {
    error(hooks, 'its scripts read plugin settings or the data folder: call prepare() of scripts/lib/codex-settings.js first, for Codex');
  }
}

function scriptFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => {
    const file = path.join(dir, item.name);
    return item.isDirectory() ? scriptFiles(file) : /\.(js|mjs|cjs)$/.test(item.name) ? [file] : [];
  });
}

function checkCopies(dirs) {
  for (const name of SHARED) {
    const copies = dirs.map(dir => path.join(dir, name)).filter(file => fs.existsSync(file));
    for (const file of copies.slice(1)) {
      if (fs.readFileSync(file, 'utf8') !== fs.readFileSync(copies[0], 'utf8')) {
        error(file, `differs from ${path.relative(ROOT, copies[0])}: these copies must be identical`);
      }
    }
  }
}

module.exports = checkCodex;
