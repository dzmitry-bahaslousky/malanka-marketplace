'use strict';

// A small record per session, kept on disk because every hook run is a fresh
// program that remembers nothing:
//   checked   files whose first edit was already questioned
//   searches  what Claude searched for since the user's last message
//   commands  dangerous commands already questioned once
//   denials   how many first edits were questioned since the user's last message
//   explained what a rule stopped once since the user's last message
//   created   files Claude created since the user's last message
//   ran       commands a "report" rule let through since the user's last message
//   problems  mistakes in the project's file that were already reported
//
// A second file per session, <session>.files.json, holds the snapshot of the
// watched files. It is only there when the project has rules for files.

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_SEARCHES = 200;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function stateDir() {
  return process.env.CLAUDE_PLUGIN_DATA
    ? path.join(process.env.CLAUDE_PLUGIN_DATA, 'sessions')
    : path.join(os.tmpdir(), 'claude-guardrails');
}

function stateFile(sessionId, ending = '.json') {
  const safe = String(sessionId || 'no-session').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100);
  return path.join(stateDir(), `${safe}${ending}`);
}

function emptyState() {
  return { checked: [], searches: [], commands: [], explained: [], created: [], ran: [], problems: [], denials: 0 };
}

function loadState(sessionId) {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(sessionId), 'utf8'));
    const state = emptyState();
    for (const key of ['checked', 'searches', 'commands', 'explained', 'created', 'ran', 'problems']) {
      if (Array.isArray(raw[key])) state[key] = raw[key].filter(v => typeof v === 'string');
    }
    if (Number.isInteger(raw.denials)) state.denials = raw.denials;
    return state;
  } catch (_) {
    return emptyState();
  }
}

// Returns true when saved. The caller decides what a failed save means.
function saveState(sessionId, state) {
  try {
    state.searches = state.searches.slice(-MAX_SEARCHES);
    writeWhole(stateFile(sessionId), state);
    return true;
  } catch (_) {
    return false;
  }
}

function writeWhole(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value));
  fs.renameSync(temp, file);
}

// The snapshot: { files, finished, reported, times }, or null.
function loadSnapshot(sessionId) {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(sessionId, '.files.json'), 'utf8'));
    return raw && raw.files && typeof raw.files === 'object' ? raw : null;
  } catch (_) {
    return null;
  }
}

function saveSnapshot(sessionId, snapshot) {
  try {
    writeWhole(stateFile(sessionId, '.files.json'), snapshot);
    return true;
  } catch (_) {
    return false;
  }
}

function removeOldStates() {
  try {
    const dir = stateDir();
    const now = Date.now();
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      if (now - fs.statSync(file).mtimeMs > MAX_AGE_MS) fs.unlinkSync(file);
    }
  } catch (_) {
    // nothing to clean, or not allowed: not worth reporting
  }
}

function commandKey(command) {
  return crypto.createHash('sha256').update(String(command).trim()).digest('hex').slice(0, 16);
}

module.exports = { loadState, saveState, loadSnapshot, saveSnapshot, removeOldStates, commandKey, stateDir };
