'use strict';

// Decides whether one tool call changed something, and names the change.
// Editing tools are certain. Terminal commands and connected services are
// recognized by well-known words, so an unusual script can slip through.

const os = require('os');
const path = require('path');

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

// The first words of a command that changes files, a repository or a service.
// "git pull" and "git switch" are left out: they bring in or show work that
// already exists, and Claude often runs them just to read fresh files.
const CHANGING = [
  /^(rm|mv|cp|mkdir|rmdir|touch|ln|chmod|chown|truncate|install|rsync|patch|unzip|dd)\b/,
  /^tee\b/,
  /^(sed|perl)\b.*\s-[a-zA-Z]*i/,
  /^tar\s+-?[a-zA-Z]*x/,
  /^git\s+(-C\s+\S+\s+)?(add|commit|push|merge|rebase|reset|restore|checkout\s+(\S+\s+)?--\s|cherry-pick|revert|rm|mv|apply|am|clean|tag\s+[^-\s]\S*|branch\s+-[dDmM]|stash(?!\s+(list|show))|worktree\s+(add|remove))\b/,
  /^gh\s+(pr|issue|release|repo|gist|label|secret|variable|workflow|run)\s+(create|edit|merge|close|reopen|comment|review|delete|upload|run|rerun|cancel|set|fork|ready)\b/,
  /^gh\s+api\b.*(\s(-X|--method)[\s=]*(POST|PUT|PATCH|DELETE)\b)/i,
  /^curl\b.*\s(-X|--request)[\s=]*(POST|PUT|PATCH|DELETE)\b/i,
  /^(npm|pnpm|yarn|pip3?|uv|cargo|gem|brew|apt|apt-get|snap|go)\s+(install|i|add|remove|uninstall|update|upgrade|publish|ci)\b/,
  /^(systemctl|service)\b.*\b(start|stop|restart|enable|disable|reload)\b/,
  /^crontab\s+(-r|-e|-(?=\s|$)|[^-\s])/,
  /^(docker|podman|kubectl|helm|terraform)\s+(compose\s+)?(up|down|run|rm|rmi|build|push|apply|delete|create|scale|install|upgrade|uninstall|destroy)\b/,
  /^(claude|codex)\s+(plugin|mcp)\s+(\w+\s+)?(install|uninstall|update|add|remove|enable|disable)\b/,
];

// Of those, the ones whose arguments are paths: harmless on scratch files.
const FILE_COMMAND = /^(rm|mv|cp|mkdir|rmdir|touch|ln|chmod|truncate|unzip|tee|sed|perl|tar)\b/;

// A script typed into the command that writes a file: open(name, 'w') with the
// name written in any way, path.open('w'), and the write functions by name. A
// quote can have a backslash in front, inside a script that is itself quoted.
const WRITE_MODE = String.raw`(mode=)?\\?['"]([wax][bt+]*|r[bt]*\+[bt]*)\\?['"]`;
const INLINE_WRITE = new RegExp([
  String.raw`\bopen\((?:[^()\n]|\([^()\n]*\))*,\s*${WRITE_MODE}`,
  String.raw`\.open\(\s*${WRITE_MODE}`,
  String.raw`\.write_(text|bytes)\(`,
  String.raw`\b(write|append)File(Sync)?\(`,
].join('|'));

const SERVICE_CHANGES = new Set(['add', 'append', 'archive', 'assign', 'batch', 'clear', 'complete', 'copy', 'create', 'delete', 'edit', 'import', 'insert', 'merge', 'move', 'post', 'publish', 'remove', 'reorder', 'reply', 'reschedule', 'send', 'set', 'share', 'transition', 'trash', 'uncomplete', 'update', 'upload', 'write']);
const SERVICE_READS = new Set(['check', 'export', 'fetch', 'find', 'get', 'list', 'query', 'read', 'search', 'view']);

// Scratch files, and the plans Claude Code keeps for itself, are not the
// user's result.
function isScratch(file) {
  const full = path.resolve(file);
  if (full.includes(`${path.sep}.claude${path.sep}plans${path.sep}`)) return true;
  return [os.tmpdir(), '/tmp', '/private/tmp', '/dev'].some(dir => full === dir || full.startsWith(dir + path.sep));
}

// Text passed to a command (a commit message, an inline script) is not a
// command itself. Quoted text keeps its place, so that targets stay readable.
function withoutText(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, '$3')
    .replace(/\\\n/g, ' ')
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, quoted => {
      const inner = quoted.slice(1, -1);
      return /^[\w./~${}:@-]+$/.test(inner) ? inner : 'TEXT';
    });
}

// Replaces the variables that this command set itself, so that
// "T=$(mktemp -d); echo x > $T/a" is seen as a scratch file.
function withVariables(text, variables) {
  return text.replace(/\$\{?(\w+)\}?/g, (whole, name) => variables.get(name) || whole);
}

function isScratchTarget(target, folder) {
  if (target.startsWith('/')) return isScratch(target);
  return !/^[~$]/.test(target) && Boolean(folder) && isScratch(path.join(folder, target));
}

function writesToFile(part, folder) {
  for (const match of part.matchAll(/(?:^|[^<>=-])(?:\d|&)?>{1,2}\|?\s*([^\s<>&|;()]+)/g)) {
    if (!isScratchTarget(match[1], folder)) return true;
  }
  return false;
}

// Every path the command names is a scratch path.
function onlyScratch(part, folder) {
  const targets = part.split(/\s+/).slice(1).filter(word => word && !/^(-|\d*>|<)/.test(word));
  return targets.length > 0 && targets.every(word => isScratchTarget(word, folder));
}

function commandChanges(command) {
  if (INLINE_WRITE.test(command)) return true;
  const variables = new Map();
  let folder = '';
  // A temporary folder made by mktemp gets a stand-in name.
  const plain = withoutText(command.replace(/"?\$\(mktemp[^)]*\)"?/g, '/tmp/made-by-mktemp'));
  for (const raw of plain.split(/\n|;|&&|\|\||\||\$\(|`/)) {
    let part = raw.trim().replace(/^[({\s]+/, '');
    const assigned = part.match(/^(?:export\s+)?(\w+)=(\S+)$/);
    if (assigned) {
      variables.set(assigned[1], withVariables(assigned[2], variables));
      continue;
    }
    part = withVariables(part, variables).replace(/^((do|then|else|sudo|env|time|command|nohup|\w+=\S*)\s+)+/, '');
    const moved = part.match(/^cd\s+(\S+)/);
    if (moved) folder = moved[1].startsWith('/') ? moved[1] : isScratchTarget(moved[1], folder) ? path.join(folder, moved[1]) : '';
    if (writesToFile(part, folder)) return true;
    if (CHANGING.some(pattern => pattern.test(part)) && !(FILE_COMMAND.test(part) && onlyScratch(part, folder))) return true;
  }
  return false;
}

function serviceChanges(tool) {
  // create_issue, create-issue and createIssue are all read as "create issue".
  const words = tool.split('__').pop().replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/);
  if (words.some(word => SERVICE_READS.has(word))) return false;
  return words.some(word => SERVICE_CHANGES.has(word));
}

function short(text) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 100 ? `${line.slice(0, 99)}…` : line;
}

// Returns a one-line name of the change, or '' when nothing was changed.
function describeChange(tool, input) {
  if (EDIT_TOOLS.has(tool)) {
    const file = input.file_path || input.notebook_path;
    return typeof file === 'string' && file && !isScratch(file) ? `file ${file}` : '';
  }
  if (tool === 'Bash' || tool === 'PowerShell') {
    return typeof input.command === 'string' && commandChanges(input.command) ? `command ${short(input.command)}` : '';
  }
  if (/^mcp__/.test(tool)) return serviceChanges(tool) ? `service call ${tool.replace(/^mcp__/, '')}` : '';
  return '';
}

module.exports = { describeChange, commandChanges };
