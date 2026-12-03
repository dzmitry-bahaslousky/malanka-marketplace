'use strict';

// The review of one session: read the part of its conversation that was not
// reviewed yet, ask the models, save what they found.
//
// How it normally goes, for a session that closes after 20 requests:
//   1. progress.json says 0 lines of this session were reviewed.
//   2. The new lines hold 20 requests: enough (the default minimum is 3).
//   3. The small model reads them in pieces of 60,000 characters.
//   4. Each habit it finds is counted; one that was now seen often enough is
//      saved (see habits.js). Each skill it asks for is written by the strong
//      model and saved (see skills.js).
//   5. A skill the small model calls outdated (the session found a newer way)
//      is rewritten by the strong model when only some steps are wrong. When
//      the whole skill is no longer needed, archiving it waits for the user's
//      yes, whatever the settings say: a wrong guess would quietly take a
//      working skill away.
//   6. progress.json now says: all lines reviewed.
// When the session is continued and closes again, only the lines after that
// point are read, so nothing is counted twice.

const fs = require('fs');
const path = require('path');
const places = require('./places');
const store = require('./store');
const transcript = require('./transcript');
const habits = require('./habits');
const skills = require('./skills');
const model = require('./model');

const CHUNK_CHARS = 60000;
const MAX_CHUNKS = 10;
const MAX_FAILS = 3;
const MEMORY_LINES_SHOWN = 100;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RUNNING_MS = 15 * MINUTE_MS; // a review that started longer ago has died
const IDLE_MS = 60 * MINUTE_MS; // a session quiet for an hour is taken as closed
const CATCH_UP_DAYS = 7;
const CATCH_UP_MAX = 3;
const PROGRESS_KEEP_DAYS = 60;

const emptyPending = () => ({ next: 1, items: [] });

// ---- saving what was found, at once or after the user's yes ----

function saveHabit(habit, scope, projectKey, memoryDir) {
  if (scope === 'global') {
    habits.saveGlobally(habit);
    return true;
  }
  // Memory is turned off for this project: the habit stays counted, and is
  // saved for all projects if it shows up in a second one.
  return memoryDir ? habits.saveInProject(habit, projectKey, memoryDir) : false;
}

function saveSkill(item, now) {
  const existing = item.dir ? skills.read(item.dir) : null;
  if (existing) return skills.update(existing, item.project, item.description, item.body, now);
  return skills.create(item.project, item.name, item.description, item.body, now);
}

function addPending(items) {
  if (!items.length) return;
  store.update('pending.json', emptyPending(), pending => {
    for (const item of items) {
      const same = other => other.type === item.type
        && (item.type === 'habit' ? other.habit === item.habit && other.scope === item.scope : other.name === item.name);
      // A newer draft of the same skill, or a newer reason to archive one,
      // replaces the older one.
      pending.items = pending.items.filter(other => !(item.type !== 'habit' && same(other)));
      if (pending.items.some(same)) continue;
      pending.items.push({ id: `P${pending.next++}`, ...item });
    }
  });
}

// Carry out one waiting item. Returns a line that says what happened.
function applyPending(item, now) {
  if (item.type === 'skill') return `skill saved: ${saveSkill(item, now)}`;
  if (item.type === 'archive') {
    const skill = skills.read(item.dir);
    return skill ? `archived skill "${item.name}": ${skills.archive(skill, now)}` : `skill "${item.name}" no longer exists`;
  }
  return store.update('habits.json', habits.emptyState(), state => {
    const habit = state.items.find(entry => entry.id === item.habit);
    if (!habit) return `habit ${item.habit} no longer exists`;
    return saveHabit(habit, item.scope, item.project.key, item.memoryDir)
      ? `habit saved (${item.scope === 'global' ? 'all projects' : `project ${item.project.name}`}): ${habit.text}`
      : `habit not saved: memory is off or its list is full for project ${item.project.name}`;
  });
}

// ---- the review itself ----

// What Claude Code's memory already holds for this project, so the model does
// not report it again. Our own saved habits are left out: the model gets them
// as known habits and must be free to recognise a repeat.
function memoryLines(memoryDir, state) {
  const ours = new Set(state.items.map(habits.lineOf));
  const texts = [habits.readText(places.habitsFile())];
  if (memoryDir) texts.push(habits.readText(path.join(memoryDir, 'MEMORY.md')));
  return texts
    .flatMap(text => text.split('\n'))
    .filter(line => line.startsWith('- ') && !ours.has(line))
    .slice(0, MEMORY_LINES_SHOWN)
    .map(line => transcript.oneLine(line, 200));
}

function recordHabits(found, session, proj, memoryDir, settings, now) {
  const waiting = [];
  store.update('habits.json', habits.emptyState(), state => {
    for (const item of found) {
      const habit = habits.sight(state, item.sameAs, item.text, session, proj, now);
      if (!habit) continue;
      const scope = habits.due(habit, proj.key);
      if (!scope) continue;
      if (settings.ask) waiting.push({ type: 'habit', habit: habit.id, text: habit.text, scope, project: proj, memoryDir });
      else saveHabit(habit, scope, proj.key, memoryDir);
    }
    habits.forgetOld(state, now);
  });
  addPending(waiting);
}

function recordSkill(request, conversation, proj, settings, now) {
  const all = skills.listAll();
  const wanted = skills.cleanName(request.update || request.name);
  // The model may name an existing skill of ours in either field.
  const existing = all.find(skill => skill.name === wanted && (skill.global || skill.dir.startsWith(proj.skillsDir + path.sep)))
    || (request.update ? all.find(skill => skill.name === wanted) : null);
  const name = existing ? existing.name : wanted;
  if (!name) return;
  const written = model.writeSkill({ name, about: request.about, existing, conversation }, { model: settings.skillModel });
  if (!written) return;
  const item = { type: 'skill', name, dir: existing ? existing.dir : '', description: written.description, body: written.body, project: proj };
  if (settings.ask) addPending([item]);
  else saveSkill(item, now);
}

// A skill of ours that this session showed to be outdated. Only a skill this
// project can see is touched, so a guess never reaches another project.
function recordOutdated(item, conversation, proj, settings, now) {
  const name = skills.cleanName(item.skill);
  const skill = skills.visibleIn(proj).find(entry => entry.name === name);
  if (!skill) return;
  if (item.replaced) {
    addPending([{ type: 'archive', name: skill.name, dir: skill.dir, why: item.why, project: proj }]);
    return;
  }
  const about = `Some steps of this skill are outdated: ${item.why} Rewrite the steps that rely on the old way.`;
  recordSkill({ update: skill.name, name: '', about }, conversation, proj, settings, now);
}

function setProgress(session, change) {
  store.update('progress.json', {}, progress => {
    progress[session] = { ...(progress[session] || { lines: 0 }), ...change };
  });
}

// Review one session. Returns a word that says what happened, for the tests.
function review(session, transcriptPath, settings, now = Date.now()) {
  const { lines, size } = transcript.readLines(transcriptPath);
  if (!lines.length) return 'empty';
  const entry = store.read('progress.json', {})[session] || { lines: 0 };
  if (entry.running && now - entry.running < RUNNING_MS) return 'busy';

  // Fewer lines than were reviewed: the file was rewritten. Read it again from
  // the start; a habit is counted once per session, so nothing doubles.
  if (entry.lines > lines.length) entry.lines = 0;
  const fresh = transcript.parse(lines.slice(entry.lines));
  const folder = transcript.folderOf(fresh) || transcript.folderOf(transcript.parse(lines.slice(0, 200))) || settings.folder || '';
  if (!folder || !fs.existsSync(folder)) {
    // The project is gone: there is no place to save anything for it.
    setProgress(session, { lines: lines.length, size, at: now, retry: false });
    return 'no-folder';
  }
  const proj = places.project(folder);
  skills.markUsed(proj, transcript.typedCommands(fresh), now);

  if (transcript.requestCount(fresh) < settings.minRequests) {
    // Too little to be worth a model run. The lines stay unread, so they are
    // reviewed together with what the session adds later.
    setProgress(session, { size, at: now, retry: false });
    return 'short';
  }

  setProgress(session, { running: now });
  let failed = false;
  try {
    const memoryDir = places.memoryDir(proj, transcriptPath);
    const requests = new Map();
    const outdated = new Map();
    for (const chunk of transcript.chunks(transcript.turns(fresh), CHUNK_CHARS, MAX_CHUNKS)) {
      const state = store.read('habits.json', habits.emptyState());
      const found = model.find(chunk, {
        habits: settings.habits ? habits.known(state) : [],
        memory: memoryLines(memoryDir, state),
        skills: settings.skills ? skills.listAll() : [],
      });
      if (!found) {
        failed = true;
        continue;
      }
      if (settings.habits) recordHabits(found.habits, session, proj, memoryDir, settings, now);
      for (const request of settings.skills ? found.skills : []) {
        const key = skills.cleanName(request.update || request.name);
        // One skill per name: a later piece of the conversation knows more.
        if (key) requests.set(key, { request, chunk });
      }
      for (const item of settings.skills ? found.outdated : []) outdated.set(skills.cleanName(item.skill), { item, chunk });
    }
    for (const { request, chunk } of requests.values()) recordSkill(request, chunk, proj, settings, now);
    for (const [key, { item, chunk }] of outdated) {
      // Rewritten above already, with this conversation in view.
      if (!requests.has(key)) recordOutdated(item, chunk, proj, settings, now);
    }
  } finally {
    const fails = failed ? (entry.fails || 0) + 1 : 0;
    // After a failed model run the lines stay unread and the next session
    // start tries again, three times at most.
    const retry = failed && fails < MAX_FAILS;
    setProgress(session, { lines: retry ? entry.lines : lines.length, size, at: now, running: 0, fails, retry });
  }
  return failed ? 'failed' : 'reviewed';
}

// Sessions of this project that closed without a review (the machine was
// switched off, the terminal was killed): at most three, newest first.
// Only file sizes are compared here, so the check costs nothing.
function unfinished(transcriptsDir, currentSession, installed, now) {
  let names;
  try {
    names = fs.readdirSync(transcriptsDir);
  } catch (_) {
    return [];
  }
  const progress = store.read('progress.json', {});
  const found = [];
  for (const name of names) {
    if (!name.endsWith('.jsonl')) continue;
    const session = name.slice(0, -'.jsonl'.length);
    if (session === currentSession) continue;
    const file = path.join(transcriptsDir, name);
    let stat;
    try {
      stat = fs.statSync(file);
    } catch (_) {
      continue;
    }
    if (stat.mtimeMs <= installed) continue; // from before the plugin was installed
    const age = now - stat.mtimeMs;
    if (age < IDLE_MS || age > CATCH_UP_DAYS * DAY_MS) continue;
    const entry = progress[session];
    if (entry && entry.size === stat.size && !entry.retry) continue;
    found.push({ session, file, changed: stat.mtimeMs });
  }
  return found.sort((x, y) => y.changed - x.changed).slice(0, CATCH_UP_MAX);
}

function forgetOldProgress(now) {
  store.update('progress.json', {}, progress => {
    for (const [session, entry] of Object.entries(progress)) {
      if (now - (entry.at || 0) > PROGRESS_KEEP_DAYS * DAY_MS) delete progress[session];
    }
  });
}

module.exports = { review, unfinished, forgetOldProgress, applyPending, saveHabit, emptyPending };
