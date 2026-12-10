'use strict';

// Tests for database-core: the db-setup detector against its fixtures, and the
// text rules of db-setup, sql-reviewer and database-principles.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const FIXTURES = path.join(ROOT, 'test', 'fixtures');
const DETECT = path.join(ROOT, 'skills', 'db-setup', 'scripts', 'detect.js');
const { detect } = require(DETECT);

function runCli(dir) {
  const out = execFileSync(process.execPath, [DETECT, dir], { encoding: 'utf8' });
  return JSON.parse(out);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('pg-prisma: high confidence PostgreSQL from the Prisma provider', () => {
  const r = runCli(path.join(FIXTURES, 'pg-prisma'));
  assert.strictEqual(r.engine, 'postgresql');
  assert.strictEqual(r.confidence, 'high');
  assert.ok(r.evidence.some(e => e.file === 'prisma/schema.prisma' && e.line === 6 && e.signal.includes('Prisma')));
  assert.ok(r.evidence.some(e => e.file === '.env.example' && e.strength === 'strong'));
  assert.ok(!r.evidence.some(e => e.file === 'package.json'), 'Prisma client alone is not a PostgreSQL driver');
  assert.ok(r.evidence.every(e => e.scope === 'prod'));
});

test('pg-compose: high confidence PostgreSQL from the compose image', () => {
  const r = runCli(path.join(FIXTURES, 'pg-compose'));
  assert.strictEqual(r.engine, 'postgresql');
  assert.strictEqual(r.confidence, 'high');
  assert.ok(r.evidence.some(e => e.file === 'docker-compose.yml' && e.signal.includes('compose')));
});

test('pg-comment-false-positive: commented lines, README and service names do not count', () => {
  const r = runCli(path.join(FIXTURES, 'pg-comment-false-positive'));
  assert.strictEqual(r.engine, null);
  assert.strictEqual(r.confidence, 'none');
  assert.deepStrictEqual(r.evidence, []);
});

test('pg-dev-only: signals only in tests and examples give low confidence and dev scope', () => {
  const r = runCli(path.join(FIXTURES, 'pg-dev-only'));
  assert.strictEqual(r.engine, 'postgresql');
  assert.strictEqual(r.confidence, 'low');
  assert.ok(r.evidence.length > 0);
  assert.ok(r.evidence.every(e => e.scope === 'dev'));
});

test('no-db: no engine found', () => {
  const r = runCli(path.join(FIXTURES, 'no-db'));
  assert.strictEqual(r.engine, null);
  assert.strictEqual(r.confidence, 'none');
});

test('pg-lockfile-only: a lock file alone is not evidence', () => {
  const r = runCli(path.join(FIXTURES, 'pg-lockfile-only'));
  assert.strictEqual(r.engine, null);
  assert.deepStrictEqual(r.evidence, []);
});

test('the output has the required keys and every evidence item has file, line and signal', () => {
  const r = runCli(path.join(FIXTURES, 'pg-prisma'));
  assert.deepStrictEqual(Object.keys(r).sort(), ['confidence', 'engine', 'evidence']);
  for (const e of r.evidence) {
    assert.strictEqual(typeof e.file, 'string');
    assert.strictEqual(typeof e.line, 'number');
    assert.strictEqual(typeof e.signal, 'string');
  }
});

test('evidence never contains a value from an env file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbcore-env-'));
  fs.writeFileSync(path.join(dir, '.env'), 'DATABASE_URL=postgres://user:s3cret@db/app\n');
  fs.writeFileSync(path.join(dir, '.env.local'), 'DATABASE_URL=postgres://user:s3cret@db/app\n');
  const r = detect(dir);
  assert.strictEqual(r.engine, null, 'a real .env must not be opened');
  assert.ok(!JSON.stringify(r).includes('s3cret'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('excluded folders are not scanned', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbcore-skip-'));
  for (const sub of ['node_modules/pg', 'vendor/x', '.venv/lib', 'dist', 'build', '.git']) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
    fs.writeFileSync(path.join(dir, sub, 'package.json'), '{"dependencies":{"pg":"8.0.0"}}');
  }
  assert.strictEqual(detect(dir).engine, null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('db-setup asks before installing and installs only the PostgreSQL plugin', () => {
  const text = read('skills/db-setup/SKILL.md');
  assert.ok(text.includes('claude plugin install database-postgres@malanka-marketplace'));
  const install = text.indexOf('claude plugin install');
  const consent = text.indexOf('Установить?');
  assert.ok(consent > 0 && consent < install, 'consent question comes before the install command');
  assert.ok(/(Install\?|yes\/no)/.test(text));
  assert.ok(!/claude plugin install database-core/.test(text));
});

test('db-setup never reads .env files', () => {
  const text = read('skills/db-setup/SKILL.md');
  assert.ok(/Never read `\.env`/.test(text));
  const instructions = text.split('\n').filter(line => !/^\s*-?\s*Never\b/.test(line)).join('\n');
  assert.ok(!/(cat|read|open|source)\s+[`"']?\.env[`"'\s]/.test(instructions));
});

test('sql-reviewer has no MySQL, MariaDB or SQLite checks', () => {
  const text = read('agents/sql-reviewer.md');
  assert.ok(!/mysql|mariadb|sqlite/i.test(text));
  assert.ok(text.includes('движок не поддержан в этой итерации'));
  assert.ok(text.includes('## 4. PostgreSQL Checks'));
});

test('sql-reviewer and principles skill keep the expected frontmatter', () => {
  const agent = read('agents/sql-reviewer.md');
  assert.ok(/^name: sql-reviewer$/m.test(agent));
  assert.ok(/^tools: Read, Grep, Glob, Bash$/m.test(agent));
  assert.ok(!/^skills:/m.test(agent), 'no skills: field pointing at another plugin');
  assert.ok(!/database-bundle|database-postgres:/.test(agent), 'no path or skill reference into another plugin');
});

test('descriptions are one line and do not start with [', () => {
  for (const rel of ['skills/db-setup/SKILL.md', 'skills/database-principles/SKILL.md', 'agents/sql-reviewer.md']) {
    const m = /^description:\s*(.*)$/m.exec(read(rel));
    assert.ok(m, rel);
    assert.ok(!m[1].startsWith('['), rel);
    assert.ok(m[1].length > 20, rel);
  }
});

test('plugin.json has no dependencies field and the planned version', () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  assert.strictEqual(manifest.name, 'database-core');
  assert.strictEqual(manifest.version, '0.1.0');
  assert.ok(!('dependencies' in manifest));
});
