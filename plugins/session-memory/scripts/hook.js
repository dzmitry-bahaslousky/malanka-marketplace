#!/usr/bin/env node
'use strict';

// Entry point for session-memory. Usage: node hook.js <mode>
//
// Run by Claude Code or Codex (hooks), with the event as JSON on standard input:
//   stop         Claude finished an answer: refresh the plain lists
//   pre-compact  the conversation is about to be replaced by a summary:
//                save a detailed summary first, while the details still exist
//   start        a session began: print the list of earlier sessions here
//   prompt       the user sent a request: when it names an earlier session
//                (a ticket key, a file), point Claude at that session's notes
//   allow-read   Claude wants to read a file: say yes when it is one of our
//                own notes files. They live outside the project folder, so
//                without this every such read stops at a permission prompt
//   end          the session is closing: start the summary in a separate
//                program and return at once, because Claude Code gives a
//                closing hook about a second and the summary takes about ten
//
// Run by this program itself:
//   summarize <session-id> <transcript>   the separate program above
//
// Run by Claude (skills), from the terminal:
//   handoff <session-id>   store the text on standard input as the handoff
//   list                   print the notes that belong to this folder
//   stats [days]           how often the notes were offered and read
//
// Failure rule: notes are a convenience. Any failure of our own exits 0 and
// says nothing to Claude, so a broken note never blocks the user's work.

const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const transcript = require('./lib/transcript');
const notes = require('./lib/notes');
const summary = require('./lib/summary');
const stats = require('./lib/stats');
const { mask } = require('./lib/secrets');
const { prepare } = require('./lib/codex-settings');

// In Codex: the settings, and the notes folder that Claude Code uses, so each
// tool sees the sessions of the other.
const CODEX = prepare();

function enabled(option) {
  return process.env[`CLAUDE_PLUGIN_OPTION_${option}`] !== 'false';
}

// A whole number from the plugin's settings. A missing or broken value gives
// the default; a value outside the limits is moved to the nearest limit.
function setting(option, fallback, min, max) {
  const raw = process.env[`CLAUDE_PLUGIN_OPTION_${option}`];
  const value = Number(raw);
  if (raw === undefined || raw === '' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

const settings = () => ({
  keepDays: setting('KEEP_DAYS', 30, 1, 365), // older notes are deleted
  maxAgeDays: setting('MAX_AGE_DAYS', 7, 1, 365), // older notes are not shown
  // Claude Code itself cuts hook output at 10,000 characters.
  maxChars: setting('MAX_CHARS', 8000, 1500, 9500),
  // A shorter session is not worth a model run when it closes, and is not
  // listed among the other sessions.
  summaryMinRequests: setting('SUMMARY_MIN_REQUESTS', 3, 1, 100),
  // How many other sessions are listed, a few lines each. 0 lists none.
  listedSessions: setting('LISTED_SESSIONS', 5, 0, 30),
});

function readStdin() {
  return new Promise(resolve => {
    const chunks = [];
    process.stdin.on('data', chunk => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', () => resolve(''));
  });
}

function git(folder, args) {
  try {
    return execFileSync('git', args, { cwd: folder, encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (_) {
    return '';
  }
}

// Where the session is. "repo" is the folder that holds the git project's
// history; every working folder (worktree) of one project shares it, which is
// how notes from another worktree are recognized as the same project.
function place(sessionId, folder) {
  const common = git(folder, ['rev-parse', '--git-common-dir']);
  return {
    session: sessionId,
    folder,
    repo: common ? path.resolve(folder, common) : '',
    branch: git(folder, ['rev-parse', '--abbrev-ref', 'HEAD']),
  };
}

function folderOf(event) {
  return process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
}

// Refresh the notes of this session. extra: blocks to set besides "auto".
// ended: the moment the session closed, or '' while it goes on.
// Returns false when the session has nothing worth a file yet.
function refresh(event, extra, ended = '') {
  const text = transcript.readTranscript(event.transcript_path);
  const facts = transcript.summarize(text);
  if (!facts.requestCount) return false;
  const folder = folderOf(event);
  const file = notes.notesFile(event.session_id);
  const meta = { ...place(event.session_id, folder), started: facts.started, topic: facts.topic, requests: facts.requestCount, calls: facts.toolCalls, ended, tool: CODEX ? 'Codex' : undefined };
  const blocks = { auto: notes.autoBody(facts, folder), ...extra };
  notes.write(file, notes.render(notes.read(file), meta, blocks, new Date()));
  return true;
}

function onStop(event) {
  refresh(event, {});
}

// Ask the model for a summary and store it. Slow: about ten seconds.
// "summarized" remembers how many requests the summary covers, so a session
// that is closed right after a compaction is not summarized twice.
function writeSummary(event) {
  const file = notes.notesFile(event.session_id);
  const text = transcript.readTranscript(event.transcript_path);
  const count = transcript.summarize(text).requestCount;
  const conversation = transcript.conversationText(text, summary.MAX_CONVERSATION_CHARS);
  const earlier = notes.getBlock(notes.read(file), 'summary').replace(/^## .*\n+/, '');
  const written = summary.summarize(conversation, earlier, { codex: CODEX });
  if (!written) return;
  const body = `## Summary of the session (written by a small model)\n\n${written}`;
  // Read the file again: the model took seconds, and the file may have changed.
  const meta = { ...(notes.readMeta(notes.read(file)) || {}), summarized: count };
  notes.write(file, notes.render(notes.read(file), meta, { summary: body }, new Date()));
}

function onPreCompact(event) {
  // Nothing may be printed here: Claude Code reads this hook's output as
  // instructions for its own compaction summary.
  if (!refresh(event, {})) return;
  if (enabled('AI_SUMMARY')) writeSummary(event);
}

function onEnd(event) {
  if (!refresh(event, {}, new Date().toISOString())) return;
  if (!enabled('AI_SUMMARY')) return;
  const facts = transcript.summarize(transcript.readTranscript(event.transcript_path));
  const count = facts.requestCount;
  // Few requests, but a lot of work in them, is worth a summary too.
  if (count < settings().summaryMinRequests && facts.toolCalls < notes.MANY_TOOL_CALLS) return;
  const meta = notes.readMeta(notes.read(notes.notesFile(event.session_id))) || {};
  if (meta.summarized === count) return; // nothing new since the last summary
  // "detached" gives the program its own process group, so it is not stopped
  // together with Claude Code or with the terminal window that is closing.
  const child = spawn(
    process.execPath,
    [__filename, 'summarize', event.session_id, event.transcript_path || ''],
    { detached: true, stdio: 'ignore' },
  );
  child.unref();
}

// The earlier sessions of the place this session is in (see place).
function earlier(here, now) {
  const { maxAgeDays, summaryMinRequests } = settings();
  return notes.related(notes.listNotes(), here, { now, maxAgeDays, minRequests: summaryMinRequests });
}

function onStart(event) {
  const now = Date.now();
  const { keepDays, maxChars, listedSessions } = settings();
  notes.removeOld(keepDays, now);
  stats.forget(keepDays, now);
  if (!enabled('AUTO_LOAD_LAST_SESSION')) return;
  // A resumed or forked session still has its whole conversation: add nothing.
  // A fresh start, /clear and a compaction all leave Claude without the list.
  if (!['startup', 'clear', 'compact'].includes(event.source)) return;
  const sessions = earlier(place(event.session_id, folderOf(event)), now);
  const text = notes.forList(sessions, maxChars, listedSessions, now);
  if (!text) return;
  stats.note({ at: now, kind: 'start', session: event.session_id, listed: Math.min(sessions.length, listedSessions) });
  process.stdout.write(text);
}

// The user sent a request. When it names something an earlier session was
// about, say which session: Claude has the list, but an exact name in the
// request is too good a sign to leave to its attention. No model runs here.
// Each session is pointed at once per session.
function onPrompt(event) {
  if (!enabled('AUTO_LOAD_LAST_SESSION')) return;
  const request = typeof event.prompt === 'string' ? event.prompt : '';
  if (!request.trim() || /^\s*[/$]/.test(request)) return;
  const now = Date.now();
  const told = stats.told(event.session_id);
  const here = place(event.session_id, folderOf(event));
  const sessions = earlier(here, now).filter(note => !told.includes(note.meta.session));
  const matches = notes.matching(sessions, request, here);
  if (!matches.length) return;
  stats.tell(event.session_id, matches.map(match => match.note.meta.session));
  stats.note({ at: now, kind: 'match', session: event.session_id, notes: matches.map(match => match.note.meta.session), keys: matches.flatMap(match => match.keys) });
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: notes.forMatch(matches, now) },
  }));
}

// Approve reading a notes file, and nothing else. The real location is
// compared, so a link inside the notes folder cannot point the approval at
// another file. No answer means "decide as usual".
function onAllowRead(event) {
  const file = event.tool_name === 'Read' && event.tool_input && event.tool_input.file_path;
  if (typeof file !== 'string' || !file.endsWith('.md')) return;
  let real;
  let dir;
  try {
    real = fs.realpathSync(file);
    dir = fs.realpathSync(notes.notesDir());
  } catch (_) {
    return;
  }
  if (path.dirname(real) !== dir) return;
  const read = path.basename(real, '.md');
  // Reading this session's own file is not a look into the past.
  if (read !== event.session_id) stats.note({ at: Date.now(), kind: 'read', session: event.session_id, note: read });
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
        permissionDecisionReason: 'session-memory: its own notes file',
      },
    }),
  );
}

function onHandoff(sessionId, text) {
  if (!sessionId || !text.trim()) {
    process.stderr.write('session-memory: usage: hook.js handoff <session-id> < handoff.md\n');
    process.exitCode = 1;
    return;
  }
  const folder = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const file = notes.notesFile(sessionId);
  const body = `## Handoff (written by Claude on request)\n\n${mask(text.trim())}`;
  notes.write(file, notes.render(notes.read(file), place(sessionId, folder), { handoff: body }, new Date()));
  process.stdout.write(`${file}\n`);
}

function onList() {
  const here = place('', process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const mine = notes
    .listNotes()
    .filter(note => note.meta.folder === here.folder || (here.repo && note.meta.repo === here.repo));
  if (!mine.length) {
    process.stdout.write('No notes for this folder.\n');
    return;
  }
  for (const note of mine) {
    const parts = ['handoff', 'summary', 'auto'].filter(name => notes.getBlock(note.text, name));
    const when = new Date(note.changed).toISOString().slice(0, 16).replace('T', ' ');
    process.stdout.write(`${when} UTC  [${parts.join(', ')}]  ${note.meta.branch || '-'}  ${note.file}\n    ${notes.topicOf(note)}\n`);
  }
}

// How often the notes were offered, and how often they were read. This is
// the check on "load on need": a list nobody reads from is not memory.
function onStats(daysArg) {
  const days = Math.min(365, Math.max(1, Math.round(Number(daysArg)) || 7));
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const all = stats.read().filter(item => (item.at || 0) >= since);
  const of = kind => all.filter(item => item.kind === kind);
  const sessions = list => new Set(list.map(item => item.session)).size;
  const starts = of('start');
  const matches = of('match');
  const reads = of('read');
  const afterMatch = matches.filter(match => reads.some(read => read.session === match.session && match.notes.includes(read.note))).length;
  const say = text => process.stdout.write(`${text}
`);
  say(`SESSION NOTES, last ${days} day${days === 1 ? '' : 's'}`);
  if (!all.length) return say('  nothing recorded yet (counting starts with version 0.2.0)');
  say(`  sessions that were shown the list: ${sessions(starts)}`);
  say(`  sessions where Claude read earlier notes: ${sessions(reads)} (${reads.length} read${reads.length === 1 ? '' : 's'})`);
  say(`  requests that named an earlier session: ${matches.length}`);
  say(`  of those, Claude then read the notes: ${afterMatch}`);
}

async function main() {
  const mode = process.argv[2];
  if (mode === 'list') return onList();
  if (mode === 'stats') return onStats(process.argv[3]);
  // Codex tells the commands it runs which session they belong to.
  if (mode === 'handoff') return onHandoff(process.argv[3] || (CODEX && process.env.CODEX_THREAD_ID), await readStdin());
  if (mode === 'summarize') {
    return writeSummary({ session_id: String(process.argv[3] || ''), transcript_path: process.argv[4] });
  }

  // The summary helper is a Claude Code session too. Its hooks must do nothing.
  if (process.env[summary.CHILD_FLAG]) return;
  let event;
  try {
    event = JSON.parse(await readStdin());
  } catch (_) {
    return;
  }
  if (!event || typeof event.session_id !== 'string') return;
  if (mode === 'allow-read') return onAllowRead(event);
  if (event.agent_id) return; // a helper session inside the main one
  if (mode === 'prompt') return onPrompt(event);
  if (mode === 'stop') onStop(event);
  else if (mode === 'pre-compact') onPreCompact(event);
  else if (mode === 'start') onStart(event);
  else if (mode === 'end') onEnd(event);
}

main().catch(error => {
  process.stderr.write(`session-memory: ${error && error.message}\n`);
});
