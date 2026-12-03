#!/usr/bin/env node
'use strict';

// Entry point for reflect. Usage: node hook.js <mode>
//
// Run by Claude Code (hooks), with the event as JSON on standard input:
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
// Run by Claude (the /reflect:show skill), from the terminal:
//   list                  print habits, skills and what waits for an answer
//   show <id>             print one waiting item in full
//   approve <id|all>      save a waiting item
//   reject <id|all>       drop a waiting item
//   remove <id|name>      remove a habit (H3) or archive a skill (its name)
//   global <id|name>      make a habit or a skill apply to every project
//
// Failure rule: learning is a convenience. Any failure of our own in a hook
// exits 0 and says nothing to Claude, so it never blocks the user's work.

const path = require('path');
const { spawn } = require('child_process');
const places = require('./lib/places');
const store = require('./lib/store');
const habits = require('./lib/habits');
const skills = require('./lib/skills');
const model = require('./lib/model');
const { review, unfinished, forgetOldProgress, applyPending, emptyPending } = require('./lib/review');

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
  ask: option('ASK_BEFORE_SAVING') === 'true',
  minRequests: numberOption('MIN_REQUESTS', 3, 1, 100),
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

const sessionOf = file => path.basename(file, '.jsonl');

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
  // A resumed session keeps its conversation; nothing new happened elsewhere.
  if (event.source && event.source !== 'startup' && event.source !== 'clear') return;
  skills.archiveUnused(config.archiveDays, now);
  forgetOldProgress(now);
  if ((config.habits || config.skills) && event.transcript_path) {
    const files = unfinished(path.dirname(event.transcript_path), event.session_id, installed, now).map(item => item.file);
    if (files.length) inBackground(['catch-up', ...files]);
  }
  // Waiting items exist with "ask before saving" off too: archiving a skill
  // that a session showed to be outdated always waits for the user.
  if (event.source !== 'startup') return;
  const waiting = store.read('pending.json', emptyPending()).items.length;
  if (!waiting) return;
  // Shown to the user, not added to Claude's context.
  process.stdout.write(JSON.stringify({
    systemMessage: `reflect: ${waiting} learned ${waiting === 1 ? 'item waits' : 'items wait'} for your answer. Type /reflect:show to look.`,
  }));
}

function onSkillUsed(event) {
  const input = event.tool_input || {};
  const name = input.skill || input.name || input.command;
  if (typeof name !== 'string' || !name) return;
  const folder = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  skills.markUsed(places.project(folder), [name], Date.now());
}

// ---- commands for the /reflect:show skill ----

const day = ms => (ms ? new Date(ms).toISOString().slice(0, 10) : 'never');
const say = text => process.stdout.write(`${text}\n`);

function habitStatus(habit) {
  if (habit.saved.global) return 'all projects';
  const names = Object.keys(habit.saved.projects).map(key => (habit.seen.find(entry => entry.project === key) || {}).name || key);
  if (names.length) return `project ${names.join(', ')}`;
  return `counting, seen in ${habit.seen.length} session${habit.seen.length === 1 ? '' : 's'}`;
}

function onList() {
  const here = places.project(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const state = store.read('habits.json', habits.emptyState());
  say('HABITS');
  if (!state.items.length) say('  none');
  for (const habit of state.items) {
    const where = [...new Set(habit.seen.map(entry => entry.name))].join(', ');
    say(`  ${habit.id}  [${habitStatus(habit)}]  ${habit.text}  (seen in: ${where})`);
  }
  say('\nSKILLS');
  const all = skills.listAll();
  if (!all.length) say('  none');
  for (const skill of all) {
    const scope = skill.global ? 'all projects' : skill.dir.startsWith(here.skillsDir + path.sep) ? 'this project' : 'another project';
    say(`  ${skill.name}  [${scope}]  created ${day(skill.meta.created)}, last used ${day(skill.meta.lastUsed)}, used ${skill.meta.uses || 0} times`);
    say(`      ${skill.description}`);
    say(`      ${path.join(skill.dir, 'SKILL.md')}`);
  }
  const waiting = store.read('pending.json', emptyPending()).items;
  if (waiting.length) {
    say('\nWAITING FOR AN ANSWER');
    for (const item of waiting) {
      if (item.type === 'habit') say(`  ${item.id}  habit, ${item.scope === 'global' ? 'all projects' : `project ${item.project.name}`}: ${item.text}`);
      else if (item.type === 'archive') say(`  ${item.id}  archive skill "${item.name}" (outdated, project ${item.project.name}): ${item.why}`);
      else say(`  ${item.id}  skill "${item.name}" (${item.dir ? 'update' : 'new'}, project ${item.project.name}): ${item.description}`);
    }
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
  if (item.type === 'habit') return say(`${item.id}  habit: ${item.text}`);
  if (item.type === 'archive') return say(`${item.id}  archive skill "${item.name}"\nwhy: ${item.why}\nfile: ${path.join(item.dir, 'SKILL.md')}`);
  say(`${item.id}  skill "${item.name}"\ndescription: ${item.description}\n\n${item.body}`);
}

function onApprove(id) {
  const taken = takePending(id);
  if (!taken.length) return fail(`nothing waits under "${id}"`);
  for (const item of taken) say(applyPending(item, Date.now()));
}

function onReject(id) {
  const taken = takePending(id);
  if (!taken.length) return fail(`nothing waits under "${id}"`);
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
  if (!skill) return fail(`no skill of reflect named "${id}"`);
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
  if (!skill) return fail(`no skill of reflect named "${id}"`);
  say(`now for all projects: ${skills.makeGlobal(skill)}`);
}

function fail(message) {
  process.stderr.write(`reflect: ${message}\n`);
  process.exitCode = 1;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === 'list') return onList();
  if (mode === 'show') return onShow(rest[0]);
  if (mode === 'approve') return onApprove(rest[0]);
  if (mode === 'reject') return onReject(rest[0]);
  if (mode === 'remove') return onRemove(rest[0]);
  if (mode === 'global') return onGlobal(rest[0]);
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
  process.stderr.write(`reflect: ${error && error.message}\n`);
});
