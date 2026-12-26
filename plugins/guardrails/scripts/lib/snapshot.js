'use strict';

// What the watched files looked like when the user sent the message. Comparing
// with it at the end also finds changes the hooks could not see coming, such as
// a script that rewrites a file.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { rulesForFile } = require('./rules');

const MAX_FILES = 5000;
const MAX_HASH_BYTES = 1024 * 1024;
const SKIP_FOLDERS = new Set(['.git', 'node_modules']);

// Files git knows or would add, relative to the project. Files that git
// ignores are left out. Without git: every file, up to a limit.
function listFiles(projectDir) {
  const git = spawnSync('git', ['ls-files', '-coz', '--exclude-standard'], {
    cwd: projectDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 10000,
  });
  if (git.status === 0) return Array.from(new Set(git.stdout.split('\0').filter(Boolean)));
  const found = [];
  const folders = [''];
  while (folders.length && found.length < 50000) {
    const folder = folders.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(path.join(projectDir, folder), { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const entry of entries) {
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_FOLDERS.has(entry.name)) folders.push(rel);
      } else if (entry.isFile()) found.push(rel);
    }
  }
  return found;
}

function fingerprint(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return null;
    if (stat.size > MAX_HASH_BYTES) return `${stat.size}:${stat.mtimeMs}`;
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 24);
  } catch (_) {
    return null;
  }
}

// Returns { files: { path: fingerprint }, full }. full is false when there were
// too many watched files to look at all of them.
function takeSnapshot(projectDir, rules) {
  const files = {};
  let count = 0;
  let full = true;
  if (!rules.some(rule => rule.files.length)) return { files, full };
  for (const rel of listFiles(projectDir)) {
    // Whether a file is new is decided later, so ask for both.
    if (!rulesForFile(rules, [rel], 'new').length && !rulesForFile(rules, [rel], 'changed').length) continue;
    if (count >= MAX_FILES) {
      full = false;
      break;
    }
    const print = fingerprint(path.join(projectDir, rel));
    if (print) {
      files[rel] = print;
      count++;
    }
  }
  return { files, full };
}

// Returns [{ path, kind, rule }] for watched files that differ.
function compare(before, after, rules) {
  const changes = [];
  const add = (file, kind) => {
    const rule = rulesForFile(rules, [file], kind)[0];
    if (rule) changes.push({ path: file, kind, rule: rule.name });
  };
  for (const [file, print] of Object.entries(after)) {
    if (!(file in before)) add(file, 'new');
    else if (before[file] !== print) add(file, 'changed');
  }
  for (const file of Object.keys(before)) if (!(file in after)) add(file, 'deleted');
  return changes.sort((a, b) => (a.path < b.path ? -1 : 1));
}

module.exports = { listFiles, takeSnapshot, compare };
