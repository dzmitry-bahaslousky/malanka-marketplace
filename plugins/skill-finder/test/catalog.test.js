'use strict';

// Tests for suggest/scripts/catalog.js. The data has the shape that
// `claude plugin list --available --json` printed in Claude Code 2.1.357.

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'skills', 'suggest', 'scripts', 'catalog.js');
const { catalog } = require(SCRIPT);

const HERE = path.resolve('/work/shop');
const M = 'malanka-marketplace';
const available = (name, marketplaceName = M, description = `About ${name}`) =>
  ({ pluginId: `${name}@${marketplaceName}`, name, marketplaceName, description });
const installed = (name, enabled, projectPath, marketplace = M) =>
  ({ id: `${name}@${marketplace}`, enabled, scope: projectPath ? 'local' : 'user', ...(projectPath && { projectPath }) });
const run = (data, options) => catalog(JSON.stringify(data), { cwd: HERE, ...options });

test('lists only the plugins of the chosen marketplace', () => {
  const data = { installed: [installed('git', true), installed('other', true, undefined, 'big')], available: [available('java-core'), available('noise', 'big')] };
  const { code, text } = run(data);
  assert.strictEqual(code, 0);
  assert.match(text, /^Already on for this project: git$/m);
  assert.match(text, /^- java-core: About java-core$/m);
  assert.doesNotMatch(text, /noise|other/);
  assert.match(run(data, { marketplace: 'big' }).text, /^- noise: About noise$/m);
});

test('a plugin installed for another folder can still be installed here', () => {
  const { text } = run({ installed: [installed('guardrails', false, path.resolve('/work/shop-old'))], available: [available('guardrails')] });
  assert.doesNotMatch(text, /switched off/);
  assert.match(text, /Can be installed:\n- guardrails: About guardrails/);
});

test('a plugin switched off here is listed once, as switched off, also from a subfolder', () => {
  const data = { installed: [installed('guardrails', false, HERE)], available: [available('guardrails')] };
  for (const cwd of [HERE, path.join(HERE, 'web')]) {
    const { text } = run(data, { cwd });
    assert.match(text, /switched off here:\n- guardrails: About guardrails/);
    assert.match(text, /Can be installed:\n- none/);
  }
});

test('a plugin that is on is never offered again', () => {
  const { text } = run({ installed: [installed('git', true, HERE), installed('git', false)], available: [available('git')] });
  assert.match(text, /^Already on for this project: git$/m);
  assert.doesNotMatch(text, /^- git/m);
});

test('a description stays on one line', () => {
  const { text } = run({ installed: [], available: [available('a', M, 'one\n\ntwo')] });
  assert.match(text, /^- a: one two$/m);
});

test('an unknown marketplace names the known ones', () => {
  const { code, text } = run({ installed: [], available: [available('a')] }, { marketplace: 'nope' });
  assert.strictEqual(code, 1);
  assert.match(text, /"nope".*malanka-marketplace/);
});

test('input that is not a plugin list is an error', () => {
  for (const raw of ['', 'error: unknown option', '[]', 'null']) assert.strictEqual(catalog(raw).code, 1);
});

test('command line: reads stdin, takes the marketplace name, returns the exit code', () => {
  const input = JSON.stringify({ installed: [], available: [available('a', 'mine')] });
  const ok = spawnSync(process.execPath, [SCRIPT, 'mine'], { input, encoding: 'utf8' });
  assert.strictEqual(ok.status, 0);
  assert.match(ok.stdout, /- a: About a/);
  assert.strictEqual(spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8' }).status, 1);
});

test('reads the list of Codex, which names an installed plugin pluginId', () => {
  const { code, text } = run({ installed: [{ pluginId: `git@${M}`, name: 'git', marketplaceName: M, installed: true, enabled: true }], available: [available('java-core')] });
  assert.strictEqual(code, 0);
  assert.match(text, /^Already on for this project: git$/m);
  assert.match(text, /^- java-core: About java-core$/m);
});
