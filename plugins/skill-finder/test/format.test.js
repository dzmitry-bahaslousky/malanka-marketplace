'use strict';

// Tests for skill-finder format.js against saved findskills.org responses.
// search-guest.json and rate-limited.json are real answers from the live API
// (no key); search-keyed.json follows the SkillCompact schema from its OpenAPI.
// No network calls.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { format, run, splitCurlOutput } = require(path.join(ROOT, 'skills', 'find', 'scripts', 'format.js'));

const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');
const SOURCE = /^Источник: FindSkills\.org — https:\/\/findskills\.org$/m;

test('guest search: findskills.org link per skill, missing author asks for a key, source line', () => {
  const { code, text } = format(200, fixture('search-guest.json'), { hasKey: false });
  assert.strictEqual(code, 0);
  assert.match(text, /^Найдено 9908, показаны 3 \(запрос «mcp server»\):/);
  assert.match(text, /На findskills\.org: https:\/\/findskills\.org\/skills\/smitambalia-mcp-server/);
  assert.strictEqual(text.match(/^   - автор не передан API \(нужен ключ FINDSKILLS_API_KEY\)$/gm).length, 3);
  assert.match(text, SOURCE);
  assert.match(text, /findskills\.org\/developers/);
  assert.doesNotMatch(text, /Исходник:/);
});

test('key set but no author in the answer: says "не передан API" without asking for a key', () => {
  const { code, text } = format(200, fixture('search-guest.json'), { hasKey: true });
  assert.strictEqual(code, 0);
  assert.strictEqual(text.match(/^   - автор не передан API$/gm).length, 3);
  assert.doesNotMatch(text, /нужен ключ/);
  assert.doesNotMatch(text, /findskills\.org\/developers/);
  assert.match(text, SOURCE);
  assert.strictEqual(text.match(/На findskills\.org: https:\/\/findskills\.org\/skills\//g).length, 3);
});

test('keyed search with author: author, source url and stars are kept', () => {
  const { code, text } = format(200, fixture('search-keyed.json'), { hasKey: true });
  assert.strictEqual(code, 0);
  assert.match(text, /\*\*Web Search\*\*/);
  assert.match(text, /Автор: openclaw/);
  assert.match(text, /На findskills\.org: https:\/\/findskills\.org\/skills\/clawhub-web-search/);
  assert.match(text, /Исходник: https:\/\/github\.com\/openclaw\/openclaw/);
  assert.match(text, /search, безопасность: verified, ★ 128/);
  assert.match(text, SOURCE);
  assert.doesNotMatch(text, /не передан API/);
});

test('no results still ends with the source line', () => {
  const { code, text } = format(200, fixture('search-empty.json'));
  assert.strictEqual(code, 0);
  assert.match(text, /Ничего не найдено по запросу «zzqx»/);
  assert.match(text, SOURCE);
});

test('429: wait time, no retry, code 2', () => {
  const { code, text } = format(429, fixture('rate-limited.json'));
  assert.strictEqual(code, 2);
  assert.match(text, /лимит запросов исчерпан \(HTTP 429\)/);
  assert.match(text, /Повторять не нужно, ждать примерно 60 мин\./);
});

test('400, broken or unexpected bodies are errors, code 1', () => {
  assert.deepStrictEqual(format(400, fixture('bad-query.json')),
    { code: 1, text: 'findskills.org: ошибка HTTP 400: Search query must be at least 2 characters.' });
  assert.strictEqual(format(200, '<html>oops</html>').code, 1);
  assert.strictEqual(format(200, '{"error":"x"}').code, 1);
  assert.strictEqual(format(500, '').code, 1);
});

test('long descriptions are cut to 200 characters', () => {
  const body = { skills: [{ id: 'x-y', name: 'X', description: 'a'.repeat(500) }], total: 1, query: 'xy' };
  const line = format(200, JSON.stringify(body)).text.split('\n').find(l => l.includes('aaa'));
  assert.ok(line.trim().length <= 202);
});

// CLI mode: curl -w "\n%{http_code}" output piped into format.js.

const FAKE_KEY = 'fs_test_FAKE_0000';
const curlOut = (name, status) => `${fixture(name)}\n${status}`;

test('splitCurlOutput: body and status from curl -w output', () => {
  assert.deepStrictEqual(splitCurlOutput('{"a":1}\n200'), { status: 200, body: '{"a":1}' });
  assert.deepStrictEqual(splitCurlOutput('{"a":1}\r\n429\r\n'), { status: 429, body: '{"a":1}\r' });
  assert.deepStrictEqual(splitCurlOutput('000'), { status: 0, body: '' });
  assert.deepStrictEqual(splitCurlOutput(''), { status: 0, body: '' });
});

test('run: no key -> asks for a key; key set -> no "нужен ключ", key never printed', () => {
  const guest = run(curlOut('search-guest.json', 200), {});
  assert.strictEqual(guest.code, 0);
  assert.match(guest.text, /нужен ключ/);

  const keyed = run(curlOut('search-guest.json', 200), { FINDSKILLS_API_KEY: FAKE_KEY });
  assert.strictEqual(keyed.code, 0);
  assert.doesNotMatch(keyed.text, /нужен ключ/);
  assert.doesNotMatch(keyed.text, new RegExp(FAKE_KEY));
  assert.match(keyed.text, SOURCE);
});

test('run: 429 -> code 2, curl failure -> code 1', () => {
  assert.strictEqual(run(curlOut('rate-limited.json', 429), {}).code, 2);
  assert.strictEqual(run('', {}).code, 1);
  assert.strictEqual(run('000', {}).code, 1);
});

test('CLI: reads curl output from stdin, exit code follows the result', () => {
  const { spawnSync } = require('child_process');
  const script = path.join(ROOT, 'skills', 'find', 'scripts', 'format.js');
  const env = { ...process.env, FINDSKILLS_API_KEY: '' };
  const ok = spawnSync(process.execPath, [script], { input: curlOut('search-keyed.json', 200), env, encoding: 'utf8' });
  assert.strictEqual(ok.status, 0);
  assert.match(ok.stdout, /Автор: openclaw/);
  assert.match(ok.stdout, SOURCE);
  const limited = spawnSync(process.execPath, [script], { input: curlOut('rate-limited.json', 429), env, encoding: 'utf8' });
  assert.strictEqual(limited.status, 2);
});

test('SKILL.md: one-line curl, key only from env, no bash constructs, rules kept', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills', 'find', 'SKILL.md'), 'utf8');
  const cmd = skill.split('\n').find(l => l.trim().startsWith('curl '));
  assert.ok(cmd, 'curl command line');
  assert.match(cmd, /https:\/\/findskills\.org\/api\/v1\/search/);
  assert.match(cmd, /--data-urlencode "q=KEYWORDS" --data-urlencode "limit=5"/);
  assert.match(cmd, /--variable "%FINDSKILLS_API_KEY="/);
  assert.match(cmd, /Authorization: Bearer \{\{FINDSKILLS_API_KEY:trim\}\}/);
  assert.match(cmd, /\| node "\$\{CLAUDE_PLUGIN_ROOT\}\/skills\/find\/scripts\/format\.js"$/);
  assert.doesNotMatch(cmd, /\$\{FINDSKILLS|\$FINDSKILLS|\$\(|:\+|\\$|'/);
  assert.doesNotMatch(skill, /search\.js|findskills-mcp|npx|npm install/);
  assert.match(skill, /\/api\/v1\/skills\/\{id\}/);
  assert.match(skill, /On \*\*429\*\*, stop/);
  assert.match(skill, /Never more than two/);
  assert.match(skill, /Do not scrape/);
  assert.match(skill, /Источник: FindSkills\.org — https:\/\/findskills\.org/);
});
