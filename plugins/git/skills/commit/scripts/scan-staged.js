#!/usr/bin/env node
'use strict';

// Looks for passwords, keys and tokens in what the next commit would add.
// Reads the staged diff, so it checks exactly what "git commit" will record.
// Exit codes: 0 nothing found, 1 something found, 2 could not check.
// Values are never printed: the output ends up in a chat.

const { spawnSync } = require('child_process');
const path = require('path');

const KNOWN = [
  ['private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  ['AWS access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}|\bgithub_pat_\w{60,}/],
  ['GitLab token', /\bglpat-[\w-]{20,}/],
  ['Slack token', /\bxox[abeoprs]-[\w-]{10,}/],
  ['Slack webhook', /hooks\.slack\.com\/services\/T\w+\/B\w+\/\w+/],
  ['AI service key', /\bsk-(?=[\w-]*\d)(?=[\w-]*[A-Z])[\w-]{20,}/],
  ['Google key', /\bAIza[\w-]{35}|\bGOCSPX-[\w-]{20,}/],
  ['Stripe key', /\b[sr]k_live_[A-Za-z0-9]{16,}/],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}/],
  ['PyPI token', /\bpypi-[\w-]{50,}/],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}/],
  ['Telegram bot token', /\b\d{8,10}:[\w-]{35}(?![\w-])/],
  ['signed token (JWT)', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ['bearer token', /\bBearer\s+(?=[\w.~+/-]*\d)[\w.~+/-]{20,}/],
];

const PASSWORD_WORD = 'password|passwd|passphrase|pwd';
const KEY_WORD = 'secret|token|api[_-]?key|access[_-]?key|private[_-]?key|secret[_-]?key|auth[_-]?key|credentials?';
const STAGE = '(?:[_-]?(?:prod|production|live|dev|stage|staging|test|old|new|\\d+))?';
const NAME = `(${PASSWORD_WORD}|${KEY_WORD})${STAGE}`;
const QUOTED = new RegExp(`${NAME}["'\`]?\\]?\\s*(?::\\s*[\\w<>?]+\\s*=|=>|:=|[:=])(?!=)\\s*(["'\`])((?:(?!\\2)[^\\s\\\\]|\\\\.){6,})\\2`, 'gi');
// "$PWD:/data" is the shell's current folder, not a password.
const UNQUOTED = new RegExp(`(?<!\\$)${NAME}\\s*[:=]\\s*([^\\s"'\`#,;]{6,})`, 'gi');
const XML = new RegExp(`<[\\w.:-]*?${NAME}>([^<\\s]{6,})<`, 'gi');
const URL_PASSWORD = /\b[a-z][a-z0-9+.-]{1,20}:\/\/([^\s:/@"'`]{0,100}):([^\s@/"'`]{3,200})@/gi;

// In these files a bare value after "=" or ":" is text; in code it is an expression.
const CONFIG_EXTENSIONS = new Set(['.yml', '.yaml', '.properties', '.ini', '.cfg', '.conf', '.toml', '.tfvars', '.env', '.sh', '.npmrc', '.txt', '.md']);

const PLACEHOLDER = /\$\{|\$\(|^\$|\{\{|^%.*%$|^<|\.\.\.|\*{3}|x{4,}|example|change[_-]?me|change[_-]?it|your[_-]|placeholder|dummy|redacted|process\.env|os\.environ|getenv|secrets\./i;

function isPlaceholder(value) {
  return PLACEHOLDER.test(value) || /^(.)\1*$/.test(value);
}

function looksSecret(word, value) {
  if (isPlaceholder(value)) return false;
  const hasDigit = /\d/.test(value);
  // "passwordInput", "errors.token.expired": a name, not a value.
  if (!hasDigit && new RegExp(`${PASSWORD_WORD}|${KEY_WORD}`, 'i').test(value)) return false;
  if (new RegExp(`^(?:${PASSWORD_WORD})$`, 'i').test(word)) return !/^(?:null|undefined|string|boolean|required|optional)$/i.test(value);
  return hasDigit && /[a-z]/i.test(value) && value.length >= 12;
}

function riskyName(file) {
  const base = path.posix.basename(file).toLowerCase();
  if (/^\.env(?:\.|$)/.test(base)) return !/\.(?:example|sample|template|dist|defaults?)$/.test(base);
  if (/^(?:id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|_netrc|\.pgpass|\.htpasswd|credentials\.json|cookies\.json)$/.test(base)) return true;
  if (/\.(?:p12|pfx|jks|keystore|kdbx|ppk)$/.test(base)) return true;
  return /(?:^|\/)\.claude\/settings\.local\.json$/.test(file) || /(?:^|\/)\.aws\/credentials$/.test(file);
}

function bareValuesAreText(file) {
  const base = path.posix.basename(file).toLowerCase();
  const extension = path.posix.extname(base);
  return base.startsWith('.env') || extension === '' || CONFIG_EXTENSIONS.has(extension);
}

function scanLine(file, text) {
  const kinds = new Set();
  for (const [kind, pattern] of KNOWN) {
    const match = pattern.exec(text);
    if (match && !/EXAMPLE/.test(match[0])) kinds.add(kind);
  }
  for (const match of text.matchAll(URL_PASSWORD)) {
    if (match[1] !== match[2] && !isPlaceholder(match[2]) && !/^(?:pass|password|passwd|pwd|secret)$/i.test(match[2])) kinds.add('password in a URL');
  }
  if (kinds.size === 0) {
    const candidates = [];
    for (const match of text.matchAll(QUOTED)) candidates.push([match[1], match[3]]);
    for (const match of text.matchAll(XML)) candidates.push([match[1], match[2]]);
    if (bareValuesAreText(file)) for (const match of text.matchAll(UNQUOTED)) candidates.push([match[1], match[2]]);
    for (const [word, value] of candidates) {
      if (looksSecret(word, value)) kinds.add(`value assigned to "${word.toLowerCase()}"`);
    }
  }
  return [...kinds];
}

// Added lines of a "git diff -U0" with their file and line number. Lines are
// counted by the hunk header, because an added line may itself look like "+++ b/x".
function* addedLines(diff) {
  let file = null;
  let line = 0;
  let removed = 0;
  let added = 0;
  for (const text of diff.split('\n')) {
    if (removed > 0 && text.startsWith('-')) { removed--; continue; }
    if (added > 0 && text.startsWith('+')) { added--; yield { file, line: line++, text: text.slice(1) }; continue; }
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
    if (hunk) {
      removed = hunk[1] === undefined ? 1 : Number(hunk[1]);
      line = Number(hunk[2]);
      added = hunk[3] === undefined ? 1 : Number(hunk[3]);
    } else if (text.startsWith('+++ ')) {
      file = text.slice(4).replace(/\t$/, '').replace(/^"(.*)"$/, '$1').replace(/^b\//, '');
    }
  }
}

function git(args) {
  const result = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${args[0]} failed`);
  return result.stdout;
}

function scanStaged() {
  // --no-renames: a moved file is checked in full. The rest switches off user settings that change the format.
  const diff = ['diff', '--cached', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-color', '--no-relative', '--diff-filter=d'];
  const files = git([...diff, '--name-only', '-z']).split('\0').filter(Boolean);
  const findings = files.filter(riskyName).map((file) => ({ file, kind: 'this kind of file usually holds secrets' }));
  for (const { file, line, text } of addedLines(git([...diff, '-U0', '--src-prefix=a/', '--dst-prefix=b/']))) {
    for (const kind of scanLine(file, text)) findings.push({ file, line, kind });
  }
  const binary = git([...diff, '--numstat', '-z']).split('\0').filter((row) => row.startsWith('-\t-\t')).map((row) => row.slice(4));
  return { files, findings, binary };
}

function main() {
  let result;
  try {
    result = scanStaged();
  } catch (error) {
    console.error(`Secret check could not run: ${error.message}`);
    return 2;
  }
  const { files, findings, binary } = result;
  if (binary.length) console.log(`Content not checked (binary): ${binary.join(', ')}`);
  if (!findings.length) {
    console.log(`Secret check: nothing found in ${files.length} staged file(s).`);
    return 0;
  }
  console.log('Possible secrets, do not commit:');
  for (const { file, line, kind } of findings.slice(0, 50)) console.log(`  ${file}${line ? `:${line}` : ''}  ${kind}`);
  if (findings.length > 50) console.log(`  and ${findings.length - 50} more`);
  return 1;
}

if (require.main === module) process.exitCode = main();

module.exports = { scanLine, riskyName, addedLines };
