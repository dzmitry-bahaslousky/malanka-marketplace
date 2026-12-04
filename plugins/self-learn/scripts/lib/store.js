'use strict';

// The plugin's own files, all in its data folder:
//
//   progress.json   per session: how many lines of its transcript were reviewed
//   habits.json     every habit seen so far and where it was seen
//   roots.json      the projects where a skill was written, to find them again
//   pending.json    what waits for the user's answer
//   runs.jsonl      one line per model run: when, which model, how long,
//                   what it cost and what came of it
//   installed       the moment of the first run; older sessions are not reviewed
//   archive/        skills that were not used for a long time, or were removed
//
// Several reviews can run at once (two sessions closing together), so a file
// is changed only inside update(), which holds a lock for a moment.

const fs = require('fs');
const path = require('path');
const { dataDir, readJson } = require('./places');

const LOCK_STALE_MS = 30 * 1000;
const LOCK_WAIT_MS = 10 * 1000;

const file = name => path.join(dataDir(), name);

// The plugin was called "reflect" before. Claude Code names the data folder
// after the plugin, so a renamed plugin starts with an empty one. On the
// first run, copy what the old folder holds. The old folder is left as it is.
const OLD_NAME = 'reflect';
const NEW_NAME = 'self-learn';

function adoptOldData() {
  try {
    const dir = dataDir();
    const base = path.basename(dir);
    if (!base.startsWith(NEW_NAME)) return;
    const old = path.join(path.dirname(dir), OLD_NAME + base.slice(NEW_NAME.length));
    if (fs.existsSync(path.join(dir, 'installed')) || !fs.existsSync(path.join(old, 'installed'))) return;
    fs.cpSync(old, dir, { recursive: true, filter: source => path.basename(source) !== 'lock' });
  } catch (_) {
    // Starting empty is better than failing.
  }
}

function writeText(target, text) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, text);
  fs.renameSync(temp, target);
}

function writeJson(target, value) {
  writeText(target, `${JSON.stringify(value, null, 2)}\n`);
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Run fn while holding the lock. A lock older than 30 seconds belongs to a
// program that died, and is taken over.
function locked(fn) {
  const lock = file('lock');
  fs.mkdirSync(dataDir(), { recursive: true });
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (_) {
      let age = Infinity;
      try {
        age = Date.now() - fs.statSync(lock).mtimeMs;
      } catch (_) {
        continue; // released between the two calls: try again at once
      }
      if (age > LOCK_STALE_MS || Date.now() > deadline) {
        try { fs.rmdirSync(lock); } catch (_) { /* someone else took it over */ }
        continue;
      }
      sleep(50);
    }
  }
  try {
    return fn();
  } finally {
    try { fs.rmdirSync(lock); } catch (_) { /* already gone */ }
  }
}

function read(name, fallback) {
  const value = readJson(file(name));
  return value === null || typeof value !== typeof fallback || Array.isArray(value) !== Array.isArray(fallback) ? fallback : value;
}

// Read a file, let fn change the value, write it back. Returns what fn returns.
function update(name, fallback, fn) {
  return locked(() => {
    const value = read(name, fallback);
    const result = fn(value);
    writeJson(file(name), value);
    return result;
  });
}

const RUNS_MAX_BYTES = 512 * 1024;

// Note one model run. Appending one short line needs no lock. When the file
// grows too big its older half is dropped.
function logRun(entry) {
  try {
    const target = file('runs.jsonl');
    fs.mkdirSync(dataDir(), { recursive: true });
    fs.appendFileSync(target, `${JSON.stringify(entry)}\n`);
    if (fs.statSync(target).size > RUNS_MAX_BYTES) {
      const lines = fs.readFileSync(target, 'utf8').split('\n').filter(Boolean);
      writeText(target, `${lines.slice(Math.floor(lines.length / 2)).join('\n')}\n`);
    }
  } catch (_) {
    // the log is a convenience
  }
}

function readRuns() {
  try {
    return fs.readFileSync(file('runs.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => {
      try { return JSON.parse(line); } catch (_) { return null; }
    }).filter(Boolean);
  } catch (_) {
    return [];
  }
}

// The moment the plugin first ran, in milliseconds. Sessions that ended before
// it are never reviewed: a first install would otherwise start a model run for
// every old session at once.
function installedAt(now) {
  const target = file('installed');
  try {
    const value = Number(fs.readFileSync(target, 'utf8'));
    if (Number.isFinite(value) && value > 0) return value;
  } catch (_) {
    // first run
  }
  writeText(target, String(now));
  return now;
}

module.exports = { adoptOldData, logRun, readRuns, file, read, update, writeText, writeJson, installedAt };
