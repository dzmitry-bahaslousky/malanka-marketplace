#!/usr/bin/env node
// Starts one part of the bundled Hindsight coding-agents runtime (runtime/, upstream
// @vectorize-io/hindsight-coding-agents) with this plugin's settings.
//
//   node run.js <sessionstart|prompt|stop|mcp>
//
// Settings come from the plugin's userConfig: Claude Code exports them to hooks as
// CLAUDE_PLUGIN_OPTION_<KEY>, and .mcp.json passes the same names to the MCP server.
// Everything except the token is written to a config file in the plugin's data folder;
// the token is passed only as an environment variable and never written to disk.

import { mkdirSync, writeFileSync, readFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RUNTIME = join(HERE, "..", "runtime");

export const ENTRIES = {
  sessionstart: "claude-sessionstart-hook.js",
  prompt: "claude-hook.js",
  stop: "claude-stop-hook.js",
  mcp: "mcp-server.js",
};

// The plugin's MCP server is registered by Claude Code as "plugin:hindsight:hindsight",
// so its tools are named mcp__plugin_hindsight_hindsight__<tool>.
export const MCP_SERVER_NAME = "plugin_hindsight_hindsight";

export const AUTO_INJECT_MODES = ["recall", "reflect", "pages", "none"];

function opt(env, key) {
  const v = env[`CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`];
  if (v === undefined) return "";
  const s = String(v).trim();
  // An option with no value can arrive as the unexpanded placeholder in .mcp.json.
  return s.startsWith("${user_config.") ? "" : s;
}

function list(value) {
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

function bool(value, fallback) {
  if (value === "") return fallback;
  return !["false", "0", "no", "off"].includes(value.toLowerCase());
}

/** Builds the runtime config (without the token) from the plugin options. */
export function buildConfig(env) {
  const apiUrl = opt(env, "api_url");
  const autoInject = opt(env, "auto_inject");
  const cfg = {
    serverMode: "self-hosted",
    apiUrl,
    mcpServerName: MCP_SERVER_NAME,
    autoInject: AUTO_INJECT_MODES.includes(autoInject) ? autoInject : "recall",
    retainSessions: bool(opt(env, "retain_sessions"), true),
    // Safe defaults: never rewrite the bank's own settings (missions), never spend model
    // usage on a codebase survey, never import git history, never update from npm.
    manageBankConfig: false,
    autoSeed: false,
    codebaseSurvey: false,
    gitIngest: "none",
    autoUpdate: false,
  };
  const bankId = opt(env, "bank_id");
  if (bankId) cfg.bankId = bankId;
  const tags = [];
  const agent = opt(env, "agent_name");
  if (agent) tags.push(`agent:${agent}`);
  // The runtime fills {gitProject} per session: the git repository's name, or the folder's
  // name outside a repository.
  if (bool(opt(env, "project_tags"), true)) tags.push("project:{gitProject}");
  if (tags.length) cfg.retainTags = tags;
  const sessionContext = list(opt(env, "session_context"));
  if (sessionContext.length) cfg.sessionContext = sessionContext;
  const folders = parseFolderContext(opt(env, "folder_context"));
  if (Object.keys(folders).length) {
    // A folder's section replaces the top-level list in the runtime, so it carries both.
    cfg.paths = Object.fromEntries(
      Object.entries(folders).map(([dir, extra]) => [dir, { sessionContext: [...sessionContext, ...extra] }])
    );
  }
  const retainContext = opt(env, "retain_context");
  if (retainContext) cfg.retainContext = retainContext;
  return cfg;
}

/**
 * Parses "~/projects/app=mental_model:app-rules,page:notes; ~/other=mental_model:x" into
 * { "~/projects/app": ["mental_model:app-rules", "page:notes"], "~/other": ["mental_model:x"] }.
 * The runtime expands "~" and matches a session's folder or any folder inside it; the longest
 * matching folder wins.
 */
export function parseFolderContext(value) {
  const out = {};
  for (const entry of value.split(";")) {
    const i = entry.indexOf("=");
    if (i < 0) continue;
    const dir = entry.slice(0, i).trim().replace(/\/+$/, "");
    const items = list(entry.slice(i + 1));
    if (dir && items.length) out[dir] = [...(out[dir] ?? []), ...items];
  }
  return out;
}

function dataDir(env) {
  return env.CLAUDE_PLUGIN_DATA || join(homedir(), ".hindsight", "claude-plugin");
}

function writeConfig(path, cfg) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const text = JSON.stringify(cfg, null, 2) + "\n";
  try {
    if (readFileSync(path, "utf8") === text) return;
  } catch {
    // not written yet
  }
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text, { mode: 0o600 });
  renameSync(tmp, path);
}

async function main() {
  const part = process.argv[2];
  const entry = ENTRIES[part];
  if (!entry) {
    process.stderr.write(`hindsight plugin: unknown part "${part}"\n`);
    return;
  }
  const env = process.env;
  const cfg = buildConfig(env);
  if (!cfg.apiUrl) {
    // Not configured yet: stay silent so a fresh install never blocks a session.
    if (part === "mcp") process.stderr.write("hindsight plugin: api_url is not set; run `claude plugin configure hindsight@malanka-marketplace`\n");
    return;
  }
  const configPath = join(dataDir(env), "coding-agent.json");
  writeConfig(configPath, cfg);
  env.HINDSIGHT_CONFIG = configPath;
  env.HINDSIGHT_MCP_HARNESS = "claude-code";
  const token = opt(env, "api_token");
  if (token) env.HINDSIGHT_API_TOKEN = token;
  // Upstream entry files start only when they are the script node was started with
  // (`process.argv[1] === their own path`), so present them as that.
  const file = join(RUNTIME, entry);
  process.argv[1] = file;
  await import(pathToFileURL(file).href);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    // A broken memory hook must never block the user's work.
    process.stderr.write(`hindsight plugin: ${e?.message ?? e}\n`);
    process.exitCode = 0;
  });
}
