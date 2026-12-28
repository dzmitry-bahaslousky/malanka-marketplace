#!/usr/bin/env node
'use strict';

// Checks a skill folder against the rules a program can verify.
// Usage: node check-skill.js <skill-folder> [<skill-folder> ...]
// Reads only. Exit code: 0 no errors (warnings allowed), 1 errors found, 2 wrong usage.
// Limits come from https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices

const fs = require('fs');
const path = require('path');

const MAX_NAME = 64;
const MAX_DESCRIPTION = 1024;
const MAX_BODY_LINES = 500;
const LONG_REFERENCE_LINES = 100; // longer reference files need a table of contents
const CONTENTS_WITHIN_LINES = 30; // Claude may preview only the top of a file
const SKIPPED_FOLDERS = new Set(['node_modules', '.git', '__pycache__', 'evals', 'test', 'tests']);
const NOT_FOR_CLAUDE = /(^|[\/-])(licen[cs]e|notice)(\.\w+)?$|^agents\/openai\.yaml$|^\./i;

function checkSkill(dir) {
  const errors = [];
  const warnings = [];
  const report = { dir, errors, warnings };
  const main = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(main)) {
    errors.push('SKILL.md not found: give the folder that holds it');
    return report;
  }

  const text = read(main);
  const parts = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!parts) {
    errors.push('no frontmatter: the first line must be ---, with a closing --- after the fields');
    return report;
  }
  const fields = readFields(parts[1], warnings);
  checkName(fields.name, path.basename(path.resolve(dir)), errors, warnings);
  checkDescription(fields.description, errors, warnings);

  const body = text.slice(parts[0].length);
  const lines = countLines(body);
  if (lines === 0) errors.push('the body is empty');
  if (lines > MAX_BODY_LINES) {
    warnings.push(`the body has ${lines} lines, over ${MAX_BODY_LINES}: move what only some uses need to reference files`);
  }
  checkFiles(dir, body, errors, warnings);
  return report;
}

function read(file) {
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

function countLines(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split('\n').length : 0;
}

// Top-level fields only, which is all a skill needs here. Not a full YAML parser.
function readFields(yaml, warnings) {
  const fields = {};
  let key = null;
  for (const line of yaml.split('\n')) {
    const start = line.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?$/);
    if (start) {
      key = start[1];
      fields[key] = (start[2] || '').trim();
      checkPlainValue(key, fields[key], warnings);
    } else if (key && /^\s+\S/.test(line)) {
      fields[key] = `${fields[key]} ${line.trim()}`.trim();
    }
  }
  for (const name of Object.keys(fields)) {
    fields[name] = fields[name].replace(/^[>|][+-]?\d?\s+/, '').replace(/^(["'])([\s\S]*)\1$/, '$2');
  }
  return fields;
}

// Claude Code accepts these values, other readers of the same file may not.
function checkPlainValue(key, value, warnings) {
  if (!value || /^["'>|[{]/.test(value)) return;
  if (/:(\s|$)/.test(value)) warnings.push(`${key}: a colon followed by a space is not valid YAML without quotes: quote the value or reword it`);
  if (/\s#/.test(value)) warnings.push(`${key}: YAML drops everything after " #": put the value in quotes or reword it`);
}

function checkName(name, folder, errors, warnings) {
  if (!name) return errors.push('name is missing');
  if (name.length > MAX_NAME) errors.push(`name has ${name.length} characters, the limit is ${MAX_NAME}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) errors.push(`name "${name}": use lowercase letters, numbers and single hyphens`);
  if (/anthropic|claude/.test(name)) errors.push(`name "${name}" contains a reserved word (anthropic, claude)`);
  if (name !== folder) warnings.push(`name "${name}" differs from the folder "${folder}"`);
  if (/^(helper|utils?|tools?|documents?|data|files?|misc)$/.test(name)) warnings.push(`name "${name}" is too vague: name the activity`);
}

function checkDescription(description, errors, warnings) {
  if (!description) return errors.push('description is missing: without it Claude cannot choose the skill');
  if (description.length > MAX_DESCRIPTION) errors.push(`description has ${description.length} characters, the limit is ${MAX_DESCRIPTION}`);
  const tag = description.match(/<\/?[A-Za-z][^<>]*>/);
  if (tag) errors.push(`description contains ${tag[0]}, which counts as an XML tag: reword it`);
  if (/^(I|You|We)\b|\b(I|we) can\b/i.test(description)) warnings.push('description speaks as "I", "we" or "you": say what the skill does ("Extracts ...")');
  if (!/\b(when|whenever|before|after|if|for|on)\b/i.test(description)) warnings.push('description may not say when to use the skill: add "Use when ..."');
}

function checkFiles(dir, body, errors, warnings) {
  const files = listFiles(dir).filter(file => file !== 'SKILL.md');
  const documents = new Map([['SKILL.md', body]]);
  for (const file of files) if (file.endsWith('.md')) documents.set(file, read(path.join(dir, file)));

  const linkedFromMain = new Set(localLinks(body));
  for (const [file, text] of documents) {
    for (const link of localLinks(text)) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), link));
      if (!fs.existsSync(path.join(dir, target))) errors.push(`${file}: the link ${link} leads nowhere`);
      else if (file !== 'SKILL.md' && documents.has(target) && target !== 'SKILL.md' && target !== file && !mentions(body, target, linkedFromMain)) {
        warnings.push(`${file} links to ${target}, which SKILL.md does not name: link it from SKILL.md too, Claude may read nested files only in part`);
      }
    }
    checkText(file, text, warnings);
    if (file !== 'SKILL.md' && countLines(text) > LONG_REFERENCE_LINES && !hasContents(text)) {
      warnings.push(`${file} has ${countLines(text)} lines and no "## Contents" at the top`);
    }
  }

  const all = [...documents.values()].join('\n');
  for (const file of files) {
    if (NOT_FOR_CLAUDE.test(file) || mentions(all, file, linkedFromMain)) continue;
    // A script may be used by another script of the skill
    const usedByScript = files.some(other => other !== file && /\.(js|mjs|cjs|ts|py|sh)$/.test(other) && read(path.join(dir, other)).includes(path.basename(file, path.extname(file))));
    if (!usedByScript) warnings.push(`${file} is not named in any .md file of the skill: Claude will not find it`);
  }
}

function checkText(file, text, warnings) {
  const windows = text.match(/\b(scripts|references?|assets|examples)\\[\w-]+/);
  if (windows) warnings.push(`${file}: ${windows[0]} is a Windows path: use forward slashes`);
  const personal = text.match(/(\/home|\/Users)\/[a-z][\w.-]*/);
  if (personal) warnings.push(`${file}: ${personal[0]} exists on one machine only`);
  const dated = withoutCode(text).match(/\b(before|after|until|since) (January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/i);
  if (dated) warnings.push(`${file}: "${dated[0]}" will become outdated: describe the current way`);
}

function mentions(text, file, links) {
  if (links.has(file) || text.includes(file) || text.includes(path.posix.basename(file))) return true;
  // Naming the folder is enough for a set of files such as assets/icons/
  const folder = path.posix.dirname(file);
  return folder !== '.' && text.includes(`${folder}/`) && !/^(references?|scripts)$/.test(folder);
}

function hasContents(text) {
  return /^(#+\s*|\*\*)(table of )?contents\b/im.test(text.split('\n').slice(0, CONTENTS_WITHIN_LINES).join('\n'));
}

function localLinks(text) {
  return [...withoutCode(text).matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)]
    .map(match => match[1].split('#')[0])
    .filter(link => link && !/^[a-z][a-z+.-]*:|^\/|\$\{/i.test(link))
    .map(link => decode(link));
}

function decode(link) {
  try { return decodeURIComponent(link); } catch { return link; }
}

// Examples inside code are not links of the skill itself.
function withoutCode(text) {
  let fence = null;
  const kept = [];
  for (const line of text.split('\n')) {
    const mark = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!fence && mark) { fence = mark[1]; continue; }
    if (fence) {
      if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null;
      continue;
    }
    kept.push(line.replace(/(`+)[^`]+\1/g, ''));
  }
  return kept.join('\n');
}

function listFiles(root, folder = '') {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap(entry => {
    const file = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : listFiles(root, file);
    return entry.isFile() ? [file] : [];
  });
}

function main(dirs) {
  if (!dirs.length || dirs.some(dir => dir.startsWith('-'))) {
    console.error('Usage: node check-skill.js <skill-folder> [<skill-folder> ...]');
    return 2;
  }
  let failed = false;
  for (const dir of dirs) {
    const { errors, warnings } = checkSkill(dir);
    if (errors.length) failed = true;
    console.log(`${dir}: ${errors.length} errors, ${warnings.length} warnings`);
    for (const line of errors) console.log(`  ERROR ${line}`);
    for (const line of warnings) console.log(`  WARN  ${line}`);
  }
  return failed ? 1 : 0;
}

module.exports = { checkSkill };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
