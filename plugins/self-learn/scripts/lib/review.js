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
//      yes: a wrong guess would quietly take a
//      working skill away.
//   6. Each skill of ours that the session used is checked by the strong
//      model: did it help, what was unclear, and what can be taken out? The
//      outcome is kept in the skill's mark. The skill stays, is rewritten (also
//      to make it simpler), or is archived without a question when it failed
//      again (one failure is often bad luck).
//   7. A saved habit or a skill step that Claude broke is counted, once per
//      session. At the second session that broke it, rewriting the text is
//      not the answer: the text was clear and ignored. An automatic check (a
//      hook, a test) is offered instead, and waits for the user's answer.
//   8. Knowledge for a skill that is not ours (written by hand, or from a
//      plugin) is never written into it, and never into a twin of it: it
//      becomes a proposal that waits in /self-learn:manage.
//   9. progress.json now says: all lines reviewed.
//  10. At most once a week, the tidy-up merges twin skills of ours (tidy.js).
// When the session is continued and closes again, only the lines after that
// point are read, so nothing is counted twice.

const fs = require('fs');
const path = require('path');
const places = require('./places');
const store = require('./store');
const transcript = require('./transcript');
const { inCodex } = require('./codex-settings');
const { sessionInfo } = require('./codex-session');
const habits = require('./habits');
const skills = require('./skills');
const model = require('./model');
const reach = require('./reach');
const authoring = require('./authoring');
const tidy = require('./tidy');
const { emptyPending, addPending } = require('./pending');

const CHUNK_CHARS = 60000;
const MAX_CHUNKS = 10;
const MAX_FAILS = 3;
const MEMORY_LINES_SHOWN = 100;
const NOTE_CHARS = 400; // of each memory note shown to the model
const NOTE_CHARS_TOTAL = 12000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RUNNING_MS = 15 * MINUTE_MS; // a review that started longer ago has died
const IDLE_MS = 60 * MINUTE_MS; // a session quiet for an hour is taken as closed
const CATCH_UP_DAYS = 7;
const CATCH_UP_MAX = 3;
const PROGRESS_KEEP_DAYS = 60;
// A skill is archived by a check only when it did not help this many times.
const FAILS_TO_REMOVE = 2;
// A habit or a skill step broken in this many sessions gets an automatic
// check offered instead of a rewrite.
const BREAKS_TO_ENFORCE = 2;

// ---- saving what was found ----
//
// Habits and skills are saved without a question. Four things wait for the
// user instead, in pending.json: archiving a skill a session showed to be
// outdated, a habit that says the opposite of a line already saved, an
// automatic check for a habit or skill step that was broken twice, and a
// proposal to change a skill that self-learn did not write.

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
  if (existing) {
    return skills.update(existing, item.project, item.description, item.body, now, { name: item.rename, everywhere: item.everywhere, verified: item.verified, files: item.files });
  }
  return skills.create(item.project, item.name, item.description, item.body, now, item.everywhere, item.verified, item.files);
}

// Carry out one waiting item. Returns a line that says what happened.
function applyPending(item, now) {
  if (item.type === 'enforce') {
    // The plugin adds no hooks by itself: Claude sets the check up with the
    // user, who sees it first (see the manage skill).
    return `set up an automatic check for ${item.what}: ${item.check || '(no idea given: ask the user what would catch it)'}\n`
      + `  broken in ${item.sessions} sessions; last time: ${item.broke}\n`
      + '  self-learn adds no hook by itself. Propose the hook or test to the user and add it only after they say yes.';
  }
  if (item.type === 'propose') {
    const plugin = /^plugin /.test(item.where || '');
    return `proposed change to skill "${item.name}" (${item.where}), not written by self-learn:\n  ${item.add}\n`
      + `  file: ${item.file}\n`
      + (plugin
        ? '  it comes from a plugin, whose files are replaced on every update: make the change in the plugin\'s source, or tell its author.'
        : '  self-learn never changes it. Show the user the exact change and edit the file only after they say yes.');
  }
  if (item.type === 'archive') {
    const skill = skills.read(item.dir);
    return skill ? `archived skill "${item.name}": ${skills.archive(skill, now)}` : `skill "${item.name}" no longer exists`;
  }
  return store.update('habits.json', habits.emptyState(), state => {
    const habit = state.items.find(entry => entry.id === item.habit);
    if (!habit) return `habit ${item.habit} no longer exists`;
    if (!saveHabit(habit, item.scope, item.project.key, item.memoryDir)) {
      return `habit not saved: memory is off or its list is full for project ${item.project.name}`;
    }
    // The user chose this habit. The line it disagrees with is theirs or
    // Claude's, so it is named here and left for them to change.
    delete habit.conflict;
    const saved = `habit saved (${item.scope === 'global' ? 'all projects' : `project ${item.project.name}`}): ${habit.text}`;
    return item.conflict ? `${saved}\n  it says the opposite of this line, which is still loaded: ${item.conflict}` : saved;
  });
}

// ---- the review itself ----

// What Claude Code's memory already holds for this project, so the model does
// not report it again. Our own saved habits are left out: the model gets them
// as known habits and must be free to recognise a repeat.
//
// A line of MEMORY.md is a short pointer; what the note really says is in
// the file it links to. The start of that file is shown under the line, so
// the model can tell a habit that repeats or contradicts the note from one
// that merely shares a word with its title.
function memoryLines(memoryDir, state) {
  const lines = habits.linesOfOthers(places.habitsFile(), state).map(line => transcript.oneLine(line, 200));
  if (!memoryDir) return lines.slice(0, MEMORY_LINES_SHOWN);
  let budget = NOTE_CHARS_TOTAL;
  for (const line of habits.linesOfOthers(path.join(memoryDir, 'MEMORY.md'), state)) {
    const note = budget > 0 ? transcript.oneLine(habits.noteText(memoryDir, line), NOTE_CHARS) : '';
    budget -= note.length;
    lines.push(`${transcript.oneLine(line, 200)}${note ? `\n    full note: ${note}` : ''}`);
  }
  return lines.slice(0, MEMORY_LINES_SHOWN);
}

function recordHabits(found, session, proj, memoryDir, settings, now) {
  const waiting = [];
  store.update('habits.json', habits.emptyState(), state => {
    for (const item of found) {
      const habit = habits.sight(state, item.sameAs, item.text, session, proj, now, item);
      if (!habit) continue;
      const scope = habits.due(habit, proj.key);
      if (!scope) continue;
      // A habit that disagrees with what is already loaded waits.
      if (habit.conflict) {
        waiting.push({ type: 'habit', habit: habit.id, text: habit.text, scope, project: proj, memoryDir, conflict: habit.conflict || '' });
      } else saveHabit(habit, scope, proj.key, memoryDir);
    }
    habits.forgetOld(state, now);
  });
  addPending(waiting);
}

// Saved habits and skill steps that this session broke. Each is counted once
// per session; at the second session an automatic check is offered. Returns
// the names of the skills that got one offered: their text is not rewritten
// in this review, because the text was clear and ignored.
function recordBroken(found, session, proj, now) {
  const waiting = [];
  const enforced = new Set();
  const offer = (what, target, sessions, item) => waiting.push({
    type: 'enforce', name: target, what, sessions, broke: item.what, check: item.check, project: proj,
  });
  for (const item of found) {
    if (item.habit) {
      store.update('habits.json', habits.emptyState(), state => {
        const habit = state.items.find(entry => entry.id.toLowerCase() === item.habit.toLowerCase());
        if (!habit || !habits.isSaved(habit)) return;
        habit.violations = habit.violations || [];
        if (!habit.violations.some(entry => entry.session === session)) habit.violations.push({ session, at: now, what: item.what });
        habit.violations = habit.violations.slice(-10);
        if (habit.violations.length >= BREAKS_TO_ENFORCE && !habit.enforceAsked) {
          habit.enforceAsked = now;
          offer(`habit ${habit.id} "${habit.text}"`, habit.id, habit.violations.length, item);
        }
      });
      continue;
    }
    const name = skills.cleanName(item.skill);
    const skill = skills.visibleIn(proj).find(entry => entry.name === name);
    if (!skill) continue;
    const counted = skills.addViolation(skill, { session, at: now, what: item.what });
    const sessions = (counted.meta.violations || []).length;
    if (sessions >= BREAKS_TO_ENFORCE && !counted.meta.enforceAsked) {
      skills.markEnforceAsked(counted, now);
      offer(`skill "${skill.name}"`, skill.name, sessions, item);
      enforced.add(skill.name);
    }
  }
  addPending(waiting);
  return enforced;
}

// A proposal for a skill that is not ours. other: an entry of skills.known().
function proposal(other, add, proj) {
  return { type: 'propose', name: other.name, where: other.where, file: path.join(other.dir, 'SKILL.md'), add, project: proj };
}

// The skill that is not ours which a name from the model points at, or null.
// A skill of ours with that name wins. A plugin skill matches by its full
// name ("mermaid:mermaid") and by its own part ("mermaid").
function notOurs(known, name) {
  const raw = String(name || '').trim().toLowerCase();
  const clean = skills.cleanName(raw);
  if (!raw || known.some(skill => skill.ours && skill.name === clean)) return null;
  const others = known.filter(skill => !skill.ours);
  return others.find(skill => skill.name.toLowerCase() === raw)
    || others.find(skill => skills.cleanName(reach.bareName(skill.name)) === clean)
    || null;
}

// Returns the name the skill has afterwards, or '' when none was written.
function recordSkill(request, conversation, proj, settings, now, log) {
  const all = skills.listAll();
  const wanted = skills.cleanName(request.update || request.name);
  // The model may name an existing skill of ours in either field.
  const existing = all.find(skill => skill.name === wanted && (skill.global || skill.dir.startsWith(proj.skillsDir + path.sep)))
    || (request.update ? all.find(skill => skill.name === wanted) : null);
  const name = existing ? existing.name : wanted;
  if (!name) return '';
  // Claude wrote this skill in this very session, on the user's request and
  // with the whole conversation in view. A rewrite from here would be worse.
  if (existing && existing.meta.savedIn === log.session) return '';
  const guide = authoring.find(proj);
  const written = model.writeSkill({ name, about: request.about, existing, conversation }, {
    model: settings.skillModel, log: { ...log, skill: name },
    rules: authoring.rules(guide), problems: draft => authoring.problems(guide, name, draft, existing),
  });
  if (!written) return '';
  // Only an existing skill is renamed: a new one has the name just chosen.
  const item = {
    type: 'skill', name, dir: existing ? existing.dir : '', description: written.description, body: written.body, files: written.files, project: proj,
    rename: existing ? written.name : '', everywhere: request.everywhere === true, verified: written.verified,
  };
  return path.basename(saveSkill(item, now));
}

// A skill of ours that this session showed to be outdated. Only a skill this
// project can see is touched, so a guess never reaches another project.
function recordOutdated(item, conversation, proj, settings, now, log) {
  const name = skills.cleanName(item.skill);
  const skill = skills.visibleIn(proj).find(entry => entry.name === name);
  if (!skill || skill.meta.savedIn === log.session) return '';
  if (item.replaced) {
    addPending([{ type: 'archive', name: skill.name, dir: skill.dir, why: item.why, project: proj }]);
    return '';
  }
  const about = `Some steps of this skill are outdated: ${item.why} Rewrite the steps that rely on the old way.`;
  return recordSkill({ update: skill.name, name: '', about }, conversation, proj, settings, now, log);
}

// Skills of ours that this session used and that a check may judge. A skill
// saved in this very session on the user's request is left alone: its
// use there tells nothing new.
function usedSkills(records, proj, session) {
  const names = new Set(transcript.usedSkills(records));
  return skills.visibleIn(proj).filter(skill => names.has(skill.name) && skill.meta.savedIn !== session).map(skill => skill.name);
}

// The check of one used skill: the strong model judges how it did and says
// what to do. Its verdict is kept in the skill's mark either way.
// rewritten: the skill was already rewritten by this review from the same
// conversation, so a second rewrite would only repeat it.
// Returns { skill, verdict, action }, or null when nothing was checked.
function recordCheck(name, lines, proj, settings, now, log, rewritten) {
  const skill = skills.visibleIn(proj).find(entry => entry.name === name);
  const conversation = skill ? transcript.aroundUse(lines, name, CHUNK_CHARS) : '';
  if (!conversation) return null;
  const result = model.check({ skill, checks: skill.meta.checks, conversation }, { model: settings.skillModel, log: { ...log, skill: name } });
  if (!result) return null;
  // The model is told the same, but a wrong removal takes a working skill
  // away unseen, so the rule is kept here too.
  const fails = (skill.meta.checks || []).filter(item => item.verdict === 'did_not_help').length + (result.verdict === 'did_not_help' ? 1 : 0);
  let action = result.action;
  // Something to take out is a reason to rewrite, even when the skill helped.
  const change = result.change || (result.simplify ? `Simplify: ${result.simplify}` : '');
  if (action === 'keep' && result.simplify) action = 'rewrite';
  if (action === 'remove' && fails < FAILS_TO_REMOVE) action = change ? 'rewrite' : 'keep';
  if (action === 'rewrite' && (rewritten || !change)) action = 'keep';
  const checked = skills.addCheck(skill, {
    at: now, session: log.session, verdict: result.verdict, action, reason: result.reason, unclear: result.unclear, simplify: result.simplify,
  });
  if (action === 'remove') skills.archive(checked, now);
  if (action === 'rewrite') {
    const simplify = result.simplify && change !== `Simplify: ${result.simplify}` ? ` Simplify: ${result.simplify}` : '';
    const about = `A check after the skill was used found: ${result.reason} ${result.unclear} Fix: ${change}${simplify}`.replace(/\s+/g, ' ');
    recordSkill({ update: name, name: '', about }, conversation, proj, settings, now, log);
  }
  return { skill: name, verdict: result.verdict, action };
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
  // In Claude Code a hook notes each skill Claude starts. Codex has no such event,
  // so there the session itself is asked.
  skills.markUsed(proj, inCodex() ? transcript.usedSkills(fresh) : transcript.typedCommands(fresh), now);
  const used = settings.skills ? usedSkills(fresh, proj, session) : [];

  if (transcript.requestCount(fresh) < settings.minRequests && transcript.toolCallCount(fresh) < settings.minToolCalls && !used.length) {
    // Too little to be worth a model run: few requests and little work. One
    // request that made Claude work for an hour is reviewed, because that is
    // where a working way is found. So is a session that used a skill of
    // ours: that use is what tells whether the skill helps. The lines stay
    // unread, so they are reviewed together with what the session adds later.
    setProgress(session, { size, at: now, retry: false });
    return 'short';
  }

  setProgress(session, { running: now });
  let failed = false;
  const log = { session, project: proj.name };
  const learned = { habits: 0, skills: [], checked: [] };
  try {
    // Only Claude Code keeps a session next to the project's memory.
    const memoryDir = places.memoryDir(proj, inCodex() ? '' : transcriptPath);
    const requests = new Map();
    const outdated = new Map();
    const enforced = new Set();
    const conversation = transcript.turns(fresh);
    // Every skill the session can load. Skills that are not ours are marked,
    // so the model updates none of them and writes no twin of one.
    const known = settings.skills ? skills.known(proj, folder) : [];
    const proposals = [];
    for (const chunk of transcript.chunks(conversation, CHUNK_CHARS, MAX_CHUNKS)) {
      const state = store.read('habits.json', habits.emptyState());
      const found = model.find(chunk, {
        habits: settings.habits ? habits.known(state) : [],
        memory: memoryLines(memoryDir, state),
        skills: known,
      }, { log });
      if (!found) {
        failed = true;
        continue;
      }
      if (settings.habits) {
        // A saved habit that was broken is counted as broken, not seen again.
        const brokenHabits = new Set(found.broken.map(item => item.habit.toLowerCase()).filter(Boolean));
        found.habits = found.habits.filter(item => !brokenHabits.has(item.sameAs.toLowerCase()));
        recordHabits(found.habits, session, proj, memoryDir, settings, now);
        learned.habits += found.habits.length;
      }
      for (const item of settings.skills ? found.proposals : []) {
        const other = notOurs(known, item.skill);
        if (other) proposals.push(proposal(other, item.add, proj));
      }
      for (const request of settings.skills ? found.skills : []) {
        // The model named a skill that is not ours: it is never written to,
        // and a twin of it is never created. The user gets a proposal.
        const other = notOurs(known, request.update || request.name);
        if (other) {
          proposals.push(proposal(other, request.about || `the session ${log.session} has more for it`, proj));
          continue;
        }
        const key = skills.cleanName(request.update || request.name);
        // One skill per name: a later piece of the conversation knows more.
        if (key) requests.set(key, { request, chunk });
      }
      for (const item of settings.skills ? found.outdated : []) if (!notOurs(known, item.skill)) outdated.set(skills.cleanName(item.skill), { item, chunk });
      const broken = found.broken.filter(item => (item.habit ? settings.habits : settings.skills));
      for (const name of recordBroken(broken, session, proj, now)) enforced.add(name);
    }
    // A skill whose step was broken again gets a check offered, not new text.
    for (const name of enforced) {
      requests.delete(name);
      outdated.delete(name);
    }
    addPending(proposals);
    learned.proposed = proposals.map(item => item.name);
    for (const { request, chunk } of requests.values()) learned.skills.push(recordSkill(request, chunk, proj, settings, now, log));
    for (const [key, { item, chunk }] of outdated) {
      // Rewritten above already, with this conversation in view.
      if (!requests.has(key)) learned.skills.push(recordOutdated(item, chunk, proj, settings, now, log));
    }
    for (const name of used) {
      const rewritten = enforced.has(name) || requests.has(name) || (outdated.has(name) && !outdated.get(name).item.replaced);
      const checked = recordCheck(name, conversation, proj, settings, now, log, rewritten);
      if (checked) learned.checked.push(checked);
    }
  } finally {
    store.logRun({
      at: now, kind: 'review', ok: !failed, ...log, habits: learned.habits, skills: learned.skills.filter(Boolean), checked: learned.checked, proposed: learned.proposed || [],
    });
    const fails = failed ? (entry.fails || 0) + 1 : 0;
    // After a failed model run the lines stay unread and the next session
    // start tries again, three times at most.
    const retry = failed && fails < MAX_FAILS;
    setProgress(session, { lines: retry ? entry.lines : lines.length, size, at: now, running: 0, fails, retry });
  }
  // The weekly tidy-up rides on a normal review: no extra program to run,
  // and it happens on a machine that is in use.
  if (!failed && settings.skills) {
    try {
      tidy.weekly(proj, folder, settings, now);
    } catch (_) {
      // a failed tidy-up must not spoil the review; it is tried again later
    }
  }
  return failed ? 'failed' : 'reviewed';
}

// The session's id: Claude Code names the file after it, Codex puts "rollout-<time>-"
// in front.
const sessionOf = file => path.basename(file, '.jsonl').replace(/^rollout-[0-9T-]{19}-/, '');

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
    const session = sessionOf(name);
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
    // Codex also saves the sessions of its own helpers.
    if (inCodex() && (sessionInfo(file) || { helper: true }).helper) continue;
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

module.exports = { review, unfinished, sessionOf, forgetOldProgress, applyPending, addPending, saveHabit, emptyPending };
