'use strict';

// Every "secret" here is invented and glued together from parts, so that this
// file does not trigger secret scanners itself.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { scanLine, riskyName } = require('../skills/commit/scripts/scan-staged');

const SCRIPT = path.join(__dirname, '..', 'skills', 'commit', 'scripts', 'scan-staged.js');
const PASSWORD = ['Winter', '2031', 'snow'].join('-');
const API_KEY = ['a8f3k2m', '9x7q1w5'].join('');
const GITHUB = 'gh' + 'p_' + 'a1B2c3D4e5'.repeat(4);

test('known key formats are found in any file', () => {
  for (const value of [
    '-----BEGIN ' + 'RSA PRIVATE KEY-----',
    '-----BEGIN ' + 'PRIVATE KEY-----',
    'AK' + 'IA' + 'Q3EGZ7PLMN4RSTUV',
    GITHUB,
    'gl' + 'pat-' + 'a1B2c3D4e5F6g7H8i9J0',
    'xo' + 'xb-' + '123456789012-abcdefghijkl',
    'sk-' + 'ant-' + 'api03-Ab1Cd2Ef3Gh4Ij5Kl6',
    'AI' + 'za' + 'Sy' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q',
    'sk_' + 'live_' + 'a1B2c3D4e5F6g7H8',
    'ey' + 'JhbGciOiJIUzI1NiJ9.ey' + 'JzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456789',
    'postgres://app:' + PASSWORD + '@db.internal/app',
  ]) assert.notDeepStrictEqual(scanLine('src/a.js', `const x = "${value}";`), [], value);
});

test('a value assigned to a password or key name is found', () => {
  for (const [file, line] of [
    ['a.js', `const password = "${PASSWORD}";`],
    ['a.ts', `const dbPassword: string = '${PASSWORD}';`],
    ['a.json', `  "db_password": "${PASSWORD}",`],
    ['a.py', `config["password"] = "${PASSWORD}"`],
    ['a.java', `private String apiKey = "${API_KEY}";`],
    ['.env', `DB_PASSWORD_PROD=${PASSWORD}`],
    ['application.yml', `  password: ${PASSWORD}`],
    ['application.properties', `spring.datasource.password=${PASSWORD}`],
    ['settings.xml', `<password>${PASSWORD}</password>`],
  ]) assert.notDeepStrictEqual(scanLine(file, line), [], line);
});

test('ordinary code and placeholders are not reported', () => {
  for (const [file, line] of [
    ['a.js', 'const password = process.env.DB_PASSWORD;'],
    ['a.js', 'const password = req.body.password;'],
    ['a.js', 'const token = await getToken(user1);'],
    ['a.js', "const label = { password: 'errors.password.required' };"],
    ['a.js', "if (password === 'something-1') return;"],
    ['a.js', "const tokenType = 'Bearer';"],
    ['a.js', "headers.Authorization = `Bearer ${accessToken}`;"],
    ['a.ts', 'interface Login { password: string; token: string }'],
    ['a.yml', 'password: ${DB_PASSWORD}'],
    ['a.yml', 'token: ${{ secrets.GITHUB_TOKEN }}'],
    ['a.yml', 'secretName: app-tls'],
    ['.env.example', 'API_KEY=your-key-here-123456'],
    ['.env.example', 'DB_PASSWORD=changeme'],
    ['a.md', 'postgres://user:password@localhost/db'],
    ['a.md', 'docker run -v "$PWD:/usr/local/data" image'],
    ['a.css', '.sk-loading-indicator-large-panel { color: red }'],
    ['a.txt', 'AKIA' + 'IOSFODNN7EXAMPLE'],
    ['package-lock.json', '"integrity": "sha512-a1B2c3D4e5F6a1B2c3D4e5F6a1B2c3D4e5F6=="'],
  ]) assert.deepStrictEqual(scanLine(file, line), [], line);
});

test('files that usually hold secrets', () => {
  for (const file of ['.env', 'app/.env.local', '.env.production', 'keys/id_rsa', 'a/release.keystore', '.claude/settings.local.json'])
    assert.ok(riskyName(file), file);
  for (const file of ['.env.example', '.env.sample', 'src/env.js', 'id_rsa.pub', '.claude/settings.json', 'environment.ts'])
    assert.ok(!riskyName(file), file);
});

function inRepo(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-staged-'));
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8' });
    assert.strictEqual(result.status, 0, result.stderr);
  };
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const scan = (cwd = dir) => spawnSync(process.execPath, [SCRIPT], { cwd, encoding: 'utf8' });
  try {
    git('init', '-q');
    run({ dir, git, write, scan });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('reports file and line in the first commit, and never the value', () => inRepo(({ git, write, scan }) => {
  write('src/my config.js', `// one\n// two\nconst password = "${PASSWORD}";\n`);
  git('add', '--', 'src/my config.js');
  const result = scan();
  assert.strictEqual(result.status, 1);
  assert.match(result.stdout, /src\/my config\.js:3 /);
  assert.ok(!(result.stdout + result.stderr).includes(PASSWORD));
}));

test('checks what is staged, not what is in the folder', () => inRepo(({ git, write, scan }) => {
  write('a.js', `const password = "${PASSWORD}";\n`);
  git('add', '--', 'a.js');
  write('a.js', 'const password = process.env.PW;\n');
  assert.strictEqual(scan().status, 1, 'staged secret, already removed in the folder');

  git('add', '--', 'a.js');
  write('b.js', `const password = "${PASSWORD}";\n`);
  assert.strictEqual(scan().status, 0, 'secret in a file that is not staged');
}));

test('removing a secret passes, moving a file with one does not', () => inRepo(({ git, write, scan }) => {
  write('a.js', `const password = "${PASSWORD}";\n`);
  write('b.js', `const token = "${GITHUB}";\n`);
  git('add', '--', 'a.js', 'b.js');
  git('commit', '-qm', 'x');
  write('a.js', 'const password = load();\n');
  git('add', '--', 'a.js');
  assert.strictEqual(scan().status, 0);
  git('mv', 'b.js', 'c.js');
  assert.match(scan().stdout, /c\.js:1 /);
}));

test('works from a subfolder and with git settings that change the diff', () => inRepo(({ dir, git, write, scan }) => {
  for (const [key, value] of [['diff.noprefix', 'true'], ['diff.relative', 'true'], ['diff.renames', 'copies'], ['color.ui', 'always'], ['diff.external', 'true']]) git('config', key, value);
  write('sub/ok.js', 'ok\n');
  write('b/top.js', `x\n++ b/fake.js\nconst password = "${PASSWORD}";\n`);
  git('add', '--', 'sub/ok.js', 'b/top.js');
  const result = scan(path.join(dir, 'sub'));
  assert.strictEqual(result.status, 1, result.stderr);
  assert.match(result.stdout, /b\/top\.js:3 /);
}));

test('binary files are named as not checked', () => inRepo(({ git, write, scan }) => {
  write('logo.png', Buffer.from([0, 1, 2, 0, 255]));
  git('add', '--', 'logo.png');
  const result = scan();
  assert.strictEqual(result.status, 0);
  assert.match(result.stdout, /not checked \(binary\): logo\.png/);
}));

test('a check that cannot run is not a pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-staged-'));
  try {
    const result = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(dir) } });
    assert.strictEqual(result.status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the command in SKILL.md matches its permission rules', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'commit', 'SKILL.md'), 'utf8');
  const command = 'node "${CLAUDE_PLUGIN_ROOT}/skills/commit/scripts/scan-staged.js"';
  assert.ok(skill.includes(`- 'Bash(${command})'`));
  assert.ok(skill.includes(`\n${command} && git commit -F - <<`));
  assert.ok(!/- '?Bash'?\n|git push/.test(skill.split('\n---\n')[0]));
});
