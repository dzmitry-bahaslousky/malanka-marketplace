'use strict';

// Finds what Claude changed since the user's last message, from the session's
// transcript (one JSON record per line). The format is Claude Code's own and
// not documented, so an unknown record is skipped, never an error. A session of
// Codex is turned into the same records first.

const fs = require('fs');
const path = require('path');
const { describeChange } = require('./changes');
const { asClaude } = require('./codex-session');

function parse(text) {
  const records = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      records.push(JSON.parse(line));
    } catch (_) {
      // The last line may still be being written.
    }
  }
  return records;
}

function blocks(record) {
  const content = record.message && record.message.content;
  return Array.isArray(content) ? content : [];
}

// A message the user wrote. Tool results, loaded skills, notices about
// finished background work and hook feedback are stored as "user" too.
function isRequest(record) {
  if (record.type !== 'user' || record.isMeta || record.isSidechain || record.isCompactSummary) return false;
  if (record.promptSource === 'system') return false;
  if (record.origin && record.origin.kind && record.origin.kind !== 'human') return false;
  const content = record.message && record.message.content;
  const text = typeof content === 'string' ? content : blocks(record).map(b => b.text || '').join('');
  if (blocks(record).some(b => b.type === 'tool_result')) return false;
  return !/^\s*(\[Request interrupted|<local-command-|<task-notification>|This session is being continued from)/.test(text);
}

// Changes made by the tool calls in these records. A call that failed or was
// refused changed nothing.
function changesIn(records) {
  const failed = new Set();
  for (const record of records) {
    for (const block of blocks(record)) {
      if (block.type === 'tool_result' && block.is_error) failed.add(block.tool_use_id);
    }
  }
  const changes = [];
  for (const record of records) {
    if (record.type !== 'assistant') continue;
    for (const block of blocks(record)) {
      if (block.type !== 'tool_use' || failed.has(block.id)) continue;
      const change = describeChange(block.name, block.input || {});
      if (change) changes.push(change);
    }
  }
  return changes;
}

// Helpers (subagents) write their own transcripts next to the session's.
function helperRecords(transcriptPath, since) {
  const folder = path.join(transcriptPath.replace(/\.jsonl$/, ''), 'subagents');
  const start = Date.parse(since);
  if (!Number.isFinite(start) || !fs.existsSync(folder)) return [];
  const records = [];
  for (const name of fs.readdirSync(folder)) {
    const file = path.join(folder, name);
    if (!name.endsWith('.jsonl') || fs.statSync(file).mtimeMs < start) continue;
    records.push(...parse(fs.readFileSync(file, 'utf8')).filter(r => Date.parse(r.timestamp) >= start));
  }
  return records;
}

function readWork(transcriptPath) {
  const records = parse(asClaude(fs.readFileSync(transcriptPath, 'utf8')));
  let at = records.length - 1;
  while (at >= 0 && !isRequest(records[at])) at--;
  if (at < 0) return { requestId: '', changes: [] };
  const request = records[at];
  const own = records.slice(at + 1).filter(record => !record.isSidechain);
  return {
    requestId: String(request.uuid || request.timestamp || ''),
    changes: [...changesIn(own), ...changesIn(helperRecords(transcriptPath, request.timestamp))],
  };
}

module.exports = { readWork, isRequest };
