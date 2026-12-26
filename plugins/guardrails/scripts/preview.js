#!/usr/bin/env node
'use strict';

// Shows what the rules of a project cover, before anyone relies on them.
// Usage: node preview.js [project-folder]     Changes nothing.
// Exit code 1 when the file has a mistake.

const path = require('path');
const { loadConfig, CONFIG_PATH } = require('./lib/config');
const { rulesForFile } = require('./lib/rules');
const { listFiles } = require('./lib/snapshot');

const SHOWN = 10;
const projectDir = path.resolve(process.argv[2] || process.cwd());
const { rules, problems } = loadConfig(projectDir);

for (const problem of problems) console.log(`PROBLEM: ${problem}`);
if (!rules.length) console.log(`No working rules in ${CONFIG_PATH}`);
const files = rules.length ? listFiles(projectDir) : [];
for (const rule of rules) {
  console.log(`\n${rule.name} (${rule.level})`);
  if (rule.files.length) {
    const kind = rule.change === 'new' ? 'new' : 'changed';
    const found = files.filter(file => rulesForFile([rule], [file], kind).length);
    const which = { any: 'any change', existing: 'changing or deleting existing files', new: 'adding new files' }[rule.change];
    console.log(`  files: ${found.length} match now; applies to ${which}`);
    for (const file of found.slice(0, SHOWN)) console.log(`    ${file}`);
    if (found.length > SHOWN) console.log(`    ... and ${found.length - SHOWN} more`);
  }
  for (const regex of rule.commands) console.log(`  command: ${regex.source}`);
}
process.exit(problems.length ? 1 : 0);
