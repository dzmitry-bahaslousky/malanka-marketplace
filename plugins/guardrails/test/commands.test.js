'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { findGitBypass } = require('../scripts/lib/git-bypass');
const { findDangerous } = require('../scripts/lib/dangerous');
const { splitSegments } = require('../scripts/lib/shell');

test('git bypass: denied', () => {
  for (const command of [
    'git commit --no-verify -m "x"',
    'git commit -n -m "x"',
    'git commit -anm "x"',
    'git commit -m "x" --no-verify',
    'git add . && git commit --no-verify -m x',
    'git push --no-verify',
    'git -C repo commit --no-verify',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git -c CORE.HOOKSPATH=/dev/null commit -m x',
    'git config core.hooksPath /dev/null',
    'git config --unset core.hooksPath',
    'sudo git commit --no-verify',
    '/usr/bin/git commit --no-verify',
    'bash -c "git commit --no-verify -m x"',
    'eval "git commit --no-verify"',
    'echo ok; (cd repo && git commit --no-verify)',
    'FOO=1 git commit --no-verify',
  ]) {
    assert.ok(findGitBypass(command), command);
  }
});

test('git bypass: allowed', () => {
  for (const command of [
    'git commit -m "x"',
    'git commit -m "explain --no-verify"',
    'git commit -m --no-verify',
    'git commit -m "x" -- --no-verify',
    'git push -n',
    'git merge -n feature',
    'git config core.hooksPath',
    'git config --get core.hooksPath',
    'git log --grep no-verify',
    'echo "git commit --no-verify"',
    'git commit -m "$(cat <<\'EOF\'\nwhy we never use git commit --no-verify\nEOF\n)"',
    'cat > notes.txt <<EOF\ngit commit --no-verify\nEOF',
    'npm test',
  ]) {
    assert.strictEqual(findGitBypass(command), null, command);
  }
});

test('dangerous commands: found', () => {
  for (const command of [
    'rm -rf build',
    'rm -r build',
    'rm -fR build',
    'rm --recursive build',
    'sudo -u app rm -rf /srv/app',
    'git reset --hard HEAD~1',
    'git clean -fd',
    'git push --force',
    'git push -f origin main',
    'git push --force-with-lease',
    'git push origin +main',
    'git branch -D old',
    'psql -c "DROP TABLE users"',
    'mysql -e "delete from orders where id = 1"',
    'cd repo && git reset --hard',
    'sh -c "rm -rf out"',
  ]) {
    assert.ok(findDangerous(command), command);
  }
});

test('dangerous commands: not found', () => {
  for (const command of [
    'rm notes.txt',
    'rm -f notes.txt',
    'git reset HEAD file',
    'git reset --soft HEAD~1',
    'git clean -n',
    'git push origin main',
    'git branch -d merged',
    'echo "rm -rf is dangerous"',
    'grep -r "DROP" docs',
    'ls -R',
  ]) {
    assert.strictEqual(findDangerous(command), null, command);
  }
});

test("dangerous commands: the project's own patterns", () => {
  assert.ok(findDangerous('terraform destroy', ['terraform\\s+destroy']));
  assert.strictEqual(findDangerous('terraform plan', ['terraform\\s+destroy']), null);
  assert.strictEqual(findDangerous('ls', ['(broken']), null);
});

test('shell reader keeps quoted text as one word', () => {
  assert.deepStrictEqual(splitSegments('a "b; c" | d \'e && f\''), [['a', 'b; c'], ['d', 'e && f']]);
});
