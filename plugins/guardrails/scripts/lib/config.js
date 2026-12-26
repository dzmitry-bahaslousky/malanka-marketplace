'use strict';

// The project's own lists live in <project>/.claude/guardrails.json.
// The plugin itself names no language and no language's tools.

const fs = require('fs');
const path = require('path');
const { readRules } = require('./rules');

const CONFIG_PATH = '.claude/guardrails.json';

// Files that cost too much to get wrong in any project.
const DEFAULT_SENSITIVE = [
  '.env', '.env.*', '*.pem', '*.key', 'id_rsa*', 'id_ed25519*', 'credentials*', 'secrets.*',
  'auth', 'security', 'secrets', 'payment', 'payments', 'billing', 'migrations',
  '.github/workflows',
  CONFIG_PATH,
];

function stringList(value) {
  return Array.isArray(value) ? value.filter(v => typeof v === 'string' && v.trim()) : [];
}

// Returns { protectedFiles, sensitive, exempt, dangerousCommands, maxDenials, rules, problems }.
// A missing file is normal. A broken file gives the defaults and says so in
// `problems`; so does every rule with a mistake.
function loadConfig(projectDir) {
  const config = {
    protectedFiles: [],
    sensitive: DEFAULT_SENSITIVE.slice(),
    exempt: [],
    dangerousCommands: [],
    maxDenials: Infinity,
    rules: [],
    problems: [],
  };
  const file = path.join(projectDir, CONFIG_PATH);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return config;
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    config.problems.push(`${CONFIG_PATH} is not valid JSON (${err.message}), so the project's own lists and rules are ignored`);
    return config;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    config.problems.push(`${CONFIG_PATH} must hold a JSON object, so the project's own lists and rules are ignored`);
    return config;
  }
  config.protectedFiles = stringList(raw.protectedFiles);
  config.sensitive = config.sensitive.concat(stringList(raw.sensitive));
  config.exempt = stringList(raw.exempt);
  config.dangerousCommands = stringList(raw.dangerousCommands);
  if (Number.isInteger(raw.maxDenials) && raw.maxDenials >= 0) config.maxDenials = raw.maxDenials;
  const { rules, problems } = readRules(raw.rules);
  config.rules = rules;
  config.problems = problems.map(problem => `${CONFIG_PATH}: ${problem}`);
  return config;
}

module.exports = { loadConfig, CONFIG_PATH, DEFAULT_SENSITIVE };
