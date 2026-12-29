#!/usr/bin/env node
/**
 * Propose newer versions of the plugins that are linked from their author's repo.
 *
 * Every linked plugin is pinned to a commit ("sha"). When the author publishes releases,
 * "ref" names the release of that commit. For each author's repo with something newer this
 * opens one pull request that moves the pin and lists what changed. It never merges.
 *
 * - With "ref": the next release with the same tag prefix ("skill-v" in skill-v4.13.20).
 *   Commits after the last release are not proposed, nor are releases that the author marked
 *   as pre-release on GitHub.
 * - Without "ref": the newest commit, and only when files of the plugin changed, not just
 *   the author's site or tests.
 * - One open pull request per repo: anything newer waits until it is merged or closed.
 * - Closing a pull request skips that commit: the branch name holds it, and it is not proposed again.
 *
 * Usage: node .github/scripts/update-pins.js [--dry-run]
 * Needs git and an authenticated gh. Run by .github/workflows/update-pins.yml.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const CATALOGUES = ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json'];
const DRY_RUN = process.argv.includes('--dry-run');

// What Claude Code and Codex load from a plugin at the root of a repo, besides the entry's own "skills".
const PLUGIN_PATHS = ['.claude-plugin', '.codex-plugin', 'skills', 'agents', 'commands', 'hooks', '.mcp.json', '.lsp.json', 'settings.json'];
const STARTS_ALONE = /(^|\/)(hooks\/|hooks\.json$|\.mcp\.json$|\.lsp\.json$|settings\.json$|plugin\.json$)/;
// Not every program has an extension: "scripts/impeccable" is one.
const CODE = /\.(m?js|cjs|jsx?|tsx?|py|sh|bash|ps1|cmd|bat|rb|pl|php|lua|exe|dll|so|dylib|node|jar|wasm)$|(^|\/)(scripts|bin)\/(.*\/)?[^/.]+$/i;
const MAX_LINES = 20;

const run = (cmd, args, cwd = ROOT) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trim();
const lines = text => text.split('\n').filter(Boolean);

// Other people's text goes into our commit and pull request: "fixes #3" would close our
// issue 3 and "@name" would notify a stranger.
const clean = text => text.replace(/ ?\(#\d+\)/g, '').replace(/#(?=\d)/g, '').replace(/@(?=\w)/g, '').replace(/[`<>[\]]/g, '').slice(0, 120);

let failed = false;
function fail(names, message) {
  failed = true;
  console.error(`ERROR: ${names} - ${message}`);
}

function pinnedRepos() {
  const repos = new Map();
  for (const { name, source, skills = [] } of JSON.parse(fs.readFileSync(path.join(ROOT, CATALOGUES[0]), 'utf8')).plugins) {
    if (typeof source === 'string') continue; // our own plugin
    if (!source.sha) { fail(name, 'the source has no "sha": pin it to a commit'); continue; }
    const key = `${source.url} ${source.sha}`;
    const repo = repos.get(key) || { url: source.url, sha: source.sha, ref: source.ref, folder: source.path || '', plugins: [], paths: new Set() };
    repo.plugins.push(name);
    if (source.path) repo.paths.add(source.path); // only this folder is installed
    else [...PLUGIN_PATHS, ...skills.map(p => p.replace(/^\.\//, ''))].forEach(p => repo.paths.add(p));
    repos.set(key, repo);
  }
  return [...repos.values()];
}

// "skill-v4.13.20" -> prefix "skill-v", numbers [4, 13, 20]. Test versions such as v3.0.0-beta.1 do not match.
function parseTag(tag) {
  const match = /^(.*?)(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return match && { tag, prefix: match[1], numbers: match.slice(2).map(Number) };
}

// Releases the author calls ready: no drafts, no pre-releases.
function readyReleases(url) {
  const name = new URL(url).pathname.replace(/^\/|\.git$/g, '');
  return lines(run('gh', ['api', '--paginate', `repos/${name}/releases?per_page=100`, '--jq', '.[] | select((.draft or .prerelease) | not) | .tag_name']));
}

function newestRelease(ref, tags) {
  const current = parseTag(ref);
  if (!current) throw new Error(`cannot read a version from the release name "${ref}"`);
  const compare = (a, b) => a.numbers.map((n, i) => n - b.numbers[i]).find(Boolean) || 0;
  return tags.map(parseTag).filter(t => t && t.prefix === current.prefix).reduce((a, b) => (compare(b, a) > 0 ? b : a), current).tag;
}

function findUpdate(repo, dir) {
  // Commits and folder lists only: file contents are not needed and never run.
  run('git', ['clone', '--quiet', '--filter=blob:none', '--no-checkout', repo.url, dir]);
  const git = (...args) => run('git', args, dir);
  let latest;
  let release;
  if (repo.ref) {
    const commitOf = tag => git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`);
    if (commitOf(repo.ref) !== repo.sha) throw new Error(`release ${repo.ref} does not point to the pinned commit ${repo.sha}: the author moved it or the pin is wrong, look at the repo by hand`);
    release = newestRelease(repo.ref, readyReleases(repo.url));
    latest = commitOf(release);
  } else {
    latest = git('rev-parse', 'HEAD');
  }
  if (latest === repo.sha) return null;
  if (!repo.ref) {
    try {
      git('merge-base', '--is-ancestor', repo.sha, latest);
    } catch {
      throw new Error(`pinned commit ${repo.sha} is not in the history of the main branch any more: the author rewrote it, look at the repo by hand`);
    }
  }
  const range = `${repo.sha}..${latest}`;
  // A release at the repo root is shown in full: its plugin folders may link to files elsewhere in the repo.
  const paths = repo.ref && !repo.folder ? ['.'] : [...repo.paths];
  const files = lines(git('diff', '--raw', '--no-renames', range, '--', ...paths))
    .map(line => { // ":100644 100755 <old> <new> M<tab>path"; mode 100755 is an executable file
      const [info, file] = line.split('\t');
      const [oldMode, newMode, , , status] = info.slice(1).split(' ');
      return { status, file, program: CODE.test(file) || oldMode === '100755' || newMode === '100755' };
    });
  if (!files.length && !release) return null;
  const commits = lines(git('log', '--no-merges', '--date=short', '--format=%ad %s', range, '--', ...paths));
  const versionAt = commit => {
    try { return JSON.parse(git('show', `${commit}:${path.posix.join(repo.folder, '.claude-plugin/plugin.json')}`)).version || ''; } catch { return ''; } // no version of its own
  };
  const version = versionAt(latest);
  return { latest, release, files, commits, version, sameVersion: version !== '' && version === versionAt(repo.sha) };
}

function list(items) {
  const shown = items.slice(0, MAX_LINES).map(item => `- ${item}`);
  if (items.length > MAX_LINES) shown.push(`- and ${items.length - MAX_LINES} more`);
  return shown.join('\n');
}

function describe(repo, update) {
  const web = repo.url.replace(/\.git$/, '');
  const names = repo.plugins.join(' and ');
  const word = { A: 'new', D: 'removed' };
  const show = files => list(files.map(f => `${clean(f.file)}${word[f.status] ? ` (${word[f.status]})` : ''}`));
  const auto = update.files.filter(f => STARTS_ALONE.test(f.file));
  const code = update.files.filter(f => !auto.includes(f) && f.program);
  const rest = update.files.length - auto.length - code.length;

  // In a release title the tag is the version: the author's plugin.json may lag behind.
  const title = `Update ${names} to ${update.release || update.latest.slice(0, 7)}${update.version && !update.release ? ` (${names} ${clean(update.version)})` : ''}`;
  const parts = [
    update.release
      ? `The author published ${update.release}, and the pin on ${repo.ref} keeps it out\nuntil someone has looked at it. Merge to take it, close to skip it.`
      : 'The author published new commits, and the pin keeps them out until\nsomeone has looked at them. Merge to take them, close to skip them.',
    `All changes: ${web}/compare/${repo.sha.slice(0, 12)}...${update.latest.slice(0, 12)}`,
    ...(update.release ? [`Release notes: ${web}/releases/tag/${update.release}`] : []),
    `What the author did:\n${list(update.commits.map(clean))}`,
  ];
  if (auto.length) parts.push(`Read first, these can start something without being asked (hooks, servers, manifest):\n${show(auto)}`);
  if (code.length) parts.push(`Read too, these are programs the plugin runs:\n${show(code)}`);
  if (rest) parts.push(`Instructions, pictures and other files changed: ${rest}`);
  if (update.sameVersion) {
    parts.push(`The author kept version ${clean(update.version)}, so Claude Code does not update copies that\nare already installed: uninstall the plugin and install it again.`);
  }
  return { title, body: parts.join('\n\n') };
}

function openPullRequest(repo, update, { title, body }) {
  const slug = repo.url.replace(/\.git$/, '').split('/').slice(-2).join('-').toLowerCase();
  const prefix = `feature/update-${slug}-`;
  const branch = prefix + update.latest.slice(0, 12);
  const base = process.env.GITHUB_REF_NAME || 'main';
  const pulls = state => JSON.parse(run('gh', ['pr', 'list', '--state', state, '--limit', '1000', '--json', 'headRefName,url']));

  const waiting = pulls('open').find(pr => pr.headRefName.startsWith(prefix));
  if (waiting) return `waits for an answer: ${waiting.url}`;
  const earlier = pulls('all').find(pr => pr.headRefName === branch);
  if (earlier) return `was already answered: ${earlier.url}`;

  // The branch is there without a pull request when an earlier run stopped halfway.
  if (!run('git', ['ls-remote', '--heads', 'origin', branch])) {
    const start = run('git', ['rev-parse', 'HEAD']);
    try {
      run('git', ['switch', '--quiet', '-C', branch]);
      for (const file of CATALOGUES) {
        const full = path.join(ROOT, file);
        const catalogue = JSON.parse(fs.readFileSync(full, 'utf8'));
        for (const { source } of catalogue.plugins) {
          if (source.url !== repo.url || source.sha !== repo.sha) continue;
          source.sha = update.latest;
          if (update.release) source.ref = update.release;
        }
        fs.writeFileSync(full, `${JSON.stringify(catalogue, null, 2)}\n`);
      }
      run('git', ['commit', '--quiet', '-m', title, '-m', body, '--', ...CATALOGUES]);
      run('git', ['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`]);
    } finally {
      run('git', ['switch', '--quiet', '--force', '--detach', start]);
    }
  }
  const url = run('gh', ['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body', body,
    '--assignee', process.env.GITHUB_REPOSITORY_OWNER || '@me']);
  // GitHub starts no checks for a pull request opened by a workflow, so start them here.
  run('gh', ['workflow', 'run', 'validate.yml', '--ref', branch]);
  return `opened ${url}`;
}

for (const repo of pinnedRepos()) {
  const names = repo.plugins.join(', ');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'update-pins-'));
  try {
    const update = findUpdate(repo, dir);
    if (!update) { console.log(`${names}: nothing new`); continue; }
    const text = describe(repo, update);
    console.log(DRY_RUN ? `${names}: would open\n\n${text.title}\n\n${text.body}\n` : `${names}: ${openPullRequest(repo, update, text)}`);
  } catch (err) {
    // One author's broken repo must not hide the updates of the others.
    fail(names, (err.stderr || err.message).toString().trim());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (failed) process.exit(1);
