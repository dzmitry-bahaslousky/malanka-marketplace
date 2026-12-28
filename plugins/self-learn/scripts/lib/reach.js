'use strict';

// Every skill a session can load, ours or not. The review is shown all of
// them, so it never writes a twin of a skill the user wrote by hand or that a
// plugin brings: it may only update a skill of ours, and for any other skill
// it proposes a change instead (see review.js).
//
// Where Claude Code loads skills from (code.claude.com/docs/en/skills):
//   managed    <managed settings folder>/.claude/skills/<name>/SKILL.md
//   user       ~/.claude/skills/<name>/SKILL.md (claude.ai skills in synced/)
//   project    .claude/skills/<name>/SKILL.md in the folder the session runs
//              in and every folder above it up to the repository root
//   plugin     <plugin>/skills/<name>/SKILL.md, plus the folders its manifest
//              names under "skills", and a single SKILL.md at its root;
//              called <plugin>:<name>
//
// A folder with a ".learned" file was written by self-learn: "ours".

const fs = require('fs');
const path = require('path');
const { configDir, globalSkillsDir, readJson } = require('./places');

const MARK = '.learned';
const DESCRIPTION_SHOWN = 300;

// The front matter of a SKILL.md: name and description. Handles a quoted
// value, a plain one, and a block (">" or "|") on the lines below.
function frontMatter(text) {
  const front = String(text).match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!front) return { name: '', description: '' };
  const lines = front[1].split(/\r?\n/);
  const value = key => {
    const at = lines.findIndex(line => line.startsWith(`${key}:`));
    if (at === -1) return '';
    const raw = lines[at].slice(key.length + 1).trim();
    if (/^[>|][-+]?$/.test(raw)) {
      const block = [];
      for (const line of lines.slice(at + 1)) {
        if (line.trim() && !/^\s/.test(line)) break;
        block.push(line.trim());
      }
      return block.join(' ').trim();
    }
    if (raw.startsWith('"')) {
      try { return JSON.parse(raw); } catch (_) { return raw.slice(1, -1); }
    }
    if (raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1).replace(/''/g, "'");
    return raw;
  };
  return { name: value('name'), description: value('description') };
}

function readSkillFile(dir) {
  try {
    return fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
  } catch (_) {
    return null;
  }
}

// One skill folder -> { name, description, dir, ours, where } or null.
function entry(dir, where, prefix = '') {
  const text = readSkillFile(dir);
  if (text === null) return null;
  const front = frontMatter(text);
  const bare = front.name || path.basename(dir);
  return {
    name: prefix ? `${prefix}:${bare}` : bare,
    description: front.description.replace(/\s+/g, ' ').slice(0, DESCRIPTION_SHOWN),
    dir,
    ours: fs.existsSync(path.join(dir, MARK)),
    where,
  };
}

function realPath(dir) {
  try {
    return fs.realpathSync(dir);
  } catch (_) {
    return path.resolve(dir);
  }
}

function subfolders(dir) {
  try {
    // A link counts too: a skill of Codex is a link here (see share.js).
    return fs.readdirSync(dir, { withFileTypes: true }).filter(item => item.isDirectory() || item.isSymbolicLink()).map(item => path.join(dir, item.name));
  } catch (_) {
    return [];
  }
}

function skillsIn(dir, where, prefix = '') {
  return subfolders(dir).map(sub => entry(sub, where, prefix)).filter(Boolean);
}

function managedDir() {
  if (process.env.SELF_LEARN_MANAGED_DIR !== undefined) return process.env.SELF_LEARN_MANAGED_DIR;
  if (process.platform === 'darwin') return '/Library/Application Support/ClaudeCode';
  if (process.platform === 'win32') return 'C:\\Program Files\\ClaudeCode';
  return '/etc/claude-code';
}

// The folders from the session's folder up to the project's top, each with
// its own .claude/skills.
function projectFolders(proj, folder) {
  const found = [];
  let dir = path.resolve(folder || proj.top);
  const top = path.resolve(proj.top);
  if (dir !== top && !dir.startsWith(top + path.sep)) dir = top;
  for (;;) {
    found.push(path.join(dir, '.claude', 'skills'));
    if (dir === top) break;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return found;
}

// Plugins Claude Code installed, as { key, name, dir }; key is "<name>@<marketplace>". A plugin that is turned
// off in the user's or the project's settings is left out, and so is one
// installed for another project only.
function plugins(proj) {
  const registry = readJson(path.join(configDir(), 'plugins', 'installed_plugins.json'));
  const all = registry && typeof registry.plugins === 'object' ? registry.plugins : {};
  const enabled = {};
  const settings = [path.join(configDir(), 'settings.json')];
  if (proj) settings.push(path.join(proj.top, '.claude', 'settings.json'), path.join(proj.top, '.claude', 'settings.local.json'));
  for (const file of settings) {
    const value = readJson(file);
    if (value && value.enabledPlugins && typeof value.enabledPlugins === 'object') Object.assign(enabled, value.enabledPlugins);
  }
  const found = [];
  for (const [key, installs] of Object.entries(all)) {
    if (enabled[key] === false || !Array.isArray(installs)) continue;
    const here = installs.filter(item => item && item.installPath
      && (!item.projectPath || (proj && [proj.top, proj.root].includes(item.projectPath))));
    if (!here.length) continue;
    found.push({ key, name: key.split('@')[0], dir: here[here.length - 1].installPath });
  }
  return found;
}

function pluginSkills(plugin) {
  const manifest = readJson(path.join(plugin.dir, '.claude-plugin', 'plugin.json')) || {};
  const extra = [].concat(manifest.skills || []).filter(item => typeof item === 'string');
  const found = skillsIn(path.join(plugin.dir, 'skills'), `plugin ${plugin.name}`, plugin.name);
  for (const rel of extra) {
    const dir = path.resolve(plugin.dir, rel);
    // A listed folder is either one skill or a folder of skills.
    const one = entry(dir, `plugin ${plugin.name}`, plugin.name);
    found.push(...(one ? [one] : skillsIn(dir, `plugin ${plugin.name}`, plugin.name)));
  }
  if (!found.length) {
    const root = entry(plugin.dir, `plugin ${plugin.name}`, plugin.name);
    if (root) found.push(root);
  }
  return found;
}

// Every skill a session in this project (started in `folder`) can load.
// Extra project skill folders (other projects of ours) can be added: the
// tidy-up looks at all of them.
function inReach(proj, folder, extraProjectDirs = []) {
  const user = globalSkillsDir();
  const lists = [
    skillsIn(path.join(managedDir(), '.claude', 'skills'), 'managed'),
    skillsIn(user, 'user'),
    skillsIn(path.join(user, 'synced'), 'user'),
  ];
  const projectDirs = proj ? projectFolders(proj, folder) : [];
  for (const dir of [...projectDirs, ...extraProjectDirs]) lists.push(skillsIn(dir, `project ${projectName(dir)}`));
  for (const plugin of plugins(proj)) lists.push(pluginSkills(plugin));
  const seen = new Set();
  return lists.flat().filter(item => {
    const key = realPath(item.dir);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// <top>/.claude/skills -> the name of <top>.
function projectName(skillsDir) {
  return path.basename(path.dirname(path.dirname(skillsDir))) || skillsDir;
}

// The plain name of a skill without its plugin prefix: "mermaid:render" -> "render".
const bareName = name => String(name).split(':').pop();

module.exports = { inReach, frontMatter, bareName, plugins, managedDir };
