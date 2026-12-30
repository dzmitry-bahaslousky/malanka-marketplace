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
// What only some uses need is in references/*.md next to SKILL.md, which
// Claude reads only when the case comes up. A skill
// folder without the mark belongs to the user and is never changed, moved or
// archived. Delete the file to take a skill over.

const fs = require('fs');
const path = require('path');
const { globalSkillsDir, git, readJson } = require('./places');
const store = require('./store');
const reach = require('./reach');
const { oneLine } = require('./transcript');

const NOT_VERIFIED = 'not verified';

const MARK = '.learned';
// Room for the tool's name, the error messages the skill covers and, after
// a merge, the names the skill had before, so old triggers still match.
const MAX_DESCRIPTION = 500;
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

// The reference files of a skill: [{ name, text }], sorted by name.
const REFERENCES = 'references';
function readFiles(dir) {
  let names;
  try {
    names = fs.readdirSync(path.join(dir, REFERENCES));
  } catch (_) {
    return [];
  }
  return names.filter(name => /^[a-z0-9][a-z0-9-]*\.md$/.test(name)).sort().flatMap(name => {
    try {
      return [{ name, text: fs.readFileSync(path.join(dir, REFERENCES, name), 'utf8').trim() }];
    } catch (_) {
      return [];
    }
  });
}

// The files a skill has after a change: the new ones replace those of the
// same name, the others stay.
function overlay(old, changed = []) {
  const byName = new Map([...old, ...changed].map(file => [file.name, file]));
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

// Claude opens a reference file only when the body names it. A file the
// model forgot to name gets a line at the end, with its title.
function withLinks(body, files) {
  const missing = files.filter(file => !body.includes(`${REFERENCES}/${file.name}`));
  if (!missing.length) return body;
  const lines = missing.map(file => `- \`${REFERENCES}/${file.name}\`: ${oneLine(file.text.split('\n')[0].replace(/^#+\s*/, ''), 120)}`);
  return `${body.trim()}\n\n## Reference files\n${lines.join('\n')}`;
}

// -> { dir, name, description, body, files, meta, global } or null when the folder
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
  const { description } = reach.frontMatter(text);
  return {
    dir,
    name: path.basename(dir),
    description,
    body: front ? text.slice(front[0].length).trim() : text.trim(),
    files: readFiles(dir),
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

// What the review is shown as KNOWN SKILLS: every skill of ours (in any
// project, so a second project can update one) and every other skill the
// session can load, marked as not ours. -> [{ name, description, ours, where, dir }]
function known(proj, folder) {
  const ours = listAll().map(skill => ({
    name: skill.name, description: skill.description, ours: true, dir: skill.dir,
    where: skill.global ? 'user' : skill.dir.startsWith(proj.skillsDir + path.sep) ? 'this project' : 'another project',
  }));
  const dirs = new Set(ours.map(skill => path.resolve(skill.dir)));
  const others = reach.inReach(proj, folder).filter(item => !item.ours && !dirs.has(path.resolve(item.dir)));
  return [...ours, ...others];
}

function rememberRoot(proj) {
  store.update('roots.json', {}, roots => {
    roots[proj.key] = { name: proj.name, skillsDir: proj.skillsDir };
  });
}

// Claude Code resolves skills that share a name by level: enterprise
// (managed) over personal (~/.claude/skills), personal over project. A
// skill of ours with a name another skill already has would hide that skill,
// or be hidden by it. So a name we give must differ from every skill name
// visible at any level: managed, user, every project self-learn knows, and
// the bare names of plugin skills ("mermaid:render" counts as "render").
// exceptDirs: skills that are about to go away (merged or renamed ones).
function takenNames(proj, exceptDirs = []) {
  const roots = Object.values(store.read('roots.json', {})).map(root => root.skillsDir);
  const except = new Set(exceptDirs.map(dir => path.resolve(dir)));
  const names = new Set();
  for (const item of reach.inReach(proj || null, proj ? proj.top : undefined, roots)) {
    if (except.has(path.resolve(item.dir))) continue;
    names.add(cleanName(reach.bareName(item.name)));
    names.add(cleanName(path.basename(item.dir)));
  }
  return names;
}

// The name of the project whose skills folder this is, or '' for the
// global folder.
const projectOf = home => (path.resolve(home) === path.resolve(globalSkillsDir()) ? '' : path.basename(path.dirname(path.dirname(home))));

// A free name for a skill. The rule when the wanted name is taken:
//   a project skill gets the project's name in front: "clinic-gitlab-mr";
//   a global skill (or a project one whose prefixed name is taken too)
//   gets a number: "gitlab-mr-2".
// So when the global folder and a project both have a GitLab skill, the
// global one is "gitlab-mr" and the project one "clinic-gitlab-mr".
//   taken    names in use at any level (takenNames)
//   dirs     folders where an existing folder of that name also counts
//   project  the project's name for a project skill, '' for a global one
function freeName(wanted, { taken = new Set(), dirs = [], project = '' } = {}) {
  let base = cleanName(wanted) || 'skill';
  const free = name => !taken.has(name) && !dirs.some(dir => fs.existsSync(path.join(dir, name)));
  if (free(base)) return base;
  const prefix = cleanName(project);
  if (prefix && !base.startsWith(`${prefix}-`)) {
    base = cleanName(`${prefix}-${base}`);
    if (free(base)) return base;
  }
  for (let n = 2; ; n++) {
    const name = `${base}-${n}`;
    if (free(name)) return name;
  }
}

// files: the reference files to add or replace; the others stay.
function writeSkill(dir, description, text, meta, files = []) {
  writeFiles(dir, description, text, files);
  store.writeJson(path.join(dir, MARK), meta);
}

// The skill itself, without the mark.
function writeFiles(dir, description, text, files = []) {
  fs.mkdirSync(dir, { recursive: true });
  // First the files, then the body that points to them.
  for (const file of files) store.writeText(path.join(dir, REFERENCES, file.name), `${file.text.trim()}\n`);
  const body = withLinks(text, readFiles(dir));
  store.writeText(path.join(dir, 'SKILL.md'), render(path.basename(dir), cleanDescription(description), body));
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
function create(proj, wantedName, description, body, now, everywhere = false, verified = '', files = []) {
  const home = everywhere ? globalSkillsDir() : proj.skillsDir;
  const name = freeName(wantedName, { taken: takenNames(proj), dirs: [proj.skillsDir, globalSkillsDir()], project: projectOf(home) });
  const dir = path.join(home, name);
  writeSkill(dir, description, body, {
    plugin: 'self-learn', created: now, updated: now, lastUsed: 0, uses: 0, projects: [proj.key], verified: verified || NOT_VERIFIED,
  }, files);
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
  writeSkill(skill.dir, description, body, { ...skill.meta, updated: now, projects, verified }, change.files);
  let current = read(skill.dir);
  if (change.name) current = rename(current, change.name, proj);
  if (current.global || (projects.length < 2 && !change.everywhere)) return current.dir;
  return makeGlobal(current, proj);
}

// Give the skill another name, in the folder it is in. Nothing happens when
// another skill at any level has that name: a skill must not hide another
// one or be hidden by it.
function rename(skill, wanted, proj) {
  const name = cleanName(wanted);
  const home = path.dirname(skill.dir);
  if (!name || name === skill.name) return skill;
  if (freeName(name, { taken: takenNames(proj, [skill.dir]), dirs: [home, globalSkillsDir()] }) !== name) return skill;
  const target = path.join(home, name);
  moveDir(skill.dir, target);
  // The name in the file must match the folder.
  writeSkill(target, skill.description, skill.body, { ...skill.meta, formerNames: [...(skill.meta.formerNames || []), skill.name] });
  if (home === proj.skillsDir) hideFromGit(proj, name);
  return read(target);
}

// Move a project skill of ours to the global folder. Its name must be free
// at every level, or it gets a number (see freeName).
function makeGlobal(skill, proj = null) {
  if (skill.global) return skill.dir;
  const name = freeName(skill.name, { taken: takenNames(proj, [skill.dir]), dirs: [globalSkillsDir()] });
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
function saveByHand(proj, wantedName, description, body, now, session, everywhere = false, verified = '', files = []) {
  const name = cleanName(wantedName);
  if (!name) return '';
  const existing = visibleIn(proj).find(skill => skill.name === name);
  const taken = [proj.skillsDir, globalSkillsDir()].some(dir => fs.existsSync(path.join(dir, name)));
  if (!existing && taken) return '';
  const dir = existing
    ? update(existing, proj, description, body, now, { everywhere, verified, files })
    : create(proj, name, description, body, now, everywhere, verified, files);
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

// ---- the weekly tidy-up (see tidy.js) ----

const stamp = now => `${new Date(now).toISOString().slice(0, 10)}-${String(now).slice(-5)}`;
const unique = list => [...new Set(list.filter(Boolean))];

// Merge two or more skills of ours that live in one folder (one project's,
// or the global one) into one skill there. The old folders are moved
// together into one archive folder first, so the merge can be undone.
// written: { name, description, body, files, verified }. taken: the names in use
// at any level, from the tidy-up's plan; by default they are looked up here.
// Returns { dir, name, archive }.
function merge(members, written, now, taken = null) {
  const home = path.dirname(members[0] ? members[0].dir : '');
  const fresh = members.map(skill => read(skill.dir));
  if (fresh.length < 2 || fresh.some(skill => !skill || path.dirname(skill.dir) !== home)) {
    throw new Error('a merge needs 2 or more skills of self-learn in one folder');
  }
  const names = taken || takenNames(null, fresh.map(skill => skill.dir));
  const archived = path.join(store.file('archive'), `merged-${cleanName(written.name) || 'skill'}-${stamp(now)}`);
  for (const skill of fresh) moveDir(skill.dir, path.join(archived, skill.name));
  const name = freeName(written.name, { taken: names, dirs: [home, globalSkillsDir()], project: projectOf(home) });
  const dir = path.join(home, name);
  const proofs = [written.verified, ...fresh.map(skill => skill.meta.verified)].filter(line => line && line !== NOT_VERIFIED);
  const from = fresh.map(skill => skill.name);
  writeSkill(dir, written.description, written.body, {
    plugin: 'self-learn',
    created: Math.min(...fresh.map(skill => skill.meta.created || now)),
    updated: now,
    lastUsed: Math.max(0, ...fresh.map(skill => skill.meta.lastUsed || 0)),
    uses: fresh.reduce((sum, skill) => sum + (skill.meta.uses || 0), 0),
    projects: unique(fresh.flatMap(skill => skill.meta.projects || [])),
    verified: proofs[0] || NOT_VERIFIED,
    formerNames: unique(fresh.flatMap(skill => [...(skill.meta.formerNames || []), skill.name])).filter(old => old !== name),
    merged: [{ at: now, from, archive: archived }],
  }, written.files);
  if (home !== globalSkillsDir()) hideFromGit({ top: path.dirname(path.dirname(home)) }, name);
  return { dir, name, archive: archived };
}

// ---- links to a skill by its name ----

// "skill `old-name`" in a text. Only a name in backticks on a line that says
// "skill" counts: the same word can also be a command ("docker-compose").
function namesIn(line, names) {
  if (!/\bskills?\b/i.test(line)) return [];
  return names.filter(name => line.includes(`\`${name}\``));
}

const markdownOf = dir => ['SKILL.md', ...readFiles(dir).map(file => path.join(REFERENCES, file.name))].map(name => path.join(dir, name));

// Lines of a file, without its front matter (a merged skill's description
// names the old skills on purpose). -> { lines, from } or null.
function linesOf(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return null;
  }
  const lines = text.split('\n');
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  return { lines, from: end + 1 };
}

// After a merge in the folder "home": skills of ours that name one of the old
// skills now name the merged one. A name that another skill still has where
// the text is read is left alone. Returns the changed lines, for the log:
// [{ file, was, now }].
function relink(home, oldNames, newName) {
  const isGlobal = path.resolve(home) === path.resolve(globalSkillsDir());
  const changed = [];
  for (const skill of listAll()) {
    const itsHome = path.dirname(skill.dir);
    if (!isGlobal && !skill.global && path.resolve(itsHome) !== path.resolve(home)) continue;
    const gone = oldNames.filter(name => name !== newName && ![itsHome, home, globalSkillsDir()].some(dir => fs.existsSync(path.join(dir, name))));
    for (const file of gone.length ? markdownOf(skill.dir) : []) {
      const text = linesOf(file);
      if (!text) continue;
      const before = changed.length;
      text.lines = text.lines.map((line, n) => {
        const found = n < text.from ? [] : namesIn(line, gone);
        if (!found.length) return line;
        const now = found.reduce((result, name) => result.split(`\`${name}\``).join(`\`${newName}\``), line);
        changed.push({ file, was: line, now });
        return now;
      });
      if (changed.length > before) store.writeText(file, text.lines.join('\n'));
    }
  }
  return changed;
}

// Put the old names back after an undo, in every line that is still as the
// merge left it. Returns how many lines were changed.
function unlink(links) {
  let count = 0;
  for (const { file, was, now } of links || []) {
    const text = linesOf(file);
    const at = text ? text.lines.indexOf(now, text.from) : -1;
    if (at === -1) continue;
    text.lines[at] = was;
    store.writeText(file, text.lines.join('\n'));
    count++;
  }
  return count;
}

// Files self-learn did not write that name one of the skills. They are only
// reported. -> [{ file, names }]
function linksElsewhere(files, names) {
  return [...new Set(files)].flatMap(file => {
    const text = linesOf(file);
    const found = text ? unique(text.lines.slice(text.from).flatMap(line => namesIn(line, names))) : [];
    return found.length ? [{ file, names: found }] : [];
  });
}

// Undo a merge from its log entry: the merged skill goes to the archive and
// the old folders come back. A folder whose name was taken again meanwhile
// stays in the archive. Returns the lines that say what happened.
function undoMerge(entry, now) {
  const said = [];
  const merged = read(entry.dir);
  if (merged) said.push(`moved the merged skill "${merged.name}" to ${archive(merged, now)}`);
  else if (fs.existsSync(entry.dir)) return [`${entry.dir} is not a skill of self-learn any more: nothing was changed`];
  const home = path.dirname(entry.dir);
  for (const name of entry.from) {
    const from = path.join(entry.archive, name);
    const to = path.join(home, name);
    if (!fs.existsSync(from)) said.push(`"${name}" is no longer in the archive`);
    else if (fs.existsSync(to)) said.push(`"${name}" stays in ${from}: the name is taken`);
    else {
      moveDir(from, to);
      said.push(`restored "${name}"`);
    }
  }
  const links = unlink(entry.links);
  if (links) said.push(`put the old names back in ${links} line${links === 1 ? '' : 's'} of other skills`);
  return said;
}

// Make a long skill shorter: its repeats go, its rare cases move to
// reference files. The old text is copied to the archive first.
// Returns the archive folder of the old text.
function trim(skill, description, body, now, files = []) {
  const archived = path.join(store.file('archive'), `trimmed-${skill.name}-${stamp(now)}`);
  fs.mkdirSync(path.dirname(archived), { recursive: true });
  fs.cpSync(skill.dir, archived, { recursive: true });
  writeSkill(skill.dir, description, body, { ...skill.meta, updated: now, trimmed: now }, files);
  return archived;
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
  cleanName, cleanDescription, freeName, takenNames, projectOf, overlay, read, listAll, visibleIn, known, writeFiles, markdownOf, merge, relink, linksElsewhere, undoMerge, trim, create, update, saveByHand, makeGlobal, archive, archiveUnused, markUsed, addCheck, addViolation, markEnforceAsked, MARK, NOT_VERIFIED, MAX_DESCRIPTION,
};
