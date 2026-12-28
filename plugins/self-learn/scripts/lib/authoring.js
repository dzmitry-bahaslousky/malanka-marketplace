'use strict';

// What self-learn takes from the skill-authoring plugin, which it depends on:
//
//   rules     its rules for the text of a skill (references/writing.md). The
//             model that writes a skill in the background has no tools and cannot
//             load a skill, so it gets them with its instructions.
//   problems  its script that checks a skill's files (check-skill.js).
//
// Claude Code installs skill-authoring together with self-learn. Codex does not
// know dependencies, and an old copy may lack a file: then the result is empty and
// self-learn works by its own rules alone.

const fs = require('fs');
const os = require('os');
const path = require('path');
const reach = require('./reach');
const skills = require('./skills');
const { inCodex } = require('./codex-settings');

const NAME = 'skill-authoring';
const KEY = `${NAME}@malanka-marketplace`;
const ROOT = path.resolve(__dirname, '..', '..');

const byVersion = (a, b) => a.localeCompare(b, 'en', { numeric: true });

// Installed plugins lie in <cache>/<marketplace>/<plugin>/<version>.
function besideInCache() {
  const home = path.resolve(ROOT, '..', '..', NAME);
  try {
    const newest = fs.readdirSync(home).filter(name => /^\d+\.\d+\.\d+/.test(name)).sort(byVersion).pop();
    return newest ? path.join(home, newest) : '';
  } catch (_) {
    return '';
  }
}

// The folder of the plugin's "create" skill, or ''.
function find(proj) {
  // Claude Code's own list says which copy is in use and whether it is turned on.
  const installed = inCodex() ? besideInCache() : (reach.plugins(proj).find(plugin => plugin.key === KEY) || {}).dir;
  // In a checkout of the marketplace the two folders lie side by side.
  const places = [installed, path.resolve(ROOT, '..', NAME)].filter(Boolean);
  return places.map(dir => path.join(dir, 'skills', 'create')).find(dir => fs.existsSync(path.join(dir, 'SKILL.md'))) || '';
}

function rules(dir) {
  try {
    return dir ? fs.readFileSync(path.join(dir, 'references', 'writing.md'), 'utf8').trim() : '';
  } catch (_) {
    return '';
  }
}

// -> { errors, warnings } for a skill folder, or null when it was not checked.
// Findings about the name are left out: self-learn has rules of its own for names,
// and "claude-code-plugins" is a good name for a skill about that tool.
function check(dir, skillDir) {
  if (!dir) return null;
  try {
    const { errors, warnings } = require(path.join(dir, 'scripts', 'check-skill.js')).checkSkill(skillDir);
    const other = line => !/^name\b/.test(line);
    return { errors: errors.filter(other), warnings: warnings.filter(other) };
  } catch (_) {
    return null;
  }
}

// What is wrong with a skill that is not saved yet, as lines of text.
// existing: the skill it replaces; its reference files stay unless rewritten.
function problems(dir, name, written, existing = null) {
  if (!dir) return [];
  let temp = '';
  try {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'self-learn-check-'));
    const draft = path.join(temp, name);
    skills.writeFiles(draft, written.description, written.body, skills.overlay(existing ? existing.files : [], written.files));
    const found = check(dir, draft);
    return found ? found.errors : [];
  } catch (_) {
    return [];
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
}

module.exports = { find, rules, check, problems };
