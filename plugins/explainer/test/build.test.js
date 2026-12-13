'use strict';

// The page build's lint, without a browser: the essence ladder, completeness marks and the Safari rules.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SKILL = path.join(__dirname, '..', 'skills', 'visual-explainer');
const EXAMPLE = fs.readFileSync(path.join(SKILL, 'examples', 'dns.src.html'), 'utf8');

function build(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-explainer-'));
  const src = path.join(dir, 'page.src.html');
  fs.writeFileSync(src, source);
  const run = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'build.mjs'), src, '--no-check', '--no-fonts'], { encoding: 'utf8' });
  const out = path.join(dir, 'page.html');
  const html = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  fs.rmSync(dir, { recursive: true, force: true });
  return { status: run.status, log: run.stdout + run.stderr, html };
}

test('the example page builds into one file with no lint findings', () => {
  const r = build(EXAMPLE);
  assert.strictEqual(r.status, 0, r.log);
  // --no-fonts leaves the Google Fonts links in place, so that one network line is expected here
  const lint = r.log.split('\n').filter((l) => /lint:/.test(l) && !/fonts\.(googleapis|gstatic)\.com/.test(l));
  assert.deepStrictEqual(lint, [], r.log);
  assert.ok(r.html.includes('class="ve-steps'), 'stepper kept');
  assert.ok(!/<link[^>]+href="kit\.css"/.test(r.html), 'kit inlined');
  assert.ok(r.html.includes('Рис.'), 'figure word in the page language');
});

test('ladder: rungs out of order and a missing one-case label are reported', () => {
  const swapped = EXAMPLE.replace('data-rung="why"', 'data-rung="tmp"').replace('data-rung="gives"', 'data-rung="why"').replace('data-rung="tmp"', 'data-rung="gives"').replace('class="one-case"', 'class="lead-case"');
  const r = build(swapped);
  assert.match(r.log, /ladder: expected sections/);
  assert.match(r.log, /one-case/);
});

test('completeness: a named part that is never shown is reported', () => {
  const r = build(EXAMPLE.replace('<li data-part="registrar">', '<li data-part="registrar-x">'));
  assert.match(r.log, /completeness: part "registrar-x"/);
});

test('always alive: APIs that break in Safari are reported', () => {
  for (const bad of ['[1].findLastIndex(Boolean);', 'a ??= 1;', '"a".replaceAll("a", "b");']) {
    const r = build(EXAMPLE.replace('<script>', `<script>${bad}`));
    assert.match(r.log, /always-alive: .*JS API newer than Safari/, bad);
  }
  for (const css of ['.x:has(b) { color: red; }', '.x { color: color-mix(in srgb, red, blue); }']) {
    const r = build(EXAMPLE.replace('</style>', `${css}</style>`));
    assert.match(r.log, /always-alive/, css);
  }
});
