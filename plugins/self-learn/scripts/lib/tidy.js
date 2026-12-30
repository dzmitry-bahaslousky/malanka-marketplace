'use strict';

// The weekly tidy-up: merge twin skills of ours into one skill per tool.
//
// A review writes a skill when a session found a working way. Over weeks the
// same tool can collect several skills, one per error ("google-chat-send-
// message-no-threads", "read-google-chat-zip-attachment", ...). Once a week,
// at the end of a normal review, this file:
//   1. asks the small model to group every skill in reach by tool or system
//      (one cheap run);
//   2. for each group with 2 or more skills of ours in one folder, asks the
//      strong model for one skill that keeps every working step and error
//      message, moves the old folders into the archive, writes the merged
//      skill, and notes the merge in tidy-log.jsonl, so it can be undone.
//      Skills of ours that name an old skill then name the merged one; other
//      files that do (CLAUDE.md, hand-made skills) are named in the report;
//   3. for a skill that is not ours in a group, adds a proposal instead: it
//      is never merged or edited;
//   4. shortens a skill of ours longer than 6,000 characters: repeats go, rare
//      cases move into reference files (references/*.md);
//   5. writes one report line, shown in /self-learn:manage.
//
// A merge or a shortening that failed twice is left alone for 30 days: the
// same texts would most likely fail again, and every try costs a model run.
//
// Never merged together: skills of different projects, or a project skill
// with a global one. A skill keeps the place it had, so a project's skill
// never becomes global by a merge, and a global skill takes no project
// knowledge in.
//
// A merged skill never takes a name another skill has at any level
// (managed, user, any project we know, a plugin skill's bare name): Claude
// Code runs the personal skill over the project one of the same name, so the
// project's knowledge would be lost there. Global merges are named first and
// keep the plain tool name; a project merge whose name is taken gets the
// project's name in front ("clinic-gitlab-mr"). See skills.freeName.
//
//   tidy.json        { lastRun, retryAt, last: { at, line, ok },
//                      failed: { <what>: { times, until } } }
//   tidy-log.jsonl   one line per merge, trim or undo: when, what went into
//                    what, and the archive folder of the old text

const fs = require('fs');
const path = require('path');
const store = require('./store');
const skills = require('./skills');
const model = require('./model');
const reach = require('./reach');
const { configDir, globalSkillsDir } = require('./places');
const { addPending } = require('./pending');

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const LOG = 'tidy-log.jsonl';
const STATE = 'tidy.json';
// A merge must keep this share of the commands of the old skills; a trim
// must keep all of them. Otherwise the new text is not saved.
const MERGE_KEEPS = 0.9;
const FAILS_TO_PAUSE = 2;
const PAUSE_MS = 30 * DAY_MS;

// ---- the weekly limit ----

// Take this week's turn. Two reviews can end together: only one gets it.
function claim(now) {
  return store.update(STATE, {}, state => {
    const retry = state.retryAt && now >= state.retryAt;
    if (!retry && now - (state.lastRun || 0) < WEEK_MS) return false;
    state.lastRun = now;
    delete state.retryAt;
    return true;
  });
}

function finish(now, line, ok) {
  store.update(STATE, {}, state => {
    state.last = { at: now, line, ok };
    // A failed model run is tried again a day later, not a week.
    if (ok) delete state.retryAt;
    else state.retryAt = now + DAY_MS;
  });
  store.logRun({ at: now, kind: 'tidy', ok, line });
}

const state = () => store.read(STATE, {});

// ---- what failed before ----

const mergeKey = item => `merge ${item.home}: ${item.members.map(skill => skill.name).sort().join(', ')}`;
const trimKey = skill => `trim ${skill.dir}`;

// Until when a merge or a shortening is left alone, or 0.
function pausedUntil(key, now) {
  const { until = 0 } = (state().failed || {})[key] || {};
  return until > now ? until : 0;
}

function noteOutcome(key, ok, now) {
  store.update(STATE, {}, value => {
    const failed = value.failed || {};
    if (ok) delete failed[key];
    else {
      const times = ((failed[key] || {}).times || 0) + 1;
      failed[key] = { times, until: times >= FAILS_TO_PAUSE ? now + PAUSE_MS : 0 };
    }
    value.failed = failed;
  });
}

function readLog() {
  try {
    return fs.readFileSync(store.file(LOG), 'utf8').split('\n').filter(Boolean).map(line => {
      try { return JSON.parse(line); } catch (_) { return null; }
    }).filter(Boolean);
  } catch (_) {
    return [];
  }
}

function addLog(entry) {
  fs.mkdirSync(path.dirname(store.file(LOG)), { recursive: true });
  fs.appendFileSync(store.file(LOG), `${JSON.stringify(entry)}\n`);
}

// ---- checks on what the model wrote ----

// The commands of a skill: `inline code` and the lines of code blocks.
function commands(text) {
  const found = new Set();
  for (const match of String(text).matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    for (const line of match[1].split('\n')) if (line.trim()) found.add(line.trim());
  }
  const outside = String(text).replace(/```[\s\S]*?```/g, '');
  for (const match of outside.matchAll(/`([^`\n]+)`/g)) found.add(match[1].trim());
  return [...found];
}

// <FILE> and <SOURCE_FILE> are the same command with another placeholder.
const samePlaceholders = text => text.replace(/<[A-Za-z][^<>\n]{0,60}>/g, '<>');

// The share of the old commands the new text still holds.
function kept(oldTexts, newText) {
  const old = [...new Set(oldTexts.flatMap(commands).map(samePlaceholders))];
  if (!old.length) return 1;
  const now = samePlaceholders(newText);
  return old.filter(command => now.includes(command)).length / old.length;
}

// The description of the merged skill names every old skill, so a session
// that knew an old name, or the error it was about, still finds it.
function withOldNames(description, oldNames) {
  const missing = oldNames.filter(name => !description.includes(name));
  const was = missing.length ? ` Was: ${missing.join(', ')}.` : '';
  const room = skills.MAX_DESCRIPTION - was.length;
  const flat = description.replace(/\s+/g, ' ').trim();
  const cut = flat.length <= room ? flat : `${flat.slice(0, room - 1).replace(/\s+\S*$/, '')}…`;
  return `${cut}${was}`;
}

// ---- the plan ----

const homeOf = skill => path.dirname(skill.dir);
const placeName = home => (home === globalSkillsDir() ? 'all projects' : `project ${path.basename(path.dirname(path.dirname(home)))}`);

// What the grouping model is shown: every skill of ours, and every other
// skill in reach of this project or of a project where we wrote a skill.
// Each gets a label that is unique, also when two projects have a skill of
// the same name.
function candidates(proj, folder) {
  const ours = skills.listAll();
  const roots = Object.values(store.read('roots.json', {})).map(root => root.skillsDir);
  const others = reach.inReach(proj, folder, roots).filter(item => !item.ours);
  const list = [
    ...ours.map(skill => ({ skill, ours: true, name: skill.name, description: skill.description, dir: skill.dir, where: placeName(homeOf(skill)) })),
    ...others.map(item => ({ ...item, ours: false })),
  ];
  const count = new Map();
  for (const item of list) count.set(item.name, (count.get(item.name) || 0) + 1);
  for (const item of list) {
    item.label = count.get(item.name) > 1 ? `${item.name}@${item.where.replace(/^project /, '')}` : item.name;
  }
  return list;
}

// A skill that is not ours "sees" a skill of ours when a session could load
// both: ours is global, or the other one is (user, managed, plugin), or both
// are in one project.
function sees(other, ours) {
  if (ours.where === 'all projects' || !/^project /.test(other.where)) return true;
  return other.where === ours.where;
}

// The names every merge gets: free at every level and from each other.
// Global merges go first, so they keep the plain tool name.
function nameMerges(merges, list) {
  const isGlobal = item => path.resolve(item.home) === path.resolve(globalSkillsDir());
  merges.sort((a, b) => Number(isGlobal(b)) - Number(isGlobal(a)));
  const claimed = new Set();
  for (const item of merges) {
    const leaving = new Set(item.members.map(skill => path.resolve(skill.dir)));
    const taken = new Set(claimed);
    for (const other of list) {
      if (leaving.has(path.resolve(other.dir))) continue;
      taken.add(skills.cleanName(reach.bareName(other.name)));
      taken.add(skills.cleanName(path.basename(other.dir)));
    }
    item.wanted = item.name;
    item.name = skills.freeName(item.name, { taken, project: skills.projectOf(item.home) });
    item.taken = taken;
    claimed.add(item.name);
  }
  return merges;
}

// Turn the model's groups into what to do. -> { merges, proposals, left }
//   merges     [{ name, wanted, tool, home, members: [skill], taken }],
//              2 or more each; name is free at every level
//   proposals  [{ other, ours: [names], tool }]
//   left       [line] twins that cannot be merged (different places)
function plan(groups, list) {
  const byLabel = new Map(list.map(item => [item.label, item]));
  const used = new Set();
  const result = { merges: [], proposals: [], left: [] };
  for (const group of groups) {
    const members = group.skills.map(label => byLabel.get(label)).filter(item => item && !used.has(item.label));
    members.forEach(item => used.add(item.label));
    const ours = members.filter(item => item.ours);
    const others = members.filter(item => !item.ours);
    const homes = new Map();
    for (const item of ours) homes.set(homeOf(item.skill), [...(homes.get(homeOf(item.skill)) || []), item]);
    const single = [];
    for (const [home, items] of homes) {
      if (items.length >= 2) result.merges.push({ name: skills.cleanName(group.name) || items[0].name, tool: group.tool || group.name, home, members: items.map(item => item.skill) });
      else single.push(items[0]);
    }
    if (single.length && ours.length >= 2) {
      result.left.push(`${group.tool || group.name}: ${single.map(item => `${item.name} (${item.where})`).join(', ')} not merged: ${single.length === 1 ? 'its twins are' : 'their twins are'} in another place`);
    }
    for (const other of others) {
      const twins = ours.filter(item => sees(other, item));
      if (twins.length) result.proposals.push({ other, ours: twins, tool: group.tool || group.name });
    }
  }
  nameMerges(result.merges, list);
  return result;
}

// ---- carrying it out ----

// Everything a skill says: what the check for lost commands looks at.
const fullText = (skill, files = skill.files || []) => [skill.description, skill.body, ...files.map(file => file.text)].join('\n');

function mergeOne(item, settings, now, log) {
  const written = model.merge({ name: item.name, tool: item.tool, skills: item.members }, { model: settings.skillModel, log: { ...log, skill: item.name } });
  if (!written) return { failed: `${item.tool}: the merge model gave no usable skill` };
  const share = kept(item.members.flatMap(skill => [skill.body, ...skill.files.map(file => file.text)]), fullText(written));
  if (share < MERGE_KEEPS) return { failed: `${item.tool}: the merged text lost ${Math.round((1 - share) * 100)}% of the commands, not saved` };
  const oldNames = item.members.map(skill => skill.name);
  const description = withOldNames(written.description, oldNames);
  // The plan's name, not the model's: only that one was checked at every level.
  const done = skills.merge(item.members, { ...written, name: item.name, description }, now, item.taken);
  const links = skills.relink(item.home, oldNames, done.name);
  addLog({ at: now, type: 'merge', into: done.name, dir: done.dir, from: oldNames, archive: done.archive, place: placeName(item.home), tool: item.tool, links });
  return { done: { ...done, from: oldNames, tool: item.tool } };
}

function trimLong(settings, now, log, force) {
  const trimmed = [];
  for (const skill of skills.listAll()) {
    if (skill.body.length <= model.SKILL_CHARS || (!force && pausedUntil(trimKey(skill), now))) continue;
    const shorter = model.trim(skill, { model: settings.skillModel, log: { ...log, skill: skill.name } });
    const ok = Boolean(shorter) && kept([skill.body, ...skill.files.map(file => file.text)], fullText(shorter, skills.overlay(skill.files, shorter.files))) === 1;
    noteOutcome(trimKey(skill), ok, now);
    if (!ok) continue;
    const archive = skills.trim(skill, withOldNames(shorter.description, skill.meta.formerNames || []), shorter.body, now, shorter.files);
    addLog({ at: now, type: 'trim', skill: skill.name, dir: skill.dir, archive, from: skill.body.length, to: shorter.body.length });
    trimmed.push(skill.name);
  }
  return trimmed;
}

// The files of the user that can name a skill in this folder: CLAUDE.md and
// hand-made skills, of the user and of the project (for a global skill: of
// every project we know).
function filesOfOthers(home, list) {
  const roots = home === globalSkillsDir() ? Object.values(store.read('roots.json', {})).map(root => root.skillsDir) : [home];
  const tops = roots.map(dir => path.dirname(path.dirname(dir)));
  const own = list.filter(item => !item.ours && (item.where === 'user' || roots.some(dir => item.dir.startsWith(dir + path.sep))));
  return [
    path.join(configDir(), 'CLAUDE.md'),
    ...tops.flatMap(top => ['CLAUDE.md', 'CLAUDE.local.md', path.join('.claude', 'CLAUDE.md')].map(name => path.join(top, name))),
    ...own.flatMap(item => skills.markdownOf(item.dir)),
  ];
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function reportLine(merged, trimmed, proposals, failed, stale) {
  const parts = merged.map(item => `merged ${plural(item.from.length, `${item.tool} skill`)} into ${item.name}`);
  if (trimmed.length) parts.push(`shortened ${trimmed.join(', ')}`);
  if (proposals.length) parts.push(`proposed ${plural(proposals.length, 'change')} to skills not written by self-learn (${[...new Set(proposals.map(item => item.other.name))].join(', ')})`);
  if (failed.length) parts.push(`${plural(failed.length, 'merge')} not done: ${failed.join('; ')}`);
  if (stale.length) parts.push(`old skill names left in files not written by self-learn: ${stale.map(item => `${item.file} (${item.names.map(({ was, now }) => `${was} is now ${now}`).join(', ')})`).join(', ')}`);
  return `tidy-up: ${parts.length ? parts.join('; ') : 'no twins found'}`;
}

// Run the tidy-up now. dryRun: only group and say what would be done, write
// nothing. force: also try what is paused after two failures. Returns { line, ok, plan } (plan only for a dry run).
function run(proj, folder, settings, now, options = {}) {
  const log = { project: proj.name, session: 'tidy-up' };
  const list = candidates(proj, folder);
  const oursCount = list.filter(item => item.ours).length;
  // Fewer than 2 skills of ours: nothing to merge, and no model run.
  const groups = oursCount >= 2 ? model.group(list.map(item => ({ ...item, name: item.label })), { model: 'haiku', log }) : [];
  if (!groups) return { line: 'tidy-up: the grouping model gave no usable answer; tried again tomorrow', ok: false };
  const todo = plan(groups, list);
  if (options.dryRun) {
    const lines = [
      ...todo.merges.map(item => `would merge ${item.members.map(skill => skill.name).join(', ')} into ${item.name} (${placeName(item.home)})${item.name !== item.wanted ? `: "${item.wanted}" is taken by another skill` : ''}${pausedUntil(mergeKey(item), now) ? `; failed before, the weekly run leaves it until ${new Date(pausedUntil(mergeKey(item), now)).toISOString().slice(0, 10)}` : ''}`),
      ...todo.proposals.map(item => `would propose: ${item.ours.map(o => o.name).join(', ')} repeat ${item.other.name} (${item.other.where}), which self-learn did not write`),
      ...todo.left,
    ];
    return { line: `tidy-up (dry run): ${lines.length ? `\n  ${lines.join('\n  ')}` : 'no twins found'}`, ok: true, plan: todo };
  }
  const merged = [];
  const failed = [];
  const stale = [];
  const renamed = new Map(); // old name -> merged name, for the proposals
  for (const item of todo.merges) {
    if (!options.force && pausedUntil(mergeKey(item), now)) continue;
    const result = mergeOne(item, settings, now, log);
    noteOutcome(mergeKey(item), !result.failed, now);
    if (result.failed) failed.push(result.failed);
    else {
      merged.push(result.done);
      const old = result.done.from.filter(name => name !== result.done.name);
      for (const found of skills.linksElsewhere(filesOfOthers(item.home, list), old)) {
        stale.push({ file: found.file, names: found.names.map(was => ({ was, now: result.done.name })) });
      }
      for (const name of result.done.from) renamed.set(`${item.home}/${name}`, result.done.name);
    }
  }
  const proposals = todo.proposals.map(item => {
    const names = [...new Set(item.ours.map(o => renamed.get(`${homeOf(o.skill)}/${o.name}`) || o.name))];
    return { ...item, names };
  });
  addPending(proposals.map(item => ({
    type: 'propose', name: item.other.name, where: item.other.where, file: path.join(item.other.dir, 'SKILL.md'), project: proj, ours: item.names,
    add: `self-learn's skill${item.names.length === 1 ? '' : 's'} ${item.names.join(', ')} cover${item.names.length === 1 ? 's' : ''} the same tool (${item.tool}). Fold what ${item.names.length === 1 ? 'it adds' : 'they add'} into this skill, then remove ${item.names.length === 1 ? 'it' : 'them'} with "remove <name>".`,
  })));
  const trimmed = trimLong(settings, now, log, options.force);
  return { line: reportLine(merged, trimmed, proposals, failed, stale), ok: true };
}

// At most once a week, at the end of a normal review.
function weekly(proj, folder, settings, now) {
  if (!claim(now)) return null;
  return guarded(proj, folder, settings, now);
}

function guarded(proj, folder, settings, now, options = {}) {
  let result;
  try {
    result = run(proj, folder, settings, now, options);
  } catch (error) {
    result = { line: `tidy-up: stopped by an error (${error && error.message}); tried again tomorrow`, ok: false };
  }
  finish(now, result.line, result.ok);
  return result;
}

// On request (/self-learn:manage). A real run counts as this week's, and
// also tries what is paused.
function runNow(proj, folder, settings, now, options = {}) {
  if (options.dryRun) return run(proj, folder, settings, now, options);
  store.update(STATE, {}, value => { value.lastRun = now; });
  return guarded(proj, folder, settings, now, { force: true });
}

// Undo the last merge into the skill of this name.
function undo(name, now) {
  const entries = readLog();
  const key = item => `${item.at}:${item.into}`;
  const undone = new Set(entries.filter(entry => entry.type === 'undo').map(entry => `${entry.mergedAt}:${entry.into}`));
  const entry = entries.filter(item => item.type === 'merge' && item.into === name && !undone.has(key(item))).pop();
  if (!entry) return null;
  const lines = skills.undoMerge(entry, now);
  addLog({ at: now, type: 'undo', into: name, mergedAt: entry.at, said: lines });
  return lines;
}

module.exports = { weekly, runNow, undo, readLog, state, plan, candidates, withOldNames, commands, kept, WEEK_MS };
