'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { describeChange, commandChanges } = require('../scripts/lib/changes');

test('commands that change something', () => {
  for (const command of [
    'rm old.txt',
    'cd app && git commit -m "x"',
    'git -C app push origin main',
    'git stash',
    'git checkout -- a.md',
    'git tag v1',
    'echo hi > notes.md',
    'echo hi >> ~/notes.md',
    'cat > a.md <<\'E\'\nhello\nE',
    'cat <<E > a.md\nhello\nE',
    "sed -i 's/a/b/' a.md",
    'gh pr create --title x',
    'gh api -X DELETE repos/a/b',
    'curl -s -X POST https://example.com',
    'sudo systemctl restart nginx',
    'for f in a b; do cp $f /srv/$f; done',
    'cp /tmp/a report.md',
    'npm install left-pad',
    'python3 - <<\'E\'\nopen("a.md", "w").write("x")\nE',
    "python3 -c \"from pathlib import Path\np = Path('a.md')\nwith p.open('x') as f:\n    f.write('hi')\"",
    "python3 -c \"open(Path('a.md'), mode='w').write('hi')\"",
    'python3 -c "open(\\"a.md\\", \\"a\\").write(1)"',
    "python3 -c \"open('a.md', 'r+b').write(b'x')\"",
    "node -e \"fs.appendFileSync('a.md', 'x')\"",
    'D=out; echo x > $D/a',
    'claude plugin install a@b',
  ]) assert.ok(commandChanges(command), command);
});

test('commands that only look, or touch scratch files', () => {
  for (const command of [
    'ls -la 2>/dev/null',
    'grep -rn "a > b" src 2>&1 | head',
    'git status -sb; git log --oneline -3; git diff main...HEAD',
    'git stash list; git branch -a; git tag -l; git fetch -q',
    'echo "git push && rm -rf x"',
    'grep -n "git commit" README.md',
    "python3 - <<'E'\nprint(open('a').read())\nx = 1 > 0\nE",
    "python3 -c \"print(open('a.md', 'rb').read(), Path('a').open('r').read(), Path('a').open().read())\"",
    "python3 -c \"print(open(Path('a.md'), encoding='utf-8').read())\"",
    'node --test',
    'crontab -l | head',
    'cd ~/notes && git pull -q --ff-only; git switch -q main; git checkout main',
    'gh pr view 3; gh api repos/a/b',
    'curl -s https://example.com -o /dev/null',
    'mkdir -p /tmp/x && echo hi > /tmp/x/a',
    'T=$(mktemp -d); cd $T; echo hi > a; rm a',
    'D=/tmp/x; echo hi > "$D/a"',
    "jq 'select(.a > 1)' data.json",
    "awk '$1 > 5' data.txt",
  ]) assert.ok(!commandChanges(command), command);
});

test('editing tools and connected services', () => {
  assert.strictEqual(describeChange('Edit', { file_path: '/p/a.md' }), 'file /p/a.md');
  assert.strictEqual(describeChange('NotebookEdit', { notebook_path: '/p/a.ipynb' }), 'file /p/a.ipynb');
  assert.strictEqual(describeChange('Write', { file_path: '/tmp/a.md' }), '');
  assert.strictEqual(describeChange('Read', { file_path: '/p/a.md' }), '');
  assert.ok(describeChange('mcp__tracker__create_issue', {}));
  assert.ok(describeChange('mcp__tracker__editIssue', {}));
  assert.ok(describeChange('mcp__plugin_todoist_todoist__add-tasks', {}));
  assert.ok(!describeChange('mcp__plugin_todoist_todoist__find-completed-tasks', {}));
  assert.ok(!describeChange('mcp__tracker__getIssue', {}));
  assert.ok(!describeChange('mcp__drive__read_file_content', {}));
});
