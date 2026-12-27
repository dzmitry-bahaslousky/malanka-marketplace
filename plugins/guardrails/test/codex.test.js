'use strict';

// Codex sends a file change as a patch, which can touch several files.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.join(__dirname, '..');

function setup() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guardrails-codex-')));
  const project = path.join(root, 'shop');
  fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(project, '.claude', 'guardrails.json'), JSON.stringify({ protectedFiles: ['lint.json'] }));
  fs.writeFileSync(path.join(project, 'lint.json'), '{}');
  return { root, project };
}

function pre(env, tool, command, extra = {}) {
  const result = spawnSync('node', [path.join(PLUGIN, 'scripts', 'hook.js'), 'pre'], {
    input: JSON.stringify({ session_id: 's', cwd: env.project, tool_name: tool, tool_input: { command } }),
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: env.root, PLUGIN_ROOT: PLUGIN, PLUGIN_DATA: '/x/guardrails-market', ...extra },
  });
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : null;
}

test('a patch is stopped when any of its files is protected', () => {
  const env = setup();
  const patch = '*** Begin Patch\n*** Add File: new.txt\n+hi\n*** Update File: lint.json\n@@\n-{}\n+{"a":1}\n*** End Patch';
  const answer = pre(env, 'apply_patch', patch);
  assert.strictEqual(answer.permissionDecision, 'deny');
  assert.match(answer.permissionDecisionReason, /lint\.json is a protected file/);
});

test('the questions about all files of a patch come at once, and the same patch then passes', () => {
  const env = setup();
  const patch = '*** Begin Patch\n*** Add File: one.txt\n+hi\n*** Add File: two.txt\n+hi\n*** End Patch';
  const { permissionDecisionReason: reason } = pre(env, 'apply_patch', patch);
  assert.match(reason, /one\.txt[^]*two\.txt/);
  assert.strictEqual(pre(env, 'apply_patch', patch), null);
  assert.ok(fs.existsSync(path.join(env.root, '.claude', 'plugins', 'data', 'guardrails-market', 'sessions')));
  assert.strictEqual(pre(env, 'apply_patch', `*** Begin Patch\n*** Delete File: ${env.project}/lint.json\n*** End Patch`).permissionDecision, 'deny');
});

test('commands are checked as in Claude Code, and the settings file turns a check off', () => {
  const env = setup();
  assert.strictEqual(pre(env, 'Bash', 'git commit --no-verify -m x').permissionDecision, 'deny');
  const dir = path.join(env.root, '.config', 'malanka-marketplace');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'guardrails.json'), '{"git_bypass": false}');
  assert.strictEqual(pre(env, 'Bash', 'git commit --no-verify -m x'), null);
});
