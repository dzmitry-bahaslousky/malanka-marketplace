#!/usr/bin/env node
'use strict';

// Prompt tests for self-learn: does the small model keep a one-time request
// out of the habits, does the strong model offer to make a skill simpler, ...
//
//   node evals/run.js --check          check that every case is well formed
//                                       (no model run, nothing to pay; CI runs this)
//   node evals/run.js                  run every case through "claude -p"
//   node evals/run.js <name> [<name>]  run only these cases
//
// A case is one YAML file in evals/cases/. It gives the prompt to test
// (find, check, or group for the weekly tidy-up), what the model is shown,
// and what its answer must hold.
// The real run uses the user's own Claude Code login and prints what it cost.
//
// Only a small part of YAML is read, enough for the cases: "key: value",
// "key: |" with an indented block of text, lists of plain values ("- text"),
// and maps nested under a key. No package is needed.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const model = require('../scripts/lib/model');

const CASES_DIR = path.join(__dirname, 'cases');
const TIMEOUT_MS = 240 * 1000;

// ---- the small YAML reader ----

function scalar(text) {
  const value = text.trim();
  if (/^".*"$/.test(value)) return JSON.parse(value);
  if (/^'.*'$/.test(value)) return value.slice(1, -1).replace(/''/g, "'");
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~' || value === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (/^\[.*\]$/.test(value)) return value.slice(1, -1).split(',').map(item => scalar(item)).filter(item => item !== null);
  return value;
}

const indentOf = line => line.match(/^ */)[0].length;
const isBlank = line => !line.trim() || /^\s*#/.test(line);

// Reads the lines from `at` that are indented by `indent`. Returns [value, next].
function block(lines, at, indent) {
  while (at < lines.length && isBlank(lines[at])) at++;
  if (at >= lines.length || indentOf(lines[at]) < indent) return [null, at];
  const list = lines[at].trim().startsWith('- ');
  const value = list ? [] : {};
  while (at < lines.length) {
    if (isBlank(lines[at])) { at++; continue; }
    const line = lines[at];
    if (indentOf(line) < indent) break;
    if (indentOf(line) > indent) throw new Error(`line ${at + 1}: unexpected indent`);
    const text = line.trim();
    if (list) {
      if (!text.startsWith('- ')) throw new Error(`line ${at + 1}: expected "- "`);
      value.push(scalar(text.slice(2)));
      at++;
      continue;
    }
    const match = text.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?$/);
    if (!match) throw new Error(`line ${at + 1}: expected "key: value"`);
    const [, key, rest = ''] = match;
    if (key in value) throw new Error(`line ${at + 1}: duplicate key "${key}"`);
    at++;
    if (rest === '|' || rest === '|-') {
      const body = [];
      let inner = null;
      while (at < lines.length && (!lines[at].trim() || indentOf(lines[at]) > indent)) {
        if (lines[at].trim() && inner === null) inner = indentOf(lines[at]);
        body.push(lines[at].slice(inner || 0));
        at++;
      }
      value[key] = body.join('\n').replace(/\s+$/, '') + (rest === '|' ? '\n' : '');
    } else if (rest.trim()) {
      value[key] = scalar(rest);
    } else {
      [value[key], at] = block(lines, at, indent + 2);
    }
  }
  return [value, at];
}

function parseYaml(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const [value, at] = block(lines, 0, 0);
  if (lines.slice(at).some(line => !isBlank(line))) throw new Error(`line ${at + 1}: could not be read`);
  return value || {};
}

// ---- what a case may say ----

// Each check takes the model's parsed answer and the expected value, and
// returns '' when it holds or a short reason when it does not.
const count = list => (Array.isArray(list) ? list.length : 0);
const CHECKS = {
  find: {
    habits: (a, n) => (count(a.habits) === n ? '' : `${count(a.habits)} habits, expected ${n}`),
    skills: (a, n) => (count(a.skills) === n ? '' : `${count(a.skills)} skills, expected ${n}`),
    skill_update: (a, name) => ((a.skills || []).some(s => s.update === name) ? '' : `no skill with "update": "${name}"`),
    skill_new: (a, yes) => ((a.skills || []).some(s => !s.update) === yes ? '' : `new skill: expected ${yes}`),
    broken_min: (a, n) => (count(a.broken) >= n ? '' : `${count(a.broken)} broken rules, expected at least ${n}`),
    broken_habit: (a, id) => ((a.broken || []).some(b => b.habit === id) ? '' : `no broken rule for habit ${id}`),
    broken_skill: (a, name) => ((a.broken || []).some(b => b.skill === name) ? '' : `no broken rule for skill ${name}`),
    broken_check: (a, yes) => ((a.broken || []).some(b => b.check && b.check.trim()) === yes ? '' : 'no automatic check proposed'),
    proposals: (a, n) => (count(a.proposals) === n ? '' : `${count(a.proposals)} proposals, expected ${n}`),
    proposal_for: (a, name) => ((a.proposals || []).some(p => p.skill === name) ? '' : `no proposal for skill "${name}"`),
  },
  group: {
    same_group: (a, names) => ((a.groups || []).some(g => names.every(name => (g.skills || []).includes(name))) ? '' : `no group holds all of ${names.join(', ')}`),
    not_grouped: (a, names) => {
      const grouped = names.filter(name => (a.groups || []).some(g => (g.skills || []).includes(name)));
      return grouped.length ? `grouped although without a twin: ${grouped.join(', ')}` : '';
    },
    groups_min: (a, n) => (count(a.groups) >= n ? '' : `${count(a.groups)} groups, expected at least ${n}`),
  },
  check: {
    action_in: (a, list) => (list.includes(a.action) ? '' : `action "${a.action}", expected one of ${list.join(', ')}`),
    verdict_in: (a, list) => (list.includes(a.verdict) ? '' : `verdict "${a.verdict}", expected one of ${list.join(', ')}`),
    simplify: (a, yes) => (Boolean(a.simplify && a.simplify.trim()) === yes ? '' : `"simplify" ${yes ? 'is empty' : 'is not empty'}`),
    fix_named: (a, yes) => (Boolean((a.simplify || a.change || '').trim()) === yes ? '' : 'neither "simplify" nor "change" names a fix'),
  },
};

const TYPES = { boolean: v => typeof v === 'boolean', number: v => Number.isInteger(v) && v >= 0, string: v => typeof v === 'string' && v, list: v => Array.isArray(v) && v.length };
const EXPECT_TYPES = {
  habits: 'number', skills: 'number', skill_update: 'string', skill_new: 'boolean', broken_min: 'number', broken_habit: 'string', broken_skill: 'string',
  broken_check: 'boolean', action_in: 'list', verdict_in: 'list', simplify: 'boolean', fix_named: 'boolean',
  proposals: 'number', proposal_for: 'string', same_group: 'list', not_grouped: 'list', groups_min: 'number',
};

// "name: description" for a skill of ours, "name [not ours, where]: description"
// for one written by hand or from a plugin ("plugin:name").
const SKILL_LINE = /^([a-z0-9-]+(?::[a-z0-9-]+)?)(?: \[not ours, ([^\]]+)\])?: (.+)$/;
// A line for the group prompt: "name [ours|not ours] (where): description".
const GROUP_LINE = /^([a-z0-9-]+(?::[a-z0-9-]+)?) \[(ours|not ours)\] \(([^)]+)\): (.+)$/;

function validate(item, file) {
  const errors = [];
  const need = (cond, text) => { if (!cond) errors.push(text); };
  const base = path.basename(file, '.yaml');
  need(item.name === base, `"name" must be "${base}", the file name`);
  need(typeof item.about === 'string' && item.about, '"about" says what the case tests');
  need(['find', 'check', 'group'].includes(item.prompt), '"prompt" is find, check or group');
  if (item.prompt === 'group') {
    need(Array.isArray(item.skills) && item.skills.length >= 2, '"skills" lists at least 2 skills');
    for (const line of item.skills || []) need(GROUP_LINE.test(line), `skills: "${line}" is not "name [ours|not ours] (where): description"`);
  } else {
    need(typeof item.conversation === 'string' && /^(USER|CLAUDE|TOOL|RESULT|ERROR|COMMAND)/m.test(item.conversation), '"conversation" is a block of USER:/CLAUDE:/TOOL: lines');
  }
  need(item.expect && typeof item.expect === 'object' && Object.keys(item.expect).length, '"expect" names at least one check');
  const allowed = CHECKS[item.prompt] || {};
  for (const [key, value] of Object.entries(item.expect || {})) {
    if (!allowed[key]) errors.push(`expect.${key} is not a check of the ${item.prompt} prompt (known: ${Object.keys(allowed).join(', ')})`);
    else if (!TYPES[EXPECT_TYPES[key]](value)) errors.push(`expect.${key} must be a ${EXPECT_TYPES[key]}`);
  }
  if (item.prompt === 'find') {
    const ctx = item.context || {};
    for (const key of Object.keys(ctx)) need(['habits', 'memory', 'skills'].includes(key), `context.${key} is not known (habits, memory, skills)`);
    for (const line of ctx.habits || []) need(/^H\d+( \(saved\))?: .+/.test(line), `context.habits: "${line}" is not "H1: text" or "H1 (saved): text"`);
    for (const line of ctx.skills || []) need(SKILL_LINE.test(line), `context.skills: "${line}" is not "name: description" or "name [not ours, where]: description"`);
  }
  if (item.prompt === 'check') {
    const skill = item.skill || {};
    need(typeof skill.name === 'string' && typeof skill.description === 'string', '"skill" has a name and a description');
    need(typeof skill.body === 'string' && skill.body.includes('## Steps'), 'skill.body has a "## Steps" part');
    for (const line of item.checks || []) need(/^(helped|partly|did_not_help|not_a_test), (keep|rewrite|remove): .+/.test(line), `checks: "${line}" is not "verdict, action: reason"`);
  }
  return errors;
}

function loadCases(names) {
  const files = fs.readdirSync(CASES_DIR).filter(name => name.endsWith('.yaml')).sort();
  const cases = [];
  const problems = [];
  for (const name of files) {
    const file = path.join(CASES_DIR, name);
    let item;
    try {
      item = parseYaml(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
      continue;
    }
    for (const error of validate(item, file)) problems.push(`${name}: ${error}`);
    if (!names.length || names.includes(item.name)) cases.push(item);
  }
  return { cases, problems, total: files.length };
}

// ---- one real run ----

function input(item) {
  if (item.prompt === 'find') {
    const ctx = item.context || {};
    const habits = (ctx.habits || []).map(line => {
      const [, id, saved, text] = line.match(/^(H\d+)( \(saved\))?: (.+)$/);
      return { id, text, saved: saved ? { global: true, projects: {} } : { global: false, projects: {} } };
    });
    const skills = (ctx.skills || []).map(line => {
      const [, name, where, description] = line.match(SKILL_LINE);
      return { name, description, ours: !where, where };
    });
    return model.findInput(item.conversation, { habits, memory: ctx.memory || [], skills });
  }
  if (item.prompt === 'group') {
    return model.groupInput(item.skills.map(line => {
      const [, name, mark, where, description] = line.match(GROUP_LINE);
      return { name, ours: mark === 'ours', where, description };
    }));
  }
  const checks = (item.checks || []).map((line, n) => {
    const [, verdict, action, reason] = line.match(/^(\w+), (\w+): (.+)$/);
    return { at: Date.UTC(2026, 0, 1 + n), verdict, action, reason };
  });
  return model.checkInput({ skill: item.skill, checks, conversation: item.conversation });
}

function ask(item, options) {
  const name = item.prompt === 'check' ? options.strong : 'haiku';
  const args = [
    '-p', '--model', name, '--system-prompt', model.INSTRUCTIONS[item.prompt],
    '--no-session-persistence', '--disable-slash-commands', '--strict-mcp-config',
    '--settings', '{"disableAllHooks":true}', '--tools', '', '--output-format', 'json',
  ];
  const result = spawnSync(options.bin, args, {
    input: input(item), encoding: 'utf8', cwd: os.tmpdir(), timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, [model.CHILD_FLAG]: '1' },
  });
  if (result.error || result.status !== 0) return { error: `claude failed: ${(result.error && result.error.message) || String(result.stderr).slice(0, 200)}`, cost: 0 };
  let wrapped;
  try {
    wrapped = JSON.parse(result.stdout);
  } catch (_) {
    return { error: 'claude gave no JSON', cost: 0 };
  }
  const cost = typeof wrapped.total_cost_usd === 'number' ? wrapped.total_cost_usd : 0;
  const answer = model.firstObject(String(wrapped.result || ''));
  return answer ? { answer, cost } : { error: `no JSON object in the answer: ${String(wrapped.result).slice(0, 200)}`, cost };
}

function main() {
  const argv = process.argv.slice(2);
  const onlyCheck = argv.includes('--check');
  const names = argv.filter(arg => !arg.startsWith('--'));
  const { cases, problems, total } = loadCases(names);
  if (problems.length) {
    for (const problem of problems) console.log(`not ok  ${problem}`);
    process.exitCode = 1;
    return;
  }
  if (names.length && cases.length !== names.length) {
    console.log(`unknown case: ${names.filter(name => !cases.some(item => item.name === name)).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  if (onlyCheck) {
    console.log(`${total} cases are well formed`);
    return;
  }
  const options = { bin: process.env.SELF_LEARN_CLAUDE_BIN || 'claude', strong: process.env.SELF_LEARN_EVAL_MODEL || 'opus' };
  let passed = 0;
  let cost = 0;
  for (const item of cases) {
    const result = ask(item, options);
    cost += result.cost;
    const failures = result.error ? [result.error]
      : Object.entries(item.expect).map(([key, want]) => CHECKS[item.prompt][key](result.answer, want)).filter(Boolean);
    if (!failures.length) passed++;
    console.log(`${failures.length ? 'FAIL' : 'ok  '}  ${item.name}  ($${result.cost.toFixed(4)})${failures.length ? `\n      ${failures.join('\n      ')}` : ''}`);
    if (failures.length && result.answer) console.log(`      answer: ${JSON.stringify(result.answer)}`);
  }
  console.log(`\n${passed} of ${cases.length} passed, cost $${cost.toFixed(4)} (as Claude Code reports it, at list prices)`);
  if (passed !== cases.length) process.exitCode = 1;
}

if (require.main === module) main();

module.exports = { parseYaml, validate };
