'use strict';

// The project's own rules: "rules" in .claude/guardrails.json. A rule says what
// is touched (files or commands), how strict to be, and what to tell Claude:
//
//   { "name": "tests",
//     "when": { "files": ["test"], "except": [], "change": "existing" },
//     "do": "explain",
//     "say": "Fix the code, not the test." }
//
//   block    refuse every time
//   explain  refuse once per file or command and user message, ask for the reason;
//            a rule without "do" works this way
//   report   let it through, and name it when the work is finished

const { matchesAny } = require('./glob');
const { walkCommands } = require('./shell');

const LEVELS = ['block', 'explain', 'report']; // strictest first
const DEFAULT_LEVEL = 'explain';
const CHANGES = ['any', 'existing', 'new'];
const RULE_KEYS = ['name', 'when', 'do', 'say'];
const WHEN_KEYS = ['files', 'except', 'change', 'commands'];

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isStringList(value) {
  return Array.isArray(value) && value.length > 0 && value.every(v => typeof v === 'string' && v.trim());
}

// Returns what is wrong with a rule, or null.
function ruleProblem(raw, names) {
  if (!isObject(raw)) return 'it must be an object';
  if (typeof raw.name !== 'string' || !raw.name.trim()) return 'it needs a "name"';
  if (names.has(raw.name)) return 'another rule has the same name';
  const unknown = Object.keys(raw).find(k => !RULE_KEYS.includes(k));
  if (unknown) return `unknown key "${unknown}"`;
  if (raw.do !== undefined && !LEVELS.includes(raw.do)) return `"do" must be one of ${LEVELS.join(', ')}`;
  if (raw.say !== undefined && typeof raw.say !== 'string') return '"say" must be text';
  if (!isObject(raw.when)) return 'it needs "when"';
  const { files, except, change, commands } = raw.when;
  const unknownWhen = Object.keys(raw.when).find(k => !WHEN_KEYS.includes(k));
  if (unknownWhen) return `unknown key "when.${unknownWhen}"`;
  if (files === undefined && commands === undefined) return '"when" needs "files" or "commands"';
  if (files !== undefined && !isStringList(files)) return '"when.files" must be a list of patterns';
  if (except !== undefined && !(Array.isArray(except) && except.every(v => typeof v === 'string'))) return '"when.except" must be a list of patterns';
  if (commands !== undefined && !isStringList(commands)) return '"when.commands" must be a list of regular expressions';
  if (change !== undefined && !CHANGES.includes(change)) return `"when.change" must be one of ${CHANGES.join(', ')}`;
  for (const text of commands || []) {
    try {
      new RegExp(text, 'i');
    } catch (err) {
      return `"${text}" is not a regular expression`;
    }
  }
  return null;
}

// Returns { rules, problems }. A rule with a mistake is left out and named in
// problems; the other rules keep working.
function readRules(raw) {
  if (raw === undefined) return { rules: [], problems: [] };
  if (!Array.isArray(raw)) return { rules: [], problems: ['"rules" must be a list, so no rule works'] };
  const rules = [];
  const problems = [];
  const names = new Set();
  raw.forEach((item, i) => {
    const problem = ruleProblem(item, names);
    const label = isObject(item) && typeof item.name === 'string' && item.name ? `"${item.name}"` : `number ${i + 1}`;
    if (problem) {
      problems.push(`rule ${label} is ignored: ${problem}`);
      return;
    }
    names.add(item.name);
    rules.push({
      name: item.name,
      level: item.do === undefined ? DEFAULT_LEVEL : item.do,
      say: (item.say || '').trim(),
      files: item.when.files || [],
      except: item.when.except || [],
      change: item.when.change || 'any',
      commands: (item.when.commands || []).map(text => new RegExp(text, 'i')),
    });
  });
  return { rules, problems };
}

function strictestFirst(rules) {
  return rules.slice().sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

// paths: the file as the patterns see it, relative to the project.
// kind: "new", "changed" or "deleted".
function rulesForFile(rules, paths, kind) {
  if (!paths.length) return [];
  return strictestFirst(
    rules.filter(rule => {
      if (rule.change === 'existing' && kind === 'new') return false;
      if (rule.change === 'new' && kind !== 'new') return false;
      return matchesAny(paths, rule.files) && !matchesAny(paths, rule.except);
    }),
  );
}

// Each simple command inside the line is compared on its own, as
// "name arg arg", so "^terraform destroy" also finds "cd infra && terraform destroy".
function rulesForCommand(rules, command) {
  if (!rules.some(rule => rule.commands.length)) return [];
  const parts = [];
  walkCommands(command, cmd => {
    parts.push([cmd.name, ...cmd.args].join(' '));
    return null;
  });
  return strictestFirst(rules.filter(rule => rule.commands.some(regex => parts.some(part => regex.test(part)))));
}

function blockMessage(rule, what) {
  return [
    `Blocked: ${what} falls under this project's rule "${rule.name}".`,
    rule.say,
    'Do the task in a way that respects this rule, and do not reach the same result another way, such as a terminal command. If the user asked for exactly this, tell them which rule stands in the way: they can do it themselves or change the rule.',
  ].filter(Boolean).join('\n');
}

function explainMessage(rule, what, short) {
  const head = [`Stopped once: ${what} falls under this project's rule "${rule.name}".`, rule.say];
  const body = short
    ? ["If the user's request calls for this, say why in your reply and send the same call again. If not, leave it as it is."]
    : [
        'Before you go on, write in your reply:',
        "1. The words of the user's request that call for this change. If there are none, do not make it: do the task another way, or ask the user.",
        '2. What this protects or checks now, and what it will no longer protect or check.',
        'Then send the same call again and it will pass. Name this change and its reason in your final answer.',
      ];
  return head.concat(body).filter(Boolean).join('\n');
}

module.exports = { readRules, rulesForFile, rulesForCommand, blockMessage, explainMessage };
