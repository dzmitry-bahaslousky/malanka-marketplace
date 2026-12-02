'use strict';

// The two checks on file edits: protected files, and look before you edit.

const fs = require('fs');
const path = require('path');
const { matchesAny } = require('./glob');
const { CONFIG_PATH } = require('./config');

// Names shared by so many files that a search for them proves nothing.
const COMMON_NAMES = new Set([
  'index', 'main', 'app', 'util', 'utils', 'helper', 'helpers', 'common', 'config', 'settings',
  'test', 'tests', 'readme', 'init', '__init__', 'mod', 'lib', 'types', 'constants', 'base', 'core',
]);
const FULL_MESSAGES = 3;

function slashes(p) {
  return p.split(path.sep).join('/');
}

// The same file as the patterns should see it: relative to the project when it
// is inside the project, and again after following links, so a link into a
// sensitive folder still counts.
function pathsFor(filePath, projectDir) {
  const abs = path.resolve(projectDir, filePath);
  const forms = new Set();
  const add = (target, root) => {
    const rel = path.relative(root, target);
    forms.add(slashes(rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : target));
  };
  add(abs, projectDir);
  try {
    const realDir = fs.realpathSync(path.dirname(abs));
    add(path.join(realDir, path.basename(abs)), fs.realpathSync(projectDir));
  } catch (_) {
    // folder does not exist yet: the written path is all there is
  }
  return { abs, forms: Array.from(forms), shown: Array.from(forms)[0] };
}

function exists(file) {
  try {
    fs.statSync(file);
    return true;
  } catch (_) {
    return false;
  }
}

// --- protected files -------------------------------------------------------

function checkProtected(filePath, projectDir, config) {
  const { abs, forms, shown } = pathsFor(filePath, projectDir);
  if (!exists(abs)) return null; // creating one is normal setup work
  const pattern = matchesAny(forms, config.protectedFiles);
  if (!pattern) return null;
  return (
    `Blocked: ${shown} is a protected file (it matches "${pattern}" in ${CONFIG_PATH}). ` +
    'This project lists it as a file that defines its rules or checks. ' +
    'Change your work so that it satisfies this file. Do not change this file so that your work passes. ' +
    'If the user asked for this exact change, tell them it is protected, and that they can make the change themselves or take the file off the list.'
  );
}

// --- look before you edit --------------------------------------------------

function searchedFor(abs, searches) {
  const stem = path.basename(abs).replace(/\.[^.]*$/, '').toLowerCase() || path.basename(abs).toLowerCase();
  if (stem.length < 3 || COMMON_NAMES.has(stem)) return false;
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const whole = new RegExp(`(^|[^a-z0-9_])${escaped}([^a-z0-9_]|$)`);
  return searches.some(s => whole.test(s));
}

function questions(shown, isNew, sensitive) {
  const lines = [];
  if (sensitive) lines.push(`${shown} is a sensitive file, so it is always checked before its first edit.`);
  if (isNew) {
    lines.push(
      `Before creating ${shown}, present these facts in your reply:`,
      '1. Name the existing files that will use this new file.',
      '2. Search the project for something that already does this job, and say what you searched for and what you found.',
      "3. Quote the user's current instruction word for word.",
    );
  } else {
    lines.push(
      `Before editing ${shown}, present these facts in your reply:`,
      '1. List every file that refers to this file or to a name defined in it. Search the project. Do not answer from memory.',
      '2. Say what those files rely on that your change alters.',
      "3. Quote the user's current instruction word for word.",
    );
  }
  if (sensitive) lines.push('Also say what could go wrong if this change is mistaken, and how it would be undone.');
  lines.push('Then send the same edit again and it will pass.');
  return lines.join('\n');
}

// Returns { deny: message } or { allow: true }. Mutates `state` when the file
// becomes checked; the caller saves it.
function checkLook(filePath, projectDir, config, state) {
  const { abs, forms, shown } = pathsFor(filePath, projectDir);
  if (state.checked.includes(abs)) return { allow: true };

  let sensitive;
  try {
    sensitive = Boolean(matchesAny(forms, config.sensitive));
  } catch (_) {
    sensitive = true; // when unsure, the safe answer is to ask
  }

  if (!sensitive) {
    if (matchesAny(forms, config.exempt)) return { allow: true };
    if (searchedFor(abs, state.searches)) {
      state.checked.push(abs);
      return { allow: true, changed: true };
    }
    if (state.denials >= config.maxDenials) return { allow: true };
  }

  state.checked.push(abs);
  state.denials += 1;
  const isNew = !exists(abs);
  if (!sensitive && state.denials > FULL_MESSAGES) {
    const what = isNew
      ? 'say which files will use it and that nothing existing does this job'
      : 'search for what refers to it and say what your change alters for them';
    return { deny: `First edit of ${shown}: ${what}, quote the user's instruction, then send the same edit again.`, changed: true };
  }
  return { deny: questions(shown, isNew, sensitive), changed: true };
}

// --- recording searches ----------------------------------------------------

const { walkCommands, parseGit } = require('./shell');
const SEARCH_PROGRAMS = new Set(['rg', 'grep', 'egrep', 'fgrep', 'ag', 'ack']);

// What a finished tool call searched for, as lower-case text. Only searches
// that look across files count: finding a file by its own name shows nothing
// about the files around it.
function searchTerms(toolName, toolInput) {
  const terms = [];
  if (toolName === 'Grep' && typeof toolInput.pattern === 'string') {
    terms.push(toolInput.pattern);
  } else if (toolName === 'Bash' && typeof toolInput.command === 'string') {
    walkCommands(toolInput.command, cmd => {
      let args = null;
      if (SEARCH_PROGRAMS.has(cmd.name)) args = cmd.args;
      else if (cmd.name === 'git') {
        const { sub, rest } = parseGit(cmd.args);
        if (sub === 'grep') args = rest;
      }
      if (args) for (const a of args) if (!a.startsWith('-')) terms.push(a);
      return null;
    });
  }
  return terms.map(t => t.toLowerCase().slice(0, 300)).filter(Boolean);
}

module.exports = { checkProtected, checkLook, searchTerms, searchedFor, pathsFor };
