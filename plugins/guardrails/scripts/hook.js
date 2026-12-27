#!/usr/bin/env node
'use strict';

// Entry point for every guardrails hook. Usage: node hook.js <pre|post|reset|finish>
//   pre    before a tool runs: may deny the call
//   post   after a search finished: remember what was searched for
//   reset  the user sent a message, or the conversation was summarized:
//          forget the searches, they describe an older state of the work.
//          A new message also takes a snapshot of the files the rules watch
//   finish Claude is about to finish: compare the watched files with the
//          snapshot, and have Claude name what changed
//
// Failure rule: a check that cannot read the whole request denies it, because
// it cannot know the request is safe. Any other failure of our own lets the
// work continue with a warning: a broken guardrail must not freeze the session.

const fs = require('fs');
const path = require('path');
const { loadConfig, CONFIG_PATH } = require('./lib/config');
const { loadState, saveState, loadSnapshot, saveSnapshot, removeOldStates, commandKey } = require('./lib/state');
const { findGitBypass, gitBypassMessage } = require('./lib/git-bypass');
const { findDangerous, dangerousMessage } = require('./lib/dangerous');
const { checkProtected, checkLook, searchTerms, pathsFor } = require('./lib/files');
const { rulesForFile, rulesForCommand, blockMessage, explainMessage } = require('./lib/rules');
const { takeSnapshot, compare } = require('./lib/snapshot');
const { prepare } = require('./lib/codex-settings');
const { filesInPatch } = require('./lib/codex-session');

const MAX_INPUT_BYTES = 1024 * 1024;
const MAX_REPORTS = 3; // per user message, so that finishing can never loop
const MAX_NAMED = 20;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

function enabled(option) {
  return process.env[`CLAUDE_PLUGIN_OPTION_${option}`] !== 'false';
}

function readInput() {
  return new Promise(resolve => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    process.stdin.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_INPUT_BYTES) tooBig = true;
      else chunks.push(chunk);
    });
    process.stdin.on('end', () => resolve({ tooBig, text: Buffer.concat(chunks).toString('utf8') }));
    process.stdin.on('error', () => resolve({ tooBig: false, text: '' }));
  });
}

// While a patch is checked, the refusals of its files are collected here and given
// as one answer (see prePatch).
let collected = null;

function deny(message) {
  if (collected) return void collected.push(message);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: message,
      },
    }),
  );
}

function warn(message) {
  process.stderr.write(`guardrails: ${message}\n`);
}

function save(sessionId, state) {
  if (!saveState(sessionId, state)) {
    warn('could not save the session record, so checks that need it are skipped. Set CLAUDE_PLUGIN_DATA to a writable folder.');
    return false;
  }
  return true;
}

function preBash(data, config) {
  const command = data.tool_input && data.tool_input.command;
  if (typeof command !== 'string') return;

  if (enabled('GIT_BYPASS')) {
    const reason = findGitBypass(command);
    if (reason) return deny(gitBypassMessage(reason));
  }

  const rules = enabled('RULES') ? rulesForCommand(config.rules, command) : [];
  const reported = rules.filter(rule => rule.level !== 'block');
  if (rules.length) {
    const what = 'this command';
    if (rules[0].level === 'block') return deny(blockMessage(rules[0], what));
    const state = loadState(data.session_id);
    const rule = rules.find(r => r.level === 'explain' && !state.explained.includes(`${r.name}\n${commandKey(command)}`));
    if (rule) {
      const short = state.explained.length > 0;
      state.explained.push(`${rule.name}\n${commandKey(command)}`);
      if (save(data.session_id, state)) return deny(explainMessage(rule, what, short));
    }
  }

  if (enabled('DANGEROUS_COMMANDS')) {
    const why = findDangerous(command, config.dangerousCommands);
    const state = loadState(data.session_id);
    const key = commandKey(command);
    // Already questioned means this is the retry.
    if (why && !state.commands.includes(key)) {
      state.commands.push(key);
      // If the record cannot be saved, the retry could never pass. Let it through.
      if (save(data.session_id, state)) return deny(dangerousMessage(why));
    }
  }

  if (reported.length) {
    const state = loadState(data.session_id);
    for (const rule of reported) {
      const line = `${rule.name}: ${command.trim().split('\n')[0].slice(0, 160)}`;
      if (!state.ran.includes(line)) state.ran.push(line);
    }
    save(data.session_id, state);
  }
}

function preEdit(data, config, projectDir) {
  const input = data.tool_input || {};
  const filePath = input.file_path || input.notebook_path;
  if (typeof filePath !== 'string' || !filePath) return;

  if (enabled('PROTECTED_FILES')) {
    const message = checkProtected(filePath, projectDir, config);
    if (message) return deny(message);
  }

  const state = loadState(data.session_id);
  const messages = [];
  let changed = false;

  if (enabled('RULES') && config.rules.length) {
    const { abs, forms, shown } = pathsFor(filePath, projectDir);
    const inside = forms.filter(form => !path.isAbsolute(form)); // rules are about this project's files
    // A file Claude created for this request stays new until the request is done.
    const isNew = !fs.existsSync(abs) || state.created.includes(abs);
    if (isNew && !state.created.includes(abs)) {
      state.created.push(abs);
      changed = true;
    }
    const rules = rulesForFile(config.rules, inside, isNew ? 'new' : 'changed');
    if (rules.length && rules[0].level === 'block') return deny(blockMessage(rules[0], shown));
    const rule = rules.find(r => r.level === 'explain' && !state.explained.includes(`${r.name}\n${abs}`));
    if (rule) {
      messages.push(explainMessage(rule, shown, state.explained.length > 0));
      // One stop per file, also when several rules ask.
      for (const r of rules) state.explained.push(`${r.name}\n${abs}`);
      changed = true;
    }
  }

  // A subagent works on a task its parent session already looked into.
  if (enabled('LOOK_BEFORE_EDIT') && !data.agent_id) {
    const result = checkLook(filePath, projectDir, config, state);
    if (result.changed) changed = true;
    if (result.deny) messages.push(result.deny);
  }
  if (changed && !save(data.session_id, state)) return;
  if (messages.length) deny(messages.join('\n\n'));
}

// Codex changes files with a patch, which can touch several files at once. Each is
// checked like an edit of its own, and all refusals come as one answer. A patch with
// a protected file can never pass, so then the other questions are not asked.
function prePatch(data, config, projectDir) {
  const patch = data.tool_input && data.tool_input.command;
  const files = [...new Set(filesInPatch(patch).map(({ file }) => path.resolve(data.cwd || projectDir, file)))];
  if (enabled('PROTECTED_FILES')) {
    for (const file of files) {
      const message = checkProtected(file, projectDir, config);
      if (message) return deny(message);
    }
  }
  collected = [];
  for (const file of files) preEdit({ ...data, tool_input: { file_path: file } }, config, projectDir);
  const messages = collected;
  collected = null;
  if (messages.length) deny(messages.join('\n\n'));
}

// The rules whose files are compared at the end. The protected files and the
// project's own guardrails file belong to them: a terminal command can change
// both without passing the checks on edits.
function watchedRules(config) {
  const rules = config.rules.filter(rule => rule.files.length);
  const own = (name, files) => ({ name, level: 'block', say: '', files, except: [], change: 'existing', commands: [] });
  if (enabled('PROTECTED_FILES') && config.protectedFiles.length) rules.push(own('protectedFiles', config.protectedFiles));
  if (rules.length) rules.push(own('guardrails settings', [CONFIG_PATH]));
  return rules;
}

function startRequest(data, projectDir) {
  const config = loadConfig(projectDir);
  const state = loadState(data.session_id);
  const before = loadSnapshot(data.session_id);
  // The user wrote while Claude was still working: it is one piece of work, so
  // the older snapshot stays, and so does what was already explained.
  const sameWork = Boolean(before && !before.finished);
  if (!sameWork) {
    state.explained = [];
    state.created = [];
    state.ran = [];
  }
  const news = config.problems.filter(problem => !state.problems.includes(problem));
  state.problems = config.problems;
  saveState(data.session_id, state);

  if (enabled('RULES') && !sameWork) {
    const rules = watchedRules(config);
    if (rules.length || before || config.rules.length) {
      const { files, full } = takeSnapshot(projectDir, rules);
      if (!full) news.push(`${CONFIG_PATH}: the rules match too many files, so the check at the end does not see all of them. Narrow the patterns.`);
      saveSnapshot(data.session_id, { files, watched: rules.map(plainRule), finished: false, reported: '', times: 0 });
    }
  }
  if (news.length) {
    process.stdout.write(
      JSON.stringify({
        systemMessage: `guardrails: ${news.join('; ')}`,
        hookSpecificOutput: {
          hookEventName: 'UserPromptSubmit',
          additionalContext: `The guardrails plugin found a problem in this project's settings. The user should hear about it in your answer: ${news.join('; ')}`,
        },
      }),
    );
  }
}

// The snapshot keeps its own rules: a rule deleted during the work still counts.
function plainRule(rule) {
  return { name: rule.name, level: rule.level, files: rule.files, except: rule.except, change: rule.change };
}

const KIND_WORDS = { new: 'added', changed: 'changed', deleted: 'deleted' };

function finish(data, projectDir) {
  const snapshot = loadSnapshot(data.session_id);
  if (!snapshot || !enabled('RULES')) return;
  const rules = Array.isArray(snapshot.watched) ? snapshot.watched : [];
  const changes = compare(snapshot.files, takeSnapshot(projectDir, rules).files, rules);
  const { ran } = loadState(data.session_id);
  const lines = changes
    .map(c => `- ${c.path}: ${KIND_WORDS[c.kind]} (rule "${c.rule}")`)
    .concat(ran.map(line => `- command, rule ${line}`));
  const signature = commandKey(lines.join('\n'));
  const isNews = lines.length > 0 && signature !== snapshot.reported && snapshot.times < MAX_REPORTS;
  snapshot.finished = true;
  if (isNews) {
    snapshot.reported = signature;
    snapshot.times += 1;
  }
  if (!saveSnapshot(data.session_id, snapshot) || !isNews) return;

  const shown = lines.slice(0, MAX_NAMED);
  if (lines.length > MAX_NAMED) shown.push(`- and ${lines.length - MAX_NAMED} more`);
  const output = { systemMessage: `guardrails: touched under this project's rules:\n${shown.join('\n')}` };
  // An answer that already names every file needs no second round.
  const answer = String(data.last_assistant_message || '');
  const named = !ran.length && changes.every(c => answer.includes(path.posix.basename(c.path)));
  if (!named) {
    output.decision = 'block';
    output.reason = [
      "Before you finish: this was touched since the user's message, and this project's rules watch it.",
      ...shown,
      "Check each against the user's request. Undo your own change if the request does not call for it, unless undoing could lose someone else's work: then ask.",
      'Then give your complete final answer again, and name in it each of these that stays, with the reason. If you did not make a change yourself, say so.',
    ].join('\n');
  }
  process.stdout.write(JSON.stringify(output));
}

async function main() {
  const mode = process.argv[2];
  prepare(); // settings and data folder, when this runs in Codex
  const { tooBig, text } = await readInput();

  let data = null;
  if (!tooBig) {
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = null;
    }
  }
  if (!data || typeof data !== 'object') {
    if (mode === 'pre') {
      process.stderr.write(
        tooBig
          ? 'guardrails: this request is larger than 1 MB, so it cannot be checked and is refused. Split it into smaller steps.\n'
          : 'guardrails: the request could not be read, so it cannot be checked and is refused.\n',
      );
      process.exit(2);
    }
    return;
  }

  const projectDir = process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd();

  if (mode === 'reset') {
    const state = loadState(data.session_id);
    // The maxDenials budget is per request: a new message from the user starts
    // a new count. Compaction is not a new request, so it keeps the count.
    const newRequest = data.hook_event_name === 'UserPromptSubmit';
    if (state.searches.length || (newRequest && state.denials)) {
      state.searches = [];
      if (newRequest) state.denials = 0;
      saveState(data.session_id, state);
    }
    if (newRequest) startRequest(data, projectDir);
    removeOldStates();
    return;
  }

  if (mode === 'finish') return finish(data, projectDir);

  if (mode === 'post') {
    if (!enabled('LOOK_BEFORE_EDIT') || data.agent_id) return;
    const terms = searchTerms(data.tool_name, data.tool_input || {});
    if (!terms.length) return;
    const state = loadState(data.session_id);
    state.searches.push(...terms);
    saveState(data.session_id, state);
    return;
  }

  if (mode === 'pre') {
    const config = loadConfig(projectDir);
    for (const problem of config.problems) warn(problem);
    if (data.tool_name === 'Bash') preBash(data, config);
    else if (EDIT_TOOLS.has(data.tool_name)) preEdit(data, config, projectDir);
    else if (data.tool_name === 'apply_patch') prePatch(data, config, projectDir);
  }
}

main().catch(err => {
  warn(`internal error, the call is not checked: ${err && err.message}`);
  process.exit(0);
});
