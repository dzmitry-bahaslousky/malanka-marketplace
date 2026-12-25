'use strict';

// Runs the hook the way Claude Code does: a new program, the event on input.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
let nextId = 0;

const user = (text, more = {}) => ({ type: 'user', uuid: `u${++nextId}`, timestamp: new Date().toISOString(), message: { content: text }, ...more });
const call = (name, input, id = `t${++nextId}`) => ({ type: 'assistant', uuid: `a${++nextId}`, message: { content: [{ type: 'tool_use', id, name, input }] } });
const result = (id, isError) => ({ type: 'user', uuid: `r${++nextId}`, message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] } });
const edit = (file = '/p/a.md', id) => call('Edit', { file_path: file }, id);

function session() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-yourself-test-'));
  const transcript = path.join(dir, 'session.jsonl');
  return {
    dir,
    transcript,
    write: records => fs.writeFileSync(transcript, records.map(r => JSON.stringify(r)).join('\n')),
    stop(event = {}, env = {}) {
      const run = spawnSync('node', [HOOK], {
        input: typeof event === 'string' ? event : JSON.stringify({ session_id: 's1', transcript_path: transcript, stop_hook_active: false, ...event }),
        encoding: 'utf8',
        env: { ...process.env, VERIFY_YOURSELF: '', CLAUDE_PLUGIN_DATA: path.join(dir, 'data'), ...env },
      });
      assert.strictEqual(run.status, 0, run.stderr);
      return run.stdout ? JSON.parse(run.stdout) : null;
    },
  };
}

test('a change is checked once per request, and again for the next request', () => {
  const s = session();
  const records = [user('fix it'), edit('/p/one.md')];
  s.write(records);
  const first = s.stop();
  assert.strictEqual(first.decision, 'block');
  assert.match(first.reason, /file \/p\/one\.md/);
  assert.strictEqual(s.stop(), null);

  // Hook feedback and notices are not new requests.
  records.push(user('Stop hook feedback: ...', { isMeta: true }), edit());
  records.push(user('<task-notification>', { origin: { kind: 'task-notification' }, promptSource: 'system' }), edit());
  s.write(records);
  assert.strictEqual(s.stop(), null);

  records.push(user('thanks, what is next?'));
  s.write(records);
  assert.strictEqual(s.stop(), null);

  records.push(user('now the second file'), edit('/p/two.md'));
  s.write(records);
  const second = s.stop();
  assert.match(second.reason, /two\.md/);
  assert.doesNotMatch(second.reason, /one\.md/);
});

test('silent when nothing changed', () => {
  const s = session();
  s.write([user('what does it do?'), call('Read', { file_path: '/p/a.md' }), call('Bash', { command: 'git log' })]);
  assert.strictEqual(s.stop(), null);
});

test('a refused or failed call is not a change', () => {
  const s = session();
  s.write([user('fix it'), edit('/p/a.md', 'x1'), result('x1', true)]);
  assert.strictEqual(s.stop(), null);
});

test('silent while Claude continues because of a hook, helpers run, or it is switched off', () => {
  const s = session();
  s.write([user('fix it'), edit()]);
  assert.strictEqual(s.stop({ stop_hook_active: true }), null);
  assert.strictEqual(s.stop({ background_tasks: [{ type: 'subagent', status: 'running' }] }), null);
  assert.strictEqual(s.stop({}, { VERIFY_YOURSELF: 'off' }), null);
  assert.ok(s.stop({ background_tasks: [{ type: 'shell', status: 'running' }] }));
});

test('changes made by a helper count', () => {
  const s = session();
  s.write([user('fix it', { timestamp: '2020-01-01T00:00:00Z' }), call('Agent', {})]);
  const helpers = path.join(s.dir, 'session', 'subagents');
  fs.mkdirSync(helpers, { recursive: true });
  fs.writeFileSync(path.join(helpers, 'agent-1.jsonl'), [
    { ...edit('/p/before.md'), timestamp: '2019-01-01T00:00:00Z' },
    { ...edit('/p/helper.md'), timestamp: '2020-01-01T00:01:00Z' },
  ].map(r => JSON.stringify(r)).join('\n'));
  const { reason } = s.stop();
  assert.match(reason, /helper\.md/);
  assert.doesNotMatch(reason, /before\.md/);
});

test('its own failure never holds Claude back', () => {
  const s = session();
  assert.strictEqual(s.stop('not json'), null);
  assert.strictEqual(s.stop({ transcript_path: '/missing.jsonl' }), null);
  s.write([user('fix it'), edit()]);
  fs.writeFileSync(path.join(s.dir, 'file'), '');
  // The mark cannot be saved: no check, because it could repeat forever.
  assert.strictEqual(s.stop({}, { CLAUDE_PLUGIN_DATA: path.join(s.dir, 'file', 'x') }), null);
});
