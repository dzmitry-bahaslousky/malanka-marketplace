'use strict';

// Codex saves a session in another format than Claude Code, and changes files
// with one tool that takes a patch. This file turns both into the shape the rest
// of the plugin already reads. The copies of this file in the plugins are
// identical; the repository's validator checks it.
//
// A Codex session file (~/.codex/sessions/<year>/<month>/<day>/rollout-<time>-<id>.jsonl)
// has one record per line. Used here:
//   session_meta, turn_context    the folder the session runs in
//   event_msg / item_completed    one finished step: a message, a command, a change
// The format is not documented, so a line that is not understood is skipped.

const fs = require('fs');

const words = content => (Array.isArray(content) ? content : [])
  .filter(part => part && typeof part.text === 'string').map(part => part.text).join('\n');

// ["/bin/bash", "-lc", "ls"] -> "ls"
function commandOf(command) {
  if (typeof command === 'string') return command;
  if (!Array.isArray(command)) return '';
  return command.length === 3 && /^-\w*c$/.test(command[1]) ? String(command[2]) : command.join(' ');
}

// Codex loads a skill by reading its SKILL.md. The name of a plugin's skill has
// the plugin in front, as in Claude Code.
function skillRead(item) {
  const reads = (Array.isArray(item.parsed_cmd) ? item.parsed_cmd : []).filter(part => part && part.type === 'read');
  for (const part of reads) {
    const match = `${part.path || ''} ${part.cmd || ''}`.match(/([^\s'"]*)\/([^\s'"/]+)\/SKILL\.md/);
    if (!match) continue;
    const plugin = match[1].match(/\/plugins\/cache\/[^/]+\/([^/]+)\//);
    return plugin ? `${plugin[1]}:${match[2]}` : match[2];
  }
  return '';
}

function steps(item, base) {
  const call = (id, name, input) => ({ ...base, type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
  const result = (id, text, failed) => ({ ...base, type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: text }] } });
  const id = String(item.id || '');

  if (item.type === 'UserMessage') {
    const text = words(item.content);
    // "$name" in a message is how a user starts a skill in Codex.
    const named = [...text.matchAll(/(?:^|\s)\$([a-z][a-z0-9-]*(?::[a-z0-9-]+)?)(?![\w/])/g)].map(match => match[1]);
    return [
      { ...base, type: 'user', uuid: id, message: { role: 'user', content: text } },
      ...named.map(name => ({ ...base, type: 'user', isMeta: true, message: { role: 'user', content: `<command-name>/${name}</command-name>` } })),
    ];
  }
  if (item.type === 'AgentMessage') {
    const text = words(item.content);
    return text ? [{ ...base, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } }] : [];
  }
  if (item.type === 'CommandExecution') {
    const failed = item.status === 'failed' || (typeof item.exit_code === 'number' && item.exit_code !== 0);
    const skill = skillRead(item);
    return [
      ...(skill && !failed ? [call(`${id}-skill`, 'Skill', { skill })] : []),
      call(id, 'Bash', { command: commandOf(item.command) }),
      result(id, String(item.aggregated_output || ''), failed),
    ];
  }
  if (item.type === 'FileChange') {
    const failed = Boolean(item.status) && item.status !== 'completed';
    return Object.entries(item.changes || {}).flatMap(([file, change], n) => [
      call(`${id}-${n}`, change && change.type === 'add' ? 'Write' : 'Edit', { file_path: file }),
      result(`${id}-${n}`, failed ? String(item.stderr || 'not changed') : '', failed),
    ]);
  }
  if (item.type === 'McpToolCall' && item.tool) {
    const failed = item.status === 'failed' || Boolean(item.error);
    return [call(id, `mcp__${item.server || 'server'}__${item.tool}`, item.arguments || {}), result(id, '', failed)];
  }
  return [];
}

// One line of a session file -> records as Claude Code writes them. null: the
// line is not from Codex.
function fromCodex(line) {
  if (!/"type":\s*"(session_meta|turn_context|event_msg|response_item)"/.test(line)) return null;
  let record;
  try {
    record = JSON.parse(line);
  } catch (_) {
    return null;
  }
  const payload = record && record.payload;
  if (!payload || typeof payload !== 'object') return null;
  const base = { timestamp: record.timestamp };
  if (record.type === 'session_meta' || record.type === 'turn_context') {
    return typeof payload.cwd === 'string' ? [{ ...base, type: 'user', isMeta: true, cwd: payload.cwd, message: { role: 'user', content: '' } }] : [];
  }
  if (record.type === 'event_msg') return payload.type === 'item_completed' && payload.item ? steps(payload.item, base) : [];
  return record.type === 'response_item' ? [] : null;
}

const isCodexLog = text => /^\s*\{[^\n]{0,200}"type":\s*"session_meta"/.test(text);

// The text of a session file, whichever tool wrote it, as Claude Code writes it.
function asClaude(text) {
  if (!isCodexLog(text)) return text;
  return text.split('\n').flatMap(line => fromCodex(line) || []).map(record => JSON.stringify(record)).join('\n');
}

// The first line of a Codex session file -> { id, folder, helper }, or null.
// helper: a session Codex started for itself, not one of the user's.
function sessionInfo(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    // The first line also holds Codex's own instructions, so it can be long.
    const buffer = Buffer.alloc(256 * 1024);
    const text = buffer.toString('utf8', 0, fs.readSync(fd, buffer, 0, buffer.length, 0)).split('\n')[0];
    const { type, payload } = JSON.parse(text);
    if (type !== 'session_meta' || !payload) return null;
    return { id: String(payload.id || ''), folder: String(payload.cwd || ''), helper: Boolean(payload.source && typeof payload.source === 'object') };
  } catch (_) {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// The files a patch touches: [{ file, kind: 'new' | 'changed' | 'deleted' }]. A
// moved file counts at both places.
function filesInPatch(patch) {
  const found = [];
  const kinds = { Add: 'new', Update: 'changed', Delete: 'deleted' };
  for (const line of String(patch || '').split('\n')) {
    const match = line.match(/^\s*\*\*\* (Add|Update|Delete) File: (.+?)\s*$/);
    if (match) found.push({ file: match[2], kind: kinds[match[1]] });
    const moved = line.match(/^\s*\*\*\* Move to: (.+?)\s*$/);
    if (moved) found.push({ file: moved[1], kind: 'new' });
  }
  return found;
}

module.exports = { fromCodex, asClaude, isCodexLog, sessionInfo, filesInPatch };
