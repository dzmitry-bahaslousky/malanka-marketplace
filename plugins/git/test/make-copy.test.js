'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { makeCopy } = require('../skills/review/scripts/make-copy.js');

function inRepo(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-copy-test-'));
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  const copies = [];
  const copy = (version, from = dir) => { const made = makeCopy(from, version); copies.push(made); return made; };
  try {
    git('init', '-q');
    write('.gitignore', '.env\n');
    write('.gitattributes', 'test export-ignore\n');
    write('a.txt', 'committed');
    write('test/a.test.txt', 'a test');
    write('gone.txt', 'x');
    git('add', '--', '.gitignore', '.gitattributes', 'a.txt', 'test/a.test.txt', 'gone.txt');
    git('commit', '-qm', 'first');
    write('a.txt', 'staged');
    git('add', '--', 'a.txt');
    write('a.txt', 'on disk');
    write('new file.txt', 'untracked');
    write('.env', 'PASSWORD=x');
    fs.rmSync(path.join(dir, 'gone.txt'));
    run({ dir, git, copy, read: (made, file) => fs.readFileSync(path.join(made, file), 'utf8') });
  } finally {
    for (const folder of [dir, ...copies]) fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('each version gives its own content, and the repository stays as it was', () => inRepo(({ dir, git, copy, read }) => {
  const before = git('status', '--porcelain') + git('diff', '--cached');
  assert.equal(read(copy('HEAD'), 'a.txt'), 'committed');
  assert.equal(read(copy('--staged'), 'a.txt'), 'staged');
  assert.equal(read(copy('--working-tree'), 'a.txt'), 'on disk');
  assert.equal(read(copy('HEAD', path.join(dir, 'test')), 'a.txt'), 'committed');
  assert.equal(git('status', '--porcelain') + git('diff', '--cached'), before);
}));

test('the working tree copy has new files, but no deleted or ignored ones', () => inRepo(({ copy }) => {
  const made = copy('--working-tree');
  assert.ok(fs.existsSync(path.join(made, 'new file.txt')));
  for (const file of ['gone.txt', '.env', '.git']) assert.ok(!fs.existsSync(path.join(made, file)), file);
}));

test('tests marked export-ignore are still copied', () => inRepo(({ copy, read }) => {
  assert.equal(read(copy('HEAD'), 'test/a.test.txt'), 'a test');
}));

test('a sparse checkout includes the full index and refuses an incomplete working tree', () => inRepo(({ dir, git, copy, read }) => {
  git('update-index', '--skip-worktree', 'test/a.test.txt');
  fs.rmSync(path.join(dir, 'test/a.test.txt'));
  assert.equal(read(copy('--staged'), 'test/a.test.txt'), 'a test');
  assert.throws(() => copy('--working-tree'), /Sparse checkout omits test\/a.test.txt/);
}));

test('links inside a copy work, but a link back to the original stops the run', () => inRepo(({ dir, git, copy, read }) => {
  fs.symlinkSync('a.txt', path.join(dir, 'local'));
  git('add', '--', 'local');
  assert.equal(read(copy('--staged'), 'local'), 'staged');
  assert.equal(read(copy('--working-tree'), 'local'), 'on disk');

  fs.symlinkSync(path.join(dir, 'a.txt'), path.join(dir, 'outside'));
  git('add', '--', 'outside');
  git('commit', '-qm', 'add links');
  for (const version of ['HEAD', '--staged', '--working-tree']) {
    assert.throws(() => copy(version), /Link points outside the review copy: outside/);
  }
}));

test('a directory link to the root does not recurse and a directory link out is rejected', () => inRepo(({ dir, copy, read }) => {
  fs.symlinkSync('..', path.join(dir, 'test', 'parent'));
  assert.equal(read(copy('--working-tree'), 'test/parent/a.txt'), 'on disk');
  fs.symlinkSync(dir, path.join(dir, 'test', 'outside'));
  assert.throws(() => copy('--working-tree'), /Link points outside the review copy: test[/\\]outside/);
}));

test('an unknown commit is an error and leaves no folder behind', () => inRepo(({ dir }) => {
  const script = path.join(__dirname, '../skills/review/scripts/make-copy.js');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'make-copy-tmp-'));
  const result = spawnSync('node', [script, dir, 'nope'], { encoding: 'utf8', env: { ...process.env, TMPDIR: temp, TEMP: temp } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Could not make a copy/);
  assert.deepEqual(fs.readdirSync(temp), []);
  fs.rmSync(temp, { recursive: true });
}));
