'use strict';

// A small reader for shell commands. It splits a command line into simple
// commands ("segments") and each segment into words, honouring quotes, so the
// checks can look at real flags instead of guessing with regular expressions.
//
// Limits, on purpose: it does not expand variables, and it does not look inside
// here-documents. A command assembled while it runs is outside what it reads.

const path = require('path');

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
const WRAPPERS = new Set(['sudo', 'env', 'command', 'exec', 'nohup', 'time', 'nice', 'builtin']);
const SUDO_VALUE_FLAGS = new Set(['-u', '-g', '-h', '-p', '-C', '-D', '-R', '-T']);
const MAX_DEPTH = 3;

// Drop here-document bodies: they are data, and a commit message that mentions
// "rm -rf" must not look like a command.
function stripHeredocs(command) {
  const lines = command.split('\n');
  const kept = [];
  let waitingFor = null;
  let stripTabs = false;
  for (const line of lines) {
    if (waitingFor !== null) {
      const candidate = stripTabs ? line.replace(/^\t+/, '') : line;
      if (candidate === waitingFor) waitingFor = null;
      continue;
    }
    kept.push(line);
    const match = line.match(/<<(-?)\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\2/);
    if (match) {
      stripTabs = match[1] === '-';
      waitingFor = match[3];
    }
  }
  return kept.join('\n');
}

// Split into segments (arrays of words). Separators outside quotes:
// ; | & newline ( ) and backticks.
function splitSegments(command) {
  const text = stripHeredocs(String(command));
  const segments = [];
  let words = [];
  let word = '';
  let inWord = false;
  let quote = null;

  const endWord = () => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  const endSegment = () => {
    endWord();
    if (words.length) segments.push(words);
    words = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else word += ch;
    } else if (quote === '"') {
      if (ch === '"') quote = null;
      else if (ch === '\\' && i + 1 < text.length && '"\\$`'.includes(text[i + 1])) word += text[++i];
      else word += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      inWord = true;
    } else if (ch === '\\' && i + 1 < text.length) {
      if (text[i + 1] === '\n') i++;
      else {
        word += text[++i];
        inWord = true;
      }
    } else if (ch === ' ' || ch === '\t') {
      endWord();
    } else if (';|&\n()`'.includes(ch)) {
      endSegment();
    } else {
      // "$(" starts a nested command: drop the "$" so the next "(" splits.
      if (ch === '$' && text[i + 1] === '(') continue;
      word += ch;
      inWord = true;
    }
  }
  endSegment();
  return segments;
}

// Find the program a segment runs: skip VAR=value words and wrappers like sudo.
function commandOf(words) {
  const assigns = [];
  let i = 0;
  for (;;) {
    while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) assigns.push(words[i++]);
    if (i >= words.length) return { name: '', args: [], assigns };
    const base = path.posix.basename(words[i]);
    if (!WRAPPERS.has(base)) return { name: base, args: words.slice(i + 1), assigns };
    i++;
    while (i < words.length && words[i].startsWith('-')) {
      i += base === 'sudo' && SUDO_VALUE_FLAGS.has(words[i]) ? 2 : 1;
    }
  }
}

// Call visit({ name, args, assigns }) for every simple command, including the
// ones passed as text to `sh -c "..."` and `eval`. Stops at the first truthy
// result and returns it.
function walkCommands(command, visit, depth = 0) {
  for (const words of splitSegments(command)) {
    const cmd = commandOf(words);
    if (!cmd.name) continue;
    if (depth < MAX_DEPTH) {
      let nested = null;
      if (SHELLS.has(cmd.name)) {
        const at = cmd.args.findIndex(a => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a));
        if (at !== -1 && cmd.args[at + 1]) nested = cmd.args[at + 1];
      } else if (cmd.name === 'eval') {
        nested = cmd.args.join(' ');
      }
      if (nested) {
        const found = walkCommands(nested, visit, depth + 1);
        if (found) return found;
        continue;
      }
    }
    const found = visit(cmd);
    if (found) return found;
  }
  return null;
}

// Split `git <global options> <subcommand> <rest>`.
const GIT_VALUE_FLAGS = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--super-prefix']);
function parseGit(args) {
  const configs = [];
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    const a = args[i];
    if (a === '-c') {
      configs.push(args[i + 1] || '');
      i += 2;
    } else if (a === '--config-env') {
      configs.push(args[i + 1] || '');
      i += 2;
    } else if (a.startsWith('--config-env=')) {
      configs.push(a.slice('--config-env='.length));
      i++;
    } else if (GIT_VALUE_FLAGS.has(a)) {
      i += 2;
    } else {
      i++;
    }
  }
  return { configs, sub: args[i] || '', rest: args.slice(i + 1) };
}

module.exports = { splitSegments, commandOf, walkCommands, parseGit, stripHeredocs };
