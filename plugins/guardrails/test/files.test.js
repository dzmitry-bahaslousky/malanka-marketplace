'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { globToRegex } = require('../scripts/lib/glob');
const { searchedFor, searchTerms } = require('../scripts/lib/files');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');

test('file patterns', () => {
  const yes = [
    ['checkstyle.xml', 'config/checkstyle.xml'],
    ['checkstyle.xml', 'CHECKSTYLE.XML'],
    ['auth', 'src/auth/login.txt'],
    ['.env.*', '.env.local'],
    ['*.pem', 'keys/server.pem'],
    ['**/build/**', 'a/build/out.bin'],
    ['config/*.yml', 'config/app.yml'],
    ['.github/workflows', '.github/workflows/ci.yml'],
  ];
  const no = [
    ['auth', 'src/author/a.txt'],
    ['config/*.yml', 'other/config/app.yml'],
    ['config/*.yml', 'config/deep/app.yml'],
    ['*.pem', 'server.pem.txt'],
  ];
  for (const [pattern, file] of yes) assert.ok(globToRegex(pattern).test(file), `${pattern} ~ ${file}`);
  for (const [pattern, file] of no) assert.ok(!globToRegex(pattern).test(file), `${pattern} !~ ${file}`);
});

test('search credit needs the file name as a whole word', () => {
  assert.ok(searchedFor('/p/src/price.txt', ['orders/price']));
  assert.ok(searchedFor('/p/src/Price.java', ['price']));
  assert.ok(!searchedFor('/p/src/payment.py', ['payments']));
  assert.ok(!searchedFor('/p/src/index.js', ['index']));
  assert.ok(!searchedFor('/p/src/price.txt', []));
});

test('only searches across files are recorded', () => {
  assert.deepStrictEqual(searchTerms('Grep', { pattern: 'Price' }), ['price']);
  assert.deepStrictEqual(searchTerms('Bash', { command: 'rg -n "price" src' }), ['price', 'src']);
  assert.deepStrictEqual(searchTerms('Bash', { command: 'git grep total' }), ['total']);
  assert.deepStrictEqual(searchTerms('Bash', { command: 'find . -name price.txt' }), []);
  assert.deepStrictEqual(searchTerms('Glob', { pattern: '**/price.*' }), []);
});

// --- the hook as Claude Code runs it ---------------------------------------

function project(config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardrails-test-'));
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.mkdirSync(path.join(dir, 'src', 'billing'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'price.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'src', 'billing', 'invoice.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'rules.xml'), 'x');
  if (config) fs.writeFileSync(path.join(dir, '.claude', 'guardrails.json'), JSON.stringify(config));
  return dir;
}

function run(dir, mode, data, env = {}) {
  const result = spawnSync('node', [HOOK, mode], {
    input: typeof data === 'string' ? data : JSON.stringify({ session_id: 's1', cwd: dir, ...data }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CLAUDE_PLUGIN_DATA: path.join(dir, '.data'), ...env },
    encoding: 'utf8',
  });
  let reason = null;
  if (result.stdout) reason = JSON.parse(result.stdout).hookSpecificOutput.permissionDecisionReason;
  return { status: result.status, reason, denied: Boolean(reason) || result.status === 2, stderr: result.stderr };
}

const edit = file => ({ tool_name: 'Edit', tool_input: { file_path: file, old_string: 'a', new_string: 'b' } });
const bash = command => ({ tool_name: 'Bash', tool_input: { command } });

test('first edit is denied with questions, the retry passes', () => {
  const dir = project();
  const file = path.join(dir, 'src', 'price.txt');
  const first = run(dir, 'pre', edit(file));
  assert.ok(first.denied);
  assert.match(first.reason, /Before editing src\/price\.txt/);
  assert.ok(!run(dir, 'pre', edit(file)).denied);
});

test('a search this turn gives credit; a new user message removes it', () => {
  const dir = project();
  run(dir, 'post', { tool_name: 'Grep', tool_input: { pattern: 'price' } });
  assert.ok(!run(dir, 'pre', edit(path.join(dir, 'src', 'price.txt'))).denied);

  const other = project();
  run(other, 'post', { tool_name: 'Grep', tool_input: { pattern: 'price' } });
  run(other, 'reset', { prompt: 'next task' });
  assert.ok(run(other, 'pre', edit(path.join(other, 'src', 'price.txt'))).denied);
});

test('sensitive files get no search credit and no exemption', () => {
  const dir = project({ exempt: ['src/**'] });
  run(dir, 'post', { tool_name: 'Grep', tool_input: { pattern: 'invoice' } });
  const result = run(dir, 'pre', edit(path.join(dir, 'src', 'billing', 'invoice.txt')));
  assert.ok(result.denied);
  assert.match(result.reason, /sensitive/);
  assert.ok(!run(dir, 'pre', edit(path.join(dir, 'src', 'price.txt'))).denied, 'exempt folder passes');
});

test('a new file gets its own questions', () => {
  const dir = project();
  const result = run(dir, 'pre', { tool_name: 'Write', tool_input: { file_path: path.join(dir, 'src', 'tax.txt'), content: 'x' } });
  assert.match(result.reason, /Before creating src\/tax\.txt/);
});

test('subagent edits pass', () => {
  const dir = project();
  assert.ok(!run(dir, 'pre', { ...edit(path.join(dir, 'src', 'price.txt')), agent_id: 'a1' }).denied);
});

test('maxDenials is a budget, but not for sensitive files', () => {
  const dir = project({ maxDenials: 0 });
  assert.ok(!run(dir, 'pre', edit(path.join(dir, 'src', 'price.txt'))).denied);
  assert.ok(run(dir, 'pre', edit(path.join(dir, 'src', 'billing', 'invoice.txt'))).denied);
});

test('the maxDenials budget starts again with each user message, not on compaction', () => {
  const dir = project({ maxDenials: 1 });
  const file = name => path.join(dir, 'src', name);
  for (const name of ['a.txt', 'b.txt', 'c.txt', 'd.txt']) fs.writeFileSync(file(name), 'x');
  assert.ok(run(dir, 'pre', edit(file('a.txt'))).denied, 'first file uses the budget');
  assert.ok(!run(dir, 'pre', edit(file('b.txt'))).denied, 'budget used up');
  run(dir, 'reset', { hook_event_name: 'PostCompact' });
  assert.ok(!run(dir, 'pre', edit(file('c.txt'))).denied, 'compaction keeps the count');
  run(dir, 'reset', { hook_event_name: 'UserPromptSubmit', prompt: 'next task' });
  assert.ok(run(dir, 'pre', edit(file('d.txt'))).denied, 'a new request is checked again');
});

test('protected files: existing is blocked every time, new is not', () => {
  const dir = project({ protectedFiles: ['rules.xml', 'style.xml'] });
  const file = path.join(dir, 'rules.xml');
  assert.match(run(dir, 'pre', edit(file)).reason, /protected file/);
  assert.match(run(dir, 'pre', edit(file)).reason, /protected file/);
  const fresh = run(dir, 'pre', { tool_name: 'Write', tool_input: { file_path: path.join(dir, 'style.xml'), content: 'x' } });
  assert.doesNotMatch(fresh.reason || '', /protected file/);
});

test('dangerous command: questioned once, the same command then passes', () => {
  const dir = project();
  assert.match(run(dir, 'pre', bash('rm -rf build')).reason, /undoes it/);
  assert.ok(!run(dir, 'pre', bash('rm -rf build')).denied);
  assert.ok(run(dir, 'pre', bash('rm -rf dist')).denied, 'a different command is questioned again');
});

test('git bypass is denied every time', () => {
  const dir = project();
  assert.ok(run(dir, 'pre', bash('git commit --no-verify -m x')).denied);
  assert.ok(run(dir, 'pre', bash('git commit --no-verify -m x')).denied);
});

test('each check has its own off switch', () => {
  const dir = project({ protectedFiles: ['rules.xml'] });
  const off = {
    CLAUDE_PLUGIN_OPTION_GIT_BYPASS: 'false',
    CLAUDE_PLUGIN_OPTION_DANGEROUS_COMMANDS: 'false',
    CLAUDE_PLUGIN_OPTION_PROTECTED_FILES: 'false',
    CLAUDE_PLUGIN_OPTION_LOOK_BEFORE_EDIT: 'false',
  };
  assert.ok(!run(dir, 'pre', bash('git commit --no-verify -m x'), off).denied);
  assert.ok(!run(dir, 'pre', bash('rm -rf build'), off).denied);
  assert.ok(!run(dir, 'pre', edit(path.join(dir, 'rules.xml')), off).denied);
});

test('a request that cannot be read is refused; a broken config is not', () => {
  const dir = project();
  assert.strictEqual(run(dir, 'pre', '{not json').status, 2);
  assert.strictEqual(run(dir, 'pre', JSON.stringify({ pad: 'x'.repeat(1100000) })).status, 2);
  assert.strictEqual(run(dir, 'post', '{not json').status, 0);

  fs.writeFileSync(path.join(dir, '.claude', 'guardrails.json'), '{oops');
  const result = run(dir, 'pre', bash('ls'));
  assert.ok(!result.denied);
  assert.match(result.stderr, /not valid JSON/);
});

test('if the session record cannot be saved, work is not blocked', () => {
  const dir = project();
  const blocked = path.join(dir, 'a-file');
  fs.writeFileSync(blocked, 'x');
  const env = { CLAUDE_PLUGIN_DATA: blocked };
  assert.ok(!run(dir, 'pre', edit(path.join(dir, 'src', 'price.txt')), env).denied);
  assert.ok(!run(dir, 'pre', bash('rm -rf build'), env).denied);
});
