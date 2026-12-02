'use strict';

// Commands that destroy work or data. None of them belongs to a programming
// language: they are file, git and database commands.

const { walkCommands, parseGit } = require('./shell');

const SQL = [
  [/\bdrop\s+(table|database|schema)\b/i, 'it drops a database table, schema or database'],
  [/\btruncate\s+table\b/i, 'it empties a database table'],
  [/\bdelete\s+from\b/i, 'it deletes rows from a database table'],
];

function shortFlags(args) {
  return args.filter(a => /^-[A-Za-z]+$/.test(a)).join('');
}

function gitDanger(args) {
  const { sub, rest } = parseGit(args);
  const flags = shortFlags(rest);
  if (sub === 'reset' && rest.includes('--hard')) return 'git reset --hard throws away uncommitted changes';
  if (sub === 'clean' && (flags.includes('f') || rest.includes('--force'))) return 'git clean -f deletes untracked files';
  if (sub === 'push') {
    const forced = flags.includes('f') || rest.some(a => a.startsWith('--force') || a === '--mirror' || /^\+./.test(a));
    if (forced) return 'a forced git push overwrites history on the remote';
  }
  if (sub === 'branch' && (flags.includes('D') || (rest.includes('--force') && (flags.includes('d') || rest.includes('--delete'))))) {
    return 'git branch -D deletes a branch even if its commits are not merged';
  }
  return null;
}

// Returns a short description of the danger, or null.
// extraPatterns: regular expressions (as text) from the project's config.
function findDangerous(command, extraPatterns = []) {
  const found = walkCommands(command, cmd => {
    if (cmd.name === 'rm') {
      const recursive = /[rR]/.test(shortFlags(cmd.args)) || cmd.args.includes('--recursive');
      return recursive ? 'rm -r deletes folders and everything inside them' : null;
    }
    if (cmd.name === 'git') return gitDanger(cmd.args);
    return null;
  });
  if (found) return found;
  for (const [pattern, why] of SQL) if (pattern.test(command)) return why;
  for (const text of extraPatterns) {
    let pattern;
    try {
      pattern = new RegExp(text, 'i');
    } catch (_) {
      continue; // a broken pattern in the config must not block work
    }
    if (pattern.test(command)) return `it matches the project's own dangerous-command pattern "${text}"`;
  }
  return null;
}

function dangerousMessage(why) {
  return [
    `Stopped before running: ${why}.`,
    'Before you run it, present these facts in your reply:',
    '1. List everything this command will change or delete. Check, do not guess.',
    '2. Write the one-line command that undoes it. If nothing can undo it, say so plainly.',
    "3. Quote the user's current instruction word for word.",
    'Then run the exact same command again and it will pass. If the user did not ask for this, do not run it: ask them first.',
  ].join('\n');
}

module.exports = { findDangerous, dangerousMessage };
