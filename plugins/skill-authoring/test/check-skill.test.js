'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SKILLS = path.join(__dirname, '..', 'skills');
const SCRIPT = path.join(SKILLS, 'create', 'scripts', 'check-skill.js');
const { checkSkill } = require(SCRIPT);

const GOOD = 'Writes release notes from merged changes. Use when the user asks for release notes.';

function skill(t, { name = 'release-notes', description = GOOD, body = '# Release notes\n\nList the changes.\n', files = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-skill-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'release-notes');
  const all = { 'SKILL.md': `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}`, ...files };
  for (const [file, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

function assertFound(list, pattern) {
  assert.ok(list.some(line => pattern.test(line)), `${pattern} not in ${JSON.stringify(list)}`);
}

test('a good skill has nothing to report', t => {
  const { errors, warnings } = checkSkill(skill(t, {
    body: 'Read [the format](references/format.md), then run `scripts/list.sh`.\n',
    files: { 'references/format.md': '# Format\n', 'scripts/list.sh': 'git log\n', 'agents/openai.yaml': 'policy:\n' },
  }));
  assert.deepStrictEqual({ errors, warnings }, { errors: [], warnings: [] });
});

test('the skills of this plugin pass their own check', () => {
  for (const name of fs.readdirSync(SKILLS)) {
    const { errors, warnings } = checkSkill(path.join(SKILLS, name));
    assert.deepStrictEqual({ errors, warnings }, { errors: [], warnings: [] }, name);
  }
});

for (const [title, options, pattern] of [
  ['an uppercase name', { name: 'Release_Notes' }, /lowercase/],
  ['a long name', { name: 'a'.repeat(65) }, /65 characters/],
  ['a reserved word in the name', { name: 'claude-notes' }, /reserved/],
  ['an empty description', { description: '' }, /description is missing/],
  ['a long description', { description: `Use when ${'x'.repeat(1024)}` }, /the limit is 1024/],
  ['a tag in the description', { description: 'Use when a plan exists in talks/<name>/plan.md' }, /<name>/],
  ['an empty body', { body: '' }, /body is empty/],
  ['a broken link', { body: 'See [format](references/format.md).' }, /leads nowhere/],
]) {
  test(`error: ${title}`, t => assertFound(checkSkill(skill(t, options)).errors, pattern));
}

for (const [title, options, pattern] of [
  ['a name that differs from the folder', { name: 'notes' }, /differs from the folder/],
  ['a description in the first person', { description: 'I can help when you need notes' }, /speaks as/],
  ['a description without "when"', { description: 'Writes release notes' }, /when to use/],
  ['a body over 500 lines', { body: 'line\n'.repeat(501) }, /501 lines/],
  ['a colon that needs quotes', { description: 'Release notes: use when asked' }, /not valid YAML/],
  ['a file nobody names', { files: { 'references/format.md': '# Format\n' } }, /Claude will not find it/],
  ['a Windows path', { body: 'Run scripts\\list.sh' }, /forward slashes/],
  ['a date that passes', { body: 'Before August 2025 use the old API.' }, /outdated/],
  ['a long reference without contents', { body: '[Format](format.md)', files: { 'format.md': 'line\n'.repeat(101) } }, /## Contents/],
  ['a nested reference', { body: '[A](a.md)', files: { 'a.md': '[B](b.md)', 'b.md': 'text' } }, /a\.md links to b\.md/],
]) {
  test(`warning: ${title}`, t => {
    const { errors, warnings } = checkSkill(skill(t, options));
    assert.deepStrictEqual(errors, []);
    assertFound(warnings, pattern);
  });
}

test('quoted and folded descriptions are read whole', t => {
  for (const description of ['"Release notes: use when asked"', `>-\n  Release notes: written\n  when asked`]) {
    assert.deepStrictEqual(checkSkill(skill(t, { description })).warnings, []);
  }
});

test('links inside code are examples, not links', t => {
  const body = 'Write `[x](one.md)`.\n\n````markdown\n```bash\nls\n```\nSee [y](two.md)\n````\n';
  assert.deepStrictEqual(checkSkill(skill(t, { body })).errors, []);
});

test('the command prints the findings and sets the exit code', t => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  assert.strictEqual(run(skill(t)).status, 0);
  const bad = run(skill(t, { body: '' }));
  assert.strictEqual(bad.status, 1);
  assert.match(bad.stdout, /ERROR the body is empty/);
  assert.strictEqual(run().status, 2);
  assert.match(run('/no/such/folder').stdout, /SKILL\.md not found/);
});
