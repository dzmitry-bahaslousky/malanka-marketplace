'use strict';

// Makes the user's skills visible in both tools. Claude Code reads skills from
// .claude/skills, Codex from .agents/skills. A skill folder is the same for both,
// so each skill stays where it is and the other tool gets a link to it:
//
//   ~/.claude/skills/<name>          <->  ~/.agents/skills/<name>
//   <project>/.claude/skills/<name>  <->  <project>/.agents/skills/<name>
//   ~/.codex/skills/<name>            ->  ~/.claude/skills/<name>
//
// Rules: a name that exists on both sides is left alone; only links are ever
// created or removed, never a skill; nothing happens unless both tools are used
// on this machine.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { configDir, globalSkillsDir, git } = require('./places');
const { codexHome } = require('./codex-settings');

function real(target) {
  try {
    return fs.realpathSync(target);
  } catch (_) {
    return '';
  }
}

const inside = (file, dir) => Boolean(file && dir) && file.startsWith(dir + path.sep);

function names(dir) {
  try {
    return fs.readdirSync(dir).filter(name => !name.startsWith('.'));
  } catch (_) {
    return [];
  }
}

function isLink(file) {
  try {
    return fs.lstatSync(file).isSymbolicLink();
  } catch (_) {
    return false;
  }
}

function exists(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch (_) {
    return false;
  }
}

// Links in "to" that pointed at a skill in "from" that is gone: archived,
// renamed or deleted.
function removeDead(from, to) {
  const removed = [];
  for (const name of names(to)) {
    const link = path.join(to, name);
    if (!isLink(link) || real(link)) continue;
    if (!inside(path.resolve(real(to), fs.readlinkSync(link)), real(from) || path.resolve(from))) continue;
    fs.unlinkSync(link);
    removed.push(link);
  }
  return removed;
}

// A link in "to" for every skill of "from" whose name is free there. except: a
// folder whose skills "to" does not need.
function addMissing(from, to, except = '') {
  const added = [];
  for (const name of names(from)) {
    const skill = path.join(from, name);
    const link = path.join(to, name);
    if (!fs.existsSync(path.join(skill, 'SKILL.md')) || exists(link)) continue;
    if (inside(real(skill), real(to))) continue; // itself a link to the other side
    if (except && inside(real(skill), real(except))) continue;
    fs.mkdirSync(to, { recursive: true });
    // Relative, so that a project can be moved. Windows needs a full path.
    const target = process.platform === 'win32' ? real(skill) : path.relative(real(to), path.join(real(from), name));
    fs.symlinkSync(target, link, 'junction');
    added.push(link);
  }
  return added;
}

// A link in a project is this machine's own business: keep it out of commits.
function hideLinks(top, links) {
  const exclude = links.length ? git(top, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude']) : '';
  if (!exclude) return;
  const base = real(top);
  const text = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
  const known = new Set(text.split('\n'));
  const lines = links
    .map(link => `/${path.relative(base, path.join(real(path.dirname(link)), path.basename(link))).split(path.sep).join('/')}`)
    .filter(line => !known.has(line));
  if (!lines.length) return;
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.appendFileSync(exclude, `${text && !text.endsWith('\n') ? '\n' : ''}${lines.join('\n')}\n`);
}

// proj: the project of the session, or null. -> { added, removed }: links.
function share(proj) {
  const result = { added: [], removed: [] };
  if (!fs.existsSync(configDir()) || !fs.existsSync(codexHome(process.env))) return result;

  const agents = path.join(os.homedir(), '.agents', 'skills');
  const own = path.join(codexHome(process.env), 'skills'); // Codex reads these too
  const attempt = fn => {
    try {
      return fn();
    } catch (_) {
      return []; // a folder we may not write to, for example in a sandbox
    }
  };
  const both = (one, other) => {
    if (real(one) && real(one) === real(other)) return []; // the user linked the whole folder
    const removed = [...attempt(() => removeDead(one, other)), ...attempt(() => removeDead(other, one))];
    const added = [...attempt(() => addMissing(one, other, own)), ...attempt(() => addMissing(other, one))];
    result.removed.push(...removed);
    result.added.push(...added);
    return added;
  };

  both(globalSkillsDir(), agents);
  if (real(own) !== real(globalSkillsDir())) {
    result.removed.push(...attempt(() => removeDead(own, globalSkillsDir())));
    result.added.push(...attempt(() => addMissing(own, globalSkillsDir())));
  }

  if (proj && real(proj.top) !== real(os.homedir())) {
    const added = both(proj.skillsDir, path.join(proj.top, '.agents', 'skills'));
    attempt(() => hideLinks(proj.top, added) || []);
  }
  return result;
}

module.exports = { share };
