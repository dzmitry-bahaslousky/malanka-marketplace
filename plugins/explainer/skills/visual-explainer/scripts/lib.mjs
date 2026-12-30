// Shared helpers for the explain scripts: where the kit lives, where playwright-core comes from, and how to start Chrome.
//
// Environment (all optional):
//   EXPLAINER_CHROME         path to a Chrome / Chromium / chrome-headless-shell binary
//   EXPLAINER_LIBS           a folder with unpacked shared libraries (.so) the browser needs but the system lacks;
//                            every folder under it that holds .so files is put on LD_LIBRARY_PATH for the browser only
//   EXPLAINER_NODE_MODULES   a node_modules folder that holds playwright-core
import { existsSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SKILL = dirname(dirname(fileURLToPath(import.meta.url)));
export const KIT = join(SKILL, "kit");
/** Where `npm install` puts playwright-core when the skill folder itself is read-only (an installed plugin's cache). */
export const DEPS = join(homedir(), ".cache", "visual-explainer");

/** Picture files that a page can hold. */
export const IMAGE_TYPES = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

const SYSTEM = [
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
];

/** Browsers that `npx playwright install` left in its cache, newest first; the headless shell first (it needs fewer libraries). */
function playwrightCache() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(root)) return [];
  const rev = (d) => Number(d.split("-").pop()) || 0;
  const dirs = readdirSync(root).sort((a, b) => rev(b) - rev(a));
  const found = [];
  for (const d of dirs.filter((x) => x.startsWith("chromium_headless_shell-"))) found.push(join(root, d, "chrome-headless-shell-linux64", "chrome-headless-shell"));
  for (const d of dirs.filter((x) => /^chromium-\d+$/.test(x))) found.push(join(root, d, "chrome-linux64", "chrome"));
  return found;
}

export function chromePath() {
  const list = [process.env.EXPLAINER_CHROME, ...SYSTEM, ...playwrightCache()];
  const found = list.find((p) => p && existsSync(p));
  if (!found) throw new Error("No Chrome found. Install Google Chrome, or run `npx playwright install chromium-headless-shell`, or set EXPLAINER_CHROME=/path/to/chrome");
  return found;
}

/** The environment for the browser process: LD_LIBRARY_PATH extended with EXPLAINER_LIBS. */
export function browserEnv() {
  const libs = process.env.EXPLAINER_LIBS;
  if (!libs || !existsSync(libs)) return undefined;
  const dirs = new Set();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.so(\.|$)/.test(e.name)) dirs.add(d);
    }
  };
  walk(libs);
  const path = [...dirs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  return { ...process.env, LD_LIBRARY_PATH: path };
}

/** playwright-core from: EXPLAINER_NODE_MODULES, the skill folder, or ~/.cache/visual-explainer. null when none has it. */
export async function loadPlaywright() {
  const places = [process.env.EXPLAINER_NODE_MODULES && dirname(process.env.EXPLAINER_NODE_MODULES), SKILL, DEPS].filter(Boolean);
  for (const base of places) {
    try {
      const req = createRequire(join(base, "package.json"));
      const entry = req.resolve("playwright-core");
      return await import(pathToFileURL(entry).href);
    } catch { /* next place */ }
  }
  return null;
}

export const SETUP_HINT = `playwright-core is not installed. Run once: npm install --prefix "${DEPS}" playwright-core  (or set EXPLAINER_NODE_MODULES to a node_modules folder that has it)`;

/** Starts headless Chrome through playwright-core. No Playwright browser download is needed when a Chrome is found. */
export async function launch() {
  const pw = await loadPlaywright();
  if (!pw) throw new Error(SETUP_HINT);
  const chromium = pw.chromium ?? pw.default?.chromium;
  return chromium.launch({
    executablePath: chromePath(),
    env: browserEnv(),
    // --no-sandbox: Chrome's sandbox does not start in containers, under WSL or without user namespaces
    args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
  });
}

/** Waits until fonts are in, at most 5 s, then a short settle. */
export async function settle(page, ms = 400) {
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]));
  await page.waitForTimeout(ms);
}

export const arg = (argv, name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};

export const exists = (p) => existsSync(p) && statSync(p).size > 0;
