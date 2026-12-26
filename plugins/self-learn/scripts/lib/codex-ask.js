'use strict';

// One question to a model through Codex, for a session that runs in Codex: it
// uses the user's own Codex login, as "claude -p" uses the Claude one. The copies
// of this file in the plugins are identical; the repository's validator checks it.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// Returns the answer, or '' when there is none. Never throws.
//   effort     how long the model may think: low, medium, high
//   model      '' for the model the user has set in Codex
//   childFlag  the variable that tells our own hooks to do nothing
function askCodex(instructions, input, { bin = 'codex', model = '', effort = 'low', timeoutMs, childFlag } = {}) {
  let dir = '';
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-codex-'));
    const answer = path.join(dir, 'answer.txt');
    const args = [
      'exec',
      '--ephemeral', // keep the helper out of the list of sessions
      '--skip-git-repo-check',
      '--sandbox', 'read-only',
      '--disable', 'hooks',
      '--disable', 'plugins', // and so no MCP servers of plugins
      '-c', `model_reasoning_effort="${effort}"`,
      ...(model ? ['--model', model] : []),
      '--output-last-message', answer,
      '-',
    ];
    const result = spawnSync(bin, args, {
      input: `${instructions}\n\nAnswer from the text below only. Run no commands and open no files.\n\n<input>\n${input}\n</input>\n`,
      encoding: 'utf8',
      cwd: dir, // not the project: its instruction files are not needed
      env: { ...process.env, ...(childFlag ? { [childFlag]: '1' } : {}) },
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    if (result.error || result.status !== 0) return '';
    return fs.readFileSync(answer, 'utf8').trim();
  } catch (_) {
    return '';
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { askCodex };
