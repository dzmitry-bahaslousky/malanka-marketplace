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

// The page's build without a browser and without the network; `files` are pictures next to the source.
function build(source, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-explainer-'));
  const src = path.join(dir, 'page.src.html');
  fs.writeFileSync(src, source);
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), data);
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

const SCENE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5" width="10" height="5"><title>A &amp; B</title><rect width="10" height="5"/></svg>';
const withPicture = (tag) => EXAMPLE.replace('</header>', `</header><figure>${tag}</figure>`);

test('pictures: local files are written into the page', () => {
  const png = Buffer.from('iVBORw0KGgo=', 'base64');
  const r = build(withPicture('<img src="my%20scene.svg" alt="a > b"><svg class="ve-svg" viewBox="0 0 9 9" aria-label="photo"><image href=\'photo.png\' width="9" height="9"/></svg>'), { 'my scene.svg': SCENE, 'photo.png': png });
  assert.strictEqual(r.status, 0, r.log);
  assert.ok(r.html.includes(`src="data:image/svg+xml;base64,${Buffer.from(SCENE).toString('base64')}"`), 'svg embedded');
  assert.ok(r.html.includes('href="data:image/png;base64,iVBORw0KGgo="'), 'image inside an svg embedded');
  assert.ok(!r.html.includes('ve-picture:'), 'no placeholder left');
  assert.match(r.log, /pictures inlined: 2/);
  assert.doesNotMatch(r.log, /without alt/);
});

test('pictures: a missing file, a wrong type and an SVG that needs another file write nothing', () => {
  const linked = SCENE.replace('<rect', '<image href="photo.png"/><rect');
  for (const [tag, files, message] of [
    ['<img src="gone.svg" alt="x">', {}, /picture not found/],
    ['<img src="notes.txt" alt="x">', { 'notes.txt': 'x' }, /use SVG, PNG/],
    ['<img src="linked.svg" alt="x">', { 'linked.svg': linked }, /points at another file/],
  ]) {
    const r = build(withPicture(tag), files);
    assert.strictEqual(r.status, 1, r.log);
    assert.match(r.log, message);
    assert.strictEqual(r.html, '');
  }
});

test('pictures: a missing alt and a heavy file are reported; scripts, comments and data: stay as they are', () => {
  const kept = '<!-- <img src="old.png"> --><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="dot">';
  const r = build(withPicture(`<img src="big.png">${kept}`).replace('<script>', '<script>const t = \'<img src="later.png">\';'), { 'big.png': Buffer.alloc(700 * 1024) });
  assert.strictEqual(r.status, 0, r.log);
  assert.match(r.log, /1 picture\(s\) without alt/);
  assert.match(r.log, /big\.png is 700 KB/);
  for (const text of [kept, '<img src="later.png">']) assert.ok(r.html.includes(text), text);
});

test('picture.mjs: says what is wrong with its input', () => {
  const run = (...args) => spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'picture.mjs'), ...args], { encoding: 'utf8' });
  assert.match(run().stderr, /usage/);
  assert.match(run('gone.svg').stderr, /not found/);
  assert.match(run(__filename).stderr, /not a picture/);
  const example = path.join(SKILL, '..', '..', '..', 'illustrate', 'docs', 'example.svg');
  assert.match(run(example, '--send', 'x.jpg').stderr, /needs the name of a \.png/);
  assert.match(run(example, '-o', 'x.png', '--send', 'x.png').stderr, /different files/);
});

test('the picture and motion plugins are dependencies from the same marketplace', () => {
  const plugins = path.join(__dirname, '..', '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(plugins, 'explainer', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.deepStrictEqual(manifest.dependencies, ['illustrate', 'animate']);
  assert.ok(fs.existsSync(path.join(plugins, 'illustrate', 'skills', 'illustrate', 'SKILL.md')));
  const root = path.dirname(plugins);
  const entry = (folder) => {
    const catalog = JSON.parse(fs.readFileSync(path.join(root, folder, 'marketplace.json'), 'utf8'));
    return catalog.plugins.find((item) => item.name === 'animate').source;
  };
  const source = entry('.claude-plugin');
  assert.deepStrictEqual(entry('.agents/plugins'), source);
  assert.strictEqual(source.url, 'https://github.com/cth9191/animate.git');
  assert.strictEqual(source.path, 'plugins/animate');
  assert.match(source.sha, /^[a-f0-9]{40}$/);
});

test('motion: the renderer and the still travel with the page', () => {
  const piece = '<script>const FPS = 30, NFRAMES = 4; function renderFrame() {} window.renderFrame = renderFrame;</script>';
  const tag = '<script data-ve-motion="piece.html"></script>';
  const source = withPicture(`<div data-demo><img data-still src="still.svg" alt="Contact">${tag}</div>`);
  const r = build(source, { 'piece.html': piece, 'still.svg': SCENE });
  assert.strictEqual(r.status, 0, r.log);
  assert.ok(r.html.includes('function renderFrame()'));
  assert.ok(r.html.includes('playMotion(demo, renderFrame, FPS, NFRAMES)'));
  assert.ok(r.html.includes('data:image/svg+xml;base64,'));
  assert.ok(!r.html.includes(tag));
});

test('motion: missing or invalid renderers leave no output', () => {
  const source = withPicture('<script data-ve-motion="piece.html"></script>');
  for (const files of [{}, { 'piece.html': '<script>other()</script>' }]) {
    const r = build(source, files);
    assert.strictEqual(r.status, 1, r.log);
    assert.match(r.log, /piece\.html.*nothing written/);
    assert.strictEqual(r.html, '');
  }
});

test('a chat scene needs one demo, while full pages still need the complete ladder', () => {
  const piece = '<script>const FPS = 30, NFRAMES = 4; function renderFrame() {} window.renderFrame = renderFrame;</script>';
  const source = `<!doctype html><html lang="en" data-ve-scene><head>
    <link rel="stylesheet" href="kit.css" data-ve-kit></head><body><main>
    <h1>Contact</h1><div data-demo><img data-still src="still.svg" alt="Contact">
    <script data-ve-motion="piece.html"></script></div>
    <section class="sources">Illustrative example</section></main></body></html>`;
  const files = { 'piece.html': piece, 'still.svg': SCENE };
  const short = build(source, files);
  assert.strictEqual(short.status, 0, short.log);
  assert.doesNotMatch(short.log, /ladder:|only 1 demo/);
  const full = build(source.replace(' data-ve-scene', ''), files);
  assert.match(full.log, /ladder: expected sections/);
  assert.match(full.log, /only 1 demo/);
});
