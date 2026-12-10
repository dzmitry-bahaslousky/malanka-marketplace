'use strict';

// The mermaid plugin ships one skill, mermaid-cli. These tests check that it
// links the real mermaid-cli project and keeps its quick workflow, and, when an `mmdc`
// is on PATH, that the commands the skills promise behave as described.
// Set MERMAID_PUPPETEER_CONFIG to a puppeteer.json (e.g. {"args":["--no-sandbox"]})
// where Chrome's sandbox is blocked.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SKILLS = path.join(ROOT, 'skills');

function read(skill) {
  return fs.readFileSync(path.join(SKILLS, skill, 'SKILL.md'), 'utf8');
}

function frontmatterName(text) {
  const match = /^---\n([\s\S]*?)\n---/.exec(text);
  assert.ok(match, 'frontmatter');
  return /^name:\s*(.+)$/m.exec(match[1])[1].trim();
}

test('each skill is named after its folder', () => {
  for (const skill of fs.readdirSync(SKILLS)) {
    assert.strictEqual(frontmatterName(read(skill)), skill);
  }
});

test('the general skill links mermaid-cli and mermaid', () => {
  const text = read('mermaid-cli');
  assert.ok(text.includes('https://github.com/mermaid-js/mermaid-cli'));
  assert.ok(text.includes('https://github.com/mermaid-js/mermaid)') || text.includes('https://github.com/mermaid-js/mermaid,'));
  assert.ok(text.includes('@mermaid-js/mermaid-cli'));
});

test('mermaid-cli is the only skill', () => {
  assert.deepStrictEqual(fs.readdirSync(SKILLS), ['mermaid-cli']);
});

test('the skill has the quick render workflow', () => {
  const text = read('mermaid-cli');
  assert.ok(text.includes('## Quick workflow'));
  assert.ok(text.includes('$MMDC -i "$IN" -o "$OUT"'));
  assert.ok(text.includes('realpath "$OUT"'));
});

test('no external diagram service or MCP server', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, '.mcp.json')));
  for (const skill of fs.readdirSync(SKILLS)) {
    assert.ok(!/mcp\.mermaid\.ai|mermaid\.ink/.test(read(skill)), skill);
  }
});

const mmdc = spawnSync('mmdc', ['--version'], { encoding: 'utf8' });
const live = mmdc.status === 0 ? false : 'mmdc is not on PATH';

function run(args, cwd) {
  const extra = process.env.MERMAID_PUPPETEER_CONFIG ? ['-p', process.env.MERMAID_PUPPETEER_CONFIG] : [];
  return spawnSync('mmdc', ['-q', ...extra, ...args], { cwd, encoding: 'utf8', timeout: 120000 });
}

test('mmdc renders PNG, SVG and PDF', { skip: live }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-'));
  fs.writeFileSync(path.join(dir, 'in.mmd'), 'flowchart LR\n  A --> B\n');
  for (const out of ['out.png', 'out.svg', 'out.pdf']) {
    const result = run(['-i', 'in.mmd', '-o', out], dir);
    assert.strictEqual(result.status, 0, result.stderr);
    assert.ok(fs.statSync(path.join(dir, out)).size > 0, out);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('mmdc reports a parse error and writes no file', { skip: live }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-'));
  fs.writeFileSync(path.join(dir, 'bad.mmd'), 'graph TD;\n A-->>\n');
  const result = run(['-i', 'bad.mmd', '-o', 'check.svg'], dir);
  assert.strictEqual(result.status, 1);
  assert.match(result.stderr, /Parse error on line 2/);
  assert.ok(!fs.existsSync(path.join(dir, 'check.svg')));
  fs.rmSync(dir, { recursive: true, force: true });
});
