#!/usr/bin/env node
// Builds one self-contained page from a source, then (full mode) checks it and shoots it.
//
//   node scripts/build.mjs <name>.src.html [-o <name>.html] [--fast] [--no-check] [--states states.json] [--no-fonts] [--shots <dir>]
//
// Steps:
//   1. kit: kit/render.mjs (visual-explainer) inlines the kit CSS, script and SVG defs and expands <ve-flow>, <ve-bars>…
//      A source error (an unclosed tag, an unknown register, a too-long label) writes nothing.
//   2. fonts: every Google Fonts stylesheet is fetched and its woff2 files are written into the page as data: URIs,
//      only the alphabets the page uses (Latin, Cyrillic…). After this the page asks the network for nothing.
//      The page names its fonts with <meta name="explainer-fonts" content="family=Golos+Text:wght@400..700&family=…">;
//      without the meta it gets the kit register's fonts. A family that lacks the page's alphabet is reported.
//      Pictures in local files (<img src="scene.svg">, <image href="scene.png"> inside an SVG) are written into the page
//      too: the page is sent as one file. A missing file or an unknown type writes nothing.
//   3. lint: what can be told without a browser (emoji, demo count, sources section, hidden-until-scrolled content).
//   --no-check stops here (no browser at all).
//   4. check: scripts/check.mjs (kit check + HTML check at 1440 and 390). Text output only, about 6 s.
//   --fast stops here: the mechanical check runs, but no screenshots are taken or read.
//   5. shoot: scripts/shoot.mjs (desktop and phone screens, and the states from --states).
// Then the model READS the screenshots and the sheet, criticises, edits the source, and runs this again.
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { arg, IMAGE_TYPES, KIT } from "./lib.mjs";
import { inlineMotion } from "./motion.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flagsWithValue = ["-o", "--states", "--shots"];
const input = argv.find((a, i) => !a.startsWith("-") && !flagsWithValue.includes(argv[i - 1]));
if (!input) { console.error("usage: node scripts/build.mjs <name>.src.html [-o <name>.html] [--fast] [--states states.json] [--no-fonts] [--shots <dir>]"); process.exit(2); }
const output = resolve(arg(argv, "-o") ?? input.replace(/\.src(\.html?)$/i, "$1"));
if (output === resolve(input)) { console.error("name the source <name>.src.html, or pass -o <name>.html"); process.exit(2); }
const fast = argv.includes("--fast");
const t0 = Date.now();
const secs = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;

// ── 1. kit ──────────────────────────────────────────────────────────────────────────────────────────
const { renderPage, prepareRenderedHtml, reportLine } = await import(`${KIT}/render.mjs`);
const source = readFileSync(input, "utf8");
const result = renderPage(source, { root: dirname(resolve(input)) });
for (const w of result.warnings) console.log(`  ⚠ ${w}`);
for (const e of result.errors) console.log(`  ✗ ${e}`);
if (result.errors.length) { console.log(`✗ ${result.errors.length} source error(s); nothing written`); process.exit(1); }
if (!result.kit) console.log('  ⚠ no kit marker: add <link rel="stylesheet" href="kit.css" data-ve-kit> to <head> to get the kit');
let html = result.kit ? prepareRenderedHtml(result.html) : result.html;
try {
  html = inlineMotion(html, dirname(resolve(input)));
} catch (error) {
  console.error(`✗ ${error.message}; nothing written`);
  process.exit(1);
}

// The kit numbers figures as "Fig. N"; a page in another language gets its own word.
const FIG = { ru: "Рис.", uk: "Рис.", be: "Рыс.", de: "Abb.", fr: "Fig.", es: "Fig." };
const lang = source.match(/<html\b[^>]*\blang=["']?([a-z]{2})/i)?.[1]?.toLowerCase();
if (lang && FIG[lang]) html = html.replace(/(<span class="fig-n">|<a href="#[^"]+">)Fig\. (\d+)/g, (m, open, n) => `${open}${FIG[lang]}\u00a0${n}`);

// ── 1a. pictures ────────────────────────────────────────────────────────────────────────────────────
// Kept aside until the page is written: the alphabet search and the lint must not read megabytes of base64.
const HEAVY = 600 * 1024; // a page is opened from a messenger on a phone; the sample page weighs about 370 KB in all
const pictures = [], pictureErrors = [];
html = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<(?:img|image)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (tag, block) => {
  if (block || tag.startsWith("<!--")) return tag;
  return tag.replace(/(\s(?:src|(?:xlink:)?href)\s*=\s*)(?:"([^"]*)"|'([^']*)')/i, (whole, name, a, b) => {
    const href = (a ?? b).replace(/&amp;/g, "&");
    if (!href || /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href)) return whole;
    let path = href.replace(/[?#].*$/, "");
    try { path = decodeURIComponent(path); } catch { /* a plain % in the name */ }
    const file = resolve(dirname(resolve(input)), path), type = IMAGE_TYPES[extname(file).toLowerCase()];
    if (!type) { pictureErrors.push(`picture ${href}: use SVG, PNG, JPEG, WebP or GIF`); return whole; }
    if (!existsSync(file)) { pictureErrors.push(`picture not found: ${file}`); return whole; }
    const data = readFileSync(file);
    if (type === "image/svg+xml" && /<(?:image|use)\b[^>]*\bhref\s*=\s*["'](?!#|data:)/i.test(data.toString("utf8"))) pictureErrors.push(`picture ${href} points at another file, and a browser does not load that from inside an <img>; put the <svg> itself into the page, or use a PNG of it`);
    if (data.length > HEAVY) console.log(`  ⚠ picture ${href} is ${Math.round(data.length / 1024)} KB; make it smaller (1600 px wide is enough, JPEG or WebP for a painted scene)`);
    pictures.push(`data:${type};base64,${data.toString("base64")}`);
    return `${name}"ve-picture:${pictures.length - 1}"`;
  });
});
for (const e of pictureErrors) console.log(`  ✗ ${e}`);
if (pictureErrors.length) { console.log(`✗ ${pictureErrors.length} picture error(s); nothing written`); process.exit(1); }
if (pictures.length) console.log(`  pictures inlined: ${pictures.length} · ${Math.round(pictures.reduce((n, p) => n + p.length, 0) / 1024)} KB`);

// ── 2. fonts ────────────────────────────────────────────────────────────────────────────────────────
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");
const need = new Set(["latin"]);
if (/[Ѐ-ӿ]/.test(text)) need.add("cyrillic");
if (/[Ā-ɏ]/.test(text)) need.add("latin-ext");
if (/[Ͱ-Ͽ]/.test(text)) need.add("greek");

const own = html.match(/<meta\s+name=["']explainer-fonts["']\s+content=["']([^"']+)["']\s*\/?>/i);
if (own) {
  const kitLink = /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*" rel="stylesheet">/;
  const mine = `<link href="https://fonts.googleapis.com/css2?${own[1].replace(/&(?!amp;)/g, "&amp;")}&amp;display=swap" rel="stylesheet">`;
  html = kitLink.test(html) ? html.replace(kitLink, mine) : html.replace(/<\/head>/i, `${mine}\n</head>`);
}

async function inlineFonts() {
  const links = [...html.matchAll(/<link\b[^>]*href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"[^>]*>/g)];
  let bytes = 0;
  const families = new Map();
  for (const [tag, href] of links) {
    // Google writes one block per alphabet: /* cyrillic */ @font-face { … unicode-range … }.
    // It sometimes answers 200 with no such blocks; retry, and never pass a font-less page off as done.
    let blocks = [];
    for (let attempt = 1; attempt <= 3 && !blocks.length; attempt++) {
      const res = await fetch(href.replace(/&amp;/g, "&"), { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`Google Fonts answered ${res.status} for ${href.slice(0, 120)}`);
      const css = await res.text();
      blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)];
      if (!blocks.length && attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
    if (!blocks.length) throw new Error("Google Fonts answered three times without font blocks");
    const kept = [];
    for (const [, subset, block] of blocks) {
      const family = block.match(/font-family:\s*'([^']+)'/)?.[1] ?? "?";
      if (!families.has(family)) families.set(family, new Set());
      families.get(family).add(subset);
      if (!need.has(subset)) continue;
      const url = block.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
      if (!url) continue;
      const font = Buffer.from(await (await fetch(url)).arrayBuffer());
      bytes += font.length;
      kept.push(block.replace(url, `data:font/woff2;base64,${font.toString("base64")}`));
    }
    html = html.replace(tag, () => `<style data-explainer-fonts>\n${kept.join("\n")}\n</style>`);
  }
  html = html.replace(/<link rel="preconnect" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com"[^>]*>\n?/g, "");
  for (const [family, subsets] of families) {
    for (const s of need) if (!subsets.has(s)) console.log(`  ⚠ font "${family}" has no ${s} letters; that text will be drawn in a fallback font. Pick a family that covers the page's language.`);
  }
  return { n: links.length, bytes, families: [...families.keys()] };
}

if (!argv.includes("--no-fonts")) {
  try {
    const f = await inlineFonts();
    if (f.n) console.log(`  fonts inlined: ${f.families.join(", ")} · alphabets: ${[...need].join(", ")} · ${Math.round(f.bytes / 1024)} KB`);
  } catch (e) {
    console.log(`  ⚠ fonts not inlined (${e.message}); the page keeps its links to Google Fonts and needs the network for them`);
  }
}

// ── 3. lint (no browser) ────────────────────────────────────────────────────────────────────────────
const lint = [];
// A chat attachment shows one action. A full explanation still needs the entire ladder.
const shortScene = /<html\b[^>]*\sdata-ve-scene(?:\s|>)/i.test(source)
  && /<script data-ve-motion="[^"]+"><\/script>/.test(source)
  && !/data-rung=/.test(source);
const emoji = text.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu)?.filter((c) => !"✓✗✕✔".includes(c));
if (emoji?.length) lint.push(`emoji used as icons (${[...new Set(emoji)].join(" ")}); draw SVG or use words`);
const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
const demos = (markup.match(/\bdata-demo\b/g) ?? []).length, steppers = (markup.match(/class="[^"]*\bve-steps\b/g) ?? []).length;
if (shortScene && !demos) lint.push("a chat scene needs a data-demo container");
if (!shortScene && demos + steppers < 2) lint.push(`only ${demos} demo(s) marked data-demo and ${steppers} stepper(s); the floor is two things the reader can play with, or say on the page why not`);
if (!/class="[^"]*\bsources\b/.test(html)) lint.push('no <section class="sources">; name where the facts come from');
if (!/<html\b[^>]*\blang=/i.test(source)) lint.push("no lang on <html>; set it to the page's language");
if (/IntersectionObserver/.test(source) && /opacity:\s*0/.test(source)) lint.push("content may be hidden at opacity:0 until an IntersectionObserver fires; keep content visible by default");
if (/<h1[\s>]/.test(html) === false) lint.push("no <h1>");
const noAlt = (text.replace(/<!--[\s\S]*?-->/g, "").match(/<img\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi) ?? []).filter((t) => !/\salt\s*=\s*(?:"[^"]*\S[^"]*"|'[^']*\S[^']*')/i.test(t)).length;
if (noAlt) lint.push(`${noAlt} picture(s) without alt; say the idea of the picture in one sentence`);
const outside = [...new Set([...html.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))];
if (outside.length) lint.push(`the page loads from the network: ${outside.slice(0, 3).join(", ")}`);
// the essence ladder (SKILL.md section 0): rungs in order, no mechanics before the case, nothing named left hanging
{
  const want = ["why", "gives", "parts", "case"];
  const rungs = [...source.matchAll(/data-rung="([^"]+)"/g)].map((m) => ({ name: m[1], at: m.index }));
  const names = rungs.map((r) => r.name);
  if (!shortScene && names.join() !== want.join()) lint.push(`ladder: expected sections data-rung="${want.join('", "')}" once each in this order, found [${names.join(", ") || "none"}]`);
  const caseAt = rungs.find((r) => r.name === "case")?.at ?? -1;
  const stepAt = source.search(/class="[^"]*\bve-steps\b/);
  if (stepAt >= 0 && (caseAt < 0 || stepAt < caseAt)) lint.push("ladder: a stepped diagram stands before the case rung; mechanics come only after why / gives / parts");
  if (caseAt >= 0 && !/class="[^"]*\bone-case\b/.test(source.slice(caseAt))) lint.push('ladder: the case rung has no class="one-case" sentence saying it is one case, not the essence');
  const shown = new Set([...source.matchAll(/data-shows="([^"]+)"/g)].flatMap((m) => m[1].trim().split(/\s+/)));
  const parts = [...source.matchAll(/<[^>]*\bdata-part="([^"]+)"[^>]*>/g)];
  if (rungs.length && !parts.length) lint.push('ladder: no data-part marks; name the parts of the whole in the "parts" rung');
  for (const m of parts) if (!shown.has(m[1]) && !/data-scope="out"/.test(m[0])) lint.push(`completeness: part "${m[1]}" is named but never shown (data-shows="${m[1]}") and not marked data-scope="out"`);
  for (const id of shown) if (!parts.some((m) => m[1] === id)) lint.push(`completeness: data-shows="${id}" points at a part that is not named`);
}
// always alive, everywhere (SKILL.md section 8a): nothing may wait for a scroll or need a recent browser
{
  const own = source.replace(/<!--[\s\S]*?-->/g, "");
  const banned = [
    [/IntersectionObserver/, "IntersectionObserver (content or motion that waits for scrolling)"],
    [/animation-timeline|scroll-timeline|view-timeline/, "scroll-driven animation"],
    [/:has\(/, ":has() (Safari before 15.4 ignores the whole rule)"],
    [/color-mix\(|oklch\(|oklab\(|light-dark\(/, "color-mix()/oklch()/light-dark() (Safari before 16.2 drops the declaration; write the colour out)"],
    [/@container|@scope|@starting-style|anchor-name/, "a CSS at-rule newer than Safari 16"],
    [/structuredClone|\.findLast(Index)?\(|\.at\(|\.replaceAll\(|\?\?=|Object\.groupBy|\.toSorted\(/, "a JS API newer than Safari 15 (structuredClone, findLast, at, replaceAll, ??=, …)"],
    [/\(\?<[=!]/, "a regex lookbehind (Safari before 16.4 fails to parse the whole script)"],
    [/:hover[^{]*\{[^}]*(opacity|visibility|display)\s*:/, "content shown only on hover"],
  ];
  for (const [re, what] of banned) if (re.test(own)) lint.push(`always-alive: the page uses ${what}`);
}
for (const l of lint) console.log(`  ⚠ lint: ${l}`);

const temp = `${output}.${process.pid}.tmp`;
writeFileSync(temp, html.replace(/"ve-picture:(\d+)"/g, (m, i) => `"${pictures[i]}"`));
renameSync(temp, output);
console.log(`✓ ${output}  ${Math.round(statSync(output).size / 1024)} KB · built in ${secs()}`);
if (result.report) console.log(`  ${reportLine(result.report)}`);
if (argv.includes("--no-check")) { console.log("  no browser check, no screenshots"); process.exit(0); }

// ── 4. check ────────────────────────────────────────────────────────────────────────────────────────
const check = spawnSync(process.execPath, [join(here, "check.mjs"), output], { stdio: "inherit" });
console.log(`  check done at ${secs()}`);
if (fast) { console.log("  fast mode: mechanical check only. No page screenshots; say so when you deliver. Review each scene separately with picture.mjs."); process.exit(check.status ? 1 : 0); }

// ── 5. shoot ────────────────────────────────────────────────────────────────────────────────────────
const shotDir = arg(argv, "--shots") ?? output.replace(/\.html?$/i, ".shots");
const states = arg(argv, "--states");
spawnSync(process.execPath, [join(here, "shoot.mjs"), output, shotDir, ...(states ? ["--states", states] : [])], { stdio: "inherit" });
console.log(`  machine part of the full cycle done in ${secs()}. Now READ the screenshots in ${shotDir} and the sheet, then criticise and fix.`);
process.exit(check.status ? 1 : 0);
