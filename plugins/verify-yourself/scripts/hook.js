#!/usr/bin/env node
'use strict';

// Runs each time Claude is about to finish an answer (the Stop event), with
// the event as JSON on standard input. Prints a "block" decision to send
// Claude back to check its work, or nothing to let it finish.
//
// Failure rule: this is a reminder, not a safety check. Whenever something
// cannot be read or saved, Claude finishes as if the plugin were not there.

const fs = require('fs');
const { prepare } = require('./lib/codex-settings');
const { readWork } = require('./lib/transcript');
const { alreadyChecked, markChecked } = require('./lib/state');
const { checkMessage } = require('./lib/message');

function switchedOff() {
  return /^(off|0|false|no)$/i.test(process.env.VERIFY_YOURSELF || '');
}

// Helpers still at work will bring results, so the work is not finished yet.
// A background terminal command does not count: it may be a server that runs
// for the whole session.
function helpersRunning(event) {
  const tasks = Array.isArray(event.background_tasks) ? event.background_tasks : [];
  return tasks.some(task => task && /agent|workflow/i.test(String(task.type)) && (!task.status || task.status === 'running'));
}

function main() {
  if (switchedOff()) return;
  prepare(); // the data folder, when this runs in Codex
  const event = JSON.parse(fs.readFileSync(0, 'utf8'));
  // Claude is already continuing because of a Stop hook: never ask in a row.
  if (event.stop_hook_active) return;
  if (helpersRunning(event)) return;

  const work = readWork(event.transcript_path);
  if (!work.requestId || !work.changes.length) return;
  if (alreadyChecked(event.session_id, work.requestId)) return;
  // Without a saved mark the same request could be checked again and again.
  if (!markChecked(event.session_id, work.requestId)) return;

  process.stdout.write(JSON.stringify({ decision: 'block', reason: checkMessage(work.changes) }));
}

try {
  main();
} catch (err) {
  process.stderr.write(`verify-yourself: skipped the check: ${err && err.message}\n`);
}
