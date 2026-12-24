'use strict';

// `find` may run one search command without asking, and nothing else. A rule in
// allowed-tools is compared with the command text, so when the command in SKILL.md
// changes, the rule has to change with it; otherwise every search asks for permission.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'find', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const frontmatter = skill.split('\n---\n')[0];
const tools = frontmatter.match(/^allowed-tools:\n((?: {2}- .*(?:\n|$))+)/m)[1].trim().split('\n')
  .map(line => line.trim().replace(/^- '(.*)'$/, '$1'));
const rules = tools.map(tool => tool.replace(/^Bash\((.*)\)$/, '$1'));

// The same comparison Claude Code makes: `*` is any text, the rest is literal.
const matches = (rule, command) =>
  new RegExp(`^${rule.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(command);
const allowed = command => rules.some(rule => matches(rule, command));

const command = skill.match(/^ *(curl .* \| node .*)$/m)[1].replace('KEYWORDS', 'anki flashcards');

test('only Bash rules with a command, never Bash as a whole', () => {
  assert.strictEqual(tools.length, 2);
  for (const tool of tools) assert.match(tool, /^Bash\((curl|node) .+\)$/);
});

test('both parts of the search command in SKILL.md run without asking', () => {
  for (const part of command.split(' | ')) assert.ok(allowed(part), part);
});

test('other commands are not covered', () => {
  for (const other of [
    'curl -sS https://example.com',
    command.split(' | ')[0].replace('https://findskills.org', 'https://example.com'),
    'curl -sS https://findskills.org/api/v1/skills/some-id',
    'node -e "console.log(1)"',
    'node other.js',
    'touch file.txt',
  ]) assert.ok(!allowed(other), other);
});
