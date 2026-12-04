'use strict';

// Two small records next to the notes:
//
//   stats.jsonl        one line each time the list was shown at a start, a
//                      request named an earlier session, or Claude read an
//                      earlier session's notes. It answers one question: are
//                      the notes used?
//   told/<session>     the earlier sessions this session was already pointed
//                      at, so the same pointer is not given twice.
//
// Both are a convenience: every failure here is swallowed.

const fs = require('fs');
const path = require('path');
const { notesDir } = require('./notes');

const MAX_BYTES = 256 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

const base = () => path.dirname(notesDir());
const statsFile = () => path.join(base(), 'stats.jsonl');
const toldFile = session => path.join(base(), 'told', `${String(session).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100)}.txt`);

// Appending one short line needs no lock. When the file grows too big its
// older half is dropped.
function note(entry) {
  try {
    fs.mkdirSync(base(), { recursive: true });
    fs.appendFileSync(statsFile(), `${JSON.stringify(entry)}\n`);
    if (fs.statSync(statsFile()).size > MAX_BYTES) {
      const lines = fs.readFileSync(statsFile(), 'utf8').split('\n').filter(Boolean);
      fs.writeFileSync(statsFile(), `${lines.slice(Math.floor(lines.length / 2)).join('\n')}\n`);
    }
  } catch (_) {
    // not worth failing for
  }
}

function read() {
  try {
    return fs.readFileSync(statsFile(), 'utf8').split('\n').filter(Boolean).map(line => {
      try { return JSON.parse(line); } catch (_) { return null; }
    }).filter(Boolean);
  } catch (_) {
    return [];
  }
}

function told(session) {
  try {
    return fs.readFileSync(toldFile(session), 'utf8').split('\n').filter(Boolean);
  } catch (_) {
    return [];
  }
}

function tell(session, sessions) {
  try {
    fs.mkdirSync(path.dirname(toldFile(session)), { recursive: true });
    fs.appendFileSync(toldFile(session), `${sessions.join('\n')}\n`);
  } catch (_) {
    // the pointer may be given again: harmless
  }
}

// Drop the "told" files of sessions that ended long ago.
function forget(days, now) {
  const dir = path.join(base(), 'told');
  try {
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      if (now - fs.statSync(file).mtimeMs > days * DAY_MS) fs.unlinkSync(file);
    }
  } catch (_) {
    // no folder yet
  }
}

module.exports = { note, read, told, tell, forget };
