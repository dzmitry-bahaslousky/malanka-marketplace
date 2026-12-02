#!/usr/bin/env node
'use strict';

// Entry point for every guardrails hook. Usage: node hook.js <pre|post|reset>
//   pre    before a tool runs: may deny the call
//   post   after a search finished: remember what was searched for
//   reset  the user sent a message, or the conversation was summarized:
//          forget the searches, they describe an older state of the work
//
// Failure rule: a check that cannot read the whole request denies it, because
// it cannot know the request is safe. Any other failure of our own lets the
// work continue with a warning: a broken guardrail must not freeze the session.

const { loadConfig } = require('./lib/config');
const { loadState, saveState, removeOldStates, commandKey } = require('./lib/state');
const { findGitBypass, gitBypassMessage } = require('./lib/git-bypass');
const { findDangerous, dangerousMessage } = require('./lib/dangerous');
const { checkProtected, checkLook, searchTerms } = require('./lib/files');

const MAX_INPUT_BYTES = 1024 * 1024;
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

function deny(message) {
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

  if (enabled('DANGEROUS_COMMANDS')) {
    const why = findDangerous(command, config.dangerousCommands);
    if (!why) return;
    const state = loadState(data.session_id);
    const key = commandKey(command);
    if (state.commands.includes(key)) return; // already questioned: this is the retry
    state.commands.push(key);
    // If the record cannot be saved, the retry could never pass. Let it through.
    if (save(data.session_id, state)) deny(dangerousMessage(why));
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

  // A subagent works on a task its parent session already looked into.
  if (enabled('LOOK_BEFORE_EDIT') && !data.agent_id) {
    const state = loadState(data.session_id);
    const result = checkLook(filePath, projectDir, config, state);
    if (result.changed && !save(data.session_id, state)) return;
    if (result.deny) deny(result.deny);
  }
}

async function main() {
  const mode = process.argv[2];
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
    removeOldStates();
    return;
  }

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
    if (config.problem) warn(config.problem);
    if (data.tool_name === 'Bash') preBash(data, config);
    else if (EDIT_TOOLS.has(data.tool_name)) preEdit(data, config, projectDir);
  }
}

main().catch(err => {
  warn(`internal error, the call is not checked: ${err && err.message}`);
  process.exit(0);
});
