'use strict';

// Skills written by this plugin: ordinary Claude Code skills, so Claude Code
// itself lists them and loads the full text when a task fits.
//
//   <project>/.claude/skills/<name>/   a skill of one project
//   ~/.claude/skills/<name>/           a skill that was needed in 2 projects,
//                                      or is about a tool every project uses
//
// Each of our folders holds a ".learned" file next to SKILL.md. It is the
// mark "written by self-learn" and keeps the dates and the projects, the one
// line that says what proved the skill works ("verified"), the checks after
// its uses, and the sessions that broke one of its steps. A skill
// folder without it belongs to the user and is never changed, moved or
// archived. Delete the file to take a skill over.

const fs = require('fs');
const path = require('path');
const { globalSkillsDir, git, readJson } = require('./places');
const store = require('./store');
const { oneLine } = require('./transcript');

const NOT_VERIFIED = 'not verified';

const MARK = '.learned';
const MAX_DESCRIPTION = 250;
const DAY_MS = 24 * 60 * 60 * 1000;

function cleanName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
}

// Cut at a word, not in the middle of one.
function cleanDescription(text) {
  const flat = oneLine(text, 2000);
  if (flat.length <= MAX_DESCRIPTION) return flat;
  return `${flat.slice(0, MAX_DESCRIPTION).replace(/\s+\S*$/, '')}…`;
}

function render(name, description, body) {
  // A description in double quotes is valid YAML whatever it contains.
  return `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${body.trim()}\n`;
}

// -> { dir, name, description, body, meta, global } or null when the folder
// is not one of ours.
function read(dir) {
  const meta = readJson(path.join(dir, MARK));
  if (!meta || typeof meta !== 'object') return null;
  let text;
  try {
    text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
  } catch (_) {
    return null;
  }
  const front = text.match(/^---\n([\s\S]*?)\n---\n?/);
  let description = '';
  if (front) {
    const line = front[1].split('\n').find(l => l.startsWith('description:'));
    const raw = line ? line.slice('description:'.length).trim() : '';
    try {
      description = raw.startsWith('"') ? JSON.parse(raw) : raw;
    } catch (_) {
      description = raw;
    }
  }
  return {
    dir,
    name: path.basename(dir),
    description,
    body: front ? text.slice(front[0].length).trim() : text.trim(),
    meta: { projects: [], ...meta },
    global: path.dirname(dir) === globalSkillsDir(),
  };
}

function listIn(skillsDir) {
  let names;
  try {
    names = fs.readdirSync(skillsDir);
  } catch (_) {
    return [];
  }
  return names.map(name => read(path.join(skillsDir, name))).filter(Boolean);
}

// Every skill of ours: the global ones and those of each project where one
// was ever written.
function listAll() {
  const roots = store.read('roots.json', {});
  const dirs = new Set([globalSkillsDir(), ...Object.values(roots).map(root => root.skillsDir)]);
  return [...dirs].flatMap(listIn);
}

// The skills a session in this project can see.
function visibleIn(proj) {
  return [...listIn(proj.skillsDir), ...listIn(globalSkillsDir())];
}

function rememberRoot(proj) {
  store.update('roots.json', {}, roots => {
    roots[proj.key] = { name: proj.name, skillsDir: proj.skillsDir };
  });
}

// A name that is free both in the project and globally. A global skill wins
// over a project skill of the same name, so a clash would hide one of them.
function freeName(wanted, dirs) {
  const base = cleanName(wanted) || 'skill';
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    if (!dirs.some(dir => fs.existsSync(path.join(dir, name)))) return name;
  }
}

function writeSkill(dir, description, body, meta) {
  fs.mkdirSync(dir, { recursive: true });
  store.writeText(path.join(dir, 'SKILL.md'), render(path.basename(dir), cleanDescription(description), body));
  store.writeJson(path.join(dir, MARK), meta);
}

// Keep the skill out of the project's git history: it is the user's own
// knowledge, written without being asked, and must not land in a commit by
// accident. The list used is local to this copy of the project.
function hideFromGit(proj, name) {
  const exclude = git(proj.top, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude']);
  if (!exclude) return;
  const line = `/.claude/skills/${name}/`;
  try {
    const text = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
    if (text.split('\n').includes(line)) return;
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    fs.appendFileSync(exclude, `${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`);
  } catch (_) {
    // not worth failing for
  }
}

function moveDir(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (_) {
    // another disk: copy, then delete
    fs.cpSync(from, to, { recursive: true });
    fs.rmSync(from, { recursive: true, force: true });
  }
}

// Write a new skill: into the project, or into the global folder when it is
// about a tool that is the same everywhere. Returns its folder.
function create(proj, wantedName, description, body, now, everywhere = false, verified = '') {
  const name = freeName(wantedName, [proj.skillsDir, globalSkillsDir()]);
  const dir = path.join(everywhere ? globalSkillsDir() : proj.skillsDir, name);
  writeSkill(dir, description, body, {
    plugin: 'self-learn', created: now, updated: now, lastUsed: 0, uses: 0, projects: [proj.key], verified: verified || NOT_VERIFIED,
  });
  if (!everywhere) {
    rememberRoot(proj);
    hideFromGit(proj, name);
  }
  return dir;
}

// Rewrite an existing skill of ours. It moves to the global folder when the
// session was in a second project, so both projects see it, or when the
// rewrite showed it to be about a tool that is the same everywhere. It gets
// a new name when the rewrite made it cover more than the old name says.
// Returns the folder it is in afterwards.
function update(skill, proj, description, body, now, change = {}) {
  const projects = [...new Set([...skill.meta.projects, proj.key])];
  // A rewrite that names no proof keeps the proof the skill had.
  const verified = change.verified && change.verified !== NOT_VERIFIED ? change.verified : skill.meta.verified || NOT_VERIFIED;
  writeSkill(skill.dir, description, body, { ...skill.meta, updated: now, projects, verified });
  let current = read(skill.dir);
  if (change.name) current = rename(current, change.name, proj);
  if (current.global || (projects.length < 2 && !change.everywhere)) return current.dir;
  return makeGlobal(current);
}

// Give the skill another name, in the folder it is in. Nothing happens when
// the name is taken: a second skill must not be hidden behind the first.
function rename(skill, wanted, proj) {
  const name = cleanName(wanted);
  const home = path.dirname(skill.dir);
  if (!name || name === skill.name) return skill;
  if (freeName(name, [home, globalSkillsDir()]) !== name) return skill;
  const target = path.join(home, name);
  moveDir(skill.dir, target);
  // The name in the file must match the folder.
  writeSkill(target, skill.description, skill.body, { ...skill.meta, formerNames: [...(skill.meta.formerNames || []), skill.name] });
  if (home === proj.skillsDir) hideFromGit(proj, name);
  return read(target);
}

function makeGlobal(skill) {
  if (skill.global) return skill.dir;
  const name = freeName(skill.name, [globalSkillsDir()]);
  const target = path.join(globalSkillsDir(), name);
  moveDir(skill.dir, target);
  // The name in the file must match the folder.
  writeSkill(target, skill.description, skill.body, skill.meta);
  return target;
}

// Save a skill the user asked for in a session, written by Claude there.
// The same rules as for a skill of the background review: an existing skill
// of ours with this name is rewritten, a new one is created. "savedIn" notes
// the session, so that session's own review leaves the skill alone: it would
// rewrite it from a cut copy of the conversation Claude saw whole.
// Returns the folder, or '' when the name belongs to a skill of the user.
function saveByHand(proj, wantedName, description, body, now, session, everywhere = false, verified = '') {
  const name = cleanName(wantedName);
  if (!name) return '';
  const existing = visibleIn(proj).find(skill => skill.name === name);
  const taken = [proj.skillsDir, globalSkillsDir()].some(dir => fs.existsSync(path.join(dir, name)));
  if (!existing && taken) return '';
  const dir = existing
    ? update(existing, proj, description, body, now, { everywhere, verified })
    : create(proj, name, description, body, now, everywhere, verified);
  const saved = read(dir);
  store.writeJson(path.join(dir, MARK), { ...saved.meta, savedIn: session, byHand: true });
  return dir;
}

// Keep the outcome of one check of the skill in its mark, so the next check
// sees what happened before. The newest ones are kept.
const CHECKS_KEPT = 10;
function addCheck(skill, check) {
  const checks = [...(skill.meta.checks || []), check].slice(-CHECKS_KEPT);
  store.writeJson(path.join(skill.dir, MARK), { ...skill.meta, checks });
  return read(skill.dir);
}

// Note that a session broke a step of the skill. Counted once per session.
// Returns the skill as it is afterwards.
const VIOLATIONS_KEPT = 10;
function addViolation(skill, violation) {
  const earlier = skill.meta.violations || [];
  if (earlier.some(item => item.session === violation.session)) return skill;
  const violations = [...earlier, violation].slice(-VIOLATIONS_KEPT);
  store.writeJson(path.join(skill.dir, MARK), { ...skill.meta, violations });
  return read(skill.dir);
}

// Mark the skill as one whose automatic check was already offered, so the
// user is asked once, not after every further break.
function markEnforceAsked(skill, now) {
  store.writeJson(path.join(skill.dir, MARK), { ...skill.meta, enforceAsked: now });
}

// Take the skill out of Claude's sight but keep the files.
function archive(skill, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const target = path.join(store.file('archive'), `${skill.name}-${day}-${String(now).slice(-5)}`);
  moveDir(skill.dir, target);
  return target;
}

// Archive every skill of ours that nobody used for the given number of days.
function archiveUnused(days, now) {
  const moved = [];
  for (const skill of listAll()) {
    const last = Math.max(skill.meta.lastUsed || 0, skill.meta.updated || 0, skill.meta.created || 0);
    if (now - last < days * DAY_MS) continue;
    try {
      archive(skill, now);
      moved.push(skill.name);
    } catch (_) {
      // try again at the next start
    }
  }
  return moved;
}

// Note that a skill was used. names: skill names as Claude or the user gave
// them. Only our own skills that this project can see are touched.
function markUsed(proj, names, now) {
  const wanted = new Set(names.map(name => String(name).replace(/^\//, '')));
  for (const skill of visibleIn(proj)) {
    if (!wanted.has(skill.name)) continue;
    store.writeJson(path.join(skill.dir, MARK), { ...skill.meta, lastUsed: now, uses: (skill.meta.uses || 0) + 1 });
  }
}

module.exports = {
  cleanName, cleanDescription, read, listAll, visibleIn, create, update, saveByHand, makeGlobal, archive, archiveUnused, markUsed, addCheck, addViolation, markEnforceAsked, MARK, NOT_VERIFIED,
};
