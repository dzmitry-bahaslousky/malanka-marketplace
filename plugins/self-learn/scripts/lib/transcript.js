'use strict';

// Reads the session's saved conversation (the transcript: one JSON record per
// line) and turns the part that was not reviewed yet into plain text for the
// models. Claude Code does not document this format, so every field is read
// defensively: a record we do not understand is skipped, never fatal. A line of a
// Codex session is turned into the same records first.

const fs = require('fs');
const { fromCodex } = require('./codex-session');

// Text the program put into a "user" record: command output, reminders,
// notices. It is not something the user asked for.
const MACHINE_TEXT = /^\s*(<[a-z][a-z0-9-]*[\s>]|\[Request interrupted|Caveat:|Base directory for this skill:)/i;
const COMMAND_NAME = /<command-name>\/?([^<\s]+)<\/command-name>/g;

function oneLine(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

// The file as complete lines. A last line without a line break is still being
// written by a running session: it is left for the next review.
function readLines(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return { lines: [], size: 0 };
  }
  const lines = text.split('\n');
  const last = lines.pop();
  if (last && isJson(last)) lines.push(last);
  return { lines, size: Buffer.byteLength(text) };
}

function isJson(line) {
  try {
    JSON.parse(line);
    return true;
  } catch (_) {
    return false;
  }
}

function parse(lines) {
  const records = [];
  for (const line of lines) {
    const converted = fromCodex(line);
    if (converted) {
      records.push(...converted);
      continue;
    }
    // Cheap filter first: most lines of a long transcript are neither.
    if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) continue;
    try {
      const record = JSON.parse(line);
      if (record && (record.type === 'user' || record.type === 'assistant')) records.push(record);
    } catch (_) {
      // skip
    }
  }
  return records;
}

function rawText(record) {
  const content = record.message && record.message.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(part => part && typeof part.text === 'string').map(part => part.text).join('\n');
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

function requestCount(records) {
  return records.filter(record => record.type === 'user' && userText(record).trim()).length;
}

// How many times Claude called a tool. Helper agents are left out.
function toolCallCount(records) {
  return records.reduce((count, record) => count + (record.type === 'assistant'
    ? assistantParts(record).filter(part => part.type === 'tool_use').length : 0), 0);
}

// The folder the session ran in, as the records themselves say.
function folderOf(records) {
  const record = records.find(r => typeof r.cwd === 'string' && r.cwd);
  return record ? record.cwd : '';
}

// Names of the commands the user typed with a slash ("/deploy" -> "deploy").
// A skill started this way never passes the Skill tool, so the tool hook does
// not see it.
function typedCommands(records) {
  const names = new Set();
  for (const record of records) {
    if (record.type !== 'user' || record.isSidechain) continue;
    for (const match of rawText(record).matchAll(COMMAND_NAME)) names.add(match[1]);
  }
  return [...names];
}

// Names of the skills used in these records: started by Claude through the
// Skill tool, or typed by the user as a command.
function usedSkills(records) {
  const names = new Set(typedCommands(records));
  for (const record of records) {
    if (record.type !== 'assistant') continue;
    for (const part of assistantParts(record)) {
      const input = part.input || {};
      if (part.type === 'tool_use' && part.name === 'Skill' && typeof input.skill === 'string') names.add(input.skill.replace(/^\//, ''));
    }
  }
  return [...names];
}

// The part of the conversation where a skill was used: a few lines before
// its first use (what the task was), then what followed (whether it worked),
// at most maxChars. '' when the skill does not appear in the lines.
const LINES_BEFORE_USE = 20;
function aroundUse(lines, name, maxChars) {
  const marks = [`TOOL Skill: ${name}`, `COMMAND: /${name}`];
  const first = lines.findIndex(line => marks.some(mark => line === mark || line.startsWith(`${mark} `)));
  if (first === -1) return '';
  const out = [];
  let size = 0;
  for (const line of lines.slice(Math.max(0, first - LINES_BEFORE_USE))) {
    if (size + line.length + 1 > maxChars && out.length) break;
    out.push(line);
    size += line.length + 1;
  }
  return out.join('\n');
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
    lines.push(part.is_error ? `ERROR: ${oneLine(body, 600)}` : `RESULT: ${oneLine(body, 200)}`);
  }
  return lines;
}

// The conversation as lines of plain text: what the user said, what Claude
// answered, which tools it called, and the start of each result. Full tool
// output is left out: it is most of the size and little of the meaning.
function turns(records) {
  const out = [];
  for (const record of records) {
    if (record.type === 'user') {
      const words = userText(record);
      if (words.trim()) out.push(`USER: ${oneLine(words, 2000)}`);
      // A command the user typed, such as /deploy: its text is left out
      // above, but which one it was matters (it may start a skill).
      if (!record.isSidechain) for (const match of rawText(record).matchAll(COMMAND_NAME)) out.push(`COMMAND: /${match[1]}`);
      out.push(...resultLines(record));
      continue;
    }
    for (const part of assistantParts(record)) {
      if (part.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
        out.push(`CLAUDE: ${oneLine(part.text, 2000)}`);
      } else if (part.type === 'tool_use') {
        const input = part.input || {};
        const detail = input.file_path || input.command || input.pattern || input.skill || input.description || '';
        out.push(`TOOL ${part.name}: ${oneLine(detail, 200)}`);
      }
    }
  }
  return out;
}

// The name the session was given: one set by the user (/rename), else the
// summary Claude Code wrote for it. '' when it has none. The last one wins.
function titleOf(lines) {
  let title = '';
  for (const line of lines) {
    if (!line.includes('"customTitle"') && !line.includes('"type":"summary"') && !line.includes('"aiTitle"')) continue;
    try {
      const record = JSON.parse(line);
      const value = record.customTitle || record.aiTitle || (record.type === 'summary' ? record.summary : '');
      if (typeof value === 'string' && value.trim()) title = record.customTitle ? `!${value}` : title.startsWith('!') ? title : value;
    } catch (_) {
      // skip
    }
  }
  return oneLine(title.replace(/^!/, ''), 120);
}

// Cut the conversation into pieces a small model can read in one go. A piece
// ends between two lines, never inside one. When there are more pieces than
// maxChunks the oldest are dropped.
function chunks(lines, maxChars, maxChunks) {
  const out = [];
  let current = [];
  let size = 0;
  for (const line of lines) {
    if (size + line.length + 1 > maxChars && current.length) {
      out.push(current.join('\n'));
      current = [];
      size = 0;
    }
    current.push(line);
    size += line.length + 1;
  }
  if (current.length) out.push(current.join('\n'));
  return out.slice(-maxChunks);
}

module.exports = { readLines, parse, userText, requestCount, toolCallCount, folderOf, typedCommands, usedSkills, aroundUse, turns, chunks, oneLine, titleOf };
