'use strict';

// Habits: standing preferences the user stated ("commit messages in English").
//
// A habit is first only counted, in habits.json. It is saved where Claude
// Code loads it by itself once it was seen often enough:
//
//   in 1 session, as a lasting rule ("always", "never", "from now on")
//   or in 2 sessions of one project -> a note in that project's memory,
//                                      written the way Claude writes its
//                                      own: a file, and a line in MEMORY.md
//                                      that links to it
//   in 2 different projects        -> one line in ~/.claude/rules/habits.md,
//                                     which every project loads
//
// Counting sessions, not mentions, keeps a single request ("skip the tests
// this time") from becoming a permanent rule. A rule the user called lasting
// is not such a request, and waiting for a repeat would lose it: once Claude
// follows it, the user has no reason to say it again.
//
// A habit that says the opposite of something already in memory, or of
// another habit, is never saved by itself: two lines that disagree would
// both be loaded. It waits for the user, who says which one holds.

const fs = require('fs');
const path = require('path');
const { habitsFile } = require('./places');
const { oneLine } = require('./transcript');

const MAX_TEXT = 200;
const MEMORY_MAX_LINES = 200; // Claude Code loads only the first 200 lines
const DAY_MS = 24 * 60 * 60 * 1000;
const FORGET_AFTER_DAYS = 90;
const MAX_KNOWN = 150;

const HABITS_HEADER = `# Habits

The self-learn plugin noticed these by itself: the user said each of them in two different projects. They are observations, not rules. What the user says now always wins.
`;

const emptyState = () => ({ next: 1, items: [] });

function cleanText(text) {
  return oneLine(String(text || '').replace(/^[\s\-*•]+/, ''), MAX_TEXT);
}

const lineOf = habit => `- ${habit.text}`;

const MAX_TITLE = 60;

// A few words that name the habit, for the link in MEMORY.md. The model gives
// them; without them the start of the text is used.
function titleOf(habit) {
  const given = oneLine(String(habit.title || '').replace(/[[\]()]/g, ''), MAX_TITLE);
  if (given) return given;
  return oneLine(habit.text.replace(/[[\]()]/g, '').split(/\s+/).slice(0, 5).join(' ').replace(/[.,;:]+$/, ''), MAX_TITLE);
}

function slugOf(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'note';
}

// The note file, in the form of Claude Code's own memory notes, so that
// Claude reads and edits it like any other.
function renderNote(name, habit) {
  return `---
name: ${name}
description: ${JSON.stringify(habit.text)}
metadata:
  node_type: memory
  type: feedback
  source: self-learn
---

${habit.text}

**Why:** the user said this in an earlier session. The self-learn plugin noticed it and saved it; the reason was not recorded.

**How to apply:** follow it in this project. What the user says in the current session always wins.
`;
}

// Count one sighting. sameAs is the id of a known habit, or empty for a new
// one. Returns the habit, or null when there is no usable text.
function sight(state, sameAs, text, session, proj, now, extra = {}) {
  let habit = sameAs ? state.items.find(item => item.id === sameAs) : null;
  if (!habit) {
    const clean = cleanText(text);
    if (!clean) return null;
    habit = state.items.find(item => item.text.toLowerCase() === clean.toLowerCase());
    if (!habit) {
      habit = { id: `H${state.next++}`, text: clean, seen: [], saved: { global: false, projects: {} } };
      state.items.push(habit);
    }
  }
  if (!habit.seen.some(entry => entry.session === session)) {
    habit.seen.push({ session, project: proj.key, name: proj.name, at: now });
  }
  if (extra.lasting) habit.lasting = true;
  if (extra.title && !habit.title) habit.title = oneLine(extra.title, MAX_TITLE);
  const against = conflictText(state, habit, extra.conflictsWith);
  if (against) habit.conflict = against;
  return habit;
}

// What the model named as saying the opposite: the id of another habit, or a
// line of the memory. An id is replaced by that habit's text.
function conflictText(state, habit, value) {
  // A memory entry may be shown with its note under it: the first line names it.
  const clean = oneLine(String(value || '').trim().split('\n')[0].replace(/^[\s\-*•]+/, ''), MAX_TEXT);
  if (!clean) return '';
  const other = state.items.find(item => item.id.toLowerCase() === clean.replace(/:.*$/, '').trim().toLowerCase());
  if (other) return other === habit ? '' : other.text;
  return clean;
}

function projectsOf(habit) {
  return [...new Set(habit.seen.map(entry => entry.project))];
}

// Where the habit should be saved now, given the sightings: 'global',
// 'project' (the project given) or '' for nowhere yet.
function due(habit, projectKey) {
  if (habit.saved.global) return '';
  if (projectsOf(habit).length >= 2) return 'global';
  const sessionsHere = habit.seen.filter(entry => entry.project === projectKey).length;
  return sessionsHere >= (habit.lasting ? 1 : 2) && !habit.saved.projects[projectKey] ? 'project' : '';
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (_) {
    return '';
  }
}

// Add one line at the end of a file. Appending, not rewriting: Claude writes
// to MEMORY.md too, and an append cannot lose its change.
function appendLine(file, line, header) {
  const text = readText(file);
  if (text.split('\n').includes(line)) return true;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const start = text ? (text.endsWith('\n') ? '' : '\n') : header ? `${header}\n` : '';
  fs.appendFileSync(file, `${start}${line}\n`);
  return true;
}

function removeLine(file, line) {
  const text = readText(file);
  const lines = text.split('\n');
  const at = lines.indexOf(line);
  if (at === -1) return false;
  lines.splice(at, 1);
  fs.writeFileSync(file, lines.join('\n'));
  return true;
}

// Save the habit as a note of the project's memory: a file of its own, and
// one line in MEMORY.md, the list Claude Code loads at every start. The line
// carries the whole habit, because the file is only read when Claude looks
// it up. Returns false when the line would not be loaded anyway: the list is
// full.
function saveInProject(habit, projectKey, memoryDir) {
  if (habit.saved.projects[projectKey]) return true;
  const file = path.join(memoryDir, 'MEMORY.md');
  if (readText(file).split('\n').filter(Boolean).length >= MEMORY_MAX_LINES) return false;
  const base = `habit-${slugOf(habit.title || habit.text)}`;
  let name = base;
  for (let n = 2; fs.existsSync(path.join(memoryDir, `${name}.md`)); n++) name = `${base}-${n}`;
  const note = path.join(memoryDir, `${name}.md`);
  fs.mkdirSync(memoryDir, { recursive: true });
  fs.writeFileSync(note, renderNote(name, habit));
  const line = `- [${titleOf(habit)}](${name}.md) — ${habit.text}`;
  appendLine(file, line);
  habit.saved.projects[projectKey] = { file, line, note };
  return true;
}

// Save for every project, and take the habit out of the project lists: it
// would otherwise be loaded twice there.
function saveGlobally(habit) {
  appendLine(habitsFile(), lineOf(habit), HABITS_HEADER);
  forgetProjectLines(habit);
  habit.saved.global = true;
}

function forgetProjectLines(habit) {
  for (const saved of Object.values(habit.saved.projects)) {
    if (!removeLine(saved.file, saved.line) && saved.note) removeLinkTo(saved.file, saved.note);
    if (saved.note) fs.rmSync(saved.note, { force: true });
  }
  habit.saved.projects = {};
}

// Claude may have reworded our line in MEMORY.md. It still links to our note.
function removeLinkTo(file, note) {
  const link = `](${path.basename(note)})`;
  const lines = readText(file).split('\n');
  const kept = lines.filter(line => !line.includes(link));
  if (kept.length !== lines.length) fs.writeFileSync(file, kept.join('\n'));
}

// Remove the habit everywhere: from the files Claude loads and from the count.
function remove(state, id) {
  const at = state.items.findIndex(item => item.id.toLowerCase() === String(id).toLowerCase());
  if (at === -1) return null;
  const [habit] = state.items.splice(at, 1);
  forgetProjectLines(habit);
  if (habit.saved.global) removeLine(habitsFile(), lineOf(habit));
  return habit;
}

// A habit seen once and never again was most likely a one-time request.
function forgetOld(state, now) {
  state.items = state.items.filter(habit => {
    if (habit.saved.global || Object.keys(habit.saved.projects).length) return true;
    const last = Math.max(0, ...habit.seen.map(entry => entry.at || 0));
    return now - last < FORGET_AFTER_DAYS * DAY_MS;
  });
}

// The habits a model is shown to recognise a repeat, newest first.
function known(state) {
  const last = habit => Math.max(0, ...habit.seen.map(entry => entry.at || 0));
  return [...state.items].sort((x, y) => last(y) - last(x)).slice(0, MAX_KNOWN);
}

// The list lines of a file Claude Code loads that self-learn did not write:
// Claude's own memory notes, or lines the user added by hand.
function linesOfOthers(file, state) {
  const saved = state.items.flatMap(habit => Object.values(habit.saved.projects));
  const ours = new Set([...state.items.map(lineOf), ...saved.map(entry => entry.line)]);
  const links = saved.filter(entry => entry.note).map(entry => `](${path.basename(entry.note)})`);
  return readText(file)
    .split('\n')
    .filter(line => line.startsWith('- ') && !ours.has(line) && !links.some(link => line.includes(link)));
}

// The text of the note a line of MEMORY.md links to, without its header, or
// '' when the line links to nothing we can read.
function noteText(memoryDir, line) {
  const link = line.match(/\]\(([^()\/\\]+\.md)\)/);
  if (!link || link[1].includes('..')) return '';
  return readText(path.join(memoryDir, link[1])).replace(/^---\n[\s\S]*?\n---\n?/, '').trim();
}

function isSaved(habit) {
  return habit.saved.global || Object.keys(habit.saved.projects).length > 0;
}

module.exports = {
  emptyState, sight, due, saveInProject, saveGlobally, remove, forgetOld, known, isSaved, projectsOf, readText, lineOf, linesOfOthers, noteText,
};
