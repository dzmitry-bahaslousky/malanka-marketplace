'use strict';

// Runs the real program the way Claude Code does. The two models are replaced
// by a small script that prints a prepared answer and records what it was
// asked, so the tests need no login and cost nothing.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const FAKE_MODEL = `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
const model = args[args.indexOf('--model') + 1];
const input = fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ model, input, args }) + '\\n');
const prompt = args[args.indexOf('--system-prompt') + 1];
const file = prompt.startsWith('You tidy up') ? process.env.FAKE_GROUP
  : prompt.startsWith('You merge') ? process.env.FAKE_MERGE
    : prompt.startsWith('You shorten') ? process.env.FAKE_TRIM
      : model === 'haiku' ? process.env.FAKE_FIND : prompt.startsWith('You judge') ? process.env.FAKE_CHECK : process.env.FAKE_WRITE;
if (!fs.existsSync(file)) process.exit(1);
const text = fs.readFileSync(file, 'utf8');
// With FAKE_COST the answer comes the way Claude Code gives it on request:
// wrapped in JSON, together with what the run cost.
process.stdout.write(process.env.FAKE_COST
  ? JSON.stringify({ type: 'result', is_error: false, result: text, total_cost_usd: Number(process.env.FAKE_COST), usage: { input_tokens: 100, output_tokens: 20 } })
  : text);
`;

const SKILL_ANSWER = `DESCRIPTION: Tests fail with "connection refused": start the database first
BODY:
## When to use
Tests fail with "connection refused".

## Steps
1. make db-up
2. make test

## Pitfalls
The database needs 5 seconds to start.

## How to verify
make test passes.`;

function setup() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'self-learn-test-')));
  const env = {
    root,
    home: root,
    data: path.join(root, 'data'),
    config: path.join(root, '.claude'),
    bin: path.join(root, 'fake-claude.js'),
    log: path.join(root, 'model-calls.jsonl'),
    find: path.join(root, 'find-answer.json'),
    write: path.join(root, 'write-answer.txt'),
    check: path.join(root, 'check-answer.json'),
    group: path.join(root, 'group-answer.json'),
    merge: path.join(root, 'merge-answer.txt'),
    trim: path.join(root, 'trim-answer.txt'),
  };
  fs.writeFileSync(env.bin, FAKE_MODEL, { mode: 0o755 });
  // The weekly tidy-up ran just now, so the other tests see no tidy-up run.
  // Its own tests delete this file.
  fs.mkdirSync(env.data, { recursive: true });
  fs.writeFileSync(path.join(env.data, 'tidy.json'), JSON.stringify({ lastRun: Date.now() }));
  return env;
}

// A project folder, with the folder Claude Code would keep for it.
function project(env, name) {
  const dir = path.join(env.root, name);
  fs.mkdirSync(dir, { recursive: true });
  const key = dir.replace(/[^A-Za-z0-9]/g, '-');
  const transcripts = path.join(env.config, 'projects', key);
  fs.mkdirSync(transcripts, { recursive: true });
  return { dir, key, transcripts, memory: path.join(transcripts, 'memory', 'MEMORY.md') };
}

// Write a transcript with the given user requests. Returns its path.
function session(proj, id, requests, extra = []) {
  const lines = [];
  for (const text of requests) {
    lines.push({ type: 'user', cwd: proj.dir, message: { role: 'user', content: text } });
    lines.push({ type: 'assistant', cwd: proj.dir, message: { role: 'assistant', content: [{ type: 'text', text: `done: ${text}` }] } });
  }
  const file = path.join(proj.transcripts, `${id}.jsonl`);
  fs.writeFileSync(file, [...lines, ...extra].map(line => JSON.stringify(line)).join('\n') + '\n');
  return file;
}

function run(env, args, options = {}) {
  return spawnSync('node', [HOOK, ...args], {
    input: options.event ? JSON.stringify(options.event) : '',
    encoding: 'utf8',
    cwd: options.cwd || env.root,
    env: {
      PATH: process.env.PATH,
      HOME: env.home,
      CLAUDE_PLUGIN_DATA: env.data,
      SELF_LEARN_CLAUDE_BIN: env.bin,
      FAKE_LOG: env.log,
      FAKE_FIND: env.find,
      FAKE_WRITE: env.write,
      FAKE_CHECK: env.check,
      FAKE_GROUP: env.group,
      FAKE_MERGE: env.merge,
      FAKE_TRIM: env.trim,
      SELF_LEARN_MANAGED_DIR: path.join(env.root, 'managed'),
      ...options.env,
    },
  });
}

const answer = (env, value) => fs.writeFileSync(env.find, JSON.stringify(value));
const calls = env => (fs.existsSync(env.log) ? fs.readFileSync(env.log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []);
const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const three = ['fix the webhook', 'commit messages in English only', 'now run the tests'];
const habit = (text, sameAs = null) => ({ habits: [{ same_as: sameAs, text }], skills: [] });
// The line a saved habit gets in MEMORY.md: a link to its note, then the habit.
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const habitLine = (text, title = text) => `- [${title}](habit-${slug(title)}.md) — ${text}`;
const noteOf = (proj, title) => path.join(path.dirname(proj.memory), `habit-${slug(title)}.md`);
const skillDir = (proj, name) => path.join(proj.dir, '.claude', 'skills', name);

test('a session with fewer than 3 requests starts no model run', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, habit('Write commit messages in English'));
  const file = session(shop, 'monday', ['one', 'two']);
  assert.strictEqual(run(env, ['review', 'monday', file]).status, 0);
  assert.strictEqual(calls(env).length, 0);
  assert.strictEqual(json(path.join(env.data, 'progress.json')).monday.lines, 0);
});

test('one request that made Claude work a lot is reviewed', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [] });
  const call = { type: 'assistant', cwd: shop.dir, message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Bash', input: { command: 'make test' } }] } };
  run(env, ['review', 'few', session(shop, 'few', ['fix the build'], Array(19).fill(call))]);
  assert.strictEqual(calls(env).length, 0);
  run(env, ['review', 'many', session(shop, 'many', ['fix the build'], Array(20).fill(call))]);
  assert.strictEqual(calls(env).length, 1);
  assert.ok(json(path.join(env.data, 'progress.json')).many.lines > 0);
});

test('every model run is noted with its cost, and "runs" sums them up', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const cost = { env: { FAKE_COST: '0.25' } };
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in English' }], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)], cost);
  // The wrapped answer was understood: the skill exists.
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')));
  assert.ok(calls(env)[0].args.join(' ').includes('--output-format json'));

  const noted = read(path.join(env.data, 'runs.jsonl')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepStrictEqual(noted.map(entry => entry.kind), ['find', 'write', 'review']);
  assert.deepStrictEqual([noted[0].model, noted[0].ok, noted[0].cost, noted[0].tokensIn, noted[0].project, noted[0].session], ['haiku', true, 0.25, 100, 'shop', 'monday']);
  assert.strictEqual(noted[1].skill, 'run-tests-db');
  assert.deepStrictEqual([noted[2].habits, noted[2].skills], [1, ['run-tests-db']]);

  const report = run(env, ['runs']).stdout;
  assert.ok(report.includes('sessions reviewed: 1'));
  assert.ok(/all models: 2 runs, \d+s, \$0\.500/.test(report));
  assert.ok(/opus: 1 run, \d+s, \$0\.250/.test(report));
  assert.ok(report.includes('shop: 2 runs'));
  assert.ok(report.includes('1 habit sighting, skill run-tests-db'));
});

test('a habit is saved in the project memory after 2 sessions, not after 1', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, habit('Write commit messages in English'));
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(read(shop.memory), '');

  answer(env, habit('Write commit messages in English', 'H1'));
  run(env, ['review', 'wednesday', session(shop, 'wednesday', three)]);
  assert.strictEqual(read(shop.memory), `${habitLine('Write commit messages in English')}\n`);
  // The habit is a note of its own, in the form of Claude's memory notes.
  const note = read(noteOf(shop, 'Write commit messages in English'));
  assert.ok(note.startsWith('---\nname: habit-write-commit-messages-in-english\ndescription: "Write commit messages in English"\n'));
  assert.ok(note.includes('  type: feedback\n'));
  assert.ok(note.includes('\n---\n\nWrite commit messages in English\n'));
  // The second run was shown the habit, so it could recognise the repeat.
  assert.ok(calls(env)[1].input.includes('H1: Write commit messages in English'));
  assert.strictEqual(read(path.join(env.config, 'rules', 'habits.md')), '');
});

test('a habit the user called a lasting rule is saved after 1 session', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [{ same_as: null, title: 'Push rule', text: 'Never push without running the tests', lasting: true, conflicts_with: null }], skills: [] });
  run(env, ['review', 'a', session(shop, 'a', three)]);
  assert.strictEqual(read(shop.memory), `${habitLine('Never push without running the tests', 'Push rule')}\n`);
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('H1  [project shop]  Never push without running the tests'));
});

test('a habit that says the opposite of a memory line waits for the user', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const note = '- [Commit language](commits.md) — commit messages in Russian';
  fs.mkdirSync(path.dirname(shop.memory), { recursive: true });
  fs.writeFileSync(shop.memory, `${note}\n`);
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in English', lasting: true, conflicts_with: note }], skills: [] });
  run(env, ['review', 'a', session(shop, 'a', three)]);
  assert.strictEqual(read(shop.memory), `${note}\n`);

  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('P1  habit, project shop: Write commit messages in English\n      says the opposite of: [Commit language](commits.md) — commit messages in Russian'));

  // The next session in this project tells Claude, so that Claude asks.
  const begin = proj => ({ session_id: 'new', source: 'startup', cwd: proj.dir, transcript_path: path.join(proj.transcripts, 'new.jsonl') });
  const told = JSON.parse(run(env, ['start'], { event: begin(shop), cwd: shop.dir }).stdout);
  assert.ok(told.systemMessage.includes('1 learned item waits'));
  assert.strictEqual(told.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.ok(told.hookSpecificOutput.additionalContext.includes('new, not saved: "Write commit messages in English"'));
  assert.ok(told.hookSpecificOutput.additionalContext.includes('already saved: "[Commit language](commits.md) — commit messages in Russian"'));
  // A session of another project is not asked about it.
  const blog = project(env, 'blog');
  assert.strictEqual(JSON.parse(run(env, ['start'], { event: begin(blog), cwd: blog.dir }).stdout).hookSpecificOutput, undefined);

  const approved = run(env, ['approve', 'P1']).stdout;
  assert.ok(approved.includes('habit saved (project shop): Write commit messages in English'));
  assert.ok(approved.includes('it says the opposite of this line, which is still loaded: [Commit language](commits.md)'));
  // The memory line belongs to Claude or to the user: it is named, not changed.
  assert.strictEqual(read(shop.memory), `${note}\n${habitLine('Write commit messages in English')}\n`);
});

test('a habit that says the opposite of another habit waits for the user', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in English', lasting: true }], skills: [] });
  run(env, ['review', 'a', session(shop, 'a', three)]);
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in Russian', lasting: true, conflicts_with: 'H1' }], skills: [] });
  run(env, ['review', 'b', session(shop, 'b', three)]);
  assert.strictEqual(read(shop.memory), `${habitLine('Write commit messages in English')}\n`);
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('says the opposite of: Write commit messages in English'));
});

test('existing lines of MEMORY.md stay, and the habit is added once', () => {
  const env = setup();
  const shop = project(env, 'shop');
  fs.mkdirSync(path.dirname(shop.memory), { recursive: true });
  fs.writeFileSync(shop.memory, '- [Old note](old.md) — something Claude saved');
  fs.writeFileSync(path.join(path.dirname(shop.memory), 'old.md'), '---\nname: old\n---\n\nDeploy only on Fridays.\n\n**Why:** the release train.\n');
  answer(env, habit('Run tests with make test'));
  run(env, ['review', 'a', session(shop, 'a', three)]);
  run(env, ['review', 'b', session(shop, 'b', three)]);
  run(env, ['review', 'c', session(shop, 'c', three)]);
  assert.strictEqual(read(shop.memory), `- [Old note](old.md) — something Claude saved\n${habitLine('Run tests with make test')}\n`);
  // Claude's own note is shown to the model as already known, with what the
  // note says and not only its title. Our own habit is not: the model gets
  // it as a known habit.
  assert.ok(calls(env)[0].input.includes('ALREADY IN MEMORY:\n- [Old note](old.md) — something Claude saved\n    full note: Deploy only on Fridays. **Why:** the release train.'));
  assert.ok(!calls(env)[2].input.split('KNOWN SKILLS')[0].split('ALREADY IN MEMORY')[1].includes('make test'));
});

test("list shows what Claude's memory holds besides self-learn's own habits", () => {
  const env = setup();
  const shop = project(env, 'shop');
  fs.mkdirSync(path.dirname(shop.memory), { recursive: true });
  fs.writeFileSync(shop.memory, '- [Old note](old.md) — something Claude saved\n');
  assert.ok(!run(env, ['list'], { cwd: project(env, 'blog').dir }).stdout.includes('ALSO IN CLAUDE MEMORY'));
  answer(env, habit('Run tests with make test'));
  run(env, ['review', 'a', session(shop, 'a', three)]);
  run(env, ['review', 'b', session(shop, 'b', three)]);
  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('H1  [project shop]  Run tests with make test'));
  assert.ok(list.includes('ALSO IN CLAUDE MEMORY (not from self-learn, read-only)\n  [this project (shop)]  Old note — something Claude saved\n\nSKILLS'));
});

test('a habit seen in 2 projects moves to the file every project loads', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const blog = project(env, 'blog');
  answer(env, habit('Write commit messages in English'));
  run(env, ['review', 's1', session(shop, 's1', three)]);
  run(env, ['review', 's2', session(shop, 's2', three)]);
  assert.ok(read(shop.memory).includes(habitLine('Write commit messages in English')));
  assert.ok(fs.existsSync(noteOf(shop, 'Write commit messages in English')));

  run(env, ['review', 'b1', session(blog, 'b1', three)]);
  const global = read(path.join(env.config, 'rules', 'habits.md'));
  assert.ok(global.startsWith('# Habits\n'));
  assert.ok(global.includes('What the user says now always wins.'));
  assert.ok(global.endsWith('- Write commit messages in English\n'));
  // Not loaded twice in the first project.
  assert.ok(!read(shop.memory).includes('commit messages'));
  assert.ok(!fs.existsSync(noteOf(shop, 'Write commit messages in English')));
  assert.strictEqual(read(blog.memory), '');
});

test('reviewing one session twice counts it once, and reads only new lines', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, habit('Write commit messages in English'));
  const file = session(shop, 'monday', three);
  run(env, ['review', 'monday', file]);
  run(env, ['review', 'monday', file]);
  assert.strictEqual(calls(env).length, 1);

  // The session is continued with three more requests.
  const more = ['add a refund page', 'use the same layout', 'ship it'].flatMap(text => [
    { type: 'user', cwd: shop.dir, message: { role: 'user', content: text } },
  ]);
  fs.appendFileSync(file, more.map(line => JSON.stringify(line)).join('\n') + '\n');
  run(env, ['review', 'monday', file]);
  const second = calls(env)[1].input;
  assert.ok(second.includes('USER: add a refund page'));
  assert.ok(!second.includes('fix the webhook'));
  const state = json(path.join(env.data, 'habits.json'));
  assert.strictEqual(state.items[0].seen.length, 1);
  assert.strictEqual(read(shop.memory), '');
});

test('a failed model run leaves the lines unread for the next try', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const file = session(shop, 'monday', three); // no prepared answer: the model fails
  run(env, ['review', 'monday', file]);
  let entry = json(path.join(env.data, 'progress.json')).monday;
  assert.strictEqual(entry.lines, 0);
  assert.strictEqual(entry.retry, true);

  answer(env, { habits: [], skills: [] });
  run(env, ['review', 'monday', file]);
  entry = json(path.join(env.data, 'progress.json')).monday;
  assert.strictEqual(entry.lines, 6);
  assert.strictEqual(entry.retry, false);
});

test('a skill is written into the project by the strong model and hidden from git', () => {
  const env = setup();
  const shop = project(env, 'shop');
  spawnSync('git', ['init', '-q'], { cwd: shop.dir });
  answer(env, { habits: [], skills: [{ update: null, name: 'Run Tests DB', about: 'Tests need the database started first.' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)]);

  const dir = skillDir(shop, 'run-tests-db');
  const text = read(path.join(dir, 'SKILL.md'));
  assert.ok(text.startsWith('---\nname: run-tests-db\ndescription: "Tests fail with \\"connection refused\\": start the database first"\n---\n'));
  assert.ok(text.includes('1. make db-up'));
  const mark = json(path.join(dir, '.learned'));
  assert.deepStrictEqual(mark.projects, [shop.key]);
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku', 'opus']);
  assert.ok(calls(env)[1].input.startsWith('NAME: run-tests-db\n\nABOUT: Tests need the database started first.'));
  assert.ok(read(path.join(shop.dir, '.git', 'info', 'exclude')).includes('/.claude/skills/run-tests-db/'));
});

test('a skill about a tool every project uses goes to the global folder at once', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'chat-reply-no-threads', about: 'x', everywhere: true }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.ok(!fs.existsSync(skillDir(shop, 'chat-reply-no-threads')));
  assert.ok(read(path.join(env.config, 'skills', 'chat-reply-no-threads', 'SKILL.md')).includes('1. make db-up'));
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('chat-reply-no-threads  [all projects]'));
});

test('an update gives a skill a new name when it grew past the old one', () => {
  const env = setup();
  const shop = project(env, 'shop');
  spawnSync('git', ['init', '-q'], { cwd: shop.dir });
  answer(env, { habits: [], skills: [{ update: null, name: 'chat-read-big-attachment', about: 'first' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)]);
  run(env, ['skill-used'], { event: { session_id: 'x', cwd: shop.dir, tool_name: 'Skill', tool_input: { skill: 'chat-read-big-attachment' } }, env: { CLAUDE_PROJECT_DIR: shop.dir } });

  answer(env, { habits: [], skills: [{ update: 'chat-read-big-attachment', name: '', about: 'second' }] });
  fs.writeFileSync(env.write, `NAME: Read Oversized Tool Result\n${SKILL_ANSWER}`);
  run(env, ['review', 's2', session(shop, 's2', three)]);

  assert.ok(!fs.existsSync(skillDir(shop, 'chat-read-big-attachment')));
  const dir = skillDir(shop, 'read-oversized-tool-result');
  assert.ok(read(path.join(dir, 'SKILL.md')).startsWith('---\nname: read-oversized-tool-result\n'));
  // The count of uses and the old name are kept.
  const mark = json(path.join(dir, '.learned'));
  assert.deepStrictEqual([mark.uses, mark.formerNames], [1, ['chat-read-big-attachment']]);
  assert.ok(read(path.join(shop.dir, '.git', 'info', 'exclude')).includes('/.claude/skills/read-oversized-tool-result/'));

  // A name that another skill has is not taken.
  answer(env, { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's3', session(shop, 's3', three)]);
  answer(env, { habits: [], skills: [{ update: 'run-tests-db', name: '', about: 'y' }] });
  fs.writeFileSync(env.write, `NAME: read-oversized-tool-result\n${SKILL_ANSWER}`);
  run(env, ['review', 's4', session(shop, 's4', three)]);
  assert.ok(fs.existsSync(skillDir(shop, 'run-tests-db')));
});

test('learn saves a skill the user asked for, and the review of that session leaves it alone', () => {
  const env = setup();
  const shop = project(env, 'shop');
  spawnSync('git', ['init', '-q'], { cwd: shop.dir });
  const learn = (args, text) => spawnSync('node', [HOOK, 'learn', ...args], {
    input: text, encoding: 'utf8', cwd: shop.dir,
    env: { PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data, CLAUDE_PROJECT_DIR: shop.dir },
  });

  const saved = learn(['monday', 'Run Tests DB'], SKILL_ANSWER);
  const dir = skillDir(shop, 'run-tests-db');
  assert.strictEqual(saved.stdout.split('\n')[0], path.join(dir, 'SKILL.md'));
  assert.ok(read(path.join(dir, 'SKILL.md')).startsWith('---\nname: run-tests-db\ndescription: "Tests fail with'));
  const mark = json(path.join(dir, '.learned'));
  assert.deepStrictEqual([mark.savedIn, mark.byHand, mark.projects], ['monday', true, [shop.key]]);
  assert.ok(read(path.join(shop.dir, '.git', 'info', 'exclude')).includes('/.claude/skills/run-tests-db/'));
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('run-tests-db  [this project]'));

  // The review of the same session wants to rewrite it: nothing happens.
  answer(env, { habits: [], skills: [{ update: 'run-tests-db', name: '', about: 'x' }], outdated: [] });
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', '2. make test-all'));
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku'], 'the strong model was not asked');
  assert.ok(read(path.join(dir, 'SKILL.md')).includes('2. make test\n'));
  // A later session may improve it, as with any learned skill.
  run(env, ['review', 'tuesday', session(shop, 'tuesday', three)]);
  assert.ok(read(path.join(dir, 'SKILL.md')).includes('2. make test-all'));

  // Saving again under the same name replaces the text; "global" puts a skill in the global folder.
  learn(['wednesday', 'run-tests-db'], SKILL_ANSWER.replace('1. make db-up', '1. make db-start'));
  assert.ok(read(path.join(dir, 'SKILL.md')).includes('1. make db-start'));
  learn(['wednesday', 'chat-reply', 'global'], SKILL_ANSWER);
  assert.ok(fs.existsSync(path.join(env.config, 'skills', 'chat-reply', 'SKILL.md')));

  // A skill of the user is never overwritten, and text that is no skill is refused.
  const own = skillDir(shop, 'deploy');
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, 'SKILL.md'), 'mine');
  const refused = learn(['wednesday', 'deploy'], SKILL_ANSWER);
  assert.strictEqual(refused.status, 1);
  assert.ok(refused.stderr.includes('was not written by self-learn'));
  assert.strictEqual(read(path.join(own, 'SKILL.md')), 'mine');
  assert.strictEqual(learn(['wednesday', 'notes'], 'just some text').status, 1);
  assert.ok(!fs.existsSync(skillDir(shop, 'notes')));
});

test('no skill is saved when the strong model answers NONE', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'deploy', about: 'x' }] });
  fs.writeFileSync(env.write, 'NONE');
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.ok(!fs.existsSync(path.join(shop.dir, '.claude')));
});

test("a skill of the user with the same name is left alone, and gets a proposal instead of a twin", () => {
  const env = setup();
  const shop = project(env, 'shop');
  const mine = skillDir(shop, 'deploy');
  fs.mkdirSync(mine, { recursive: true });
  fs.writeFileSync(path.join(mine, 'SKILL.md'), 'my own deploy skill');
  answer(env, { habits: [], skills: [{ update: 'deploy', name: 'deploy', about: 'Restart the queue after a deploy.' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(read(path.join(mine, 'SKILL.md')), 'my own deploy skill');
  assert.ok(!fs.existsSync(skillDir(shop, 'deploy-2')), 'no twin of a skill that is not ours');
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku'], 'no skill is written');
  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('proposal for skill "deploy" (project shop, not written by self-learn): Restart the queue after a deploy.'));
});

test('a skill updated from a second project moves to the global folder', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const blog = project(env, 'blog');
  answer(env, { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'first' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)]);

  answer(env, { habits: [], skills: [{ update: 'run-tests-db', name: '', about: 'second' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', '2. make test\n3. make db-down'));
  run(env, ['review', 'b1', session(blog, 'b1', three)]);

  // The second run was shown the skill, and the writer got its old text.
  assert.ok(calls(env)[2].input.includes('KNOWN SKILLS:\nrun-tests-db: Tests fail'));
  assert.ok(calls(env)[3].input.includes('EXISTING SKILL:\nDESCRIPTION: Tests fail'));
  assert.ok(!fs.existsSync(skillDir(shop, 'run-tests-db')));
  const dir = path.join(env.config, 'skills', 'run-tests-db');
  assert.ok(read(path.join(dir, 'SKILL.md')).includes('3. make db-down'));
  assert.deepStrictEqual(json(path.join(dir, '.learned')).projects.sort(), [blog.key, shop.key].sort());
});

// Two skills in project shop: one to be replaced, one with an outdated step.
function twoSkills(env, shop) {
  fs.writeFileSync(env.write, SKILL_ANSWER);
  answer(env, { habits: [], skills: [{ update: null, name: 'save-logs', about: 'x' }, { update: null, name: 'run-e2e', about: 'y' }] });
  run(env, ['review', 's1', session(shop, 's1', three)]);
  fs.writeFileSync(env.log, '');
}

test('a skill shown to be no longer needed waits for the user before it is archived', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [], outdated: [{ skill: 'save-logs', replaced: true, why: 'Search keeps the logs of restarted pods.' }] });
  run(env, ['review', 's2', session(shop, 's2', three)]);

  // Nothing is archived until the user says so.
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'save-logs'), 'SKILL.md')));
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku']);
  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('P1  archive skill "save-logs" (outdated, project shop): Search keeps the logs of restarted pods.'));
  assert.ok(run(env, ['show', 'P1']).stdout.includes('why: Search keeps the logs'));
  const start = { session_id: 'new', source: 'startup', cwd: shop.dir, transcript_path: path.join(shop.transcripts, 'new.jsonl') };
  assert.ok(JSON.parse(run(env, ['start'], { event: start }).stdout).systemMessage.includes('1 learned item waits'));

  assert.ok(run(env, ['approve', 'P1']).stdout.includes('archived skill "save-logs"'));
  assert.ok(!fs.existsSync(skillDir(shop, 'save-logs')));
  assert.ok(fs.existsSync(skillDir(shop, 'run-e2e')));
});

test('a skill with an outdated step is rewritten by the strong model', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [], outdated: [{ skill: 'run-e2e', replaced: false, why: 'Search keeps the logs of restarted pods.' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', '2. make test\n3. search the logs'));
  run(env, ['review', 's2', session(shop, 's2', three)]);

  const [, write] = calls(env);
  assert.ok(write.input.startsWith('NAME: run-e2e\n\nABOUT: Some steps of this skill are outdated: Search keeps the logs of restarted pods.'));
  assert.ok(write.input.includes('EXISTING SKILL:\nDESCRIPTION: Tests fail'));
  assert.ok(read(path.join(skillDir(shop, 'run-e2e'), 'SKILL.md')).includes('3. search the logs'));
  assert.ok(!run(env, ['list'], { cwd: shop.dir }).stdout.includes('WAITING'));
});

test('an outdated name that is not a skill of ours in this project changes nothing', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const blog = project(env, 'blog');
  twoSkills(env, shop);
  const mine = skillDir(blog, 'deploy');
  fs.mkdirSync(mine, { recursive: true });
  fs.writeFileSync(path.join(mine, 'SKILL.md'), 'my own deploy skill');
  answer(env, { habits: [], skills: [], outdated: [
    { skill: 'save-logs', replaced: true, why: 'a skill of another project' },
    { skill: 'deploy', replaced: false, why: 'the user\'s own skill' },
    { skill: 'no-such-skill', replaced: true, why: 'unknown' },
  ] });
  run(env, ['review', 'b1', session(blog, 'b1', three)]);

  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku']);
  assert.strictEqual(read(path.join(mine, 'SKILL.md')), 'my own deploy skill');
  assert.ok(!run(env, ['list'], { cwd: blog.dir }).stdout.includes('WAITING'));
});

test('using a skill is noted, by the tool and by a typed command', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)]);
  const mark = path.join(skillDir(shop, 'run-tests-db'), '.learned');
  assert.strictEqual(json(mark).uses, 0);

  const used = run(env, ['skill-used'], { event: { session_id: 's2', cwd: shop.dir, tool_name: 'Skill', tool_input: { skill: 'run-tests-db' } } });
  assert.strictEqual(used.stdout, '');
  assert.strictEqual(json(mark).uses, 1);

  const typed = { type: 'user', cwd: shop.dir, message: { role: 'user', content: '<command-name>/run-tests-db</command-name>' } };
  run(env, ['review', 's3', session(shop, 's3', ['one'], [typed])]);
  assert.strictEqual(json(mark).uses, 2);
  assert.ok(json(mark).lastUsed > 0);
});

// A session that used the skill: Claude started it through the Skill tool.
function sessionUsing(proj, id, name, requests = ['run the e2e tests']) {
  const use = { type: 'assistant', cwd: proj.dir, message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Skill', input: { skill: name } }] } };
  const after = { type: 'assistant', cwd: proj.dir, message: { role: 'assistant', content: [{ type: 'text', text: 'the tests passed' }] } };
  return session(proj, id, requests, [use, after]);
}
const verdict = (env, value) => fs.writeFileSync(env.check, JSON.stringify({ reason: 'r', unclear: '', change: '', ...value }));
const marks = (proj, name) => json(path.join(skillDir(proj, name), '.learned'));

test('a skill used in a session is checked, even in a short session', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [] });
  verdict(env, { verdict: 'helped', action: 'keep', reason: 'The tests passed after the steps.' });
  run(env, ['review', 's2', sessionUsing(shop, 's2', 'run-e2e')]);

  const [find, check] = calls(env);
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku', 'opus']);
  assert.ok(find.input.includes('TOOL Skill: run-e2e'));
  assert.ok(check.input.startsWith('SKILL: run-e2e\nDESCRIPTION: Tests fail'));
  assert.ok(check.input.includes('EARLIER CHECKS:\n(none)'));
  assert.ok(check.input.includes('USER: run the e2e tests') && check.input.includes('CLAUDE: the tests passed'));
  const [kept] = marks(shop, 'run-e2e').checks;
  assert.strictEqual(kept.verdict, 'helped');
  assert.strictEqual(kept.action, 'keep');
  assert.strictEqual(kept.session, 's2');
  assert.strictEqual(marks(shop, 'save-logs').checks, undefined);

  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('checked 1 time: helped 1'));
  assert.ok(list.includes('helped, kept. The tests passed after the steps.'));
  assert.ok(run(env, ['runs']).stdout.includes('checked run-e2e: helped'));
});

test('a check that finds an unclear step has the skill rewritten', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [] });
  verdict(env, { verdict: 'partly', action: 'rewrite', reason: 'Claude had to guess the port.', change: 'Name the port 5432.' });
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', '2. make test PORT=5432'));
  run(env, ['review', 's2', sessionUsing(shop, 's2', 'run-e2e')]);

  const write = calls(env)[2];
  assert.ok(write.input.startsWith('NAME: run-e2e\n\nABOUT: A check after the skill was used found: Claude had to guess the port. Fix: Name the port 5432.'));
  assert.ok(read(path.join(skillDir(shop, 'run-e2e'), 'SKILL.md')).includes('PORT=5432'));
  assert.strictEqual(marks(shop, 'run-e2e').checks[0].action, 'rewrite');
});

test('a skill is archived only when it failed again, not after one failure', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [] });
  verdict(env, { verdict: 'did_not_help', action: 'remove', reason: 'The command does not exist.' });
  run(env, ['review', 's2', sessionUsing(shop, 's2', 'run-e2e')]);
  assert.ok(fs.existsSync(skillDir(shop, 'run-e2e')));
  assert.strictEqual(marks(shop, 'run-e2e').checks[0].action, 'keep');

  run(env, ['review', 's3', sessionUsing(shop, 's3', 'run-e2e')]);
  assert.ok(calls(env).pop().input.includes(': The command does not exist.'));
  assert.ok(!fs.existsSync(skillDir(shop, 'run-e2e')));
  const [archived] = fs.readdirSync(path.join(env.data, 'archive'));
  assert.ok(archived.startsWith('run-e2e-'));
  assert.strictEqual(json(path.join(env.data, 'archive', archived, '.learned')).checks.length, 2);
  assert.ok(run(env, ['runs']).stdout.includes('checked run-e2e: did not help, archived'));
});

test('a skill saved by hand in the session is not checked there', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  const mark = path.join(skillDir(shop, 'run-e2e'), '.learned');
  fs.writeFileSync(mark, JSON.stringify({ ...json(mark), savedIn: 's2' }));
  answer(env, { habits: [], skills: [] });
  verdict(env, { verdict: 'helped', action: 'keep' });
  run(env, ['review', 's2', sessionUsing(shop, 's2', 'run-e2e')]);
  // A one-request session with no other skill used is too short for a review.
  assert.strictEqual(read(env.log).trim(), '');
});

test('a new session archives skills nobody used, and never the user\'s own', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)]);
  const dir = skillDir(shop, 'run-tests-db');
  const mine = skillDir(shop, 'mine');
  fs.mkdirSync(mine);
  fs.writeFileSync(path.join(mine, 'SKILL.md'), 'old but mine');
  const old = Date.now() - 40 * DAY;
  fs.utimesSync(mine, old / 1000, old / 1000);

  const start = { session_id: 'new', source: 'startup', cwd: shop.dir, transcript_path: path.join(shop.transcripts, 'new.jsonl') };
  run(env, ['start'], { event: start });
  assert.ok(fs.existsSync(dir)); // written today: stays

  const mark = path.join(dir, '.learned');
  fs.writeFileSync(mark, JSON.stringify({ ...json(mark), created: old, updated: old }));
  const result = run(env, ['start'], { event: start });
  assert.strictEqual(result.stdout, '');
  assert.ok(!fs.existsSync(dir));
  assert.ok(fs.existsSync(mine));
  const archived = fs.readdirSync(path.join(env.data, 'archive'));
  assert.strictEqual(archived.length, 1);
  assert.ok(archived[0].startsWith('run-tests-db-'));
});

test('a habit is not written into a project whose memory is turned off', () => {
  const env = setup();
  const shop = project(env, 'shop');
  fs.mkdirSync(path.join(shop.dir, '.claude'));
  fs.writeFileSync(path.join(shop.dir, '.claude', 'settings.json'), JSON.stringify({ autoMemoryEnabled: false }));
  answer(env, habit('Write commit messages in English'));
  run(env, ['review', 's1', session(shop, 's1', three)]);
  run(env, ['review', 's2', session(shop, 's2', three)]);
  assert.strictEqual(read(shop.memory), '');
  assert.strictEqual(json(path.join(env.data, 'habits.json')).items[0].seen.length, 2);
});

test('remove deletes a habit from memory and archives a skill; global widens one', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in English' }], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)]);
  run(env, ['review', 's2', session(shop, 's2', three)]);
  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('H1  [project shop]  Write commit messages in English'));
  assert.ok(list.includes('run-tests-db  [this project]'));

  assert.ok(run(env, ['global', 'H1']).stdout.includes('now for all projects'));
  assert.strictEqual(read(shop.memory), '');
  assert.ok(read(path.join(env.config, 'rules', 'habits.md')).includes('- Write commit messages in English'));

  run(env, ['remove', 'h1']);
  assert.ok(!read(path.join(env.config, 'rules', 'habits.md')).includes('commit messages'));
  assert.strictEqual(json(path.join(env.data, 'habits.json')).items.length, 0);

  assert.ok(run(env, ['remove', 'run-tests-db'], { cwd: shop.dir }).stdout.includes('archived skill'));
  assert.ok(!fs.existsSync(skillDir(shop, 'run-tests-db')));
  assert.strictEqual(run(env, ['remove', 'nothing']).status, 1);
});

test('a new session finds sessions that closed without a review', () => {
  const env = setup();
  const shop = project(env, 'shop');
  process.env.CLAUDE_PLUGIN_DATA = env.data;
  const { unfinished } = require('../scripts/lib/review');
  const store = require('../scripts/lib/store');
  const now = Date.now();
  const installed = now - 3 * DAY;
  const age = (id, ms) => {
    const file = session(shop, id, three);
    fs.utimesSync(file, (now - ms) / 1000, (now - ms) / 1000);
    return file;
  };
  age('before-install', 5 * DAY);
  age('still-open', 5 * MINUTE);
  const crashed = age('crashed', 2 * 60 * MINUTE);
  const reviewed = age('reviewed', 3 * 60 * MINUTE);
  age('current', 2 * 60 * MINUTE);
  store.update('progress.json', {}, progress => {
    progress.reviewed = { lines: 6, size: fs.statSync(reviewed).size, at: now };
  });
  const found = unfinished(shop.transcripts, 'current', installed, now);
  assert.deepStrictEqual(found.map(item => item.file), [crashed]);
});

test('the first run copies what the plugin learned under its old name', () => {
  const env = setup();
  const old = path.join(env.root, 'plugins-data', 'reflect-market');
  const data = path.join(env.root, 'plugins-data', 'self-learn-market');
  fs.mkdirSync(old, { recursive: true });
  fs.writeFileSync(path.join(old, 'installed'), '1');
  fs.writeFileSync(path.join(old, 'habits.json'), JSON.stringify({
    next: 2,
    items: [{ id: 'H1', text: 'Run tests with make test', seen: [{ session: 'a', project: 'shop', name: 'shop', at: 1 }], saved: { global: false, projects: {} } }],
  }));
  const list = () => run(env, ['list'], { env: { CLAUDE_PLUGIN_DATA: data } }).stdout;
  assert.ok(list().includes('H1  [counting, seen in 1 session]  Run tests with make test'));
  // Later changes under the old name are not copied again.
  fs.writeFileSync(path.join(old, 'habits.json'), JSON.stringify({ next: 1, items: [] }));
  assert.ok(list().includes('H1  [counting'));
  assert.ok(fs.existsSync(path.join(old, 'habits.json')));
});

test('hooks stay quiet on broken input and inside the model helper', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const broken = spawnSync('node', [HOOK, 'start'], { input: 'not json', encoding: 'utf8', env: { PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data } });
  assert.strictEqual(broken.status, 0);
  assert.strictEqual(broken.stdout, '');
  const file = session(shop, 'helper', three);
  run(env, ['end'], { event: { session_id: 'helper', transcript_path: file, cwd: shop.dir }, env: { SELF_LEARN_CHILD: '1' } });
  assert.ok(!fs.existsSync(path.join(env.data, 'installed')));
});

// ---- broken rules, simpler skills, proof, earlier sessions ----

test('a saved habit broken in 2 sessions gets an automatic check offered, quietly', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [{ same_as: null, title: 'Tests first', text: 'Run the tests before every commit', lasting: true }], skills: [] });
  run(env, ['review', 'a', session(shop, 'a', three)]);
  // The model may list the habit as seen again too: it is counted as broken only.
  const broke = { habits: [{ same_as: 'H1', text: 'Run the tests before every commit' }], skills: [], broken: [{ habit: 'H1', skill: null, what: 'Committed without running the tests.', check: 'A PreToolUse hook that blocks git commit until make test passed.' }] };
  answer(env, broke);
  run(env, ['review', 'b', session(shop, 'b', three)]);
  // The model saw that the habit is already saved.
  assert.ok(calls(env)[1].input.includes('H1 (saved): Run the tests before every commit'));
  // One break: counted, nothing offered yet. The same session again counts once.
  run(env, ['review', 'b', session(shop, 'b', [...three, 'and one more'])]);
  assert.strictEqual(json(path.join(env.data, 'habits.json')).items[0].violations.length, 1);
  assert.strictEqual(json(path.join(env.data, 'habits.json')).items[0].seen.length, 1);
  assert.ok(!fs.existsSync(path.join(env.data, 'pending.json')) || !json(path.join(env.data, 'pending.json')).items.length);

  run(env, ['review', 'c', session(shop, 'c', three)]);
  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('broken in 2 sessions'));
  assert.ok(list.includes('P1  automatic check for habit H1 "Run the tests before every commit": broken in 2 sessions'));
  assert.ok(list.includes('idea: A PreToolUse hook that blocks git commit until make test passed.'));
  // The habit text is left as it was.
  assert.ok(read(shop.memory).includes('Run the tests before every commit'));
  // Not announced at a session start.
  const start = { session_id: 'new', source: 'startup', cwd: shop.dir, transcript_path: path.join(shop.transcripts, 'new.jsonl') };
  assert.strictEqual(run(env, ['start'], { event: start, cwd: shop.dir }).stdout, '');
  // A third break does not ask again.
  run(env, ['review', 'd', session(shop, 'd', three)]);
  assert.strictEqual(json(path.join(env.data, 'pending.json')).items.length, 1);
  const approved = run(env, ['approve', 'P1']).stdout;
  assert.ok(approved.includes('set up an automatic check for habit H1'));
  assert.ok(approved.includes('adds no hook by itself'));
});

test('a skill step broken in 2 sessions gets a check offered instead of a rewrite', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  const broke = { habits: [], skills: [{ update: 'run-e2e', name: '', about: 'add a reminder' }], broken: [{ habit: null, skill: 'run-e2e', what: 'Skipped make db-up, tests failed.', check: 'A test script that starts the database itself.' }] };
  answer(env, broke);
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('1. make db-up', '1. ALWAYS make db-up'));
  run(env, ['review', 's2', session(shop, 's2', three)]);
  // The first break leaves the usual rewrite.
  assert.ok(read(path.join(skillDir(shop, 'run-e2e'), 'SKILL.md')).includes('ALWAYS'));
  assert.strictEqual(marks(shop, 'run-e2e').violations.length, 1);

  fs.writeFileSync(env.write, SKILL_ANSWER.replace('1. make db-up', '1. REALLY make db-up'));
  fs.writeFileSync(env.log, '');
  run(env, ['review', 's3', session(shop, 's3', three)]);
  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku'], 'no rewrite at the second break');
  assert.ok(!read(path.join(skillDir(shop, 'run-e2e'), 'SKILL.md')).includes('REALLY'));
  const shown = run(env, ['show', 'P1'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } }).stdout;
  assert.ok(shown.includes('automatic check for skill "run-e2e"'));
  assert.ok(shown.includes('idea: A test script that starts the database itself.'));
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('a step was broken in 2 sessions'));
});

test('a check that finds a step to take out has the skill simplified, even when it helped', () => {
  const env = setup();
  const shop = project(env, 'shop');
  twoSkills(env, shop);
  answer(env, { habits: [], skills: [] });
  verdict(env, { verdict: 'helped', action: 'keep', simplify: 'Step 1 is always skipped and the tests still pass.' });
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('1. make db-up\n2. make test', '1. make test'));
  run(env, ['review', 's2', sessionUsing(shop, 's2', 'run-e2e')]);
  const write = calls(env)[2];
  assert.ok(write.input.includes('Fix: Simplify: Step 1 is always skipped'));
  assert.ok(!read(path.join(skillDir(shop, 'run-e2e'), 'SKILL.md')).includes('db-up'));
  const [checked] = marks(shop, 'run-e2e').checks;
  assert.deepStrictEqual([checked.action, checked.simplify], ['rewrite', 'Step 1 is always skipped and the tests still pass.']);
  // The next check sees it in the history.
  run(env, ['review', 's3', sessionUsing(shop, 's3', 'run-e2e')]);
  assert.ok(calls(env).find(call => call.input.startsWith('SKILL: run-e2e') && call.input.includes('Simplify: Step 1 is always skipped')));
});

test('.learned keeps one line of proof, and a too long skill is not saved', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, `NAME: run-tests-db\nVERIFIED: make test passed (42 tests)\n${SKILL_ANSWER}`);
  run(env, ['review', 's1', session(shop, 's1', three)]);
  assert.strictEqual(marks(shop, 'run-tests-db').verified, 'make test passed (42 tests)');
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('verified: make test passed (42 tests)'));
  // A rewrite without proof keeps the proof the skill had.
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', '2. make test-all'));
  run(env, ['review', 's2', session(shop, 's2', three)]);
  assert.strictEqual(marks(shop, 'run-tests-db').verified, 'make test passed (42 tests)');
  // A body far over the limit is not saved.
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('2. make test', `2. make test ${'word '.repeat(1700)}`));
  run(env, ['review', 's3', session(shop, 's3', three)]);
  assert.ok(read(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')).includes('make test-all'));

  // A new skill without a proof line says so.
  answer(env, { habits: [], skills: [{ update: null, name: 'deploy-stand', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's4', session(shop, 's4', three)]);
  assert.strictEqual(marks(shop, 'deploy-stand').verified, 'not verified');
  // learn takes the line too.
  spawnSync('node', [HOOK, 'learn', 's5', 'by-hand'], {
    input: `VERIFIED: npm test passed\n${SKILL_ANSWER}`, encoding: 'utf8', cwd: shop.dir,
    env: { PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data, CLAUDE_PROJECT_DIR: shop.dir },
  });
  assert.strictEqual(marks(shop, 'by-hand').verified, 'npm test passed');
});

test('history lists the sessions of this project and prints one found by name, without changing anything', () => {
  const env = setup();
  const shop = project(env, 'shop');
  session(shop, 'aaaa1111-old', ['set up the stand', 'it works now']);
  const named = session(shop, 'bbbb2222-new', ['deploy to staging', 'thanks']);
  fs.appendFileSync(named, `${JSON.stringify({ type: 'custom-title', customTitle: 'Staging deploy', sessionId: 'bbbb2222-new' })}\n`);
  const opts = { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir, CLAUDE_CONFIG_DIR: env.config } };
  const list = run(env, ['history'], opts).stdout;
  assert.ok(list.includes('aaaa1111') && list.includes('set up the stand'));
  assert.ok(list.includes('"Staging deploy"'));
  const one = run(env, ['history', 'staging', 'deploy'], opts).stdout;
  assert.ok(one.startsWith('SESSION bbbb2222-new "Staging deploy"'));
  assert.ok(one.includes('USER: deploy to staging'));
  assert.ok(run(env, ['history', 'aaaa'], opts).stdout.includes('USER: set up the stand'));
  assert.strictEqual(run(env, ['history', 'nothing-like-this'], opts).status, 1);
  assert.deepStrictEqual(fs.readdirSync(env.data), ['tidy.json'], 'reading history writes nothing');
});

// ---- every skill in reach, and the weekly tidy-up ----

// A skill folder. With meta it is one of ours (it gets a .learned file).
function skillFolder(dir, name, description, body, meta) {
  const folder = path.join(dir, name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'SKILL.md'), `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${body}\n`);
  if (meta) fs.writeFileSync(path.join(folder, '.learned'), JSON.stringify({ plugin: 'self-learn', created: Date.now(), updated: Date.now(), lastUsed: 0, uses: 1, projects: [], verified: 'not verified', ...meta }));
  return folder;
}

// Make the plugin know a project where it wrote skills.
function knowProject(env, proj) {
  const file = path.join(env.data, 'roots.json');
  const roots = fs.existsSync(file) ? json(file) : {};
  roots[proj.key] = { name: path.basename(proj.dir), skillsDir: path.join(proj.dir, '.claude', 'skills') };
  fs.writeFileSync(file, JSON.stringify(roots));
}

// A plugin Claude Code installed, with one skill.
function installPlugin(env, name, skill, description, enabled = true) {
  const dir = path.join(env.root, 'plugin-cache', name);
  fs.mkdirSync(path.join(dir, 'skills', skill), { recursive: true });
  fs.writeFileSync(path.join(dir, 'skills', skill, 'SKILL.md'), `---\nname: ${skill}\ndescription: >\n  ${description}\n---\n\nSteps.\n`);
  const registry = path.join(env.config, 'plugins', 'installed_plugins.json');
  const value = fs.existsSync(registry) ? json(registry) : { version: 2, plugins: {} };
  value.plugins[`${name}@market`] = [{ scope: 'user', installPath: dir, version: '1.0.0' }];
  fs.mkdirSync(path.dirname(registry), { recursive: true });
  fs.writeFileSync(registry, JSON.stringify(value));
  const settingsFile = path.join(env.config, 'settings.json');
  const settings = fs.existsSync(settingsFile) ? json(settingsFile) : { enabledPlugins: {} };
  settings.enabledPlugins[`${name}@market`] = enabled;
  fs.writeFileSync(settingsFile, JSON.stringify(settings));
  return dir;
}

const userSkills = env => path.join(env.config, 'skills');
const projectSkills = proj => path.join(proj.dir, '.claude', 'skills');
const knownSkills = input => input.slice(input.indexOf('KNOWN SKILLS:'), input.indexOf('CONVERSATION:'));
const allFiles = dir => fs.readdirSync(dir, { recursive: true }).sort().map(name => [name, fs.statSync(path.join(dir, name)).isFile() ? read(path.join(dir, name)) : '']);

test('the review sees every skill in reach, and marks those self-learn did not write', () => {
  const env = setup();
  const shop = project(env, 'shop');
  skillFolder(userSkills(env), 'build-catalog', 'Build the product catalog and tag the print edition', 'by hand');
  skillFolder(projectSkills(shop), 'deploy-apps', 'Deploy the apps to a stand', 'by hand');
  skillFolder(userSkills(env), 'google-chat', 'Google Chat via the gchat CLI', 'ours', {});
  skillFolder(path.join(env.root, 'managed', '.claude', 'skills'), 'company-rules', 'Company coding rules', 'managed');
  installPlugin(env, 'mermaid', 'mermaid', 'Render a Mermaid diagram to SVG or PNG with mmdc');
  installPlugin(env, 'old', 'old-skill', 'A plugin that is turned off', false);
  answer(env, { habits: [], skills: [] });
  run(env, ['review', 'monday', session(shop, 'monday', three)]);

  const known = knownSkills(calls(env)[0].input);
  assert.ok(known.includes('google-chat: Google Chat via the gchat CLI'), 'ours is unmarked');
  assert.ok(known.includes('build-catalog [not ours, user]: Build the product catalog'));
  assert.ok(known.includes('deploy-apps [not ours, project shop]: Deploy the apps'));
  assert.ok(known.includes('company-rules [not ours, managed]: Company coding rules'));
  assert.ok(known.includes('mermaid:mermaid [not ours, plugin mermaid]: Render a Mermaid diagram to SVG or PNG with mmdc'));
  assert.ok(!known.includes('old-skill'), 'a plugin that is turned off is not in reach');
  assert.strictEqual((known.match(/google-chat/g) || []).length, 1, 'ours is listed once');
  assert.ok(run(env, ['list'], { cwd: shop.dir }).stdout.includes('OTHER SKILLS IN REACH: 4'));
});

test('a twin of a hand-made or plugin skill is not written: it becomes a proposal', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const hand = skillFolder(userSkills(env), 'build-catalog', 'Build the product catalog', 'by hand');
  const plugin = installPlugin(env, 'mermaid', 'mermaid', 'Render a Mermaid diagram');
  const before = [allFiles(hand), allFiles(plugin)];
  answer(env, {
    habits: [],
    skills: [{ update: null, name: 'mermaid', about: 'Use -p puppeteer.json when Chrome has no sandbox.' }],
    proposals: [{ skill: 'build-catalog', add: 'Print edition tags need "git push --tags" after the catalog build.' }, { skill: 'no-such-skill', add: 'x' }],
  });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)]);

  assert.deepStrictEqual(calls(env).map(call => call.model), ['haiku'], 'no skill was written');
  assert.ok(!fs.existsSync(path.join(userSkills(env), 'mermaid')) && !fs.existsSync(skillDir(shop, 'mermaid')));
  assert.deepStrictEqual([allFiles(hand), allFiles(plugin)], before, 'skills that are not ours are not touched');
  const pending = json(path.join(env.data, 'pending.json')).items;
  assert.deepStrictEqual(pending.map(item => [item.type, item.name]), [['propose', 'build-catalog'], ['propose', 'mermaid:mermaid']]);
  assert.ok(run(env, ['show', pending[0].id]).stdout.includes('self-learn never changes it'));
  const shown = run(env, ['show', pending[1].id]).stdout;
  assert.ok(shown.includes('Use -p puppeteer.json') && shown.includes("make the change in the plugin's source"));
  // Proposals are not announced at a start.
  const start = { session_id: 'new', source: 'startup', cwd: shop.dir, transcript_path: path.join(shop.transcripts, 'new.jsonl') };
  assert.strictEqual(run(env, ['start'], { event: start }).stdout, '');
});

const chatBody = (command, error) => `## When to use\nGoogle Chat.\n\n## Steps\n1. \`${command}\`\n\n## Pitfalls\n${error}\n\n## How to verify\nThe message shows.`;
const MERGE_ANSWER = `NAME: google-chat
VERIFIED: message sent
DESCRIPTION: Google Chat via gchat: send, read, reply. Errors: "threads not supported", "zip attachment"
BODY:
## When to use
Any Google Chat task.

## Steps
1. \`gchat send --space <SPACE>\`

## Errors
### threads not supported
1. \`gchat send --no-thread\`
### zip attachment
1. \`gchat download --raw <ID>\`

## How to verify
The message shows.`;

// Two Google Chat skills of ours in project shop, a third one in the global
// folder, and a hand-made one. The grouping model puts all four together.
function chatTwins(env, shop) {
  knowProject(env, shop);
  skillFolder(projectSkills(shop), 'google-chat-send-message-no-threads', 'Send without threads', chatBody('gchat send --no-thread', 'threads not supported'), { uses: 3, projects: [shop.key], lastUsed: 5 });
  skillFolder(projectSkills(shop), 'read-google-chat-zip-attachment', 'Read a zip attachment', chatBody('gchat download --raw <ID>', 'zip attachment'), { uses: 2, projects: [shop.key], lastUsed: 9, formerNames: ['chat-zip'] });
  skillFolder(userSkills(env), 'google-chat-via-gchat-cli', 'gchat CLI', chatBody('gchat send --space <SPACE>', 'none'), {});
  const hand = skillFolder(userSkills(env), 'gchat-by-hand', 'My own Google Chat notes', 'by hand');
  fs.writeFileSync(env.group, JSON.stringify({ groups: [{ name: 'google-chat', tool: 'Google Chat', skills: ['google-chat-send-message-no-threads', 'read-google-chat-zip-attachment', 'google-chat-via-gchat-cli', 'gchat-by-hand'] }] }));
  fs.writeFileSync(env.merge, MERGE_ANSWER);
  fs.rmSync(path.join(env.data, 'tidy.json'));
  return hand;
}

test('the tidy-up merges twins into one skill: old folders archived, merge logged, old names kept, and it can be undone', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const hand = chatTwins(env, shop);
  const handBefore = allFiles(hand);
  const result = run(env, ['tidy', '--wait'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.ok(result.stdout.startsWith('tidy-up: merged 2 Google Chat skills into google-chat'), result.stdout);
  assert.ok(result.stdout.includes('proposed 1 change to skills not written by self-learn (gchat-by-hand)'));

  // One skill, in the project the twins were in.
  const dir = skillDir(shop, 'google-chat');
  const text = read(path.join(dir, 'SKILL.md'));
  assert.ok(text.includes('### threads not supported') && text.includes('`gchat download --raw <ID>`'));
  const description = text.match(/description: (.*)/)[1];
  assert.ok(description.includes('google-chat-send-message-no-threads') && description.includes('read-google-chat-zip-attachment'), 'old names stay in the description');
  const mark = json(path.join(dir, '.learned'));
  assert.strictEqual(mark.uses, 5);
  assert.strictEqual(mark.lastUsed, 9);
  assert.strictEqual(mark.verified, 'message sent');
  assert.deepStrictEqual(mark.formerNames.sort(), ['chat-zip', 'google-chat-send-message-no-threads', 'read-google-chat-zip-attachment']);
  assert.ok(!fs.existsSync(skillDir(shop, 'google-chat-send-message-no-threads')));

  // The old folders are in the archive, and the log says what went where.
  const models = calls(env).map(call => call.args[call.args.indexOf('--system-prompt') + 1].slice(0, 12));
  assert.deepStrictEqual(models, ['You tidy up ', 'You merge se'], 'one cheap grouping run and one merge');
  assert.strictEqual(calls(env)[0].model, 'haiku');
  const [entry] = read(path.join(env.data, 'tidy-log.jsonl')).trim().split('\n').map(line => JSON.parse(line));
  assert.strictEqual(entry.type, 'merge');
  assert.strictEqual(entry.into, 'google-chat');
  assert.deepStrictEqual(entry.from, ['google-chat-send-message-no-threads', 'read-google-chat-zip-attachment']);
  assert.ok(entry.archive.startsWith(path.join(env.data, 'archive')));
  assert.ok(read(path.join(entry.archive, 'read-google-chat-zip-attachment', 'SKILL.md')).includes('gchat download'));
  assert.ok(entry.at > 0);

  // Different places are never merged; a skill that is not ours is never touched.
  assert.ok(fs.existsSync(path.join(userSkills(env), 'google-chat-via-gchat-cli', '.learned')), 'a global skill is not merged with project skills');
  assert.deepStrictEqual(allFiles(hand), handBefore);
  const pending = json(path.join(env.data, 'pending.json')).items;
  assert.deepStrictEqual(pending.map(item => [item.type, item.name]), [['propose', 'gchat-by-hand']]);
  assert.ok(pending[0].add.includes('google-chat') && pending[0].add.includes('google-chat-via-gchat-cli'));

  // The report is in list and runs.
  const list = run(env, ['list'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } }).stdout;
  assert.ok(list.includes('TIDY-UP') && list.includes('tidy-up: merged 2 Google Chat skills into google-chat'));
  assert.ok(list.includes('undo: undo-merge google-chat'));
  assert.ok(run(env, ['runs']).stdout.includes('TIDY-UPS'));

  // Undo brings the old folders back.
  const undo = run(env, ['undo-merge', 'google-chat']);
  assert.ok(undo.stdout.includes('restored "read-google-chat-zip-attachment"'), undo.stdout + undo.stderr);
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'google-chat-send-message-no-threads'), '.learned')));
  assert.ok(!fs.existsSync(skillDir(shop, 'google-chat')));
  assert.strictEqual(run(env, ['undo-merge', 'google-chat']).status, 1, 'a merge is undone once');
});

test('the tidy-up never merges or edits a skill that is not ours, and a merge that loses commands is not saved', () => {
  const env = setup();
  const shop = project(env, 'shop');
  knowProject(env, shop);
  const hand = skillFolder(userSkills(env), 'build-catalog', 'Build catalog', 'by hand');
  const plugin = installPlugin(env, 'mermaid', 'mermaid', 'Render a Mermaid diagram');
  skillFolder(userSkills(env), 'build-catalog-print-edition-tags', 'Print edition tags', chatBody('git push --tags', 'x'), {});
  skillFolder(userSkills(env), 'render-mermaid-diagram-cli', 'Render mermaid', chatBody('mmdc -i in.mmd', 'x'), {});
  const before = [allFiles(hand), allFiles(plugin)];
  fs.writeFileSync(env.group, JSON.stringify({ groups: [
    { name: 'build-catalog', tool: 'build catalog', skills: ['build-catalog', 'build-catalog-print-edition-tags'] },
    { name: 'mermaid', tool: 'Mermaid', skills: ['render-mermaid-diagram-cli', 'mermaid:mermaid'] },
  ] }));
  fs.rmSync(path.join(env.data, 'tidy.json'));
  const result = run(env, ['tidy', '--wait'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.ok(result.stdout.includes('proposed 2 changes'), result.stdout);
  assert.deepStrictEqual([allFiles(hand), allFiles(plugin)], before);
  assert.strictEqual(calls(env).length, 1, 'one skill of ours per group: no merge run');
  assert.ok(fs.existsSync(path.join(userSkills(env), 'build-catalog-print-edition-tags', '.learned')), 'ours stays until the user decides');
  // A dropped proposal is not made again by the next tidy-up.
  assert.strictEqual(run(env, ['reject', 'all']).status, 0);
  run(env, ['tidy', '--wait'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.deepStrictEqual(json(path.join(env.data, 'pending.json')).items, []);

  // Two of ours, but the merged text drops a command: nothing changes.
  skillFolder(userSkills(env), 'mermaid-png', 'Mermaid to PNG', chatBody('mmdc -o out.png', 'x'), {});
  fs.writeFileSync(env.group, JSON.stringify({ groups: [{ name: 'mermaid', tool: 'Mermaid', skills: ['render-mermaid-diagram-cli', 'mermaid-png'] }] }));
  fs.writeFileSync(env.merge, MERGE_ANSWER);
  const lost = run(env, ['tidy', '--wait'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.ok(lost.stdout.includes('1 merge not done: Mermaid: the merged text lost 100% of the commands'), lost.stdout);
  assert.ok(fs.existsSync(path.join(userSkills(env), 'mermaid-png', '.learned')));
  assert.ok(!fs.existsSync(path.join(env.data, 'tidy-log.jsonl')));
});

test('the tidy-up runs at most once a week, at the end of a normal review', () => {
  const env = setup();
  const shop = project(env, 'shop');
  chatTwins(env, shop);
  answer(env, { habits: [], skills: [] });
  const groupRuns = () => calls(env).filter(call => call.args.join(' ').includes('You tidy up')).length;

  run(env, ['review', 's1', session(shop, 's1', three)]);
  assert.strictEqual(groupRuns(), 1);
  assert.ok(fs.existsSync(skillDir(shop, 'google-chat')));
  const state = json(path.join(env.data, 'tidy.json'));
  assert.ok(state.lastRun > 0 && state.last.line.startsWith('tidy-up: merged 2'));

  // A second review in the same week: no tidy-up.
  run(env, ['review', 's2', session(shop, 's2', three)]);
  assert.strictEqual(groupRuns(), 1);

  // Eight days later it runs again.
  fs.writeFileSync(path.join(env.data, 'tidy.json'), JSON.stringify({ ...state, lastRun: Date.now() - 8 * DAY }));
  fs.rmSync(env.group);
  run(env, ['review', 's3', session(shop, 's3', three)]);
  assert.strictEqual(groupRuns(), 2);
  // That run failed (no answer): it is tried again a day later, not a week.
  const failed = json(path.join(env.data, 'tidy.json'));
  assert.strictEqual(failed.last.ok, false);
  assert.ok(failed.retryAt > Date.now() + 23 * 60 * MINUTE && failed.retryAt < Date.now() + 25 * 60 * MINUTE);
  run(env, ['review', 's4', session(shop, 's4', three)]);
  assert.strictEqual(groupRuns(), 2);
});

test('a dry run only says what the tidy-up would do; a long skill is shortened with its old text archived', () => {
  const env = setup();
  const shop = project(env, 'shop');
  chatTwins(env, shop);
  const dry = run(env, ['tidy', '--dry-run'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.ok(dry.stdout.includes('would merge google-chat-send-message-no-threads, read-google-chat-zip-attachment into google-chat (project shop)'), dry.stdout);
  assert.ok(dry.stdout.includes('would propose: google-chat-send-message-no-threads, read-google-chat-zip-attachment, google-chat-via-gchat-cli repeat gchat-by-hand'));
  assert.ok(dry.stdout.includes('Google Chat: google-chat-via-gchat-cli (all projects) not merged: its twins are in another place'), dry.stdout);
  assert.ok(fs.existsSync(skillDir(shop, 'read-google-chat-zip-attachment')));
  assert.ok(!fs.existsSync(path.join(env.data, 'tidy.json')), 'a dry run does not count as the week');

  // Only one skill of ours, far too long.
  fs.rmSync(projectSkills(shop), { recursive: true });
  const long = skillFolder(userSkills(env), 'google-chat-via-gchat-cli', 'gchat CLI', `${chatBody('gchat send --space <SPACE>', 'none')}\n\n${'Background. '.repeat(600)}`, {});
  fs.writeFileSync(env.trim, `DESCRIPTION: gchat CLI\nBODY:\n${chatBody('gchat send --space <SPACE>', 'none')}`);
  const result = run(env, ['tidy', '--wait'], { cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });
  assert.ok(result.stdout.includes('shortened google-chat-via-gchat-cli'), result.stdout);
  assert.ok(!read(path.join(long, 'SKILL.md')).includes('Background.'));
  const entry = JSON.parse(read(path.join(env.data, 'tidy-log.jsonl')).trim().split('\n').pop());
  assert.strictEqual(entry.type, 'trim');
  assert.ok(read(path.join(entry.archive, 'SKILL.md')).includes('Background.'));
});

// ---- reference files ----

const inShop = shop => ({ cwd: shop.dir, env: { CLAUDE_PROJECT_DIR: shop.dir } });

test('a merge puts rare cases into reference files, counts their commands, and names a file the text forgot', () => {
  const env = setup();
  const shop = project(env, 'shop');
  chatTwins(env, shop);
  const old = skillDir(shop, 'read-google-chat-zip-attachment');
  fs.mkdirSync(path.join(old, 'references'));
  fs.writeFileSync(path.join(old, 'references', 'big-zips.md'), '# Big zips\n1. `gchat download --stream <FILE>`\n');
  const main = MERGE_ANSWER.replace('1. `gchat download --raw <ID>`', '1. Read `references/attachments.md` in this skill\'s folder.');

  // Without the files the merged text has lost commands.
  fs.writeFileSync(env.merge, main);
  const lost = run(env, ['tidy', '--wait'], inShop(shop));
  assert.ok(lost.stdout.includes('the merged text lost 67% of the commands'), lost.stdout);

  // With them nothing is lost, also when a placeholder got another name.
  fs.writeFileSync(env.merge, `${main}\nFILE: references/attachments.md\n# Attachments\n1. \`gchat download --raw <ID>\`\nFILE: references/large-files.md\n# Large files\n1. \`gchat download --stream <SOURCE_FILE>\`\n`);
  const result = run(env, ['tidy', '--wait'], inShop(shop));
  assert.ok(result.stdout.startsWith('tidy-up: merged 2 Google Chat skills into google-chat'), result.stdout);
  const merges = calls(env).filter(call => call.input.startsWith('NAME: google-chat'));
  assert.ok(merges[0].input.includes('FILE: references/big-zips.md\n# Big zips'), 'the model is shown the reference files of the old skills');
  const dir = skillDir(shop, 'google-chat');
  assert.strictEqual(read(path.join(dir, 'references', 'attachments.md')), '# Attachments\n1. `gchat download --raw <ID>`\n');
  const text = read(path.join(dir, 'SKILL.md'));
  assert.ok(!text.includes('FILE:') && !text.includes('--raw'), 'the details are not in the main file');
  assert.ok(text.includes('## Reference files\n- `references/large-files.md`: Large files'), text);
  assert.strictEqual(text.split('references/attachments.md').length, 2, 'a file the text names is not named again');
  assert.ok(run(env, ['list'], inShop(shop)).stdout.includes('(and references: attachments.md, large-files.md)'));

  // Undo brings back the old folder with its own file.
  run(env, ['undo-merge', 'google-chat']);
  assert.ok(read(path.join(old, 'references', 'big-zips.md')).includes('--stream <FILE>'));
});

test('a long skill gets shorter by moving a case into a reference file; its other files stay', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const rare = `### rare case\n1. \`gchat rare\`\n${'Detail. '.repeat(800)}`;
  const long = skillFolder(userSkills(env), 'google-chat', 'gchat CLI', `${chatBody('gchat send', 'none')}\n\n${rare}`, {});
  fs.mkdirSync(path.join(long, 'references'));
  fs.writeFileSync(path.join(long, 'references', 'voice.md'), '# Voice\n1. `whisper a.m4a`\n');
  fs.writeFileSync(env.trim, `DESCRIPTION: gchat CLI\nBODY:\n${chatBody('gchat send', 'none')}\n\nVoice: \`references/voice.md\`. Rare case: \`references/rare.md\`.\nFILE: references/rare.md\n# Rare case\n1. \`gchat rare\`\n`);
  fs.rmSync(path.join(env.data, 'tidy.json'));
  // Fewer than 2 skills: no grouping run, only the shortening.
  const result = run(env, ['tidy', '--wait'], inShop(shop));
  assert.ok(result.stdout.includes('shortened google-chat'), result.stdout);
  assert.ok(!read(path.join(long, 'SKILL.md')).includes('gchat rare'));
  assert.ok(read(path.join(long, 'references', 'rare.md')).includes('gchat rare'));
  assert.ok(read(path.join(long, 'references', 'voice.md')).includes('whisper a.m4a'));
});

test('a merge that failed twice is left alone for 30 days, unless the user asks', () => {
  const env = setup();
  const shop = project(env, 'shop');
  chatTwins(env, shop);
  fs.rmSync(env.merge);
  answer(env, { habits: [], skills: [] });
  const mergeRuns = () => calls(env).filter(call => call.args.join(' ').includes('You merge')).length;
  const state = () => json(path.join(env.data, 'tidy.json'));
  const week = (id, change = value => value) => {
    if (fs.existsSync(path.join(env.data, 'tidy.json'))) fs.writeFileSync(path.join(env.data, 'tidy.json'), JSON.stringify(change({ ...state(), lastRun: Date.now() - 8 * DAY })));
    run(env, ['review', id, session(shop, id, three)]);
  };
  week('w1');
  assert.ok(state().last.line.includes('1 merge not done'));
  week('w2');
  assert.strictEqual(mergeRuns(), 2);
  const [[key, failed]] = Object.entries(state().failed);
  assert.ok(key.includes('google-chat-send-message-no-threads') && failed.times === 2);
  assert.ok(failed.until > Date.now() + 29 * DAY && failed.until < Date.now() + 31 * DAY);
  week('w3');
  assert.strictEqual(mergeRuns(), 2, 'no model run for a paused merge');
  assert.ok(!state().last.line.includes('not done'), 'and nothing to report');
  assert.ok(run(env, ['tidy', '--dry-run'], inShop(shop)).stdout.includes('the weekly run leaves it until'));

  // 30 days later the weekly run tries again; on request it is tried at once.
  week('w4', value => ({ ...value, failed: { [key]: { times: 2, until: Date.now() - 1 } } }));
  assert.strictEqual(mergeRuns(), 3);
  fs.writeFileSync(env.merge, MERGE_ANSWER);
  assert.ok(run(env, ['tidy', '--wait'], inShop(shop)).stdout.includes('merged 2 Google Chat skills'));
  assert.deepStrictEqual(state().failed, {}, 'a success clears the note');
});

test('learn and a later rewrite keep reference files; an unusable one is refused', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const learn = (name, text) => spawnSync('node', [HOOK, 'learn', 'monday', name], {
    input: text, encoding: 'utf8', cwd: shop.dir,
    env: { PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data, CLAUDE_PROJECT_DIR: shop.dir },
  });
  const withFile = `${SKILL_ANSWER}\nFILE: references/windows.md\n# On Windows\n1. make.bat test\nFILE: references/ci.md\n# In CI\n1. make ci\n`;
  assert.strictEqual(learn('run-tests-db', withFile).status, 0);
  const file = name => path.join(skillDir(shop, 'run-tests-db'), 'references', name);
  assert.ok(read(file('windows.md')).includes('make.bat test'));

  // The review is shown the files, and returns only the one it changes.
  answer(env, { habits: [], skills: [{ update: 'run-tests-db', name: '', about: 'x' }] });
  fs.writeFileSync(env.write, `${SKILL_ANSWER}\nFILE: references/ci.md\n# In CI\n1. make ci-fast\n`);
  run(env, ['review', 'tuesday', session(shop, 'tuesday', three)]);
  assert.ok(calls(env)[1].input.includes('FILE: references/windows.md\n# On Windows'));
  assert.ok(read(file('ci.md')).includes('make ci-fast') && read(file('windows.md')).includes('make.bat test'));
  const text = read(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md'));
  assert.ok(text.includes('references/windows.md') && text.includes('references/ci.md'), 'every file is named');

  for (const bad of ['FILE: ../../escape.md\nx', 'FILE: scripts/run.sh\nx', 'FILE: references/empty.md\n', 'FILE: references/a.md\nx\nFILE: references/a.md\ny', `FILE: references/long.md\n${'x'.repeat(8001)}`]) {
    assert.strictEqual(learn('bad', `${SKILL_ANSWER}\n${bad}`).status, 1, bad.slice(0, 40));
  }
  assert.ok(!fs.existsSync(skillDir(shop, 'bad')));
});

test('after a merge other skills of ours name the merged skill, files of the user are only reported, and undo puts the names back', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const bank = project(env, 'bank');
  const hand = chatTwins(env, shop);
  knowProject(env, bank);
  const old = 'read-google-chat-zip-attachment';
  const text = `${chatBody('make report', 'x')}\n- Read the zip (skill \`${old}\`).\n- \`${old}\` is a command here.`;
  const ours = skillFolder(projectSkills(shop), 'report', 'Report', text, {});
  fs.mkdirSync(path.join(ours, 'references'));
  fs.writeFileSync(path.join(ours, 'references', 'more.md'), `# More\nSkills \`${old}\` and \`google-chat-send-message-no-threads\`.\n`);
  const other = skillFolder(projectSkills(bank), 'bank-report', 'Report', text, {});
  fs.writeFileSync(path.join(hand, 'SKILL.md'), `---\nname: gchat-by-hand\ndescription: notes\n---\n\nSee skill \`${old}\`.\n`);
  fs.writeFileSync(path.join(shop.dir, 'CLAUDE.md'), `Zips: skill \`${old}\`.\n`);
  const before = [allFiles(hand), allFiles(other), read(path.join(ours, 'SKILL.md')), read(path.join(ours, 'references', 'more.md'))];

  const line = run(env, ['tidy', '--wait'], inShop(shop)).stdout;
  const after = read(path.join(ours, 'SKILL.md'));
  assert.ok(after.includes('- Read the zip (skill `google-chat`).'), after);
  assert.ok(after.includes(`- \`${old}\` is a command here.`), 'a line that does not speak of a skill stays');
  assert.strictEqual(read(path.join(ours, 'references', 'more.md')), '# More\nSkills `google-chat` and `google-chat`.\n');
  assert.deepStrictEqual([allFiles(hand), allFiles(other)], before.slice(0, 2), 'a skill of the user and one of another project stay');
  assert.strictEqual(read(path.join(shop.dir, 'CLAUDE.md')), `Zips: skill \`${old}\`.\n`);
  assert.ok(line.includes('old skill names left in files not written by self-learn'), line);
  assert.ok(line.includes(`${path.join(shop.dir, 'CLAUDE.md')} (${old} is now google-chat)`) && line.includes(path.join(hand, 'SKILL.md')), line);

  const undo = run(env, ['undo-merge', 'google-chat']).stdout;
  assert.ok(undo.includes('put the old names back in 2 lines of other skills'), undo);
  assert.deepStrictEqual([read(path.join(ours, 'SKILL.md')), read(path.join(ours, 'references', 'more.md'))], before.slice(2));
});

test('a proposal of the tidy-up waits once per skill, whatever words the model uses', () => {
  const env = setup();
  const shop = project(env, 'shop');
  skillFolder(userSkills(env), 'build-catalog', 'Build catalog', 'by hand');
  skillFolder(userSkills(env), 'build-catalog-tags', 'Print edition tags', chatBody('git push --tags', 'x'), {});
  skillFolder(userSkills(env), 'unrelated', 'Other', chatBody('make x', 'x'), {});
  const items = () => json(path.join(env.data, 'pending.json')).items;
  const tidyAs = tool => {
    fs.writeFileSync(env.group, JSON.stringify({ groups: [{ name: 'build-catalog', tool, skills: ['build-catalog', 'build-catalog-tags'] }] }));
    run(env, ['tidy', '--wait'], inShop(shop));
  };
  // Two of them wait from before 0.9.1, next to a proposal of a review.
  const add = "self-learn's skill build-catalog-tags covers the same tool (X). Fold it.";
  fs.writeFileSync(path.join(env.data, 'pending.json'), JSON.stringify({ next: 4, items: [
    { id: 'P1', type: 'propose', name: 'build-catalog', where: 'user', file: 'f', add },
    { id: 'P2', type: 'propose', name: 'build-catalog', where: 'user', file: 'f', add: 'Tags need a push.' },
    { id: 'P3', type: 'propose', name: 'build-catalog', where: 'user', file: 'f', add: add.replace('(X)', '(Y)') },
  ] }));
  tidyAs('Build catalog (page)');
  assert.deepStrictEqual(items().map(item => item.id).sort(), ['P1', 'P2']);
  assert.ok(items().find(item => item.id === 'P1').add.includes('(Build catalog (page))'));
  // Dropped: not made again under another wording, but again for another twin.
  run(env, ['reject', 'P1']);
  tidyAs('Catalog of builds');
  assert.deepStrictEqual(items().map(item => item.id), ['P2']);
  fs.renameSync(path.join(userSkills(env), 'build-catalog-tags'), path.join(userSkills(env), 'build-catalog-new'));
  fs.writeFileSync(env.group, JSON.stringify({ groups: [{ name: 'build-catalog', tool: 'x', skills: ['build-catalog', 'build-catalog-new'] }] }));
  run(env, ['tidy', '--wait'], inShop(shop));
  assert.strictEqual(items().length, 2);
});

test('the prompt test cases are well formed', () => {
  const result = spawnSync('node', [path.join(__dirname, '..', 'evals', 'run.js'), '--check'], { encoding: 'utf8' });
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  assert.ok(/\d+ cases are well formed/.test(result.stdout));
});

// ---- a merged, new or renamed skill never takes a name another skill has ----

const mrBody = chatBody('glab mr merge --when-pipeline-succeeds', 'pipeline failed');
const MR_MERGE_ANSWER = `NAME: gitlab-mr
VERIFIED: not verified
DESCRIPTION: GitLab merge requests with glab
BODY:
## When to use
Any GitLab merge request.

## Steps
1. \`glab mr merge --when-pipeline-succeeds\`

## How to verify
The merge request is merged.`;

test('personal over project: a project merge whose tool name the global merge takes gets the project name in front', () => {
  const env = setup();
  const clinic = project(env, 'clinic');
  knowProject(env, clinic);
  skillFolder(userSkills(env), 'gitlab-mr-merge-and-ci-retry', 'Merge an MR, retry CI', mrBody, {});
  skillFolder(userSkills(env), 'fix-sonar-gate-failure-in-mr-pipeline', 'Sonar gate in MR pipeline', mrBody, {});
  skillFolder(projectSkills(clinic), 'gitlab-mr-update-via-glab-api', 'Update an MR via the glab API', mrBody, { projects: [clinic.key] });
  skillFolder(projectSkills(clinic), 'fetch-gitlab-mr-for-review', 'Fetch an MR for review', mrBody, { projects: [clinic.key] });
  fs.writeFileSync(env.group, JSON.stringify({ groups: [{ name: 'gitlab-mr', tool: 'GitLab merge requests', skills: [
    'gitlab-mr-merge-and-ci-retry', 'fix-sonar-gate-failure-in-mr-pipeline', 'gitlab-mr-update-via-glab-api', 'fetch-gitlab-mr-for-review'] }] }));
  fs.writeFileSync(env.merge, MR_MERGE_ANSWER);
  fs.rmSync(path.join(env.data, 'tidy.json'));
  const options = { cwd: clinic.dir, env: { CLAUDE_PROJECT_DIR: clinic.dir } };

  const dry = run(env, ['tidy', '--dry-run'], options).stdout;
  assert.ok(dry.includes('would merge gitlab-mr-merge-and-ci-retry, fix-sonar-gate-failure-in-mr-pipeline into gitlab-mr (all projects)\n'), dry);
  assert.ok(dry.includes('would merge gitlab-mr-update-via-glab-api, fetch-gitlab-mr-for-review into clinic-gitlab-mr (project clinic): "gitlab-mr" is taken by another skill'), dry);

  const result = run(env, ['tidy', '--wait'], options);
  assert.ok(result.stdout.includes('into gitlab-mr') && result.stdout.includes('into clinic-gitlab-mr'), result.stdout + result.stderr);
  assert.ok(read(path.join(userSkills(env), 'gitlab-mr', 'SKILL.md')).startsWith('---\nname: gitlab-mr\n'));
  assert.ok(read(path.join(skillDir(clinic, 'clinic-gitlab-mr'), 'SKILL.md')).startsWith('---\nname: clinic-gitlab-mr\n'), 'the model said gitlab-mr; the checked name wins');
  assert.ok(!fs.existsSync(skillDir(clinic, 'gitlab-mr')), 'no project skill hidden behind the personal one');
});

test('a merge never takes the name of an existing skill at any level, nor the bare name of a plugin skill', () => {
  const env = setup();
  const clinic = project(env, 'clinic');
  const shop = project(env, 'shop');
  knowProject(env, clinic);
  knowProject(env, shop);
  // A hand-made skill in another project self-learn knows, and a plugin skill.
  skillFolder(projectSkills(shop), 'atlassian', 'My Jira notes', 'by hand');
  installPlugin(env, 'gradle', 'gradle', 'Run Gradle builds');
  skillFolder(userSkills(env), 'atlassian-mcp-via-project-folder', 'Atlassian MCP', mrBody, {});
  skillFolder(userSkills(env), 'confluence-draft-page-edits', 'Confluence drafts', mrBody, {});
  skillFolder(projectSkills(clinic), 'run-gradle-check-and-fix-violations', 'Gradle check', mrBody, { projects: [clinic.key] });
  skillFolder(projectSkills(clinic), 'run-gradle-integration-tests', 'Gradle integration tests', mrBody, { projects: [clinic.key] });
  fs.writeFileSync(env.group, JSON.stringify({ groups: [
    { name: 'atlassian', tool: 'Jira and Confluence', skills: ['atlassian-mcp-via-project-folder', 'confluence-draft-page-edits'] },
    { name: 'gradle', tool: 'Gradle', skills: ['run-gradle-check-and-fix-violations', 'run-gradle-integration-tests'] },
  ] }));
  const dry = run(env, ['tidy', '--dry-run'], { cwd: clinic.dir, env: { CLAUDE_PROJECT_DIR: clinic.dir } }).stdout;
  assert.ok(dry.includes('into atlassian-2 (all projects): "atlassian" is taken by another skill'), dry);
  assert.ok(dry.includes('into clinic-gradle (project clinic): "gradle" is taken by another skill'), dry);
});

test('a review never creates or renames a skill to a name another skill has', () => {
  const env = setup();
  const clinic = project(env, 'clinic');
  const shop = project(env, 'shop');
  knowProject(env, shop);
  skillFolder(projectSkills(shop), 'deploy-docs', 'Deploy the docs site', 'ours', { projects: [shop.key] });
  installPlugin(env, 'gradle', 'gradle', 'Run Gradle builds');

  // A new skill whose name a skill of another project has.
  answer(env, { habits: [], skills: [{ update: null, name: 'deploy-docs', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(clinic, 's1', three)]);
  assert.ok(fs.existsSync(path.join(skillDir(clinic, 'clinic-deploy-docs'), '.learned')));
  assert.ok(!fs.existsSync(skillDir(clinic, 'deploy-docs')));

  // A rename to a plugin skill's bare name does not happen.
  answer(env, { habits: [], skills: [{ update: 'clinic-deploy-docs', name: '', about: 'y' }] });
  fs.writeFileSync(env.write, `NAME: gradle\n${SKILL_ANSWER}`);
  run(env, ['review', 's2', session(clinic, 's2', three)]);
  assert.ok(fs.existsSync(skillDir(clinic, 'clinic-deploy-docs')));
  assert.ok(!fs.existsSync(skillDir(clinic, 'gradle')));
});

// ---- the skill-authoring plugin ----

const AUTHORING = path.join(__dirname, '..', '..', 'skill-authoring');
const oneSkill = { habits: [], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] };

// A copy of self-learn as it is after an install, with or without skill-authoring.
function installed(env, { authoring = '', enabled = true } = {}) {
  const market = path.join(env.config, 'plugins', 'cache', 'malanka-marketplace');
  const own = path.join(market, 'self-learn', '1.0.0');
  fs.cpSync(path.join(__dirname, '..', 'scripts'), path.join(own, 'scripts'), { recursive: true });
  if (authoring) {
    const dir = path.join(market, 'skill-authoring', authoring);
    fs.cpSync(path.join(AUTHORING, 'skills'), path.join(dir, 'skills'), { recursive: true });
    fs.writeFileSync(path.join(env.config, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: { 'skill-authoring@malanka-marketplace': [{ scope: 'user', installPath: dir }] } }));
    fs.writeFileSync(path.join(env.config, 'settings.json'), JSON.stringify({ enabledPlugins: { 'skill-authoring@malanka-marketplace': enabled } }));
  }
  const hook = path.join(own, 'scripts', 'hook.js');
  return (args, options = {}) => spawnSync('node', [hook, ...args], {
    input: options.input || '', encoding: 'utf8', cwd: options.cwd || env.root,
    env: {
      PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data, SELF_LEARN_CLAUDE_BIN: env.bin, FAKE_LOG: env.log, FAKE_FIND: env.find,
      FAKE_WRITE: env.write, SELF_LEARN_MANAGED_DIR: path.join(env.root, 'managed'), ...options.env,
    },
  });
}
const writes = env => calls(env).filter(call => call.model === 'opus');
const promptOf = call => call.args[call.args.indexOf('--system-prompt') + 1];

test('the plugin depends on skill-authoring', () => {
  assert.deepStrictEqual(json(path.join(__dirname, '..', '.claude-plugin', 'plugin.json')).dependencies, ['skill-authoring']);
});

test('the writer gets the rules of the installed skill-authoring', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, oneSkill);
  fs.writeFileSync(env.write, SKILL_ANSWER);
  installed(env, { authoring: '0.1.0' })(['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(writes(env).length, 1);
  assert.ok(promptOf(writes(env)[0]).includes('The description is all Claude sees when it chooses a skill'));
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')));
});

for (const [title, options] of [['is missing', {}], ['is turned off', { authoring: '0.1.0', enabled: false }]]) {
  test(`when skill-authoring ${title}, a skill is written by the plugin's own rules`, () => {
    const env = setup();
    const shop = project(env, 'shop');
    answer(env, oneSkill);
    fs.writeFileSync(env.write, SKILL_ANSWER.replace('start the database first', 'start <DB> first'));
    installed(env, options)(['review', 'monday', session(shop, 'monday', three)]);
    assert.strictEqual(writes(env).length, 1);
    assert.ok(!promptOf(writes(env)[0]).includes('<guide>'));
    assert.ok(fs.existsSync(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')));
  });
}

test('a flaw the check finds goes back to the writer once, and the skill is saved either way', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, oneSkill);
  fs.writeFileSync(env.write, SKILL_ANSWER.replace('start the database first', 'start <DB> first'));
  installed(env, { authoring: '0.1.0' })(['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(writes(env).length, 2);
  assert.ok(writes(env)[1].input.includes('PROBLEMS A PROGRAM FOUND'));
  assert.ok(writes(env)[1].input.includes('description contains <DB>'));
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')));
});

test('the second answer is used when it fixes the flaw', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, oneSkill);
  // The first answer has the flaw, every later one does not.
  fs.writeFileSync(env.bin, `#!/usr/bin/env node
const fs = require('fs');
const input = fs.readFileSync(0, 'utf8');
const model = process.argv[process.argv.indexOf('--model') + 1];
if (model === 'haiku') process.stdout.write(fs.readFileSync(process.env.FAKE_FIND, 'utf8'));
else process.stdout.write(fs.readFileSync(process.env.FAKE_WRITE, 'utf8').replace('database first', input.includes('PROBLEMS A PROGRAM FOUND') ? 'database first' : '<DB> first'));
`, { mode: 0o755 });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  installed(env, { authoring: '0.1.0' })(['review', 'monday', session(shop, 'monday', three)]);
  assert.ok(read(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')).includes('start the database first'));
});

test('"learn" saves the skill and says what the check found', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const hook = installed(env, { authoring: '0.1.0' });
  const learn = (name, text) => hook(['learn', 'monday', name], { input: text, cwd: shop.dir });
  // A name with "claude" is fine for a skill about Claude Code.
  assert.match(learn('claude-code-tests', SKILL_ANSWER.replace('Tests fail', 'Use when tests fail')).stdout, /claude-code-tests\/SKILL\.md\nchecked: nothing to fix\n$/);
  const flawed = learn('db', SKILL_ANSWER.replace('start the database first', 'start <DB> first'));
  assert.strictEqual(flawed.status, 0);
  assert.match(flawed.stdout, /\/db\/SKILL\.md\nERROR description contains <DB>/);
});
