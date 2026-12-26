'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT, error } = require('./report');
const { readJson, readFrontmatter } = require('./files');

const SKILLS_ONLY = dir => !fs.existsSync(path.join(dir, 'hooks')) && !fs.existsSync(path.join(dir, '.mcp.json'));

// .agents/plugins/marketplace.json is the catalogue Codex reads. It lists the
// plugins made of skills only: Codex has no plugin settings, and it does not fill
// in ${CLAUDE_PLUGIN_ROOT} in .mcp.json.
function checkCodex() {
  const claude = readJson(path.join(ROOT, '.claude-plugin', 'marketplace.json'));
  const file = path.join(ROOT, '.agents', 'plugins', 'marketplace.json');
  const codex = readJson(file);
  if (!claude || !codex) return;
  if (!Array.isArray(claude.plugins)) return;
  if (!Array.isArray(codex.plugins)) return error(file, '"plugins" must be an array');
  if (codex.name !== claude.name) error(file, `name "${codex.name}" differs from the Claude Code catalogue "${claude.name}"`);

  const local = new Map(claude.plugins.filter(p => p && typeof p.source === 'string').map(p => [p.name, p.source]));
  const listed = new Set();
  for (const entry of codex.plugins) {
    const name = entry && entry.name;
    if (listed.has(name)) error(file, `duplicate plugin name "${name}"`);
    listed.add(name);
    if (!local.has(name)) { error(file, `"${name}" is not a local plugin of the Claude Code catalogue`); continue; }
    if (!entry.source || entry.source.source !== 'local' || entry.source.path !== local.get(name)) {
      error(file, `"${name}" needs "source": { "source": "local", "path": "${local.get(name)}" }`);
    }
    checkCodexSkills(path.resolve(ROOT, local.get(name)));
  }
  for (const [name, source] of local) {
    if (!listed.has(name) && SKILLS_ONLY(path.resolve(ROOT, source))) error(file, `"${name}" has skills only: add it`);
  }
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

module.exports = checkCodex;
