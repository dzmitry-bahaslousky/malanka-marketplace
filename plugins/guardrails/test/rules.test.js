'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { readRules, rulesForFile, rulesForCommand } = require('../scripts/lib/rules');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
const PREVIEW = path.join(__dirname, '..', 'scripts', 'preview.js');
const TESTS = { name: 'tests', when: { files: ['test'], change: 'existing' }, do: 'explain', say: 'Fix the code, not the test.' };

test('a rule with a mistake is left out and named, the others work', () => {
  const bad = [
    'text',
    { when: { files: ['a'] }, do: 'block' },
    { name: 'level', when: { files: ['a'] }, do: 'forbid' },
    { name: 'empty', when: {}, do: 'block' },
    { name: 'typo', when: { file: ['a'] }, do: 'block' },
    { name: 'regex', when: { commands: ['('] }, do: 'block' },
    { name: 'change', when: { files: ['a'], change: 'old' }, do: 'block' },
    TESTS,
  ];
  const { rules, problems } = readRules([TESTS, ...bad]);
  assert.deepStrictEqual(rules.map(r => r.name), ['tests']);
  assert.strictEqual(problems.length, bad.length);
  assert.match(problems[4], /"typo".*when\.file/);
  assert.match(problems[7], /same name/);
});

test('a rule without "do" is an explain rule', () => {
  const { do: _, ...plain } = TESTS;
  const { rules, problems } = readRules([plain]);
  assert.deepStrictEqual([rules[0].level, problems], ['explain', []]);
  assert.strictEqual(readRules([{ ...TESTS, do: null }]).problems.length, 1, 'a wrong level is still a mistake');

  const dir = project({ rules: [plain] });
  say(dir);
  assert.match(edit(dir, 'test/price.test.js').denied, /^Stopped once/);
  assert.strictEqual(edit(dir, 'test/price.test.js').denied, null);
});

test('files, exceptions, kind of change, and the strictest rule first', () => {
  const { rules } = readRules([
    { name: 'seen', when: { files: ['db'] }, do: 'report' },
    { name: 'old', when: { files: ['db/migrations'], except: ['*.md'], change: 'existing' }, do: 'block' },
  ]);
  const names = (file, kind) => rulesForFile(rules, [file], kind).map(r => r.name);
  assert.deepStrictEqual(names('db/migrations/1.sql', 'changed'), ['old', 'seen']);
  assert.deepStrictEqual(names('db/migrations/1.sql', 'deleted'), ['old', 'seen']);
  assert.deepStrictEqual(names('db/migrations/2.sql', 'new'), ['seen']);
  assert.deepStrictEqual(names('db/migrations/README.md', 'changed'), ['seen']);
  assert.deepStrictEqual(names('src/a.js', 'changed'), []);
});

test('commands are compared one by one, not as text inside other text', () => {
  const { rules } = readRules([{ name: 'deploy', when: { commands: ['^terraform (apply|destroy)'] }, do: 'block' }]);
  const hit = command => rulesForCommand(rules, command).length === 1;
  assert.ok(hit('cd infra && terraform   destroy -auto-approve'));
  assert.ok(hit('bash -c "terraform apply"'));
  assert.ok(!hit('terraform plan'));
  assert.ok(!hit('git commit -m "explain terraform destroy"'));
});

// --- the hook as Claude Code runs it ---------------------------------------

const made = [];
test.after(() => made.forEach(dir => fs.rmSync(dir, { recursive: true, force: true })));

function project(config, git = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardrails-rules-'));
  made.push(dir);
  for (const folder of ['.claude', 'src', 'test']) fs.mkdirSync(path.join(dir, folder));
  fs.writeFileSync(path.join(dir, 'src', 'price.js'), 'x');
  fs.writeFileSync(path.join(dir, 'test', 'price.test.js'), 'x');
  fs.writeFileSync(path.join(dir, 'test', 'old.test.js'), 'x');
  fs.writeFileSync(path.join(dir, '.claude', 'guardrails.json'), JSON.stringify(config));
  fs.writeFileSync(path.join(dir, '.gitignore'), '.data\n');
  if (git) spawnSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

function run(dir, mode, data, env = {}) {
  const result = spawnSync('node', [HOOK, mode], {
    input: JSON.stringify({ session_id: 's1', cwd: dir, ...data }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CLAUDE_PLUGIN_DATA: path.join(dir, '.data'), CLAUDE_PLUGIN_OPTION_LOOK_BEFORE_EDIT: 'false', ...env },
    encoding: 'utf8',
  });
  assert.strictEqual(result.status, 0, result.stderr);
  const out = result.stdout ? JSON.parse(result.stdout) : {};
  return { ...out, denied: (out.hookSpecificOutput || {}).permissionDecisionReason || null };
}

const say = (dir, prompt = 'do it') => run(dir, 'reset', { hook_event_name: 'UserPromptSubmit', prompt });
const edit = (dir, file, tool = 'Edit') => run(dir, 'pre', { tool_name: tool, tool_input: { file_path: path.join(dir, file) } });
const bash = (dir, command) => run(dir, 'pre', { tool_name: 'Bash', tool_input: { command } });
const finish = (dir, answer = 'Done.') => run(dir, 'finish', { hook_event_name: 'Stop', last_assistant_message: answer });
const write = (dir, file, text) => fs.writeFileSync(path.join(dir, file), text);

test('explain: an existing test stops once per file and message, with the reason to give', () => {
  const dir = project({ rules: [TESTS] });
  say(dir);
  const first = edit(dir, 'test/price.test.js').denied;
  assert.match(first, /test\/price\.test\.js falls under this project's rule "tests"/);
  assert.match(first, /Fix the code, not the test\./);
  assert.strictEqual(edit(dir, 'test/price.test.js').denied, null);
  assert.ok(edit(dir, 'test/old.test.js').denied, 'another file stops too');
  assert.strictEqual(edit(dir, 'src/price.js').denied, null);
  finish(dir);
  say(dir, 'next task');
  assert.ok(edit(dir, 'test/price.test.js').denied, 'a new request needs a new reason');
});

test('a test Claude writes for this request can be written and changed freely', () => {
  const dir = project({ rules: [TESTS] });
  say(dir);
  assert.strictEqual(edit(dir, 'test/new.test.js', 'Write').denied, null);
  write(dir, 'test/new.test.js', 'x');
  assert.strictEqual(edit(dir, 'test/new.test.js').denied, null);
  assert.deepStrictEqual(finish(dir), { denied: null });
  say(dir);
  assert.ok(edit(dir, 'test/new.test.js').denied, 'later it is an existing test');
});

test('block: refused every time', () => {
  const dir = project({ rules: [{ ...TESTS, do: 'block' }] });
  say(dir);
  for (let i = 0; i < 3; i++) assert.match(edit(dir, 'test/price.test.js').denied, /^Blocked/);
});

test('commands: block, explain once, and report at the end', () => {
  const dir = project({
    rules: [
      { name: 'never', when: { commands: ['^terraform destroy'] }, do: 'block' },
      { name: 'publish', when: { commands: ['^npm publish'] }, do: 'explain' },
      { name: 'libraries', when: { commands: ['^npm install \\S'] }, do: 'report' },
    ],
  });
  say(dir);
  assert.ok(bash(dir, 'terraform destroy').denied && bash(dir, 'terraform destroy').denied);
  assert.ok(bash(dir, 'npm publish').denied);
  assert.strictEqual(bash(dir, 'npm publish').denied, null);
  assert.strictEqual(bash(dir, 'npm install left-pad').denied, null);
  const end = finish(dir);
  assert.strictEqual(end.decision, 'block');
  assert.match(end.reason, /publish: npm publish/);
  assert.match(end.reason, /libraries: npm install left-pad/);
  assert.doesNotMatch(end.reason, /terraform/);
});

for (const git of [true, false]) {
  test(`the end finds what a terminal command changed (${git ? 'with' : 'without'} git)`, () => {
    const dir = project({ protectedFiles: ['price.js'], rules: [TESTS] }, git);
    say(dir);
    write(dir, 'test/price.test.js', 'weaker');
    write(dir, 'src/price.js', 'y');
    fs.unlinkSync(path.join(dir, 'test', 'old.test.js'));
    write(dir, '.claude/guardrails.json', '{}'); // removing the rule does not hide it
    const end = finish(dir);
    assert.strictEqual(end.decision, 'block');
    assert.match(end.reason, /test\/price\.test\.js: changed \(rule "tests"\)/);
    assert.match(end.reason, /test\/old\.test\.js: deleted/);
    assert.match(end.reason, /src\/price\.js: changed \(rule "protectedFiles"\)/);
    assert.match(end.reason, /guardrails\.json: changed/);
    assert.deepStrictEqual(finish(dir), { denied: null }, 'the same changes are named once');
    write(dir, 'test/price.test.js', 'weaker still');
    fs.writeFileSync(path.join(dir, 'test', 'old.test.js'), 'x');
    assert.strictEqual(finish(dir).decision, 'block', 'something new is named again');
  });
}

test('an answer that names the files needs no second round, the user still sees them', () => {
  const dir = project({ rules: [TESTS] });
  say(dir);
  write(dir, 'test/price.test.js', 'y');
  const end = finish(dir, 'I changed test/price.test.js because the discount is 5% now.');
  assert.strictEqual(end.decision, undefined);
  assert.match(end.systemMessage, /price\.test\.js/);
});

test('a message sent while Claude works keeps the start of the comparison', () => {
  const dir = project({ rules: [TESTS] });
  say(dir);
  write(dir, 'test/price.test.js', 'y');
  say(dir, 'and hurry');
  assert.strictEqual(finish(dir).decision, 'block');
  say(dir, 'next task');
  assert.deepStrictEqual(finish(dir), { denied: null }, 'old changes are not named again');
});

test('a mistake in the settings is told once', () => {
  const dir = project({ rules: [{ ...TESTS, do: 'forbid' }] });
  assert.match(say(dir).hookSpecificOutput.additionalContext, /"tests" is ignored: "do" must be one of/);
  assert.deepStrictEqual(say(dir), { denied: null });
});

test('a rule and the look-before-edit check stop the edit once, together', () => {
  const dir = project({ rules: [TESTS] });
  const env = { CLAUDE_PLUGIN_OPTION_LOOK_BEFORE_EDIT: 'true' };
  say(dir);
  const call = { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'test', 'price.test.js') } };
  const first = run(dir, 'pre', call, env).denied;
  assert.match(first, /rule "tests"/);
  assert.match(first, /List every file that refers to this file/);
  assert.strictEqual(run(dir, 'pre', call, env).denied, null);
});

test('files outside the project, no rules, and the switch', () => {
  const dir = project({ rules: [TESTS] });
  say(dir);
  const outside = path.join(os.tmpdir(), 'elsewhere', 'test', 'a.js');
  assert.strictEqual(run(dir, 'pre', { tool_name: 'Write', tool_input: { file_path: outside } }).denied, null);
  const off = { CLAUDE_PLUGIN_OPTION_RULES: 'false' };
  const call = { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'test', 'price.test.js') } };
  assert.strictEqual(run(dir, 'pre', call, off).denied, null);

  const plain = project({});
  assert.deepStrictEqual(say(plain), { denied: null });
  write(plain, 'test/price.test.js', 'y');
  assert.deepStrictEqual(finish(plain), { denied: null });
  assert.ok(!fs.readdirSync(path.join(plain, '.data', 'sessions')).some(f => f.endsWith('.files.json')));
});

test('the preview names the files a rule covers, and mistakes', () => {
  const show = config => spawnSync('node', [PREVIEW, project(config)], { encoding: 'utf8' });
  const good = show({ rules: [TESTS] });
  assert.strictEqual(good.status, 0);
  assert.match(good.stdout, /tests \(explain\)\n  files: 2 match now/);
  const bad = show({ rules: [{ ...TESTS, do: 'forbid' }] });
  assert.strictEqual(bad.status, 1);
  assert.match(bad.stdout, /PROBLEM/);
});
