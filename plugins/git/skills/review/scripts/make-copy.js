#!/usr/bin/env node
'use strict';

// Copies one version of a repository into a new temporary folder, so that a
// review can run code without touching the user's files, index or branches.
// Usage: make-copy.js <repo> <commit | --staged | --working-tree>
// Prints the folder. The copy has no .git. Ignored files are left out of
// the working tree copy. This is a separate set of files, not a sandbox.

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function checkLinks(folder) {
  const root = fs.realpathSync(folder);
  const pending = [root];
  // Recursive readdir can follow directory links before we get to check them.
  while (pending.length) {
    const dir = pending.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) pending.push(file);
      if (!entry.isSymbolicLink()) continue;
      const target = fs.realpathSync(file);
      if (target !== root && !target.startsWith(root + path.sep)) {
        throw new Error(`Link points outside the review copy: ${path.relative(root, file)}`);
      }
    }
  }
}

function makeCopy(repo, version) {
  const git = (args, env) => execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const root = git(['rev-parse', '--show-toplevel']).replace(/\r?\n$/, '');
  repo = root;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'review-copy-'));
  try {
    if (version === '--working-tree') {
      // "git ls-files" also names files that are deleted on disk, and folders of submodules.
      const entries = git(['ls-files', '-t', '-z', '--cached', '--others', '--exclude-standard']);
      for (const entry of new Set(entries.split('\0').filter(Boolean))) {
        const file = entry.slice(2);
        const from = path.join(root, file);
        const stat = fs.lstatSync(from, { throwIfNoEntry: false });
        if (!stat && entry.startsWith('S ')) {
          throw new Error(`Sparse checkout omits ${file}. Cannot copy the whole working tree.`);
        }
        if (!stat || stat.isDirectory()) continue;
        const to = path.join(temp, file);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        if (stat.isSymbolicLink()) {
          fs.symlinkSync(fs.readlinkSync(from), to);
        } else {
          fs.copyFileSync(from, to);
        }
      }
    } else if (version === '--staged') {
      git(['checkout-index', '--all', '--ignore-skip-worktree-bits', `--prefix=${temp}/`]);
    } else {
      // A private index keeps the user's own one untouched. "git archive" would drop files marked export-ignore, often the tests.
      const commit = git(['rev-parse', '--verify', '--end-of-options', `${version}^{commit}`]).trim();
      const index = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'review-index-')), 'index');
      try {
        git(['read-tree', commit], { GIT_INDEX_FILE: index });
        git(['checkout-index', '--all', `--prefix=${temp}/`], { GIT_INDEX_FILE: index });
      } finally {
        fs.rmSync(path.dirname(index), { recursive: true, force: true });
      }
    }
    checkLinks(temp);
  } catch (error) {
    fs.rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  return temp;
}

if (require.main === module) {
  const [repo, version] = process.argv.slice(2);
  if (!repo || !version) {
    console.error('Usage: make-copy.js <repo> <commit | --staged | --working-tree>');
    process.exitCode = 2;
  } else {
    try {
      console.log(makeCopy(repo, version));
    } catch (error) {
      console.error(`Could not make a copy: ${(error.stderr || error.message).trim()}`);
      process.exitCode = 1;
    }
  }
}

module.exports = { makeCopy };
