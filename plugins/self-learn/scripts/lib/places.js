'use strict';

// Where things live: Claude Code's own folders, this plugin's data folder, and
// the project a session belongs to.
//
// "Project" means the same thing here as in Claude Code's memory: the git
// repository when the session started inside one, otherwise the folder it
// started in. A habit is then saved in the memory that the next session in
// that place really loads.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

function configDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function dataDir() {
  return process.env.CLAUDE_PLUGIN_DATA || path.join(configDir(), 'self-learn');
}

const globalSkillsDir = () => path.join(configDir(), 'skills');
const habitsFile = () => path.join(configDir(), 'rules', 'habits.md');

function git(folder, args) {
  try {
    return execFileSync('git', args, { cwd: folder, encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (_) {
    return '';
  }
}

// Claude Code names a project's folder after its path, with every character
// that is not a letter or a digit replaced by a dash.
function encode(folder) {
  return String(folder).replace(/[^A-Za-z0-9]/g, '-');
}

// -> { key, name, top, root, skillsDir }
//   top   the folder that holds this working copy (where .claude/skills is read from)
//   root  the main folder of the git project; working copies (worktrees) share it
//   key   the name of the project's folder under ~/.claude/projects
function project(folder) {
  const top = git(folder, ['rev-parse', '--show-toplevel']) || folder;
  const common = git(folder, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const root = common && path.basename(common) === '.git' ? path.dirname(common) : top;
  return {
    key: encode(root),
    name: path.basename(root) || root,
    top,
    root,
    skillsDir: path.join(top, '.claude', 'skills'),
  };
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

function expandHome(value) {
  return value.startsWith('~/') ? path.join(os.homedir(), value.slice(2)) : value;
}

// The memory folder Claude Code loads for this project, or '' when memory is
// turned off. The user's own settings and the project's settings are read,
// later files winning, the way Claude Code reads them.
function memoryDir(proj, transcriptPath) {
  if (process.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY === '1') return '';
  const files = [
    path.join(configDir(), 'settings.json'),
    path.join(proj.top, '.claude', 'settings.json'),
    path.join(proj.top, '.claude', 'settings.local.json'),
  ];
  let enabled = true;
  let moved = '';
  for (const file of files) {
    const settings = readJson(file);
    if (!settings || typeof settings !== 'object') continue;
    if (typeof settings.autoMemoryEnabled === 'boolean') enabled = settings.autoMemoryEnabled;
    if (typeof settings.autoMemoryDirectory === 'string' && settings.autoMemoryDirectory) moved = settings.autoMemoryDirectory;
  }
  if (!enabled) return '';
  if (moved) return path.resolve(expandHome(moved));
  const byName = path.join(configDir(), 'projects', proj.key);
  if (fs.existsSync(byName)) return path.join(byName, 'memory');
  // The name could not be confirmed (a very long path is shortened by Claude
  // Code in a way we do not copy): use the folder the session itself is in.
  if (transcriptPath && fs.existsSync(path.dirname(transcriptPath))) {
    return path.join(path.dirname(transcriptPath), 'memory');
  }
  return path.join(byName, 'memory');
}

module.exports = { configDir, dataDir, globalSkillsDir, habitsFile, project, memoryDir, encode, git, readJson };
