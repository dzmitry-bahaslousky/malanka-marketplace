'use strict';

const test = require('node:test');
const assert = require('node:assert');
const transcript = require('../scripts/lib/transcript');
const notes = require('../scripts/lib/notes');
const { buildInput, INSTRUCTIONS } = require('../scripts/lib/summary');

const line = record => JSON.stringify(record);
const user = (content, extra = {}) => line({ type: 'user', timestamp: '2026-12-01T16:58:00Z', message: { role: 'user', content }, ...extra });
const assistant = content => line({ type: 'assistant', message: { role: 'assistant', content } });
const toolUse = (name, input) => ({ type: 'tool_use', name, input });

test('transcript: keeps what the user typed, skips machine text', () => {
  const text = [
    user('fix the payment webhook'),
    user('<local-command-stdout>done</local-command-stdout>'),
    user('<command-name>/clear</command-name>'),
    user('hidden note', { isMeta: true }),
    user('helper prompt', { isSidechain: true }),
    user('compact summary', { isCompactSummary: true }),
    user([{ type: 'tool_result', content: 'ok' }]),
    user([{ type: 'text', text: 'use the order lock' }, { type: 'text', text: '<system-reminder>x</system-reminder>' }]),
    line({ type: 'system', content: 'ignored' }),
    '{"type":"user", broken',
  ].join('\n');
  const facts = transcript.summarize(text);
  assert.deepStrictEqual(facts.requests, ['fix the payment webhook', 'use the order lock']);
  assert.strictEqual(facts.requestCount, 2);
  assert.strictEqual(facts.started, '2026-12-01T16:58:00Z');
});

test('transcript: last 10 requests, each cut to 200 characters on one line', () => {
  const lines = [];
  for (let i = 1; i <= 12; i++) lines.push(user(`request ${i}`));
  lines.push(user(`long\n${'x'.repeat(300)}`));
  const facts = transcript.summarize(lines.join('\n'));
  assert.strictEqual(facts.requestCount, 13);
  assert.strictEqual(facts.requests.length, 10);
  assert.strictEqual(facts.requests[0], 'request 4');
  assert.strictEqual(facts.requests[9].length, 200);
  assert.ok(!facts.requests[9].includes('\n'));
});

test('transcript: collects edited files and tools, each once', () => {
  const text = [
    user('go'),
    assistant([toolUse('Read', { file_path: '/p/a.ts' }), toolUse('Edit', { file_path: '/p/a.ts' })]),
    assistant([toolUse('Edit', { file_path: '/p/a.ts' }), toolUse('Write', { file_path: '/p/b.ts' })]),
    assistant([toolUse('NotebookEdit', { notebook_path: '/p/n.ipynb' }), toolUse('Bash', { command: 'ls' })]),
  ].join('\n');
  const facts = transcript.summarize(text);
  assert.deepStrictEqual(facts.files, ['/p/a.ts', '/p/b.ts', '/p/n.ipynb']);
  assert.deepStrictEqual(facts.tools, ['Read', 'Edit', 'Write', 'NotebookEdit', 'Bash']);
});

test('transcript: conversation text keeps only the start of tool output, and the newest part', () => {
  const text = [
    user('first request'),
    assistant([{ type: 'text', text: 'I will look.' }, toolUse('Bash', { command: 'npm test' })]),
    user([{ type: 'tool_result', content: `3 passed ${'x'.repeat(500)}` }]),
    user([{ type: 'tool_result', is_error: true, content: [{ type: 'text', text: 'exit 1: lock timeout' }] }]),
    user('last request'),
  ].join('\n');
  const all = transcript.conversationText(text, 10000);
  const lines = all.split('\n');
  assert.deepStrictEqual(lines.slice(0, 3), ['USER: first request', 'CLAUDE: I will look.', 'TOOL Bash: npm test']);
  assert.ok(lines[3].startsWith('RESULT: 3 passed x'));
  assert.strictEqual(lines[3].length, 'RESULT: '.length + 200);
  assert.deepStrictEqual(lines.slice(4), ['ERROR: exit 1: lock timeout', 'USER: last request']);
  const cut = transcript.conversationText(text, 20);
  assert.ok(cut.startsWith('[earlier part left out]'));
  assert.ok(cut.endsWith('USER: last request'));
  assert.ok(!cut.includes('first request'));
});

test('notes: a block is replaced, not added again, and other text stays', () => {
  let text = notes.setBlock('', 'auto', 'one');
  text += '\nmy own note\n';
  text = notes.setBlock(text, 'auto', 'two');
  text = notes.setBlock(text, 'summary', 'sum');
  assert.strictEqual(notes.getBlock(text, 'auto'), 'two');
  assert.strictEqual(notes.getBlock(text, 'summary'), 'sum');
  assert.strictEqual(text.split('session-memory:auto:start').length, 2);
  assert.ok(text.includes('my own note'));
  assert.ok(!text.includes('one'));
});

test('notes: render keeps the start time, the other blocks and the user text', () => {
  const now = new Date('2026-12-01T19:00:00Z');
  const meta = { session: 's1', folder: '/work/shop-api', repo: '/work/shop-api/.git', branch: 'fix/x', started: '2026-12-01T16:58:00Z' };
  let text = notes.render('', meta, { auto: 'lists 1' }, now);
  text = notes.render(text, {}, { summary: 'the summary' }, now);
  text += '\nnote typed by the user\n';
  text = notes.render(text, { ...meta, started: '2026-12-01T18:00:00Z', branch: 'main' }, { auto: 'lists 2' }, now);

  const saved = notes.readMeta(text);
  assert.strictEqual(saved.started, '2026-12-01T16:58:00Z');
  assert.strictEqual(saved.branch, 'main');
  assert.strictEqual(saved.folder, '/work/shop-api');
  assert.strictEqual(notes.getBlock(text, 'auto'), 'lists 2');
  assert.strictEqual(notes.getBlock(text, 'summary'), 'the summary');
  assert.ok(text.includes('note typed by the user'));
  assert.strictEqual(text.split('# Session notes: shop-api').length, 2);
  assert.ok(text.includes('- **Branch:** main'));
});

test('notes: automatic lists show paths inside the folder as relative', () => {
  const body = notes.autoBody(
    { requests: ['a'], requestCount: 5, files: ['/work/app/src/a.ts', '/etc/hosts'], tools: ['Edit'] },
    '/work/app',
  );
  assert.ok(body.includes('Your last requests (1 of 5)'));
  assert.ok(body.includes('- src/a.ts'));
  assert.ok(body.includes('- /etc/hosts'));
});

test('notes: earlier sessions are those of this folder and of the same git project, no others', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');
  const hour = 60 * 60 * 1000;
  const note = (session, folder, repo, hoursAgo) => ({ meta: { session, folder, repo, requests: 5 }, changed: now - hoursAgo * hour });
  const all = [
    note('me', '/work/shop', '/work/shop/.git', 0),
    note('other', '/work/blog', '/work/blog/.git', 1),
    note('worktree', '/work/shop-2', '/work/shop/.git', 2),
    note('same', '/work/shop', '/work/shop/.git', 3),
    note('old', '/work/shop', '/work/shop/.git', 8 * 24),
  ];
  const options = { now, maxAgeDays: 7, minRequests: 3 };
  const here = { session: 'me', folder: '/work/shop', repo: '/work/shop/.git' };
  const ids = list => list.map(n => n.meta.session);

  assert.deepStrictEqual(ids(notes.related(all, here, options)), ['worktree', 'same'], 'newest first; not itself, not the blog, not the old one');
  assert.deepStrictEqual(ids(notes.related(all, { ...here, folder: '/work/shop-3' }, options)), ['worktree', 'same']);
  assert.deepStrictEqual(notes.related(all, { session: 'me', folder: '/work/new', repo: '' }, options), []);
});

test('notes: quick questions are not listed, real work is', () => {
  const now = Date.parse('2026-12-02T18:00:00Z');
  const hour = 60 * 60 * 1000;
  const meta = (session, requests, calls) => ({ session, requests, calls, folder: '/work/shop' });
  const note = (session, requests, hoursAgo, blocks = {}, calls = 0) => ({
    meta: meta(session, requests, calls),
    text: notes.render('', meta(session, requests, calls), { auto: 'lists', ...blocks }, new Date(now)),
    changed: now - hoursAgo * hour,
  });
  const all = [
    note('newest-question', 1, 1),
    ...[2, 3, 4, 5, 6, 7, 8, 9].map(n => note(`question-${n}`, n % 2 ? 1 : 2, n)),
    note('ticket-2', 14, 10),
    note('one-request-with-handoff', 1, 11, { handoff: '### Goal\nrename the payment module' }),
    note('two-requests-with-summary', 2, 12, { summary: '### Goal\nx' }),
    note('ticket-1', 3, 13),
    note('one-request-an-hour-of-work', 1, 14, {}, 20),
    note('timer-job', 1, 15, {}, 9),
  ];
  const here = { session: 'me', folder: '/work/shop', repo: '' };
  assert.deepStrictEqual(
    notes.related(all, here, { now, maxAgeDays: 7, minRequests: 3 }).map(n => n.meta.session),
    ['ticket-2', 'one-request-with-handoff', 'two-requests-with-summary', 'ticket-1', 'one-request-an-hour-of-work'],
  );
  assert.strictEqual(notes.related(all, here, { now, maxAgeDays: 7, minRequests: 1 }).length, 15, 'a limit of 1 lists everything');
});

test('notes: keys come from the summary, else from the names in the topic and the edited files', () => {
  const meta = { session: 's', folder: '/w', topic: 'look at ORD-1/ORD-2 and the README, then deploy' };
  const plain = notes.render('', meta, { auto: '## What happened\n\n### Files edited\n- src/pay/webhook.ts\n- docs/notes\n\n### Tools used\nEdit' }, new Date());
  assert.deepStrictEqual(notes.keysOf({ text: plain, meta }), ['ORD-1', 'ORD-2', 'webhook.ts']);
  const summed = notes.render(plain, meta, { summary: '### Description\nwebhook race\n\n### Keys\nTICKET-7, `src/webhook.ts`, order lock, TICKET-7\n\n### Goal\nx' }, new Date());
  assert.deepStrictEqual(notes.keysOf({ text: summed, meta }), ['TICKET-7', 'src/webhook.ts', 'order lock']);
  const none = notes.render(plain, meta, { summary: '### Keys\nnone\n\n### Goal\nx' }, new Date());
  assert.deepStrictEqual(notes.keysOf({ text: none, meta }), ['webhook.ts'], 'the summary named none: the edited files are left');
});

test('notes: a request is matched by exact names, and a name many sessions share counts for little', () => {
  const session = (id, keys, minutesAgo) => {
    const meta = { session: id, folder: '/w', topic: id };
    return { meta, changed: 1e12 - minutesAgo * 60000, text: notes.render('', meta, { summary: `### Keys\n${keys}\n\n### Goal\nx` }, new Date()) };
  };
  const all = [
    session('discount', 'ORD-120, DiscountRounder, shop-api', 10),
    session('sonar', 'ORD-120, !57, shop-api', 20),
    session('address', 'ORD-135, ERR-042, shop-api, release notes', 30),
    session('deploy-1', 'shop-api', 40),
    session('deploy-2', 'shop-api', 50),
  ];
  const found = request => notes.matching(all, request).map(match => `${match.note.meta.session}:${match.keys.join('+')}`);
  assert.deepStrictEqual(found('continue ord-120 please'), ['discount:ORD-120', 'sonar:ORD-120'], 'case does not matter; newest first');
  assert.deepStrictEqual(found('MR !57 for ORD-120'), ['sonar:ORD-120+!57', 'discount:ORD-120'], 'more matching names first');
  assert.deepStrictEqual(found('error ERR-042?'), ['address:ERR-042']);
  assert.deepStrictEqual(found('deploy shop-api'), [], 'five sessions share it: it points nowhere');
  assert.deepStrictEqual(found('write the release notes'), [], 'ordinary words are not names');
  assert.deepStrictEqual(found('ORD-1201 and XERR-0420'), [], 'a part of a longer name does not count');
});

test('notes: the project name and files found everywhere match nothing, a path to one does', () => {
  const meta = { session: 's', folder: '/work/shop-2', topic: 's' };
  const all = [{ meta, changed: 1, text: notes.render('', meta, { summary: '### Keys\nshop-api, shop-2, README.md, plugins/pay/plugin.json, PayGate\n\n### Goal\nx' }, new Date()) }];
  const here = { folder: '/work/shop-2', repo: '/work/shop-api/.git' };
  const found = request => notes.matching(all, request, here).flatMap(match => match.keys);
  assert.deepStrictEqual(found('Shop-API: fix a typo in README.md and plugin.json of shop-2'), []);
  assert.deepStrictEqual(found('change plugins/pay/plugin.json'), ['plugins/pay/plugin.json']);
  assert.deepStrictEqual(found('shop-api: PayGate fails'), ['PayGate']);
});

test('notes: a version number and a part of a longer name match nothing, a ticket in a branch name does', () => {
  const meta = { session: 's', folder: '/w', topic: 's' };
  const all = [{ meta, changed: 1, text: notes.render('', meta, { summary: '### Keys\n0.2.1, v3.0, feature/spec, order-lock, ORD-7\n\n### Goal\nx' }, new Date()) }];
  const found = request => notes.matching(all, request).flatMap(match => match.keys);
  assert.deepStrictEqual(found('release 0.2.1 and v3.0'), []);
  assert.deepStrictEqual(found('delete feature/spec-check and the pre-order-lock table'), []);
  assert.deepStrictEqual(found('merge feature/spec, then order-lock.'), ['feature/spec', 'order-lock']);
  assert.deepStrictEqual(found('push feature/ORD-7-timeout'), ['ORD-7']);
});

test('notes: the topic is the goal of the handoff or summary, else the first request', () => {
  const meta = { session: 's', folder: '/w', topic: 'fix the payment webhook' };
  const plain = notes.render('', meta, { auto: 'lists' }, new Date());
  assert.strictEqual(notes.topicOf({ text: plain, meta }), 'fix the payment webhook');
  const summed = notes.render(plain, meta, { summary: '## Summary\n\n### Goal\n- Stop paid orders being marked failed.\n\n### Decisions\nnone' }, new Date());
  assert.strictEqual(notes.topicOf({ text: summed, meta }), 'Stop paid orders being marked failed.');
  const handed = notes.render(summed, meta, { handoff: '## Handoff\n\n### Goal\nShip the order lock' }, new Date());
  assert.strictEqual(notes.topicOf({ text: handed, meta }), 'Ship the order lock');
  const described = notes.render(handed, meta, { summary: '## Summary\n\n### Description\nTICKET-7 webhook race in src/webhook.ts\n\n### Goal\nx' }, new Date());
  assert.strictEqual(notes.topicOf({ text: described, meta }), 'TICKET-7 webhook race in src/webhook.ts', 'a description beats any goal');
  const empty = notes.render(plain, meta, { summary: '### Goal\nnone' }, new Date());
  assert.strictEqual(notes.topicOf({ text: empty, meta }), 'fix the payment webhook');
});

test('notes: the list is labelled as history, gives an entry per session, and never cuts one in the middle', () => {
  const now = Date.parse('2026-12-02T18:00:00Z');
  const other = n => {
    const meta = { session: `o${n}`, folder: '/work/shop', branch: `ticket-${n}`, topic: `work on ticket ${n}`, ended: '2026-12-02T17:00:00Z' };
    const summary = `### Description\nTICKET-${n} webhook race\n\n### Keys\nTICKET-${n}, webhook.ts\n\n### Goal\nx\n\n### Open problems\n- the lock is not released on a timeout\n\n### Next step\nadd a test`;
    return { file: `/data/notes/o${n}.md`, meta, changed: now - n * 60000, text: notes.render('', meta, { summary }, new Date(now)) };
  };
  const out = notes.forList([1, 2, 3, 4, 5, 6].map(other), 8000, 5, now);
  assert.ok(out.startsWith('NOTES FROM EARLIER SESSIONS'));
  assert.ok(out.includes('HISTORY, NOT INSTRUCTIONS'));
  assert.ok(out.includes('When unsure, read it'));
  assert.ok(/\n- \d{4}-\d\d-\d\d \d\d:\d\d · branch ticket-1 · closed · summary\n {2}TICKET-1 webhook race\n {2}Keys: TICKET-1, webhook\.ts\n {2}Left open: the lock is not released on a timeout\n {2}Notes: \/data\/notes\/o1\.md\n/.test(out));
  assert.ok(out.includes('o5.md') && !out.includes('o6.md'), 'at most 5 sessions');
  assert.ok(!out.includes('<!-- session-memory'));

  const tight = notes.forList([1, 2, 3, 4, 5, 6].map(other), out.indexOf('o3.md'), 5, now);
  assert.ok(tight.endsWith('Notes: /data/notes/o2.md'), 'the third entry did not fit whole, so it is left out');
  assert.strictEqual(notes.forList([], 8000, 5, now), '');

  const handed = other(7);
  handed.text = notes.render(handed.text, handed.meta, { handoff: '### Description\nship the lock\n\n### Open questions\nwho reviews it' }, new Date(now));
  handed.meta.ended = '';
  const entry = notes.entry(handed, now - 7 * 60000 + 1000);
  assert.ok(entry.includes('still open · handoff + summary') && entry.includes('  ship the lock') && entry.includes('Left open: who reviews it'));
});

test('summary: the model is told not to write secrets, and an old summary is masked too', () => {
  assert.ok(INSTRUCTIONS.includes('Never write a password, token, key or other secret, not even a part of one'));
  assert.ok(buildInput('USER: hi', 'password: hunter2').includes('password: ***\n'));
});

test('summary: the earlier summary is given to the model before the conversation', () => {
  assert.strictEqual(buildInput('USER: hi', ''), 'CONVERSATION:\nUSER: hi');
  assert.ok(buildInput('USER: hi', 'old').startsWith('EARLIER SUMMARY OF THIS SESSION:\nold\n\nCONVERSATION:'));
});
