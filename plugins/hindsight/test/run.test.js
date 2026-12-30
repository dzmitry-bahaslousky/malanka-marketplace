'use strict';

// Tests the wrapper that starts the bundled Hindsight runtime. The runtime itself is
// upstream code; here it only runs against a closed port, so no server is needed.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const RUN = path.join(__dirname, '..', 'scripts', 'run.js');
const load = () => import(pathToFileURL(RUN).href);

function options(values) {
  const env = {};
  for (const [k, v] of Object.entries(values)) env[`CLAUDE_PLUGIN_OPTION_${k.toUpperCase()}`] = v;
  return env;
}

test('maps the plugin options to the runtime config', async () => {
  const { buildConfig } = await load();
  const cfg = buildConfig(options({
    api_url: 'http://127.0.0.1:8888',
    api_token: 'hs_secret',
    bank_id: 'shared',
    agent_name: 'claude-home',
    session_context: 'mental_model:owner-rules, page:notes',
    auto_inject: 'reflect',
    retain_context: 'Worker on the home server',
    retain_sessions: 'false',
  }));
  assert.strictEqual(cfg.apiUrl, 'http://127.0.0.1:8888');
  assert.strictEqual(cfg.bankId, 'shared');
  assert.deepStrictEqual(cfg.retainTags, ['agent:claude-home', 'project:{gitProject}']);
  assert.deepStrictEqual(cfg.sessionContext, ['mental_model:owner-rules', 'page:notes']);
  assert.strictEqual(cfg.autoInject, 'reflect');
  assert.strictEqual(cfg.retainContext, 'Worker on the home server');
  assert.strictEqual(cfg.retainSessions, false);
  assert.strictEqual(cfg.mcpServerName, 'plugin_hindsight_hindsight');
  assert.ok(!JSON.stringify(cfg).includes('hs_secret'), 'the token must not be in the config');
});

test('keeps the safe defaults whatever the options say', async () => {
  const { buildConfig } = await load();
  const cfg = buildConfig(options({ api_url: 'http://x' }));
  assert.strictEqual(cfg.manageBankConfig, false);
  assert.strictEqual(cfg.autoSeed, false);
  assert.strictEqual(cfg.codebaseSurvey, false);
  assert.strictEqual(cfg.gitIngest, 'none');
  assert.strictEqual(cfg.autoUpdate, false);
  assert.strictEqual(cfg.autoInject, 'recall');
  assert.strictEqual(cfg.retainSessions, true);
  assert.deepStrictEqual(cfg.retainTags, ['project:{gitProject}']);
  assert.ok(!('bankId' in cfg) && !('sessionContext' in cfg) && !('paths' in cfg));
});

test('treats an unexpanded ${user_config.*} placeholder and an unknown mode as unset', async () => {
  const { buildConfig } = await load();
  const cfg = buildConfig(options({
    api_url: 'http://x',
    bank_id: '${user_config.bank_id}',
    auto_inject: 'everything',
  }));
  assert.ok(!('bankId' in cfg));
  assert.strictEqual(cfg.autoInject, 'recall');
});

test('project_tags off leaves only the agent tag', async () => {
  const { buildConfig } = await load();
  assert.deepStrictEqual(buildConfig(options({ api_url: 'http://x', agent_name: 'a', project_tags: 'false' })).retainTags, ['agent:a']);
  assert.ok(!('retainTags' in buildConfig(options({ api_url: 'http://x', project_tags: 'false' }))));
});

test('parses folder_context entries', async () => {
  const { parseFolderContext } = await load();
  assert.deepStrictEqual(
    parseFolderContext(' ~/projects/clinic/ = mental_model:clinic, page:notes ; ~/garden=mental_model:garden;broken; ~/empty= '),
    { '~/projects/clinic': ['mental_model:clinic', 'page:notes'], '~/garden': ['mental_model:garden'] }
  );
  assert.deepStrictEqual(parseFolderContext(''), {});
});

test('a folder loads its own items on top of the session_context list', async () => {
  const { buildConfig } = await load();
  const cfg = buildConfig(options({
    api_url: 'http://x',
    session_context: 'mental_model:owner-rules',
    folder_context: '~/projects/clinic=mental_model:clinic-conventions',
  }));
  assert.deepStrictEqual(cfg.sessionContext, ['mental_model:owner-rules']);
  assert.deepStrictEqual(cfg.paths, {
    '~/projects/clinic': { sessionContext: ['mental_model:owner-rules', 'mental_model:clinic-conventions'] },
  });
});

function run(part, values, input = '{}') {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'hindsight-plugin-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hindsight-home-'));
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_PLUGIN_DATA: data, ...options(values) };
  const r = spawnSync(process.execPath, [RUN, part], { env, input, encoding: 'utf8', timeout: 30000 });
  return { r, data };
}

test('does nothing and exits 0 until api_url is set', () => {
  const { r, data } = run('prompt', {});
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
  assert.deepStrictEqual(fs.readdirSync(data), []);
});

test('writes the config privately, without the token, and exits 0 when the server is down', () => {
  const { r, data } = run('prompt', {
    api_url: 'http://127.0.0.1:9',
    api_token: 'hs_secret',
    bank_id: 'shared',
  }, JSON.stringify({ session_id: 't', prompt: 'hello', cwd: os.tmpdir(), hook_event_name: 'UserPromptSubmit' }));
  assert.strictEqual(r.status, 0, r.stderr);
  const file = path.join(data, 'coding-agent.json');
  const text = fs.readFileSync(file, 'utf8');
  assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
  assert.ok(!text.includes('hs_secret'));
  assert.strictEqual(JSON.parse(text).bankId, 'shared');
});

test('starts the MCP server and lists the memory tools', () => {
  const messages = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ];
  const { r } = run('mcp', { api_url: 'http://127.0.0.1:9', bank_id: 'shared' },
    messages.map((m) => JSON.stringify(m)).join('\n') + '\n');
  const replies = r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const list = replies.find((m) => m.id === 2);
  assert.ok(list, `no tools/list reply; stderr: ${r.stderr}`);
  const names = list.result.tools.map((t) => t.name);
  assert.ok(names.some((n) => n.startsWith('hindsight_')), names.join(', '));
});

test('ignores an unknown part', () => {
  const { r } = run('nonsense', { api_url: 'http://x' });
  assert.strictEqual(r.status, 0);
});

test('in Codex: options from the settings file, the Codex entry files, its own config', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hindsight-codex-'));
  const dir = path.join(root, '.config', 'malanka-marketplace');
  fs.mkdirSync(dir, { recursive: true });
  const plugin = path.join(__dirname, '..');
  const start = (part, input) => spawnSync('node', [RUN, part], {
    input, encoding: 'utf8', timeout: 30000,
    env: { PATH: process.env.PATH, HOME: root, PLUGIN_ROOT: plugin, PLUGIN_DATA: '/x/hindsight-market' },
  });
  assert.match(start('mcp', '').stderr, /api_url is not set; add it to .*hindsight\.json/);
  fs.writeFileSync(path.join(dir, 'hindsight.json'), JSON.stringify({ api_url: 'http://127.0.0.1:9', api_token: 'hs_secret', agent_name: 'codex' }));
  const result = start('prompt', JSON.stringify({ session_id: 's', cwd: root, prompt: 'hello there', hook_event_name: 'UserPromptSubmit' }));
  assert.strictEqual(result.status, 0);
  const text = fs.readFileSync(path.join(root, '.claude', 'plugins', 'data', 'hindsight-market', 'coding-agent-codex.json'), 'utf8');
  assert.match(text, /"agent:codex"/);
  assert.match(text, /"mcpServerName": "hindsight"/);
  assert.doesNotMatch(text, /hs_secret/);
});

test('the runtime has every entry file, for both tools', async () => {
  const { ENTRIES, CODEX_ENTRIES } = await load();
  for (const file of [...Object.values(ENTRIES), ...Object.values(CODEX_ENTRIES)]) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'runtime', file)), file);
  }
});
