'use strict';

// A small record per session, kept on disk because every hook run is a fresh
// program that remembers nothing:
//   checked   files whose first edit was already questioned
//   searches  what Claude searched for since the user's last message
//   commands  dangerous commands already questioned once
//   denials   how many first edits were questioned since the user's last message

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

function stateFile(sessionId) {
  const safe = String(sessionId || 'no-session').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100);
  return path.join(stateDir(), `${safe}.json`);
}

function emptyState() {
  return { checked: [], searches: [], commands: [], denials: 0 };
}

function loadState(sessionId) {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(sessionId), 'utf8'));
    const state = emptyState();
    for (const key of ['checked', 'searches', 'commands']) {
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
    const file = stateFile(sessionId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    state.searches = state.searches.slice(-MAX_SEARCHES);
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(state));
    fs.renameSync(temp, file);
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

module.exports = { loadState, saveState, removeOldStates, commandKey, stateDir };
