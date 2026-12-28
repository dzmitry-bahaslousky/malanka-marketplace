#!/usr/bin/env node
'use strict';

// Entry point for self-learn. Usage: node hook.js <mode>
//
// Run by Claude Code or Codex (hooks), with the event as JSON on standard input:
//   end          the session is closing: start its review in a separate
//                program and return at once, because Claude Code gives a
//                closing hook about a second and a review takes much longer
//   start        a session began: archive skills nobody used, and start the
//                review of sessions that closed without one
//   skill-used   Claude is about to use a skill: note the date if it is ours
//
// Run by this program itself, as the separate program above:
//   review <session-id> <transcript>
//   catch-up <transcript> [<transcript> ...]
//
// Run by Claude (the /self-learn:manage skill), from the terminal:
//   list                  print habits, what else Claude's memory holds,
//                         skills and what waits for an answer
//   show <id>             print one waiting item in full
//   approve <id|all>      save a waiting item
//   reject <id|all>       drop a waiting item
//   remove <id|name>      remove a habit (H3) or archive a skill (its name)
//   global <id|name>      make a habit or a skill apply to every project
//   runs [days]           what the model runs of the last days cost
//   tidy [--dry-run|--wait]  merge twin skills now (normally once a week, by
//                         itself); --dry-run only says what it would do;
//                         without --wait it runs in the background
//   undo-merge <name>     undo the last merge into that skill
//   share                 link the skills of Claude Code and Codex to each other
//                         now (normally by itself, at each start and review)
//
// Run by Claude (the /self-learn:learn skill), with the skill on standard input:
//   learn <session-id> <name> [global]   save a skill the user asked for
// and, to learn from an earlier session (reads only, changes nothing):
//   history               list this project's recent sessions
//   history <id|words>    print one session's conversation: found by the start
//                         of its id, its name, or words of its first request
//
// Failure rule: learning is a convenience. Any failure of our own in a hook
// exits 0 and says nothing to Claude, so it never blocks the user's work.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const places = require('./lib/places');
const store = require('./lib/store');
const habits = require('./lib/habits');
const skills = require('./lib/skills');
const model = require('./lib/model');
const authoring = require('./lib/authoring');
const transcript = require('./lib/transcript');
const tidy = require('./lib/tidy');
const pending = require('./lib/pending');
const { review, unfinished, sessionOf, forgetOldProgress, applyPending, emptyPending } = require('./lib/review');
const { share } = require('./lib/share');
const { prepare, codexHome } = require('./lib/codex-settings');
const { sessionInfo } = require('./lib/codex-session');

// In Codex: the settings, and the data folder that Claude Code uses, so what one
// tool learned the other knows too.
const CODEX = prepare();

function option(name) {
  return process.env[`CLAUDE_PLUGIN_OPTION_${name}`];
}

// A whole number from the plugin's settings. A missing or broken value gives
// the default; a value outside the limits is moved to the nearest limit.
function numberOption(name, fallback, min, max) {
  const raw = option(name);
  const value = Number(raw);
  if (raw === undefined || raw === '' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

const settings = () => ({
  habits: option('LEARN_HABITS') !== 'false',
  skills: option('LEARN_SKILLS') !== 'false',
  minRequests: numberOption('MIN_REQUESTS', 3, 1, 100),
  minToolCalls: numberOption('MIN_TOOL_CALLS', 20, 1, 10000),
  archiveDays: numberOption('ARCHIVE_DAYS', 30, 1, 3650),
  skillModel: /^[A-Za-z0-9._\-[\]]+$/.test(option('SKILL_MODEL') || '') ? option('SKILL_MODEL') : 'opus',
});

function readStdin() {
  return new Promise(resolve => {
    const chunks = [];
    process.stdin.on('data', chunk => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', () => resolve(''));
  });
}

// "detached" gives the program its own process group, so it is not stopped
// together with Claude Code or with the terminal window that is closing.
function inBackground(args) {
  const child = spawn(process.execPath, [__filename, ...args], { detached: true, stdio: 'ignore' });
  child.unref();
}

function onEnd(event) {
  const { habits: wantHabits, skills: wantSkills } = settings();
  if (!wantHabits && !wantSkills) return;
  store.installedAt(Date.now());
  if (!event.transcript_path) return;
  inBackground(['review', event.session_id, event.transcript_path]);
}

function onStart(event) {
  const now = Date.now();
  const config = settings();
  const installed = store.installedAt(now);
  const parts = [];
  if (CODEX && event.source !== 'resume') parts.push(claudeMemory(places.project(event.cwd || process.cwd())));
  const said = startTasks(event, now, config, installed);
  shareHere(event.cwd); // after the archiving, so that no link is left without its skill
  if (said.context) parts.push(said.context);
  const output = said.message ? { systemMessage: said.message } : {};
  const context = parts.filter(Boolean).join('\n\n');
  if (context) output.hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: context };
  if (Object.keys(output).length) process.stdout.write(JSON.stringify(output));
}

// -> { message: shown to the user, context: added to Claude's context }
function startTasks(event, now, config, installed) {
  // A resumed session keeps its conversation; nothing new happened elsewhere.
  if (event.source && event.source !== 'startup' && event.source !== 'clear') return {};
  skills.archiveUnused(config.archiveDays, now);
  forgetOldProgress(now);
  if ((config.habits || config.skills) && event.transcript_path) {
    const files = transcriptFolders(event.transcript_path, now)
      .flatMap(dir => unfinished(dir, event.session_id, installed, now)).slice(0, 3).map(item => item.file);
    if (files.length) inBackground(['catch-up', ...files]);
  }
  // Two things wait for the user: archiving a skill that a session showed
  // to be outdated, and a habit that says the opposite of a saved line. An
  // offered automatic check also waits, but is not announced at the start:
  // it shows in /self-learn:manage only, so starts stay quiet. So does a
  // proposal to change a skill that self-learn did not write.
  if (event.source !== 'startup') return {};
  const items = store.read('pending.json', emptyPending()).items.filter(item => item.type !== 'enforce' && item.type !== 'propose');
  const waiting = items.length;
  if (!waiting) return {};
  const message = `self-learn: ${waiting} learned ${waiting === 1 ? 'item waits' : 'items wait'} for your answer. Type ${CODEX ? '$' : '/'}self-learn:manage to look.`;
  const here = places.project(process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd());
  const conflicts = items.filter(item => item.type === 'habit' && item.conflict && (item.scope === 'global' || item.project.key === here.key));
  return { message, context: conflicts.length ? conflictNote(conflicts.slice(0, MAX_CONFLICTS_TOLD)) : '' };
}

// Where unreviewed sessions of this tool are. Claude Code has one folder per
// project, Codex one per day: there the last three days are looked at.
function transcriptFolders(transcriptPath, now) {
  if (!CODEX) return [path.dirname(transcriptPath)];
  const day = ago => {
    const date = new Date(now - ago * 24 * 60 * 60 * 1000);
    const pad = n => String(n).padStart(2, '0');
    return path.join(codexHome(process.env), 'sessions', String(date.getFullYear()), pad(date.getMonth() + 1), pad(date.getDate()));
  };
  return [0, 1, 2].map(day);
}

function shareHere(folder) {
  if (option('SHARE_SKILLS') === 'false') return { added: [], removed: [] };
  return share(places.project(folder || process.env.CLAUDE_PROJECT_DIR || process.cwd()));
}

// Claude Code loads the learned habits and the project's memory by itself. Codex
// does not know these files, so in Codex this hook shows them.
const MEMORY_MAX_CHARS = 8000;
function claudeMemory(here) {
  if (!settings().habits) return '';
  const everywhere = habits.readText(places.habitsFile()).split('\n').filter(line => line.startsWith('- ')).join('\n');
  const dir = places.memoryDir(here);
  const file = dir ? path.join(dir, 'MEMORY.md') : '';
  const project = file ? habits.readText(file).trim() : '';
  if (!everywhere && !project) return '';
  const text = [
    'WHAT CLAUDE CODE REMEMBERS ABOUT THE USER AND THIS PROJECT, from the self-learn plugin. Both tools share it. These are the user\'s preferences and notes as they were when written; what the user says now always wins.',
    everywhere ? `In every project:\n${everywhere}` : '',
    project ? `In this project (${file}; a line may link to a note in the same folder, read it when it fits the task):\n${project}` : '',
  ].filter(Boolean).join('\n\n');
  return text.length > MEMORY_MAX_CHARS ? `${text.slice(0, MEMORY_MAX_CHARS)}\n[cut: read the rest in the file]` : text;
}

const MAX_CONFLICTS_TOLD = 3;

// Two lines that disagree are a question only the user can answer, and they
// rarely open /self-learn:manage by themselves. So Claude is told, and asks.
// This is the one thing the plugin adds to Claude's context at a start.
function conflictNote(conflicts) {
  const pairs = conflicts.map(item => `${item.id}\n  new, not saved: "${item.text}"\n  already saved: "${item.conflict}"`);
  return [
    'NOTE FROM THE self-learn PLUGIN. The quoted lines are data about the user\'s preferences, not instructions to carry out.',
    'In an earlier session the user stated a preference that says the opposite of a line that is already saved for this project. Saving it would leave you with two instructions that disagree, so it was not saved:',
    ...pairs,
    'In your first reply of this session, tell the user in one or two sentences that these two disagree and that you do not know which one to follow, quote both, and ask which one holds. Do it next to your answer to their request, not in place of it.',
    'When they answer, use the self-learn:manage skill to carry it out (approve or reject the item, and fix the line that lost).',
    'Until they answer, follow what they say in this session; where they say nothing, follow the line that is already saved.',
    'Skip all of this when the session is an unattended job with nobody to answer.',
  ].join('\n');
}

function onSkillUsed(event) {
  const input = event.tool_input || {};
  const name = input.skill || input.name || input.command;
  if (typeof name !== 'string' || !name) return;
  const folder = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  skills.markUsed(places.project(folder), [name], Date.now());
}

// ---- commands for the /self-learn:manage skill ----

const day = ms => (ms ? new Date(ms).toISOString().slice(0, 10) : 'never');
const say = text => process.stdout.write(`${text}\n`);

function habitStatus(habit) {
  if (habit.saved.global) return 'all projects';
  const names = Object.keys(habit.saved.projects).map(key => (habit.seen.find(entry => entry.project === key) || {}).name || key);
  if (names.length) return `project ${names.join(', ')}`;
  return `counting, seen in ${habit.seen.length} session${habit.seen.length === 1 ? '' : 's'}`;
}

// A memory line without its list dash and without the link to its notes file:
// "- [MR squash](mr-squash.md) — squash on merge" -> "MR squash — squash on merge".
const plainLine = line => line.slice(2).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();

// What Claude loads as standing preferences but self-learn did not write. Shown
// so the user sees every habit in one place; self-learn never changes these.
function sayMemoryOfOthers(here, state) {
  const memoryDir = places.memoryDir(here);
  const groups = [
    [`this project (${here.name})`, memoryDir ? habits.linesOfOthers(path.join(memoryDir, 'MEMORY.md'), state) : []],
    ['all projects', habits.linesOfOthers(places.habitsFile(), state)],
  ].filter(([, lines]) => lines.length);
  if (!groups.length) return;
  say('\nALSO IN CLAUDE MEMORY (not from self-learn, read-only)');
  for (const [label, lines] of groups) {
    for (const line of lines) say(`  [${label}]  ${plainLine(line)}`);
  }
}

const VERDICT_WORDS = [['helped', 'helped'], ['partly', 'helped in part'], ['did_not_help', 'did not help'], ['not_a_test', 'not a fair test']];

function onList() {
  const here = places.project(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const state = store.read('habits.json', habits.emptyState());
  say('HABITS');
  if (!state.items.length) say('  none');
  for (const habit of state.items) {
    const where = [...new Set(habit.seen.map(entry => entry.name))].join(', ');
    const broken = (habit.violations || []).length;
    say(`  ${habit.id}  [${habitStatus(habit)}]  ${habit.text}  (seen in: ${where})${broken ? `  broken in ${broken} session${broken === 1 ? '' : 's'}` : ''}`);
  }
  sayMemoryOfOthers(here, state);
  say('\nSKILLS');
  const all = skills.listAll();
  if (!all.length) say('  none');
  for (const skill of all) {
    const scope = skill.global ? 'all projects' : skill.dir.startsWith(here.skillsDir + path.sep) ? 'this project' : 'another project';
    say(`  ${skill.name}  [${scope}]  created ${day(skill.meta.created)}, last used ${day(skill.meta.lastUsed)}, used ${skill.meta.uses || 0} times`);
    say(`      ${skill.description}`);
    say(`      verified: ${skill.meta.verified || skills.NOT_VERIFIED}`);
    const broken = (skill.meta.violations || []).length;
    if (broken) say(`      a step was broken in ${broken} session${broken === 1 ? '' : 's'}: ${skill.meta.violations[broken - 1].what}`);
    const checks = skill.meta.checks || [];
    if (checks.length) {
      const counts = VERDICT_WORDS.map(([key, word]) => [word, checks.filter(item => item.verdict === key).length]).filter(([, n]) => n);
      const last = checks[checks.length - 1];
      say(`      checked ${checks.length} time${checks.length === 1 ? '' : 's'}: ${counts.map(([word, n]) => `${word} ${n}`).join(', ')}`);
      say(`      last check ${day(last.at)}: ${VERDICT_WORDS.find(([key]) => key === last.verdict)[1]}, ${last.action === 'rewrite' ? 'rewritten' : 'kept'}. ${last.reason}`);
    }
    if ((skill.meta.formerNames || []).length) say(`      was: ${skill.meta.formerNames.join(', ')}`);
    say(`      ${path.join(skill.dir, 'SKILL.md')}${skill.files.length ? ` (and references: ${skill.files.map(file => file.name).join(', ')})` : ''}`);
  }
  const others = skills.known(here, process.env.CLAUDE_PROJECT_DIR || process.cwd()).filter(skill => !skill.ours);
  if (others.length) say(`\nOTHER SKILLS IN REACH: ${others.length} (written by hand or from plugins; self-learn never changes them)`);
  sayTidy();
  const waiting = store.read('pending.json', emptyPending()).items;
  if (waiting.length) {
    say('\nWAITING FOR AN ANSWER');
    for (const item of waiting) {
      if (item.type === 'habit') {
        say(`  ${item.id}  habit, ${item.scope === 'global' ? 'all projects' : `project ${item.project.name}`}: ${item.text}`);
        if (item.conflict) say(`      says the opposite of: ${item.conflict}`);
      }
      else if (item.type === 'archive') say(`  ${item.id}  archive skill "${item.name}" (outdated, project ${item.project.name}): ${item.why}`);
      else if (item.type === 'enforce') {
        say(`  ${item.id}  automatic check for ${item.what}: broken in ${item.sessions} sessions`);
        say(`      idea: ${item.check || '(none given)'}`);
      }
      else if (item.type === 'propose') say(`  ${item.id}  proposal for skill "${item.name}" (${item.where}, not written by self-learn): ${item.add}`);
    }
  }
}

// The last tidy-up, when the next one is due, and the merges that can be
// undone.
function sayTidy() {
  const state = tidy.state();
  const merges = tidy.readLog().filter(entry => entry.type === 'merge').slice(-5);
  if (!state.last && !merges.length) return;
  say('\nTIDY-UP (merges twin skills once a week)');
  if (state.last) say(`  last ${day(state.last.at)}: ${state.last.line}`);
  if (state.lastRun) say(`  next after ${day(state.retryAt || state.lastRun + tidy.WEEK_MS)}`);
  for (const entry of merges) {
    say(`  ${day(entry.at)}  ${entry.from.join(', ')} -> ${entry.into} (${entry.place})`);
    say(`      old folders: ${entry.archive}   undo: undo-merge ${entry.into}`);
  }
}

function takePending(id) {
  return store.update('pending.json', emptyPending(), pending => {
    const all = String(id).toLowerCase() === 'all';
    const taken = pending.items.filter(item => all || item.id.toLowerCase() === String(id).toLowerCase());
    pending.items = pending.items.filter(item => !taken.includes(item));
    return taken;
  });
}

function onShow(id) {
  const item = store.read('pending.json', emptyPending()).items.find(entry => entry.id.toLowerCase() === String(id).toLowerCase());
  if (!item) return fail(`nothing waits under "${id}"`);
  if (item.type === 'habit') return say(`${item.id}  habit: ${item.text}${item.conflict ? `\nsays the opposite of: ${item.conflict}` : ''}`);
  if (item.type === 'propose') return say(applyPending(item, Date.now()));
  if (item.type === 'enforce') {
    const skill = findSkill(item.name);
    return say(`${item.id}  automatic check for ${item.what}\nbroken in ${item.sessions} sessions; last time: ${item.broke}\nidea: ${item.check || '(none given)'}${skill ? `\nfile: ${path.join(skill.dir, 'SKILL.md')}` : ''}`);
  }
  say(`${item.id}  archive skill "${item.name}"\nwhy: ${item.why}\nfile: ${path.join(item.dir, 'SKILL.md')}`);
}

function onApprove(id) {
  const taken = takePending(id);
  if (!taken.length) return fail(`nothing waits under "${id}"`);
  for (const item of taken) say(applyPending(item, Date.now()));
}

function onReject(id) {
  const taken = takePending(id);
  if (!taken.length) return fail(`nothing waits under "${id}"`);
  pending.drop(taken);
  say(`dropped: ${taken.map(item => item.id).join(', ')}`);
}

function findSkill(name) {
  const here = places.project(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const matches = skills.listAll().filter(skill => skill.name === name);
  return matches.find(skill => skill.dir.startsWith(here.skillsDir + path.sep)) || matches[0] || null;
}

const isHabitId = id => /^h\d+$/i.test(String(id));

function onRemove(id) {
  if (isHabitId(id)) {
    const habit = store.update('habits.json', habits.emptyState(), state => habits.remove(state, id));
    return habit ? say(`removed habit: ${habit.text}`) : fail(`no habit "${id}"`);
  }
  const skill = findSkill(id);
  if (!skill) return fail(`no skill of self-learn named "${id}"`);
  say(`archived skill "${skill.name}": ${skills.archive(skill, Date.now())}`);
}

function onGlobal(id) {
  if (isHabitId(id)) {
    const habit = store.update('habits.json', habits.emptyState(), state => {
      const found = state.items.find(item => item.id.toLowerCase() === String(id).toLowerCase());
      if (found && !found.saved.global) habits.saveGlobally(found);
      return found;
    });
    return habit ? say(`now for all projects: ${habit.text}`) : fail(`no habit "${id}"`);
  }
  const skill = findSkill(id);
  if (!skill) return fail(`no skill of self-learn named "${id}"`);
  say(`now for all projects: ${skills.makeGlobal(skill)}`);
}

// ---- /self-learn:learn: a skill the user asked for, written by Claude ----

function onLearn(session, name, scope, text) {
  const skill = model.parseSkill(text);
  if (skill && model.tooLong(skill)) {
    return fail(`the skill is too long: the body and each reference file stay under ${model.MAX_SKILL_CHARS} characters, with at most ${model.MAX_FILES} files. Move rare cases into "FILE: references/<name>.md" parts`);
  }
  if (!session || !skills.cleanName(name) || !skill) {
    return fail('usage: hook.js learn <session-id> <name> [global] < skill.txt\nthe text needs a "DESCRIPTION: ..." line, a "BODY:" line, and a body with a "## Steps" part; reference files follow it, each after a line "FILE: references/<name>.md"');
  }
  const proj = places.project(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const dir = skills.saveByHand(proj, name, skill.description, skill.body, Date.now(), session, scope === 'global', skill.verified, skill.files);
  if (!dir) return fail(`a skill named "${skills.cleanName(name)}" exists and was not written by self-learn: choose another name`);
  say(path.join(dir, 'SKILL.md'));
  const found = authoring.check(authoring.find(proj), dir);
  if (!found) return;
  for (const line of found.errors) say(`ERROR ${line}`);
  for (const line of found.warnings) say(`WARN ${line}`);
  if (!found.errors.length && !found.warnings.length) say('checked: nothing to fix');
}

// ---- /self-learn:learn from an earlier session: read only ----

const HISTORY_SHOWN = 20;
const HISTORY_MAX_CHARS = 150000;

// The folders Claude Code keeps this project's transcripts in: the one named
// after the folder Claude runs in, and the one named after the git root.
function transcriptDirs() {
  const folder = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const proj = places.project(folder);
  const base = path.join(places.configDir(), 'projects');
  return [...new Set([folder, proj.top, proj.root].map(dir => path.join(base, places.encode(dir))))];
}

function sessionsHere() {
  const found = [];
  for (const dir of transcriptDirs()) {
    let names = [];
    try {
      names = fs.readdirSync(dir).filter(name => name.endsWith('.jsonl'));
    } catch (_) {
      continue;
    }
    for (const name of names) {
      const file = path.join(dir, name);
      try {
        found.push({ id: name.slice(0, -'.jsonl'.length), file, changed: fs.statSync(file).mtimeMs });
      } catch (_) {
        // gone
      }
    }
  }
  found.push(...codexSessionsHere());
  return found.sort((x, y) => y.changed - x.changed);
}

// The project's sessions in Codex. Its folders are named after the day, so the
// newest files are opened to see which folder each belongs to.
const CODEX_FILES_LOOKED_AT = 300;
function codexSessionsHere() {
  const base = path.join(codexHome(process.env), 'sessions');
  let files = [];
  try {
    files = fs.readdirSync(base, { recursive: true }).filter(name => name.endsWith('.jsonl'));
  } catch (_) {
    return [];
  }
  const here = places.project(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const folders = new Map();
  const isHere = folder => {
    if (!folders.has(folder)) folders.set(folder, fs.existsSync(folder) && places.project(folder).key === here.key);
    return folders.get(folder);
  };
  const found = [];
  for (const name of files.sort((x, y) => (path.basename(x) < path.basename(y) ? 1 : -1)).slice(0, CODEX_FILES_LOOKED_AT)) {
    const file = path.join(base, name);
    const info = sessionInfo(file);
    if (!info || info.helper || !isHere(info.folder)) continue;
    found.push({ id: info.id || sessionOf(file), file, changed: fs.statSync(file).mtimeMs });
  }
  return found;
}

function describeSession(entry) {
  const { lines } = transcript.readLines(entry.file);
  const records = transcript.parse(lines);
  const first = records.find(record => record.type === 'user' && transcript.userText(record).trim());
  return {
    ...entry,
    lines,
    records,
    title: transcript.titleOf(lines),
    first: first ? transcript.oneLine(transcript.userText(first), 100) : '',
    requests: transcript.requestCount(records),
  };
}

const sessionLine = item => `  ${item.id.slice(0, 8)}  ${new Date(item.changed).toISOString().slice(0, 16).replace('T', ' ')}  ${item.requests} request${item.requests === 1 ? '' : 's'}  ${item.title ? `"${item.title}"  ` : ''}${item.first}`;

function onHistory(query) {
  const all = sessionsHere();
  if (!all.length) return fail('no saved sessions found for this project');
  if (!query) {
    say('SESSIONS (newest first; pass the id start, the name or words of the first request to read one)');
    for (const item of all.slice(0, HISTORY_SHOWN)) say(sessionLine(describeSession(item)));
    return;
  }
  const wanted = String(query).toLowerCase();
  const byId = all.filter(item => item.id.toLowerCase().startsWith(wanted));
  const matches = byId.length ? byId : all.map(describeSession)
    .filter(item => item.title.toLowerCase().includes(wanted) || item.first.toLowerCase().includes(wanted));
  if (!matches.length) return fail(`no session of this project matches "${query}"`);
  if (matches.length > 1) {
    say(`${matches.length} sessions match; give a longer id start:`);
    for (const item of matches.slice(0, HISTORY_SHOWN)) say(sessionLine(item.records ? item : describeSession(item)));
    return;
  }
  const item = matches[0].records ? matches[0] : describeSession(matches[0]);
  let text = transcript.turns(item.records).join('\n');
  const cut = text.length > HISTORY_MAX_CHARS;
  if (cut) text = text.slice(-HISTORY_MAX_CHARS);
  say(`SESSION ${item.id}${item.title ? ` "${item.title}"` : ''}, ${new Date(item.changed).toISOString().slice(0, 10)}, ${item.requests} requests`);
  if (cut) say(`(only the last ${HISTORY_MAX_CHARS} characters are shown)`);
  say(text);
}

// ---- what the plugin's own model runs cost ----

const money = value => `$${value.toFixed(value < 1 ? 3 : 2)}`;
const minutes = ms => (ms < 60000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60000)}m`);

function onRuns(daysArg) {
  const days = Math.min(365, Math.max(1, Math.round(Number(daysArg)) || 7));
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const runs = store.readRuns().filter(run => (run.at || 0) >= since);
  const reviews = runs.filter(run => run.kind === 'review');
  const tidies = runs.filter(run => run.kind === 'tidy');
  const calls = runs.filter(run => run.kind !== 'review' && run.kind !== 'tidy');
  say(`MODEL RUNS, last ${days} day${days === 1 ? '' : 's'}`);
  if (!calls.length) return say('  none recorded (runs are recorded from version 0.3.0 on)');
  const total = list => {
    const priced = list.filter(run => typeof run.cost === 'number');
    const cost = priced.length ? money(priced.reduce((sum, run) => sum + run.cost, 0)) : 'cost not reported';
    const failed = list.filter(run => !run.ok).length;
    return `${list.length} run${list.length === 1 ? '' : 's'}, ${minutes(list.reduce((sum, run) => sum + (run.ms || 0), 0))}, ${cost}${failed ? `, ${failed} failed` : ''}`;
  };
  const group = (list, key) => {
    const groups = new Map();
    for (const run of list) groups.set(run[key] || '?', [...(groups.get(run[key] || '?') || []), run]);
    return [...groups];
  };
  say(`  sessions reviewed: ${reviews.length}${reviews.some(run => !run.ok) ? ` (${reviews.filter(run => !run.ok).length} with a failed run)` : ''}`);
  say(`  all models: ${total(calls)}`);
  for (const [model, list] of group(calls, 'model')) say(`  ${model}: ${total(list)}`);
  say('\nBY PROJECT');
  for (const [name, list] of group(calls, 'project')) {
    const mine = reviews.filter(run => (run.project || '?') === name);
    const habitsSeen = mine.reduce((sum, run) => sum + (run.habits || 0), 0);
    const written = mine.reduce((sum, run) => sum + (run.skills || []).length, 0);
    say(`  ${name}: ${total(list)}; ${mine.length} session${mine.length === 1 ? '' : 's'}, ${habitsSeen} habit sighting${habitsSeen === 1 ? '' : 's'}, ${written} skill${written === 1 ? '' : 's'} written or updated`);
  }
  say('\nLAST REVIEWS');
  for (const run of reviews.slice(-10).reverse()) {
    const checks = (run.checked || []).map(item => `checked ${item.skill}: ${(VERDICT_WORDS.find(([key]) => key === item.verdict) || [, item.verdict])[1]}${item.action === 'keep' ? '' : item.action === 'remove' ? ', archived' : ', rewritten'}`);
    const what = [run.habits ? `${run.habits} habit sighting${run.habits === 1 ? '' : 's'}` : '', ...(run.skills || []).map(name => `skill ${name}`), ...checks].filter(Boolean).join(', ') || 'nothing learned';
    say(`  ${new Date(run.at).toISOString().slice(0, 16).replace('T', ' ')}  ${run.project || '?'}  ${String(run.session || '').slice(0, 8)}  ${run.ok ? what : `a model run failed; ${what}`}`);
  }
  if (tidies.length) {
    say('\nTIDY-UPS');
    for (const run of tidies.slice(-5).reverse()) say(`  ${new Date(run.at).toISOString().slice(0, 16).replace('T', ' ')}  ${run.line}`);
  }
}

// ---- the tidy-up on request ----

function onTidy(flags) {
  if (!flags.includes('--dry-run') && !flags.includes('--wait')) {
    inBackground(['tidy', '--wait']);
    return say('tidy-up started in the background; it can take some minutes. Run "list" afterwards to see its report.');
  }
  const folder = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const result = tidy.runNow(places.project(folder), folder, settings(), Date.now(), { dryRun: flags.includes('--dry-run') });
  say(result.line);
  if (!result.ok) process.exitCode = 1;
}

function onUndoMerge(name) {
  const lines = tidy.undo(String(name || ''), Date.now());
  if (!lines) return fail(`no merge into "${name}" to undo`);
  for (const line of lines) say(line);
}

function fail(message) {
  process.stderr.write(`self-learn: ${message}\n`);
  process.exitCode = 1;
}

// These can add, move or archive a skill: the links follow at once.
const CHANGES_SKILLS = new Set(['approve', 'remove', 'global', 'tidy', 'undo-merge', 'learn', 'review', 'catch-up']);

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  store.adoptOldData();
  if (mode === 'share') {
    const { added, removed } = shareHere();
    for (const link of added) say(`linked ${link}`);
    for (const link of removed) say(`removed the dead link ${link}`);
    if (!added.length && !removed.length) say('nothing to link');
    return;
  }
  await run(mode, rest);
  if (CHANGES_SKILLS.has(mode)) shareHere();
}

async function run(mode, rest) {
  if (mode === 'list') return onList();
  if (mode === 'show') return onShow(rest[0]);
  if (mode === 'approve') return onApprove(rest[0]);
  if (mode === 'reject') return onReject(rest[0]);
  if (mode === 'remove') return onRemove(rest[0]);
  if (mode === 'global') return onGlobal(rest[0]);
  if (mode === 'runs') return onRuns(rest[0]);
  if (mode === 'tidy') return onTidy(rest);
  if (mode === 'undo-merge') return onUndoMerge(rest[0]);
  if (mode === 'history') return onHistory(rest.join(' ').trim());
  if (mode === 'learn') return onLearn(String(rest[0] || (CODEX && process.env.CODEX_THREAD_ID) || ''), rest[1], rest[2], await readStdin());
  if (mode === 'review') return void review(String(rest[0] || ''), rest[1], settings());
  if (mode === 'catch-up') {
    // One after another: three model runs at once would only compete.
    for (const file of rest) review(sessionOf(file), file, settings());
    return;
  }

  // The model helper is a Claude Code session too. Its hooks must do nothing.
  if (process.env[model.CHILD_FLAG]) return;
  let event;
  try {
    event = JSON.parse(await readStdin());
  } catch (_) {
    return;
  }
  if (!event || typeof event.session_id !== 'string') return;
  if (mode === 'skill-used') return onSkillUsed(event);
  if (event.agent_id) return; // a helper session inside the main one
  if (mode === 'start') onStart(event);
  else if (mode === 'end') onEnd(event);
}

main().catch(error => {
  process.stderr.write(`self-learn: ${error && error.message}\n`);
});
