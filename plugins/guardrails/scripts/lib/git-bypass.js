'use strict';

// Git can run the team's own checks before a commit or push (git hooks).
// This check refuses the ways to switch those checks off.

const { walkCommands, parseGit } = require('./shell');

const HOOKS_PATH = /core\.hookspath/i;
// Subcommands that accept --no-verify.
const VERIFY_SUBS = new Set(['commit', 'merge', 'pull', 'push', 'am', 'rebase']);
// Options whose next word is a value, not a flag.
const VALUE_LONG = new Set([
  '--message', '--file', '--author', '--date', '--reuse-message', '--reedit-message',
  '--fixup', '--squash', '--template', '--cleanup', '--trailer', '--pathspec-from-file',
]);
const VALUE_SHORT = 'mFCct';

function hasNoVerify(sub, rest) {
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--') return false;
    if (/^--no-verif?y?$/.test(a)) return true;
    if (VALUE_LONG.has(a)) {
      i++;
    } else if (/^-[A-Za-z]/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        // `-n` means --no-verify only for commit.
        if (sub === 'commit' && a[j] === 'n') return true;
        if (VALUE_SHORT.includes(a[j])) {
          if (j === a.length - 1) i++;
          break;
        }
      }
    }
  }
  return false;
}

function changesHooksPath(rest) {
  if (!rest.some(a => /^core\.hookspath$/i.test(a))) return false;
  if (rest.includes('--unset') || rest.includes('unset')) return true;
  if (rest.some(a => a === 'get' || a === '--get' || a === '--get-all' || a === '--list' || a === 'list')) return false;
  const positionals = rest.filter(a => !a.startsWith('-') && a !== 'set');
  return positionals.length > 1;
}

// Returns a short description of the bypass, or null.
function findGitBypass(command) {
  return walkCommands(command, cmd => {
    if (cmd.name !== 'git') return null;
    if (cmd.assigns.some(a => HOOKS_PATH.test(a))) return 'it points git at a different hooks folder through an environment variable';
    const { configs, sub, rest } = parseGit(cmd.args);
    if (configs.some(c => HOOKS_PATH.test(c))) return 'it points git at a different hooks folder (core.hooksPath)';
    if (sub === 'config' && changesHooksPath(rest)) return 'it changes the folder git reads its hooks from (core.hooksPath)';
    if (VERIFY_SUBS.has(sub) && hasNoVerify(sub, rest)) return `it runs git ${sub} with --no-verify`;
    return null;
  });
}

function gitBypassMessage(reason) {
  return (
    `Blocked: this command skips the project's git checks, because ${reason}. ` +
    'Run the command without the bypass. If a check fails, read its output and fix the cause. ' +
    'If the check itself is wrong or cannot pass, stop and tell the user. Skipping it is their decision, not yours.'
  );
}

module.exports = { findGitBypass, gitBypassMessage };
