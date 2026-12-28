'use strict';

// self-learn as Codex starts it, and the links that show each tool the skills of
// the other.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const PLUGIN = path.join(__dirname, '..');
const HOOK = path.join(PLUGIN, 'scripts', 'hook.js');
const SKILL = 'VERIFIED: make test passed\nDESCRIPTION: Start the database first\nBODY:\n## When to use\nx\n## Steps\n1. make db-up\n';

function setup({ codex = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'self-learn-codex-')));
  const project = path.join(root, 'shop');
  fs.mkdirSync(path.join(root, '.claude'));
  if (codex) fs.mkdirSync(path.join(root, '.codex'));
  fs.mkdirSync(project);
  execFileSync('git', ['init', '-q'], { cwd: project });
  const data = path.join(root, '.claude', 'plugins', 'data', 'self-learn-market');
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'tidy.json'), JSON.stringify({ lastRun: Date.now() }));
  return { root, project, data, claude: path.join(root, '.claude', 'skills'), agents: path.join(root, '.agents', 'skills') };
}

function run(env, args, { input = '', inCodex = true, extra = {} } = {}) {
  return spawnSync('node', [HOOK, ...args], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    cwd: env.project,
    env: {
      PATH: process.env.PATH, HOME: env.root,
      ...(inCodex ? { PLUGIN_ROOT: PLUGIN, PLUGIN_DATA: path.join(env.root, '.codex', 'plugins', 'data', 'self-learn-market') } : { CLAUDE_PLUGIN_DATA: env.data }),
      ...extra,
    },
  });
}

function skill(dir, name) {
  fs.mkdirSync(path.join(dir, name), { recursive: true });
  fs.writeFileSync(path.join(dir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${name}\n---\n${name}\n`);
}

const sees = (dir, name) => fs.existsSync(path.join(dir, name, 'SKILL.md'));

test('each tool sees the skills of the other: the user\'s and the project\'s', () => {
  const env = setup();
  const inProject = tool => path.join(env.project, tool, 'skills');
  skill(env.claude, 'from-claude');
  skill(env.agents, 'from-codex');
  skill(path.join(env.root, '.codex', 'skills'), 'old-place');
  skill(path.join(env.root, '.codex', 'skills'), '.system');
  skill(inProject('.claude'), 'p-claude');
  skill(inProject('.agents'), 'p-codex');
  skill(env.claude, 'both');
  skill(env.agents, 'both');

  run(env, ['share']);
  assert.ok(sees(env.agents, 'from-claude') && sees(env.claude, 'from-codex') && sees(env.claude, 'old-place'));
  assert.ok(sees(inProject('.agents'), 'p-claude') && sees(inProject('.claude'), 'p-codex'));
  assert.ok(!sees(env.claude, '.system'));
  assert.ok(!fs.lstatSync(path.join(env.agents, 'both')).isSymbolicLink());
  const changed = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: env.project, encoding: 'utf8' });
  assert.deepStrictEqual(changed.trim().split('\n').sort(), ['?? .agents/skills/p-codex/SKILL.md', '?? .claude/skills/p-claude/SKILL.md']);
  assert.match(run(env, ['share']).stdout, /nothing to link/);

  fs.rmSync(path.join(env.claude, 'from-claude'), { recursive: true });
  assert.match(run(env, ['share']).stdout, /removed the dead link/);
  assert.ok(sees(env.agents, 'both') && sees(env.agents, 'from-codex'));
});

test('no links without Codex on the machine, when turned off, or when one folder is a link to the other', () => {
  const alone = setup({ codex: false });
  skill(alone.claude, 's');
  run(alone, ['share'], { inCodex: false });
  assert.ok(!fs.existsSync(alone.agents));

  const off = setup();
  skill(off.claude, 's');
  run(off, ['share'], { extra: { CLAUDE_PLUGIN_OPTION_SHARE_SKILLS: 'false' } });
  assert.ok(!fs.existsSync(off.agents));

  const linked = setup();
  skill(linked.claude, 's');
  fs.mkdirSync(path.dirname(linked.agents));
  fs.symlinkSync(linked.claude, linked.agents);
  assert.match(run(linked, ['share']).stdout, /nothing to link/);
});

test('a skill saved in Codex is at once in both tools, and its link goes when it is removed', () => {
  const env = setup();
  const saved = run(env, ['learn', '', 'db-tests', 'global'], { input: SKILL, extra: { CODEX_THREAD_ID: 'c1' } });
  assert.strictEqual(saved.stderr, '');
  assert.ok(sees(env.claude, 'db-tests') && sees(env.agents, 'db-tests'));
  assert.match(run(env, ['list'], { inCodex: false }).stdout, /db-tests/);
  run(env, ['remove', 'db-tests']);
  assert.deepStrictEqual(fs.readdirSync(env.agents), []);
});

test('a Codex session is reviewed through Codex; a skill it read counts as used', () => {
  const env = setup();
  run(env, ['learn', 'c0', 'db-tests', 'global'], { input: SKILL });
  const line = (type, payload) => JSON.stringify({ timestamp: '2026-12-01T10:00:00Z', type, payload });
  const step = item => line('event_msg', { type: 'item_completed', item });
  const file = path.join(env.root, 'rollout-2026-12-01T10-00-00-c1.jsonl');
  fs.writeFileSync(file, [
    line('session_meta', { id: 'c1', cwd: env.project, source: 'exec' }),
    ...['one', 'two', 'always answer in English'].map(text => step({ type: 'UserMessage', id: text, content: [{ type: 'text', text }] })),
    step({ type: 'CommandExecution', id: 'r', command: ['bash', '-lc', 'cat x'], exit_code: 0, parsed_cmd: [{ type: 'read', cmd: `cat ${env.agents}/db-tests/SKILL.md` }] }),
  ].join('\n') + '\n');
  const bin = path.join(env.root, 'fake-codex.js');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
const input = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(path.join(env.root, 'calls'))}, args.join(' ') + '\\n');
fs.writeFileSync(args[args.indexOf('--output-last-message') + 1], input.startsWith('You review part')
  ? '{"habits":[{"title":"English","text":"Answer in English","lasting":true}]}' : '{}');
`, { mode: 0o755 });
  assert.strictEqual(run(env, ['review', 'c1', file], { extra: { SELF_LEARN_CODEX_BIN: bin } }).stderr, '');
  assert.match(fs.readFileSync(path.join(env.root, 'calls'), 'utf8'), /exec --ephemeral/);
  const list = run(env, ['list'], { inCodex: false }).stdout;
  assert.match(list, /Answer in English/);
  assert.match(list, /used 1 times/);

  // The next Codex session is shown what Claude Code would load by itself.
  const start = run(env, ['start'], { input: { session_id: 'c2', source: 'startup', cwd: env.project } });
  assert.match(JSON.parse(start.stdout).hookSpecificOutput.additionalContext, /Answer in English/);
  const inClaude = run(env, ['start'], { inCodex: false, input: { session_id: 'k', source: 'startup', cwd: env.project } });
  assert.strictEqual(inClaude.stdout, '');
});

test('history lists the sessions of both tools, without the helpers of Codex', () => {
  const env = setup();
  const day = path.join(env.root, '.codex', 'sessions', '2026', '12', '01');
  fs.mkdirSync(day, { recursive: true });
  const write = (id, cwd, source) => fs.writeFileSync(path.join(day, `rollout-2026-12-01T10-00-00-${id}.jsonl`), [
    JSON.stringify({ type: 'session_meta', payload: { id, cwd, source } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: `deploy ${id}` }] } } }),
  ].join('\n') + '\n');
  write('mine', env.project, 'cli');
  write('helper', env.project, { subagent: {} });
  write('elsewhere', env.root, 'cli');
  const claude = path.join(env.root, '.claude', 'projects', env.project.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(claude, { recursive: true });
  fs.writeFileSync(path.join(claude, 'cl.jsonl'), `${JSON.stringify({ type: 'user', cwd: env.project, message: { role: 'user', content: 'from claude' } })}\n`);
  const { stdout } = run(env, ['history'], { inCodex: false });
  assert.match(stdout, /deploy mine/);
  assert.match(stdout, /from claude/);
  assert.doesNotMatch(stdout, /deploy (helper|elsewhere)/);
});

test('Codex: the newest skill-authoring next to self-learn in the cache is used', () => {
  const env = setup();
  const market = path.join(env.root, '.codex', 'plugins', 'cache', 'malanka-marketplace');
  const own = path.join(market, 'self-learn', '1.0.0');
  fs.cpSync(path.join(PLUGIN, 'scripts'), path.join(own, 'scripts'), { recursive: true });
  const text = SKILL.replace('the database', '<DB>');
  const learn = () => spawnSync('node', [path.join(own, 'scripts', 'hook.js'), 'learn', 'c1', 'db-tests'], {
    input: text, encoding: 'utf8', cwd: env.project,
    env: { PATH: process.env.PATH, HOME: env.root, PLUGIN_ROOT: own, PLUGIN_DATA: path.join(env.root, '.codex', 'plugins', 'data', 'self-learn-market') },
  });
  assert.match(learn().stdout, /SKILL\.md\n$/);
  const old = path.join(market, 'skill-authoring', '0.9.0', 'skills', 'create');
  fs.mkdirSync(old, { recursive: true });
  fs.writeFileSync(path.join(old, 'SKILL.md'), 'old, without the script');
  fs.cpSync(path.join(PLUGIN, '..', 'skill-authoring', 'skills'), path.join(market, 'skill-authoring', '0.10.0', 'skills'), { recursive: true });
  assert.match(learn().stdout, /ERROR description contains <DB>/);
});
