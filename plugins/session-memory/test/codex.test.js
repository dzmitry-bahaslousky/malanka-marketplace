'use strict';

// The same hook program as Codex starts it: other variables, another session
// format, and the notes in the folder that Claude Code uses.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { asClaude, filesInPatch, sessionInfo } = require('../scripts/lib/codex-session');

const PLUGIN = path.join(__dirname, '..');
const HOOK = path.join(PLUGIN, 'scripts', 'hook.js');
const SUMMARY = ['Description', 'Keys', 'Goal', 'Decisions', 'What failed, and why', 'Open problems', 'Next step'].map(h => `### ${h}\nwebhook.ts`).join('\n');

const line = (type, payload) => JSON.stringify({ timestamp: '2026-12-01T10:00:00Z', type, payload });
const step = item => line('event_msg', { type: 'item_completed', item });
const says = (type, text) => step({ type, id: 'm', content: [{ type: 'text', text }] });

function setup() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'session-memory-codex-')));
  const project = path.join(root, 'shop');
  fs.mkdirSync(project);
  const session = path.join(root, 'rollout.jsonl');
  fs.writeFileSync(session, [
    line('session_meta', { id: 'c1', cwd: project, source: 'exec' }),
    line('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>' }] }),
    says('UserMessage', 'fix the payment webhook'),
    says('AgentMessage', 'The webhook arrives too early.'),
    step({ type: 'CommandExecution', id: 'a', command: ['/bin/bash', '-lc', 'make test'], aggregated_output: '1 failed', exit_code: 1, status: 'failed' }),
    step({ type: 'FileChange', id: 'b', status: 'completed', changes: { [path.join(project, 'src', 'webhook.ts')]: { type: 'update' } } }),
    says('UserMessage', 'and the test'),
    says('UserMessage', 'commit it'),
    '{"half a li',
  ].join('\n'));
  const bin = path.join(root, 'fake-codex.js');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify({ args, input: fs.readFileSync(0, 'utf8'), child: process.env.SESSION_MEMORY_CHILD }));
fs.writeFileSync(args[args.indexOf('--output-last-message') + 1], ${JSON.stringify(SUMMARY)});
`, { mode: 0o755 });
  return { root, project, session, bin, log: path.join(root, 'call.json'), notes: path.join(root, '.claude', 'plugins', 'data', 'session-memory-market', 'notes') };
}

function run(env, args, event, extra = {}) {
  return spawnSync('node', [HOOK, ...args], {
    input: typeof event === 'string' ? event : JSON.stringify(event),
    encoding: 'utf8',
    cwd: env.project,
    env: {
      PATH: process.env.PATH, HOME: env.root, PLUGIN_ROOT: PLUGIN, FAKE_LOG: env.log, SESSION_MEMORY_CODEX_BIN: env.bin,
      PLUGIN_DATA: path.join(env.root, '.codex', 'plugins', 'data', 'session-memory-market'), ...extra,
    },
  });
}

const event = (env, id, more = {}) => ({ session_id: id, transcript_path: env.session, cwd: env.project, ...more });

test('a Codex session gets notes in the folder Claude Code uses, and a Claude session is told about it', () => {
  const env = setup();
  assert.strictEqual(run(env, ['stop'], event(env, 'c1')).stderr, '');
  const text = fs.readFileSync(path.join(env.notes, 'c1.md'), 'utf8');
  assert.match(text, /- fix the payment webhook/);
  assert.match(text, /- src\/webhook\.ts/);
  assert.doesNotMatch(text, /environment_context/);

  const claude = run(env, ['start'], { session_id: 'later', source: 'startup', cwd: env.project }, { PLUGIN_ROOT: '', CLAUDE_PLUGIN_DATA: path.dirname(env.notes) });
  assert.match(claude.stdout, /· Codex ·/);
  assert.match(claude.stdout, /c1\.md/);
});

test('the summary of a Codex session is written through Codex, with our hooks told to do nothing', () => {
  const env = setup();
  run(env, ['stop'], event(env, 'c1'));
  run(env, ['summarize', 'c1', env.session], '');
  const call = JSON.parse(fs.readFileSync(env.log, 'utf8'));
  assert.ok(call.args.includes('--ephemeral'));
  assert.strictEqual(call.child, '1');
  assert.match(call.input, /ERROR: 1 failed/);
  assert.match(fs.readFileSync(path.join(env.notes, 'c1.md'), 'utf8'), /### Goal\nwebhook\.ts/);
});

test('a handoff without an id goes to the session Codex names', () => {
  const env = setup();
  const saved = run(env, ['handoff', ''], '### Goal\nship it', { CODEX_THREAD_ID: 'c9' });
  assert.match(saved.stdout, /c9\.md/);
});

test('settings: the Codex file wins over the settings given to Claude Code', () => {
  const env = setup();
  run(env, ['stop'], event(env, 'c1'));
  const start = () => run(env, ['start'], { session_id: 'n', source: 'startup', cwd: env.project }).stdout;
  assert.match(start(), /c1\.md/);
  fs.writeFileSync(path.join(env.root, '.claude', 'settings.json'), JSON.stringify({ pluginConfigs: { 'session-memory@market': { options: { auto_load_last_session: false } } } }));
  assert.strictEqual(start(), '');
  const own = path.join(env.root, '.config', 'malanka-marketplace');
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, 'session-memory.json'), '{"auto_load_last_session": true}');
  assert.match(start(), /c1\.md/);
});

test('the session reader: skills read, skills named, failed changes, helper sessions', () => {
  const text = [
    line('session_meta', { id: 'x', cwd: '/w', source: { subagent: { other: 'guardian' } } }),
    says('UserMessage', 'use $git:commit and echo $HOME, costs $5'),
    step({ type: 'CommandExecution', id: 'a', command: ['bash', '-lc', 'cat s'], exit_code: 0, parsed_cmd: [{ type: 'read', cmd: 'cat /h/.codex/plugins/cache/m/git/2.0.1/skills/commit/SKILL.md' }] }),
    step({ type: 'FileChange', id: 'b', status: 'failed', changes: { '/w/a': { type: 'add' } } }),
  ].join('\n');
  const records = asClaude(text).split('\n').map(l => JSON.parse(l));
  assert.deepStrictEqual(records.filter(r => /command-name/.test(r.message.content)).map(r => r.message.content), ['<command-name>/git:commit</command-name>']);
  const parts = records.flatMap(r => (Array.isArray(r.message.content) ? r.message.content : []));
  assert.ok(parts.some(p => p.name === 'Skill' && p.input.skill === 'git:commit'));
  assert.ok(parts.some(p => p.type === 'tool_result' && p.is_error));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'info-')), 'r.jsonl');
  fs.writeFileSync(file, text);
  assert.deepStrictEqual(sessionInfo(file), { id: 'x', folder: '/w', helper: true });
  assert.strictEqual(asClaude('{"type":"user"}'), '{"type":"user"}');
});

test('the files of a patch', () => {
  assert.deepStrictEqual(filesInPatch('*** Begin Patch\n*** Add File: a.txt\n+x\n*** Update File: b c.txt\n*** Move to: d.txt\n@@\n*** Delete File: e\n*** End Patch'), [
    { file: 'a.txt', kind: 'new' }, { file: 'b c.txt', kind: 'changed' }, { file: 'd.txt', kind: 'new' }, { file: 'e', kind: 'deleted' },
  ]);
});
