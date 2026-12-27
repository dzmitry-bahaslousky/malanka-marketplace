'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.join(__dirname, '..');

// Runs the hook as Codex does, on a session with these finished steps.
function stop(steps, root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-codex-'))) {
  const file = path.join(root, 'rollout.jsonl');
  const lines = [{ type: 'session_meta', payload: { id: 's', cwd: '/work' } }, ...steps.map(item => ({ timestamp: '2026-12-01T10:00:00Z', type: 'event_msg', payload: { type: 'item_completed', item } }))];
  fs.writeFileSync(file, lines.map(l => JSON.stringify(l)).join('\n'));
  const run = () => spawnSync('node', [path.join(PLUGIN, 'scripts', 'hook.js')], {
    input: JSON.stringify({ session_id: 's', transcript_path: file, cwd: '/work', stop_hook_active: false }),
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: root, PLUGIN_ROOT: PLUGIN, PLUGIN_DATA: '/x/verify-yourself-market' },
  }).stdout;
  return run;
}

const asks = text => ({ type: 'UserMessage', id: text, content: [{ type: 'text', text }] });
const runs = (command, exit = 0) => ({ type: 'CommandExecution', id: command, command: ['bash', '-lc', command], exit_code: exit });

test('a Codex session that changed something is sent back once', () => {
  const run = stop([asks('add a note'), { type: 'FileChange', id: 'f', status: 'completed', changes: { '/work/note.md': { type: 'add' } } }, runs('git push')]);
  const answer = JSON.parse(run());
  assert.strictEqual(answer.decision, 'block');
  assert.match(answer.reason, /file \/work\/note\.md/);
  assert.match(answer.reason, /command git push/);
  assert.strictEqual(run(), '');
});

test('reading, failed commands and changes of an earlier request do not count', () => {
  assert.strictEqual(stop([asks('one'), runs('git push'), asks('what is here?'), runs('ls'), runs('git commit -m x', 1)])(), '');
});
