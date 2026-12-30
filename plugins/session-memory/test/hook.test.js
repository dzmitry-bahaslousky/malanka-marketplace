'use strict';

// Runs the real hook program the way Claude Code does: an event as JSON on
// standard input, a data folder in the environment.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');

function setup(requests = 1) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'session-memory-test-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'shop');
  fs.mkdirSync(project);
  const transcriptFile = path.join(root, 'transcript.jsonl');
  const lines = [
    { type: 'user', timestamp: '2026-12-01T16:58:00Z', message: { role: 'user', content: 'fix the payment webhook' } },
    { type: 'assistant', message: { role: 'assistant', content: [
      { type: 'text', text: 'Retrying fails: the webhook arrives before the database write.' },
      { type: 'tool_use', name: 'Edit', input: { file_path: path.join(project, 'src', 'webhook.ts') } },
    ] } },
  ];
  for (let i = 2; i <= requests; i++) {
    lines.push({ type: 'user', message: { role: 'user', content: `request ${i}` } });
  }
  fs.writeFileSync(transcriptFile, lines.map(l => JSON.stringify(l)).join('\n'));
  return { root, data, project, transcriptFile };
}

function run(env, mode, event, extra = {}) {
  return spawnSync('node', [HOOK, mode, ...(extra.args || [])], {
    input: typeof event === 'string' ? event : JSON.stringify(event),
    encoding: 'utf8',
    cwd: extra.cwd || env.project,
    env: {
      PATH: process.env.PATH,
      HOME: env.root,
      CLAUDE_PLUGIN_DATA: env.data,
      CLAUDE_PROJECT_DIR: env.project,
      ...extra.env,
    },
  });
}

const noteFile = (env, session) => path.join(env.data, 'notes', `${session}.md`);
const event = (env, session, more = {}) => ({ session_id: session, transcript_path: env.transcriptFile, cwd: env.project, ...more });

test('stop writes the notes; a new session in the same folder is told they exist, and loads none', () => {
  const env = setup(3);
  const stop = run(env, 'stop', event(env, 'monday'));
  assert.strictEqual(stop.status, 0);
  assert.strictEqual(stop.stdout, '');
  const text = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  assert.ok(text.includes('- fix the payment webhook'));
  assert.ok(text.includes(`- ${path.join('src', 'webhook.ts')}`));

  const start = run(env, 'start', event(env, 'tuesday', { source: 'startup' }));
  assert.strictEqual(start.status, 0);
  assert.ok(start.stdout.startsWith('NOTES FROM EARLIER SESSIONS'));
  assert.ok(start.stdout.includes('EARLIER SESSIONS IN THIS PROJECT. None is loaded'));
  assert.ok(start.stdout.includes('compare the request with this list'));
  // One entry: state, what it was about, its keys, and where the notes are.
  assert.ok(/\n- \d{4}-\d\d-\d\d \d\d:\d\d · still open · lists only\n {2}fix the payment webhook\n {2}Keys: webhook\.ts\n {2}Notes: /.test(start.stdout));
  assert.ok(start.stdout.endsWith(`Notes: ${noteFile(env, 'monday')}`));
  assert.ok(!start.stdout.includes('What happened (automatic)'), 'the notes themselves are not loaded');
});

test('a closed session is listed as closed, and one that goes on as still open', () => {
  const env = setup(3);
  const listed = () => run(env, 'start', event(env, 'tuesday', { source: 'startup' })).stdout;
  run(env, 'end', event(env, 'monday'), { env: { CLAUDE_PLUGIN_OPTION_AI_SUMMARY: 'false' } });
  assert.ok(listed().includes(' · closed · lists only'));
  // The session is resumed: its next answer opens it again.
  run(env, 'stop', event(env, 'monday'));
  assert.ok(listed().includes(' · still open · lists only'));
  // A killed session never says it closed: an hour of silence counts.
  const before = new Date(Date.now() - 61 * 60 * 1000);
  fs.utimesSync(noteFile(env, 'monday'), before, before);
  assert.ok(listed().includes(' · closed · lists only'));
});

test('a request that names an earlier session points Claude at its notes, once', () => {
  const env = setup(3);
  run(env, 'pre-compact', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: fakeClaude(env, GOOD) } });
  const ask = (prompt, session = 'tuesday') => run(env, 'prompt', event(env, session, { prompt })).stdout;

  assert.strictEqual(ask('what is the capital of France'), '');
  assert.strictEqual(ask('/session-memory:resume-session TICKET-7'), '', 'a typed command is left alone');
  const hint = JSON.parse(ask('can we look at ticket-7 again?'));
  assert.strictEqual(hint.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  const text = hint.hookSpecificOutput.additionalContext;
  assert.ok(text.startsWith('session-memory: this request mentions TICKET-7, which an earlier session in this project worked on:'));
  assert.ok(text.includes('Keys: TICKET-7, src/webhook.ts, order lock'));
  assert.ok(text.includes(`Notes: ${noteFile(env, 'monday')}`));
  assert.ok(text.includes('Read the notes before you answer'));
  assert.ok(text.includes('check it now'), 'old notes are not taken for the current state');
  assert.strictEqual(ask('and TICKET-7 once more'), '', 'the same session is pointed at once');
  assert.strictEqual(ask('TICKET-7', 'monday'), '', 'a session is not pointed at itself');
  assert.strictEqual(ask('open webhook.ts', 'wednesday').includes('webhook.ts'), true, 'a file name is a key too');
  assert.strictEqual(run(env, 'prompt', event(env, 'thursday', { prompt: 'TICKET-7' }), { env: { CLAUDE_PLUGIN_OPTION_AUTO_LOAD_LAST_SESSION: 'false' } }).stdout, '');
});

test('the name of the project folder points nowhere, also when only one session has it as a key', () => {
  const env = setup(3);
  run(env, 'pre-compact', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: fakeClaude(env, GOOD.replace('TICKET-7, ', 'TICKET-7, my-shop, ')) } });
  const renamed = path.join(env.root, 'my-shop');
  fs.renameSync(env.project, renamed);
  const file = noteFile(env, 'monday');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split(env.project).join(renamed));
  const ask = prompt => run({ ...env, project: renamed }, 'prompt', event({ ...env, project: renamed }, 'tuesday', { prompt })).stdout;
  assert.strictEqual(ask('Project: my-shop. Add a dark theme'), '');
  assert.ok(ask('Project: my-shop. Back to TICKET-7').includes('this request mentions TICKET-7,'));
});

test('a secret reaches neither the notes nor the model that writes the summary', () => {
  const env = setup(3);
  const secret = 'Zx9-example-value';
  const records = [
    { type: 'user', message: { role: 'user', content: `${'word '.repeat(37)}DB_PASSWORD=${secret}` } }, // the cut at 200 falls into the value
    { type: 'assistant', message: { role: 'assistant', content: [
      { type: 'text', text: `I use Authorization: Bearer ${secret}` },
      { type: 'tool_use', name: 'Bash', input: { command: `mysql --password ${secret} shop` } },
    ] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: `{"apiKey": "${secret}"}` }] } },
  ];
  fs.appendFileSync(env.transcriptFile, `\n${records.map(r => JSON.stringify(r)).join('\n')}`);
  run(env, 'handoff', `### Goal\nrotate it\n\ntoken: ${secret}`, { args: ['monday'] });
  // A stand-in that saves what it was sent and repeats a secret in its answer.
  const bin = path.join(env.root, 'claude-echo');
  const sent = path.join(env.root, 'sent.txt');
  fs.writeFileSync(bin, `#!/usr/bin/env node\nconst input = require('fs').readFileSync(0, 'utf8');\nrequire('fs').writeFileSync(${JSON.stringify(sent)}, input);\nconsole.log('### Goal\\nsecret=${secret}\\n### Next step\\nx');\n`, { mode: 0o755 });
  run(env, 'pre-compact', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });

  const note = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  const input = fs.readFileSync(sent, 'utf8');
  for (const [name, text] of [['notes', note], ['model input', input]]) {
    assert.ok(!text.includes('Zx9'), `${name}: not even a part of it`);
    assert.ok(text.includes('***'), name);
  }
  assert.ok(note.includes('token: ***') && note.includes('secret=***') && note.includes('DB_PASSWORD=***'));
  assert.ok(input.includes('Bearer ***') && input.includes('--password *** shop') && input.includes('"apiKey": "***"'));
});

test('stats count the lists shown, the pointers given and the notes read', () => {
  const env = setup(3);
  run(env, 'pre-compact', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: fakeClaude(env, GOOD) } });
  assert.ok(run(env, 'stats', '').stdout.includes('nothing recorded yet'));
  const read = session => run(env, 'allow-read', event(env, session, { tool_name: 'Read', tool_input: { file_path: noteFile(env, 'monday') } }));
  run(env, 'start', event(env, 'tuesday', { source: 'startup' }));
  run(env, 'prompt', event(env, 'tuesday', { prompt: 'back to TICKET-7' }));
  read('tuesday');
  run(env, 'start', event(env, 'wednesday', { source: 'startup' }));
  run(env, 'prompt', event(env, 'wednesday', { prompt: 'TICKET-7 again' }));
  read('monday'); // its own file: not a look into the past
  const out = run(env, 'stats', '').stdout;
  assert.ok(out.includes('sessions that were shown the list: 2'));
  assert.ok(out.includes('sessions where Claude read earlier notes: 1 (1 read)'));
  assert.ok(out.includes('requests that named an earlier session: 2'));
  assert.ok(out.includes('of those, Claude then read the notes: 1'));
});

test('start: resumed and forked sessions get nothing; after /clear or compaction the list comes again', () => {
  const env = setup(3);
  run(env, 'stop', event(env, 'monday'));
  for (const source of ['resume', 'fork']) {
    assert.strictEqual(run(env, 'start', event(env, 'tuesday', { source })).stdout, '', source);
  }
  for (const source of ['clear', 'compact']) {
    const out = run(env, 'start', event(env, 'tuesday', { source })).stdout;
    assert.ok(out.startsWith('NOTES FROM EARLIER SESSIONS'), source);
    assert.ok(out.includes('EARLIER SESSIONS IN THIS PROJECT'), source);
    assert.ok(out.includes(`  fix the payment webhook\n`) && out.includes(`Notes: ${noteFile(env, 'monday')}`), source);
    assert.ok(!out.includes('What happened (automatic)'), source);
  }
  const none = run(env, 'start', event(env, 'tuesday', { source: 'clear' }), { env: { CLAUDE_PLUGIN_OPTION_LISTED_SESSIONS: '0' } });
  assert.strictEqual(none.stdout, '');
});

test('start prints nothing for the same session, another folder, or the option turned off', () => {
  const env = setup(3);
  run(env, 'stop', event(env, 'monday'));
  assert.strictEqual(run(env, 'start', event(env, 'monday', { source: 'startup' })).stdout, '');
  const elsewhere = path.join(env.root, 'blog');
  fs.mkdirSync(elsewhere);
  const other = run(env, 'start', event(env, 'tuesday', { source: 'startup', cwd: elsewhere }), {
    cwd: elsewhere,
    env: { CLAUDE_PROJECT_DIR: elsewhere },
  });
  assert.strictEqual(other.stdout, '');
  const off = run(env, 'start', event(env, 'tuesday', { source: 'startup' }), { env: { CLAUDE_PLUGIN_OPTION_AUTO_LOAD_LAST_SESSION: 'false' } });
  assert.strictEqual(off.stdout, '');
});

test('start deletes notes older than 30 days', () => {
  const env = setup();
  run(env, 'stop', event(env, 'old'));
  run(env, 'stop', event(env, 'recent'));
  const days = n => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  fs.utimesSync(noteFile(env, 'old'), days(31), days(31));
  fs.utimesSync(noteFile(env, 'recent'), days(8), days(8));
  const start = run(env, 'start', event(env, 'new', { source: 'startup' }));
  assert.ok(!fs.existsSync(noteFile(env, 'old')));
  assert.ok(fs.existsSync(noteFile(env, 'recent')));
  assert.strictEqual(start.stdout, '', 'notes older than 7 days are kept but not loaded');
});

test('no file for a session without a user request, a helper session, or the summary helper', () => {
  const env = setup();
  const empty = path.join(env.root, 'empty.jsonl');
  fs.writeFileSync(empty, '');
  run(env, 'stop', { session_id: 'empty', transcript_path: empty, cwd: env.project });
  run(env, 'stop', event(env, 'helper', { agent_id: 'a1' }));
  run(env, 'stop', event(env, 'child'), { env: { SESSION_MEMORY_CHILD: '1' } });
  assert.ok(!fs.existsSync(path.join(env.data, 'notes')));
});

test('broken input exits 0 and prints nothing', () => {
  const env = setup();
  for (const input of ['', 'not json', '{"session_id":5}', '{"session_id":"s","transcript_path":"/nowhere"}']) {
    for (const mode of ['stop', 'start', 'pre-compact']) {
      const result = run(env, mode, input);
      assert.strictEqual(result.status, 0, `${mode} ${input}`);
      assert.strictEqual(result.stdout, '', `${mode} ${input}`);
    }
  }
});

// A stand-in for the claude program: records what it was given, prints a reply.
function fakeClaude(env, reply, delayMs = 0) {
  const bin = path.join(env.root, 'fake-claude.js');
  fs.writeFileSync(
    bin,
    `#!/usr/bin/env node
const fs = require('fs');
const input = fs.readFileSync(0, 'utf8');
fs.writeFileSync(${JSON.stringify(path.join(env.root, 'seen.json'))}, JSON.stringify({ input, args: process.argv.slice(2), child: process.env.SESSION_MEMORY_CHILD }));
setTimeout(() => process.stdout.write(${JSON.stringify(reply)}), ${delayMs});
`,
  );
  fs.chmodSync(bin, 0o755);
  return bin;
}

const GOOD = '### Description\nTICKET-7 payment webhook marks paid orders failed, src/webhook.ts\n### Keys\nTICKET-7, src/webhook.ts, order lock\n### Goal\nfix webhook\n### Decisions\nnone\n### What failed, and why\nretry: webhook arrives first\n### Open problems\nnone\n### Next step\nuse the order lock';

test('pre-compact saves the model summary, prints nothing, and the next stop keeps it', () => {
  const env = setup();
  const bin = fakeClaude(env, GOOD);
  const result = run(env, 'pre-compact', event(env, 'monday', { trigger: 'auto' }), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });
  assert.strictEqual(result.status, 0);
  assert.strictEqual(result.stdout, '', 'output here would become compaction instructions');

  const seen = JSON.parse(fs.readFileSync(path.join(env.root, 'seen.json'), 'utf8'));
  assert.strictEqual(seen.child, '1');
  assert.ok(seen.input.includes('USER: fix the payment webhook'));
  assert.ok(seen.input.includes('webhook arrives before the database write'));
  assert.ok(seen.args.includes('--no-session-persistence'));
  assert.strictEqual(seen.args[seen.args.indexOf('--model') + 1], 'haiku');

  run(env, 'stop', event(env, 'monday'));
  const text = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  assert.ok(text.includes('retry: webhook arrives first'));
  assert.ok(text.includes('- fix the payment webhook'));
  assert.ok(text.indexOf('Summary of the session') < text.indexOf('What happened (automatic)'));
});

test('pre-compact keeps the plain lists when the model fails, answers badly, or is turned off', () => {
  const cases = [
    env => ({ SESSION_MEMORY_CLAUDE_BIN: path.join(env.root, 'missing') }),
    env => ({ SESSION_MEMORY_CLAUDE_BIN: fakeClaude(env, 'Sorry, I cannot help with that.') }),
    env => ({ SESSION_MEMORY_CLAUDE_BIN: fakeClaude(env, GOOD), CLAUDE_PLUGIN_OPTION_AI_SUMMARY: 'false' }),
  ];
  for (const make of cases) {
    const env = setup();
    const result = run(env, 'pre-compact', event(env, 'monday'), { env: make(env) });
    assert.strictEqual(result.status, 0);
    const text = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
    assert.ok(text.includes('- fix the payment webhook'));
    assert.ok(!text.includes('Summary of the session'));
  }
});

test('handoff is stored first, survives later saves, and list shows the file', () => {
  const env = setup();
  run(env, 'stop', event(env, 'monday'));
  const saved = run(env, 'handoff', '### Goal\nship the fix', { args: ['monday'] });
  assert.strictEqual(saved.status, 0);
  assert.strictEqual(saved.stdout.trim(), noteFile(env, 'monday'));
  run(env, 'handoff', '### Goal\nship the fix today', { args: ['monday'] });
  run(env, 'stop', event(env, 'monday'));

  const text = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  assert.ok(text.includes('ship the fix today'));
  assert.strictEqual(text.split('## Handoff').length, 2);
  assert.ok(text.indexOf('## Handoff') < text.indexOf('What happened (automatic)'));

  const list = run(env, 'list', '');
  assert.ok(list.stdout.includes('[handoff, auto]'));
  assert.ok(list.stdout.includes(noteFile(env, 'monday')));

  assert.strictEqual(run(env, 'handoff', '', { args: ['monday'] }).status, 1);
});

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(check, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (check()) return true;
    await sleep(50);
  }
  return check();
}

// Runs the closing hook in its own process group, the way a terminal does, and
// then sends that whole group the signal a closing terminal window sends.
function runEndThenHangUp(env, session, extraEnv) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn('node', [HOOK, 'end'], {
      cwd: env.project,
      detached: true,
      stdio: ['pipe', 'ignore', 'ignore'],
      env: { PATH: process.env.PATH, HOME: env.root, CLAUDE_PLUGIN_DATA: env.data, CLAUDE_PROJECT_DIR: env.project, ...extraEnv },
    });
    child.on('exit', code => {
      try {
        process.kill(-child.pid, 'SIGHUP');
      } catch (_) {
        // The group is already empty: nothing left to signal.
      }
      resolve({ code, ms: Date.now() - started });
    });
    child.stdin.end(JSON.stringify(event(env, session, { reason: 'prompt_input_exit' })));
  });
}

test('end returns at once; the summary is written later, even after the terminal hangs up', async () => {
  const env = setup(3);
  const bin = fakeClaude(env, GOOD, 1500);
  const result = await runEndThenHangUp(env, 'monday', { SESSION_MEMORY_CLAUDE_BIN: bin });
  assert.strictEqual(result.code, 0);
  assert.ok(result.ms < 1000, `the hook took ${result.ms} ms, and Claude Code allows about 1500`);
  const before = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  assert.ok(before.includes('- request 3'));
  assert.ok(!before.includes('Summary of the session'), 'the model has not answered yet');

  const done = await waitFor(() => fs.readFileSync(noteFile(env, 'monday'), 'utf8').includes('retry: webhook arrives first'), 8000);
  assert.ok(done, 'the summary never arrived');
  const text = fs.readFileSync(noteFile(env, 'monday'), 'utf8');
  assert.ok(text.includes('- request 3'));
  assert.ok(text.includes('"summarized":3'));
});

test('end starts no model run for a short session, with the option off, or with nothing new', async () => {
  const seen = env => fs.existsSync(path.join(env.root, 'seen.json'));

  const short = setup(2);
  run(short, 'end', event(short, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: fakeClaude(short, GOOD) } });

  const off = setup(3);
  run(off, 'end', event(off, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: fakeClaude(off, GOOD), CLAUDE_PLUGIN_OPTION_AI_SUMMARY: 'false' } });

  const same = setup(3);
  const bin = fakeClaude(same, GOOD);
  run(same, 'pre-compact', event(same, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });
  assert.ok(seen(same));
  fs.unlinkSync(path.join(same.root, 'seen.json'));
  run(same, 'end', event(same, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });

  await sleep(1200);
  assert.ok(!seen(short), 'short session');
  assert.ok(!seen(off), 'option off');
  assert.ok(!seen(same), 'already summarized');
  assert.ok(fs.readFileSync(noteFile(short, 'monday'), 'utf8').includes('- request 2'), 'the lists are still refreshed');
});

test('end summarizes again when requests were added after the last summary', async () => {
  const env = setup(3);
  const bin = fakeClaude(env, GOOD);
  run(env, 'pre-compact', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });
  fs.unlinkSync(path.join(env.root, 'seen.json'));
  fs.appendFileSync(env.transcriptFile, `\n${JSON.stringify({ type: 'user', message: { role: 'user', content: 'request 4' } })}`);
  run(env, 'end', event(env, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin } });
  const seenFile = path.join(env.root, 'seen.json');
  assert.ok(await waitFor(() => fs.existsSync(seenFile) && fs.readFileSync(seenFile, 'utf8').includes('retry: webhook arrives first'), 8000));
  const input = JSON.parse(fs.readFileSync(seenFile, 'utf8')).input;
  assert.ok(input.startsWith('EARLIER SUMMARY OF THIS SESSION:\n### Description'), 'the earlier summary is passed on without its heading');
  assert.ok(await waitFor(() => fs.readFileSync(noteFile(env, 'monday'), 'utf8').includes('"summarized":4'), 8000));
});

test('settings: days, length and the shortest session to summarize can be changed', async () => {
  const days = n => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  const option = (name, value) => ({ [`CLAUDE_PLUGIN_OPTION_${name}`]: String(value) });
  const startup = (env, more) => run(env, 'start', event(env, 'new', { source: 'startup' }), { env: more });

  const env = setup(3);
  run(env, 'stop', event(env, 'monday'));
  fs.utimesSync(noteFile(env, 'monday'), days(10), days(10));
  assert.strictEqual(startup(env, {}).stdout, '', '10 days old, default limit 7');
  assert.ok(startup(env, option('MAX_AGE_DAYS', 14)).stdout.includes('fix the payment webhook'));
  assert.strictEqual(startup(env, option('MAX_AGE_DAYS', 'many')).stdout, '', 'a broken value means the default');

  const tiny = startup(env, { ...option('MAX_AGE_DAYS', 14), ...option('MAX_CHARS', 1) }).stdout;
  assert.ok(tiny.includes('fix the payment webhook') && tiny.length <= 1500, 'below the lowest limit, the lowest limit is used');

  startup(env, option('KEEP_DAYS', 9));
  assert.ok(!fs.existsSync(noteFile(env, 'monday')), '10 days old, kept for 9');

  const one = setup(1);
  const bin = fakeClaude(one, GOOD);
  run(one, 'end', event(one, 'monday'), { env: { SESSION_MEMORY_CLAUDE_BIN: bin, ...option('SUMMARY_MIN_REQUESTS', 1) } });
  assert.ok(await waitFor(() => fs.readFileSync(noteFile(one, 'monday'), 'utf8').includes('Summary of the session'), 8000));
});

test('allow-read approves a notes file and nothing else', () => {
  const env = setup();
  run(env, 'stop', event(env, 'monday'));
  const ask = file => run(env, 'allow-read', event(env, 'tuesday', { tool_name: 'Read', tool_input: { file_path: file } })).stdout;

  const yes = JSON.parse(ask(noteFile(env, 'monday')));
  assert.strictEqual(yes.hookSpecificOutput.permissionDecision, 'allow');
  assert.strictEqual(yes.hookSpecificOutput.hookEventName, 'PreToolUse');

  const secret = path.join(env.root, 'secret.md');
  fs.writeFileSync(secret, 'key');
  const link = path.join(env.data, 'notes', 'link.md');
  fs.symlinkSync(secret, link);
  const sub = path.join(env.data, 'notes', 'sub');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub, 'deep.md'), 'x');
  fs.writeFileSync(path.join(env.data, 'notes', 'other.txt'), 'x');

  assert.strictEqual(ask(secret), '', 'a file elsewhere');
  assert.strictEqual(ask(link), '', 'a link that leaves the notes folder');
  assert.strictEqual(ask(path.join(env.data, 'notes', '..', '..', 'secret.md')), '', 'a path that climbs out');
  assert.strictEqual(ask(path.join(sub, 'deep.md')), '', 'a folder below the notes folder');
  assert.strictEqual(ask(path.join(env.data, 'notes', 'other.txt')), '', 'not a notes file');
  assert.strictEqual(ask(path.join(env.data, 'notes', 'missing.md')), '', 'a file that does not exist');
  const edit = run(env, 'allow-read', event(env, 'tuesday', { tool_name: 'Edit', tool_input: { file_path: noteFile(env, 'monday') } }));
  assert.strictEqual(edit.stdout, '', 'only reading is approved');
});

test('the list leaves out a short session, and the resume list still shows it', () => {
  const env = setup(3);
  const transcriptOf = (name, requests) => {
    const file = path.join(env.root, `${name}.jsonl`);
    fs.writeFileSync(file, requests.map(content => JSON.stringify({ type: 'user', message: { role: 'user', content } })).join('\n'));
    return file;
  };
  const stop = (session, requests, minutesAgo) => {
    run(env, 'stop', { session_id: session, transcript_path: transcriptOf(session, requests), cwd: env.project });
    const when = new Date(Date.now() - minutesAgo * 60 * 1000);
    fs.utimesSync(noteFile(env, session), when, when);
  };
  stop('ticket', ['fix the webhook race', 'try a retry', 'use the order lock'], 30);
  stop('question', ['what does error E42 mean'], 20);
  stop('latest', ['add the export button', 'make it stream', 'add a test'], 10);

  const fresh = run(env, 'start', event(env, 'new', { source: 'startup' })).stdout;
  assert.ok(fresh.indexOf('add the export button') < fresh.indexOf('fix the webhook race'), 'newest first');
  assert.ok(!fresh.includes('LOADED SESSION') && !fresh.includes('make it stream'), 'no session is loaded in full');
  assert.ok(!fresh.includes('what does error E42 mean'));

  const cleared = run(env, 'start', event(env, 'new', { source: 'clear' })).stdout;
  assert.ok(cleared.includes('add the export button') && cleared.includes('fix the webhook race'));
  assert.ok(!cleared.includes('what does error E42 mean'));

  const loose = run(env, 'start', event(env, 'new', { source: 'startup' }), { env: { CLAUDE_PLUGIN_OPTION_SUMMARY_MIN_REQUESTS: '1' } }).stdout;
  assert.ok(loose.includes('what does error E42 mean'), 'with the limit at 1 it is listed');

  const list = run(env, 'list', '').stdout;
  assert.ok(list.includes('what does error E42 mean'), 'the resume list shows every session');
});
