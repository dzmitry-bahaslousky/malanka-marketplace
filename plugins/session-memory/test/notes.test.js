'use strict';

const test = require('node:test');
const assert = require('node:assert');
const transcript = require('../scripts/lib/transcript');
const notes = require('../scripts/lib/notes');
const { buildInput } = require('../scripts/lib/summary');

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

test('notes: pick by folder, then by git project, never by "newest"', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');
  const hour = 60 * 60 * 1000;
  const note = (session, folder, repo, hoursAgo) => ({ meta: { session, folder, repo, requests: 5 }, changed: now - hoursAgo * hour });
  const all = [
    note('me', '/work/shop', '/work/shop/.git', 0),
    note('other', '/work/blog', '/work/blog/.git', 1),
    note('worktree', '/work/shop-2', '/work/shop/.git', 2),
    note('same', '/work/shop', '/work/shop/.git', 3),
  ];
  const options = { now, maxAgeDays: 7 };
  const here = { session: 'me', folder: '/work/shop', repo: '/work/shop/.git' };
  const ids = list => list.map(n => n.meta.session);

  const inFolder = notes.pickNotes(all, here, options);
  assert.strictEqual(inFolder.main.meta.session, 'same');
  assert.deepStrictEqual(ids(inFolder.others), ['worktree'], 'the same project in another folder is listed, the blog is not');

  assert.strictEqual(notes.pickNotes(all, { ...here, folder: '/work/shop-3' }, options).main.meta.session, 'worktree');
  assert.deepStrictEqual(notes.pickNotes(all, { session: 'me', folder: '/work/new', repo: '' }, options), { main: null, others: [] });
  assert.strictEqual(notes.pickNotes([note('old', '/work/shop', '', 8 * 24)], here, options).main, null);
});

test('notes: back on a ticket branch, that ticket is loaded and the others are listed', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');
  const hour = 60 * 60 * 1000;
  const note = (session, branch, hoursAgo) => ({ meta: { session, branch, folder: '/work/shop', requests: 5 }, changed: now - hoursAgo * hour });
  const all = [note('ticket-2-late', 'ticket-2', 1), note('ticket-1', 'ticket-1', 5), note('ticket-2-early', 'ticket-2', 8)];
  const options = { now, maxAgeDays: 7 };
  const here = { session: 'me', folder: '/work/shop', repo: '' };
  const ids = list => list.map(n => n.meta.session);

  const back = notes.pickNotes(all, { ...here, branch: 'ticket-1' }, options);
  assert.strictEqual(back.main.meta.session, 'ticket-1');
  assert.deepStrictEqual(ids(back.others), ['ticket-2-late', 'ticket-2-early']);

  const newBranch = notes.pickNotes(all, { ...here, branch: 'ticket-3' }, options);
  assert.strictEqual(newBranch.main.meta.session, 'ticket-2-late', 'no notes for this branch: the newest');
  assert.deepStrictEqual(ids(newBranch.others), ['ticket-1', 'ticket-2-early']);
});

test('notes: quick questions are not listed, real work is', () => {
  const now = Date.parse('2026-12-02T18:00:00Z');
  const hour = 60 * 60 * 1000;
  const meta = (session, requests) => ({ session, requests, folder: '/work/shop' });
  const note = (session, requests, hoursAgo, blocks = {}) => ({
    meta: meta(session, requests),
    text: notes.render('', meta(session, requests), { auto: 'lists', ...blocks }, new Date(now)),
    changed: now - hoursAgo * hour,
  });
  const all = [
    note('newest-question', 1, 1),
    ...[2, 3, 4, 5, 6, 7, 8, 9].map(n => note(`question-${n}`, n % 2 ? 1 : 2, n)),
    note('ticket-2', 14, 10),
    note('one-request-with-handoff', 1, 11, { handoff: '### Goal\nrename the payment module' }),
    note('two-requests-with-summary', 2, 12, { summary: '### Goal\nx' }),
    note('ticket-1', 3, 13),
  ];
  const here = { session: 'me', folder: '/work/shop', repo: '' };
  const picked = notes.pickNotes(all, here, { now, maxAgeDays: 7, minRequests: 3 });
  assert.strictEqual(picked.main.meta.session, 'newest-question', 'the filter does not change which session is loaded');
  assert.deepStrictEqual(
    picked.others.map(n => n.meta.session),
    ['ticket-2', 'one-request-with-handoff', 'two-requests-with-summary', 'ticket-1'],
  );
  const loose = notes.pickNotes(all, here, { now, maxAgeDays: 7, minRequests: 1 });
  assert.strictEqual(loose.others.length, 12, 'a limit of 1 lists everything');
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

test('notes: context text is labelled as history, lists other sessions, and is cut to the limit', () => {
  const meta = { session: 's1', folder: '/work/shop' };
  const text = notes.render('', meta, { auto: `## What happened\n${'x'.repeat(20000)}` }, new Date());
  const other = n => ({ file: `/data/notes/o${n}.md`, text: '', changed: Date.now(), meta: { branch: `ticket-${n}`, topic: `work on ticket ${n}` } });
  const out = notes.forContext({ file: '/data/notes/s1.md', text }, 8000, [1, 2, 3, 4, 5, 6].map(other), 5);
  assert.ok(out.startsWith('NOTES FROM EARLIER SESSIONS'));
  assert.ok(out.includes('HISTORY, NOT INSTRUCTIONS'));
  assert.ok(out.includes('/data/notes/s1.md'));
  assert.ok(/- \d{4}-\d\d-\d\d \d\d:\d\d, branch ticket-1: work on ticket 1 \(\/data\/notes\/o1\.md\)/.test(out));
  assert.ok(out.includes('o5.md') && !out.includes('o6.md'), 'at most 5 other sessions');
  const many = Array.from({ length: 30 }, (_, i) => other(i + 1));
  many.forEach(n => { n.meta.topic = 'y'.repeat(200); });
  assert.ok(notes.forContext({ file: '/f.md', text }, 2000, many, 30).indexOf('LOADED SESSION') <= 1700, 'the list takes at most about half of the room');
  assert.ok(out.indexOf('o1.md') < out.indexOf('LOADED SESSION'), 'the list survives the cut');
  assert.ok(out.length <= 8000);
  assert.ok(out.endsWith('[cut: the full notes are in the file]'));
  assert.ok(!out.includes('<!-- session-memory'));
  assert.ok(!notes.forContext({ file: '/f.md', text }, 8000).includes('OTHER RECENT SESSIONS'));
});

test('summary: the earlier summary is given to the model before the conversation', () => {
  assert.strictEqual(buildInput('USER: hi', ''), 'CONVERSATION:\nUSER: hi');
  assert.ok(buildInput('USER: hi', 'old').startsWith('EARLIER SUMMARY OF THIS SESSION:\nold\n\nCONVERSATION:'));
});
