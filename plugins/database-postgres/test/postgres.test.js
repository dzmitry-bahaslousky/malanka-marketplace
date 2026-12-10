'use strict';

// Tests for database-postgres: the playbook skill keeps its safety rules at the top,
// and it stays self-contained (no references into other plugins).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKILL = path.join(ROOT, 'skills', 'postgres', 'SKILL.md');

const text = fs.readFileSync(SKILL, 'utf8');

test('the skill is named postgres', () => {
  assert.ok(/^---\nname: postgres\n/.test(text));
});

test('the live-database safety block comes first, right after the title', () => {
  const block = text.indexOf('## Before Touching a Live Database');
  const firstSection = text.indexOf('\n## ');
  assert.ok(block > 0 && block === firstSection + 1, 'the safety block is the first section');
  const next = text.indexOf('\n## ', block + 5);
  const safety = text.slice(block, next);
  for (const rule of ['Look before you change', 'Ask first', 'EXPLAIN ANALYZE', 'statement_timeout', 'Keep secrets out of sight']) {
    assert.ok(safety.includes(rule), rule);
  }
});

test('the safety block does not refer to any section below it', () => {
  const block = text.slice(text.indexOf('## Before Touching a Live Database'), text.indexOf('\n## ', text.indexOf('## Before Touching a Live Database') + 5));
  assert.ok(!/see "/.test(block) || block.includes('Changing Schema on Live Tables'), 'only the migrations pointer is allowed, and it stays inside this skill');
});

test('the skill links to sql-reviewer in text only', () => {
  assert.ok(text.includes('sql-reviewer'));
  assert.ok(text.includes('database-core'));
  assert.ok(!/database-bundle/.test(text), 'no reference to the old bundle');
  assert.ok(!/\]\(\.\.?\//.test(text) && !/\.\.\/\.\.\//.test(text), 'no relative file paths into another plugin');
});

test('no skills: field or path into other plugins in the plugin files', () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.strictEqual(plugin.name, 'database-postgres');
  assert.strictEqual(plugin.version, '0.1.0');
  assert.ok(!('dependencies' in plugin));
  assert.ok(!/skills:/.test(text));
});

test('the playbook keeps its main sections', () => {
  for (const heading of ['## Picking Column Types', '## Indexing', '## Query Patterns', '## Changing Schema on Live Tables', '## Reading a Query Plan', '## Finding Problems', '## Connection Pooling', '## Server and Role Settings']) {
    assert.ok(text.includes(heading), heading);
  }
});
