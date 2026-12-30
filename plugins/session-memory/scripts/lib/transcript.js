'use strict';

// Reads the session's saved conversation (the transcript: one JSON record per
// line) and pulls out what the notes need. Claude Code does not document this
// format, so every field is read defensively: a record we do not understand is
// skipped, never fatal. A session of Codex is turned into the same records first.

const fs = require('fs');
const { asClaude } = require('./codex-session');
const { mask } = require('./secrets');

const MAX_REQUESTS = 10;
const MAX_REQUEST_CHARS = 200;
const MAX_FILES = 30;
const MAX_TOOLS = 20;
// A tool result can be megabytes, and at most 600 characters of it are used.
const MAX_MASKED_RESULT = 5000;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

// Text the program put into a "user" record: command output, reminders,
// notices. It is not something the user asked for.
const MACHINE_TEXT = /^\s*(<[a-z][a-z0-9-]*[\s>]|\[Request interrupted|Caveat:|Base directory for this skill:)/i;

// Everything that leaves this file goes through mask, and before it is cut: a
// key cut in the middle is no longer recognised.
function oneLine(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

// The words the user typed in one record, or '' when the record holds none.
function userText(record) {
  if (record.isMeta || record.isSidechain || record.isCompactSummary) return '';
  const content = record.message && record.message.content;
  if (typeof content === 'string') return MACHINE_TEXT.test(content) ? '' : content;
  if (!Array.isArray(content)) return '';
  if (content.some(part => part && part.type === 'tool_result')) return '';
  return content
    .filter(part => part && part.type === 'text' && typeof part.text === 'string' && !MACHINE_TEXT.test(part.text))
    .map(part => part.text)
    .join('\n');
}

function assistantParts(record) {
  if (record.isSidechain) return [];
  const content = record.message && record.message.content;
  return Array.isArray(content) ? content.filter(Boolean) : [];
}

function parseLines(text) {
  const records = [];
  for (const line of text.split('\n')) {
    // Cheap filter first: most lines of a long transcript are neither.
    if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) continue;
    try {
      const record = JSON.parse(line);
      if (record && (record.type === 'user' || record.type === 'assistant')) records.push(record);
    } catch (_) {
      // A half-written last line is normal while the session is running.
    }
  }
  return records;
}

// -> { requests: last 10 user requests, requestCount, files, tools, toolCalls, started }
function summarize(text) {
  const requests = [];
  const files = new Set();
  const tools = new Set();
  let toolCalls = 0;
  let started = null;

  for (const record of parseLines(text)) {
    if (!started && typeof record.timestamp === 'string') started = record.timestamp;
    if (record.type === 'user') {
      const words = userText(record);
      if (words.trim()) requests.push(oneLine(mask(words), MAX_REQUEST_CHARS));
      continue;
    }
    for (const part of assistantParts(record)) {
      if (part.type !== 'tool_use' || typeof part.name !== 'string') continue;
      tools.add(part.name);
      toolCalls++;
      const input = part.input || {};
      const file = input.file_path || input.notebook_path;
      if (EDIT_TOOLS.has(part.name) && typeof file === 'string') files.add(file);
    }
  }

  return {
    topic: requests.length ? oneLine(requests[0], 100) : '',
    requests: requests.slice(-MAX_REQUESTS),
    requestCount: requests.length,
    toolCalls,
    files: [...files].slice(-MAX_FILES),
    tools: [...tools].slice(0, MAX_TOOLS),
    started,
  };
}

// The start of each tool result in a record: enough to see whether a command
// passed, and more of it when the tool reported an error.
function resultLines(record) {
  const content = record.message && record.message.content;
  if (record.isSidechain || !Array.isArray(content)) return [];
  const lines = [];
  for (const part of content) {
    if (!part || part.type !== 'tool_result') continue;
    const body = Array.isArray(part.content)
      ? part.content.filter(p => p && typeof p.text === 'string').map(p => p.text).join(' ')
      : typeof part.content === 'string' ? part.content : '';
    if (!body.trim()) continue;
    const start = mask(body.slice(0, MAX_MASKED_RESULT));
    lines.push(part.is_error ? `ERROR: ${oneLine(start, 600)}` : `RESULT: ${oneLine(start, 200)}`);
  }
  return lines;
}

// The conversation as plain text for the summary model: what the user said,
// what Claude answered, which tools it called, and the start of each result.
// Full tool output is left out: it is most of the size and little of the
// meaning. When the text is too long the oldest part is dropped, because the
// newest work is what the next session continues.
function conversationText(text, maxChars) {
  const turns = [];
  for (const record of parseLines(text)) {
    if (record.type === 'user') {
      const words = userText(record);
      if (words.trim()) turns.push(`USER: ${oneLine(mask(words), 2000)}`);
      turns.push(...resultLines(record));
      continue;
    }
    for (const part of assistantParts(record)) {
      if (part.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
        turns.push(`CLAUDE: ${oneLine(mask(part.text), 2000)}`);
      } else if (part.type === 'tool_use') {
        const input = part.input || {};
        const detail = input.file_path || input.command || input.pattern || input.description || '';
        turns.push(`TOOL ${part.name}: ${oneLine(mask(detail), 200)}`);
      }
    }
  }
  let out = turns.join('\n');
  if (out.length > maxChars) out = `[earlier part left out]\n${out.slice(out.length - maxChars)}`;
  return out;
}

function readTranscript(file) {
  try {
    return asClaude(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return '';
  }
}

module.exports = { summarize, conversationText, readTranscript, userText };
