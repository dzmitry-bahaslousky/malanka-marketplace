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
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ model, input }) + '\\n');
const file = model === 'haiku' ? process.env.FAKE_FIND : process.env.FAKE_WRITE;
if (!fs.existsSync(file)) process.exit(1);
process.stdout.write(fs.readFileSync(file, 'utf8'));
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
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reflect-test-')));
  const env = {
    root,
    home: root,
    data: path.join(root, 'data'),
    config: path.join(root, '.claude'),
    bin: path.join(root, 'fake-claude.js'),
    log: path.join(root, 'model-calls.jsonl'),
    find: path.join(root, 'find-answer.json'),
    write: path.join(root, 'write-answer.txt'),
  };
  fs.writeFileSync(env.bin, FAKE_MODEL, { mode: 0o755 });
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
      REFLECT_CLAUDE_BIN: env.bin,
      FAKE_LOG: env.log,
      FAKE_FIND: env.find,
      FAKE_WRITE: env.write,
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

test('a habit is saved in the project memory after 2 sessions, not after 1', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, habit('Write commit messages in English'));
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(read(shop.memory), '');

  answer(env, habit('Write commit messages in English', 'H1'));
  run(env, ['review', 'wednesday', session(shop, 'wednesday', three)]);
  assert.strictEqual(read(shop.memory), '- Write commit messages in English\n');
  // The second run was shown the habit, so it could recognise the repeat.
  assert.ok(calls(env)[1].input.includes('H1: Write commit messages in English'));
  assert.strictEqual(read(path.join(env.config, 'rules', 'habits.md')), '');
});

test('existing lines of MEMORY.md stay, and the habit is added once', () => {
  const env = setup();
  const shop = project(env, 'shop');
  fs.mkdirSync(path.dirname(shop.memory), { recursive: true });
  fs.writeFileSync(shop.memory, '- [Old note](old.md) — something Claude saved');
  answer(env, habit('Run tests with make test'));
  run(env, ['review', 'a', session(shop, 'a', three)]);
  run(env, ['review', 'b', session(shop, 'b', three)]);
  run(env, ['review', 'c', session(shop, 'c', three)]);
  assert.strictEqual(read(shop.memory), '- [Old note](old.md) — something Claude saved\n- Run tests with make test\n');
  // Claude's own note is shown to the model as already known.
  assert.ok(calls(env)[0].input.includes('ALREADY IN MEMORY:\n- [Old note](old.md)'));
});

test('a habit seen in 2 projects moves to the file every project loads', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const blog = project(env, 'blog');
  answer(env, habit('Write commit messages in English'));
  run(env, ['review', 's1', session(shop, 's1', three)]);
  run(env, ['review', 's2', session(shop, 's2', three)]);
  assert.ok(read(shop.memory).includes('- Write commit messages in English'));

  run(env, ['review', 'b1', session(blog, 'b1', three)]);
  const global = read(path.join(env.config, 'rules', 'habits.md'));
  assert.ok(global.startsWith('# Habits\n'));
  assert.ok(global.includes('What the user says now always wins.'));
  assert.ok(global.endsWith('- Write commit messages in English\n'));
  // Not loaded twice in the first project.
  assert.ok(!read(shop.memory).includes('commit messages'));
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

test('no skill is saved when the strong model answers NONE', () => {
  const env = setup();
  const shop = project(env, 'shop');
  answer(env, { habits: [], skills: [{ update: null, name: 'deploy', about: 'x' }] });
  fs.writeFileSync(env.write, 'NONE');
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.ok(!fs.existsSync(path.join(shop.dir, '.claude')));
});

test("a skill of the user with the same name is left alone", () => {
  const env = setup();
  const shop = project(env, 'shop');
  const mine = skillDir(shop, 'deploy');
  fs.mkdirSync(mine, { recursive: true });
  fs.writeFileSync(path.join(mine, 'SKILL.md'), 'my own deploy skill');
  answer(env, { habits: [], skills: [{ update: 'deploy', name: 'deploy', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 'monday', session(shop, 'monday', three)]);
  assert.strictEqual(read(path.join(mine, 'SKILL.md')), 'my own deploy skill');
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'deploy-2'), '.learned')));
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

  // "Ask before saving" is off, and still nothing is archived yet.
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

test('with "ask before saving" nothing is saved until the user approves', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const ask = { env: { CLAUDE_PLUGIN_OPTION_ASK_BEFORE_SAVING: 'true' } };
  answer(env, { habits: [{ same_as: null, text: 'Write commit messages in English' }], skills: [{ update: null, name: 'run-tests-db', about: 'x' }] });
  fs.writeFileSync(env.write, SKILL_ANSWER);
  run(env, ['review', 's1', session(shop, 's1', three)], ask);
  run(env, ['review', 's2', session(shop, 's2', three)], ask);
  assert.strictEqual(read(shop.memory), '');
  assert.ok(!fs.existsSync(skillDir(shop, 'run-tests-db')));

  const start = { session_id: 'new', source: 'startup', cwd: shop.dir, transcript_path: path.join(shop.transcripts, 'new.jsonl') };
  assert.ok(JSON.parse(run(env, ['start'], { event: start, ...ask }).stdout).systemMessage.includes('2 learned items wait'));

  const list = run(env, ['list'], { cwd: shop.dir }).stdout;
  assert.ok(list.includes('WAITING FOR AN ANSWER'));
  assert.ok(list.includes('P2  habit, project shop: Write commit messages in English'));
  assert.ok(run(env, ['show', 'P3']).stdout.includes('1. make db-up'));

  const approved = run(env, ['approve', 'all']).stdout;
  assert.ok(approved.includes('habit saved (project shop)'));
  assert.strictEqual(read(shop.memory), '- Write commit messages in English\n');
  assert.ok(fs.existsSync(path.join(skillDir(shop, 'run-tests-db'), 'SKILL.md')));
  assert.ok(!run(env, ['list'], { cwd: shop.dir }).stdout.includes('WAITING'));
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

test('hooks stay quiet on broken input and inside the model helper', () => {
  const env = setup();
  const shop = project(env, 'shop');
  const broken = spawnSync('node', [HOOK, 'start'], { input: 'not json', encoding: 'utf8', env: { PATH: process.env.PATH, HOME: env.home, CLAUDE_PLUGIN_DATA: env.data } });
  assert.strictEqual(broken.status, 0);
  assert.strictEqual(broken.stdout, '');
  const file = session(shop, 'helper', three);
  run(env, ['end'], { event: { session_id: 'helper', transcript_path: file, cwd: shop.dir }, env: { REFLECT_CHILD: '1' } });
  assert.ok(!fs.existsSync(path.join(env.data, 'installed')));
});
