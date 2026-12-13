#!/usr/bin/env node
// Screenshots for the "built → looked → criticised → fixed" loop. Desktop (1440) and phone (390).
//
//   node scripts/shoot.mjs <page.html> [outDir] [--states states.json] [--quick]
//
// Writes into outDir (default: <page>.shots/):
//   desktop-top.png            first screen, 1440×900
//   desktop-NN.png             the whole page cut into 1440×900 screens (read these, not one tall strip:
//                              a tall strip gets scaled down until the text is unreadable)
//   phone-top.png              first screen, 390×844 at 2× (what the owner sees on a phone)
//   phone-sheet-NN.png         the phone page cut into 390×844 screens, four per sheet
//   state-<name>-desktop.png   each interactive state from --states, desktop and phone
//   state-<name>-phone.png
//
// --quick: only desktop-top and phone-top (the fast mode's optional one-glance check).
//
// states.json: [{ "name": "demo-after-auth", "clip": "#ledger-demo", "do": [
//     { "click": "#btn-auth" }, { "range": ["#amount", 700] }, { "step": [0, 3] }, { "wait": 300 } ] }]
//   click: selector · range: [selector, value] (fires input) · step: [stepper index, step index] for a kit stepper
//   · scroll: selector · wait: ms. "clip" crops the shot to that element; without it the viewport is shot.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { arg, launch, settle } from "./lib.mjs";

const argv = process.argv.slice(2);
const positional = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--states");
const file = positional[0];
if (!file) { console.error("usage: node scripts/shoot.mjs <page.html> [outDir] [--states states.json] [--quick]"); process.exit(2); }
const path = resolve(file);
const outDir = resolve(positional[1] ?? path.replace(/\.html?$/i, ".shots"));
const quick = argv.includes("--quick");
const statesFile = arg(argv, "--states");
const states = statesFile ? JSON.parse(readFileSync(statesFile, "utf8")) : [];
const url = pathToFileURL(path).href;

// clear old shots, but keep what check.mjs wrote just before (auto-N-at-2s/6s.png, nojs-*.png)
if (existsSync(outDir)) for (const f of readdirSync(outDir)) if (!/^(auto-|nojs-)/.test(f)) rmSync(`${outDir}/${f}`, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const written = [];
const save = (name, png) => {
  const p = `${outDir}/${name}.png`;
  writeFileSync(p, png);
  written.push({ p, w: png.readUInt32BE(16), h: png.readUInt32BE(20), kb: Math.round(statSync(p).size / 1024) });
};

const VIEW = { desktop: { width: 1440, height: 900, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } };

async function open(browser, kind) {
  const v = VIEW[kind];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.scale, colorScheme: "light", isMobile: kind === "phone", hasTouch: kind === "phone" });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "load", timeout: 20000 });
  await settle(page);
  return { ctx, page, v };
}

/** The page as screens: scroll one viewport at a time, so sticky bars and lazy parts look as they do for a reader. */
async function tiles(page, v) {
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const shots = [];
  for (let y = 0; y < total; y += v.height) {
    await page.evaluate((top) => scrollTo(0, top), y);
    await page.waitForTimeout(120);
    shots.push(await page.screenshot());
    if (shots.length >= 40) break;
  }
  await page.evaluate(() => scrollTo(0, 0));
  return shots;
}

async function act(page, steps) {
  for (const s of steps ?? []) {
    if (s.click) await page.click(s.click);
    else if (s.range) await page.$eval(s.range[0], (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, s.range[1]);
    else if (s.step) await page.evaluate(([r, k]) => { const el = document.querySelectorAll(".ve-steps")[r].querySelector("input[type=range]"); el.value = k; el.dispatchEvent(new Event("input", { bubbles: true })); }, s.step);
    else if (s.scroll) await page.$eval(s.scroll, (el) => el.scrollIntoView({ block: "center" }));
    if (s.wait) await page.waitForTimeout(s.wait);
  }
  await page.waitForTimeout(350);
}

const browser = await launch();
try {
  for (const kind of ["desktop", "phone"]) {
    const { ctx, page, v } = await open(browser, kind);
    save(`${kind}-top`, await page.screenshot());
    if (!quick) {
      const shots = await tiles(page, v);
      if (kind === "desktop") shots.forEach((png, i) => save(`desktop-${String(i + 1).padStart(2, "0")}`, png));
      else {
        // four phone screens side by side: one image the model can still read
        const sheet = await ctx.newPage();
        for (let i = 0; i < shots.length; i += 4) {
          const group = shots.slice(i, i + 4);
          await sheet.setViewportSize({ width: 4 * 390 + 5 * 12, height: 844 + 24 });
          await sheet.setContent(`<body style="margin:0;background:#888;display:flex;gap:12px;padding:12px">${group.map((b) => `<img width="390" height="844" src="data:image/png;base64,${b.toString("base64")}">`).join("")}</body>`, { waitUntil: "load" });
          save(`phone-sheet-${String(i / 4 + 1).padStart(2, "0")}`, await sheet.screenshot({ scale: "css" }));
        }
        await sheet.close();
      }
      for (const st of states) {
        await act(page, st.do);
        const target = st.clip ? await page.$(st.clip) : null;
        if (st.clip && !target) { console.log(`  ⚠ state "${st.name}": nothing matches ${st.clip}`); continue; }
        if (target) await target.scrollIntoViewIfNeeded();
        save(`state-${st.name}-${kind}`, target ? await target.screenshot() : await page.screenshot());
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
for (const f of written) console.log(`shot ${f.p}  ${f.w}×${f.h}  ${f.kb} KB`);
