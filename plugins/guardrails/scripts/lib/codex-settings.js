'use strict';

// Lets this plugin run in OpenAI Codex as well as in Claude Code.
//
// Codex starts the same hooks with the same names for the plugin's folders, but
// it has no plugin settings and keeps its own data folder. So in Codex:
//
//   settings  come from ~/.config/malanka-marketplace/<plugin>.json, and what is
//             missing there from the settings the user gave Claude Code
//   data      is kept in the folder Claude Code uses for this plugin, so that
//             both tools share it
//
// In Claude Code nothing here changes anything. Every plugin that needs this file
// has its own copy, because a plugin may only use files of its own folder. The
// copies are identical; the repository's validator checks it.

const fs = require('fs');
const os = require('os');
const path = require('path');

const PLUGIN_DIR = path.resolve(__dirname, '..', '..');

const codexHome = env => env.CODEX_HOME || path.join(os.homedir(), '.codex');
const claudeHome = env => env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');

function readJson(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch (_) {
    return {};
  }
}

const real = dir => {
  try {
    return fs.realpathSync(dir);
  } catch (_) {
    return path.resolve(dir);
  }
};

// Both tools install a plugin as <home>/plugins/cache/<marketplace>/<plugin>/<version>.
// Hooks in Codex get PLUGIN_ROOT, which Claude Code does not set. A script started
// by a skill or as an MCP server gets nothing: there the folder tells.
function inCodex(env = process.env, pluginDir = PLUGIN_DIR) {
  if (env.PLUGIN_ROOT && real(env.PLUGIN_ROOT) === real(pluginDir)) return true;
  return real(pluginDir).startsWith(path.join(real(codexHome(env)), 'plugins', 'cache') + path.sep);
}

const nameOf = pluginDir => readJson(path.join(pluginDir, '.claude-plugin', 'plugin.json')).name || path.basename(pluginDir);

// Both tools name a plugin's data folder <plugin>-<marketplace>.
function dataName(env, pluginDir) {
  if (env.PLUGIN_DATA) return path.basename(env.PLUGIN_DATA);
  const marketplace = path.basename(path.resolve(real(pluginDir), '..', '..'));
  return `${nameOf(pluginDir)}-${marketplace}`;
}

const settingsFile = (plugin, env = process.env) =>
  path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'malanka-marketplace', `${plugin}.json`);

// The options the user gave Claude Code for this plugin. Secrets are not among
// them: Claude Code keeps those in its own store, which is not read here.
function claudeOptions(plugin, env) {
  const all = readJson(path.join(claudeHome(env), 'settings.json')).pluginConfigs || {};
  const key = Object.keys(all).find(name => name.split('@')[0] === plugin);
  return (key && all[key] && all[key].options) || {};
}

// In Codex, fill in what Claude Code would have put into the environment: the
// data folder and one CLAUDE_PLUGIN_OPTION_<KEY> per setting. A variable that is
// already set wins. ownOnly: do not fall back to Claude Code's settings.
// Returns whether this is Codex.
function prepare({ env = process.env, pluginDir = PLUGIN_DIR, ownOnly = false } = {}) {
  if (!inCodex(env, pluginDir)) return false;
  const plugin = nameOf(pluginDir);
  env.CLAUDE_PLUGIN_DATA = path.join(claudeHome(env), 'plugins', 'data', dataName(env, pluginDir));
  const options = { ...(ownOnly ? {} : claudeOptions(plugin, env)), ...readJson(settingsFile(plugin, env)) };
  for (const [key, value] of Object.entries(options)) {
    const name = `CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`;
    if (env[name] === undefined && ['string', 'number', 'boolean'].includes(typeof value)) env[name] = String(value);
  }
  return true;
}

module.exports = { prepare, inCodex, settingsFile, codexHome, claudeHome, readJson, PLUGIN_DIR };
