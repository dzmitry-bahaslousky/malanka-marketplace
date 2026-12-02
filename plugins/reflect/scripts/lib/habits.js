'use strict';

// Habits: standing preferences the user stated ("commit messages in English").
//
// A habit is first only counted, in habits.json. It is saved where Claude
// Code loads it by itself once it was seen often enough:
//
//   in 2 sessions of one project   -> one line in that project's MEMORY.md
//   in 2 different projects        -> one line in ~/.claude/rules/habits.md,
//                                     which every project loads
//
// Counting sessions, not mentions, keeps a single request ("skip the tests
// this time") from becoming a permanent rule.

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

The reflect plugin noticed these by itself: the user said each of them in two different projects. They are observations, not rules. What the user says now always wins.
`;

const emptyState = () => ({ next: 1, items: [] });

function cleanText(text) {
  return oneLine(String(text || '').replace(/^[\s\-*•]+/, ''), MAX_TEXT);
}

const lineOf = habit => `- ${habit.text}`;

// Count one sighting. sameAs is the id of a known habit, or empty for a new
// one. Returns the habit, or null when there is no usable text.
function sight(state, sameAs, text, session, proj, now) {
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
  return habit;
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
  return sessionsHere >= 2 && !habit.saved.projects[projectKey] ? 'project' : '';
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

// Returns false when the line would not be loaded anyway: the list is full.
function saveInProject(habit, projectKey, memoryDir) {
  const file = path.join(memoryDir, 'MEMORY.md');
  const text = readText(file);
  const line = lineOf(habit);
  if (!text.split('\n').includes(line) && text.split('\n').filter(Boolean).length >= MEMORY_MAX_LINES) return false;
  appendLine(file, line);
  habit.saved.projects[projectKey] = { file, line };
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
  for (const saved of Object.values(habit.saved.projects)) removeLine(saved.file, saved.line);
  habit.saved.projects = {};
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

function isSaved(habit) {
  return habit.saved.global || Object.keys(habit.saved.projects).length > 0;
}

module.exports = {
  emptyState, sight, due, saveInProject, saveGlobally, remove, forgetOld, known, isSaved, projectsOf, readText, lineOf,
};
