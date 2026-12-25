'use strict';

// Remembers, per session, the last request that was checked. Each hook run is
// a new program, so the mark is a small file in the plugin's data folder.

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

function folder() {
  return process.env.CLAUDE_PLUGIN_DATA || path.join(os.homedir(), '.claude', 'verify-yourself');
}

function markFile(sessionId) {
  const name = crypto.createHash('sha256').update(String(sessionId)).digest('hex').slice(0, 24);
  return path.join(folder(), `${name}.checked`);
}

function alreadyChecked(sessionId, requestId) {
  try {
    return fs.readFileSync(markFile(sessionId), 'utf8') === requestId;
  } catch (_) {
    return false;
  }
}

function removeOldMarks() {
  for (const name of fs.readdirSync(folder())) {
    if (!name.endsWith('.checked')) continue;
    const file = path.join(folder(), name);
    try {
      if (Date.now() - fs.statSync(file).mtimeMs > KEEP_MS) fs.unlinkSync(file);
    } catch (_) {
      // Another session removed it first.
    }
  }
}

function markChecked(sessionId, requestId) {
  try {
    fs.mkdirSync(folder(), { recursive: true });
    fs.writeFileSync(markFile(sessionId), requestId);
    removeOldMarks();
    return true;
  } catch (_) {
    return false;
  }
}

module.exports = { alreadyChecked, markChecked };
