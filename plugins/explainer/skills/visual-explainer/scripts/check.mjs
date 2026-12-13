#!/usr/bin/env node
// Mechanical layout check. It finds what a script can find, so the look-at-the-screenshot pass is spent on what only eyes can judge.
//
//   node scripts/check.mjs <page.html> [--no-kit] [--json]
//
// Two layers:
//   1. the kit's own check (kit/look.mjs, from visual-explainer): SVG labels under 12 px, SVG text that overlaps or runs
//      past its drawing, labels crossed by lines, headings sitting on what follows, every stepper step, script errors.
//      It also writes <page>.sheet.png — the contact sheet of figures and stepper steps.
//   2. this file's check of everything the kit does not look at — the hand-made HTML and the demos — at 1440 and 390:
//      ✗ sideways scroll, and which element causes it
//      ✗ text under 12 px
//      ✗ text clipped by its box (overflow hidden and content larger than the box)
//      ✗ text blocks that overlap each other
//      ✗ text that runs past the edge of the screen
//      ✗ an empty <canvas>, a broken image, an element with zero height that has content
//      ✗ script errors
//      ⚠ contrast under 4.5:1 (3:1 for large text), tap targets under 36 px on the phone,
//        requests to the network (the page is not self-contained), fonts named but not loaded
//   3. alive and robust: ✗ a stepped figure or demo that does not change by itself between 2 s and 6 s after load;
//      ✗ with scripts removed, text or diagram parts that are hidden, faint or empty. Writes auto-N-at-2s/6s.png, nojs-*.png.
// Exit code 1 when there is any ✗.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, settle, KIT } from "./lib.mjs";

const argv = process.argv.slice(2);
const file = argv.find((a) => !a.startsWith("--"));
if (!file) { console.error("usage: node scripts/check.mjs <page.html> [--no-kit] [--json]"); process.exit(2); }
const path = resolve(file), url = pathToFileURL(path).href;

// Runs in the page.
function inspectHtml(phone) {
  const errors = [], warnings = [];
  const vw = document.documentElement.clientWidth;
  const short = (s) => s.trim().replace(/\s+/g, " ").slice(0, 44);
  const where = (el) => {
    const sec = el.closest("section[id], figure[id], [id]");
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${[...el.classList].slice(0, 2).join(".")}` : ""}${sec && sec !== el ? ` in #${sec.id}` : ""}`;
  };
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // an ancestor that scrolls sideways on purpose (a wide table, a code block, a kit .frame) is not an overflow bug
  const scrolls = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if ((o === "auto" || o === "scroll") && n.scrollWidth > n.clientWidth) return true; } return false; };
  const clippedAway = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.overflow !== "visible" || cs.clipPath !== "none") { const r = n.getBoundingClientRect(), e = el.getBoundingClientRect(); if (e.right <= r.left || e.left >= r.right || e.bottom <= r.top || e.top >= r.bottom) return true; } } return false; };

  // elements that own text directly (HTML only; SVG text is the kit check's job when it sits in <main>, and ours otherwise)
  const owners = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || el.closest("script, style, noscript, template, svg, [aria-hidden='true'], option")) continue;
    seen.add(el);
    if (!visible(el) || clippedAway(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const box = { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
    owners.push({ el, box, text: short(el.textContent), cs: getComputedStyle(el) });
  }

  // 1. sideways scroll
  if (document.documentElement.scrollWidth > window.innerWidth + 1) {
    const culprits = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (!visible(el) || scrolls(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && !culprits.some((c) => c.contains(el))) culprits.push(el);
    }
    errors.push(`the page scrolls sideways (${document.documentElement.scrollWidth}px wide in a ${window.innerWidth}px window); widest: ${culprits.slice(0, 4).map((c) => `${where(c)} ends at ${Math.round(c.getBoundingClientRect().right)}px`).join("; ") || "not found"}`);
  }

  // 2. small text
  const small = owners.filter((o) => parseFloat(o.cs.fontSize) < 11.9);
  if (small.length) errors.push(`${small.length} text element(s) under 12px, smallest ${Math.min(...small.map((o) => parseFloat(o.cs.fontSize))).toFixed(1)}px: ${small.slice(0, 4).map((o) => `"${o.text}" (${where(o.el)})`).join("; ")}`);
  for (const t of document.querySelectorAll("svg text")) {
    if (t.closest("main") || !t.textContent.trim() || !visible(t)) continue;
    const m = t.getScreenCTM();
    if (m && parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b) < 11.9) { errors.push(`an SVG label outside <main> renders under 12px: "${short(t.textContent)}"`); break; }
  }

  // 3. clipped text
  for (const el of document.body.querySelectorAll("*")) {
    if (!visible(el) || el.closest("svg, script, style")) continue;
    const cs = getComputedStyle(el);
    const hidX = cs.overflowX === "hidden" || cs.overflowX === "clip", hidY = cs.overflowY === "hidden" || cs.overflowY === "clip";
    if (!hidX && !hidY) continue;
    if (!el.textContent.trim() || cs.textOverflow === "ellipsis") continue;
    const dx = el.scrollWidth - el.clientWidth, dy = el.scrollHeight - el.clientHeight;
    if ((hidX && dx > 2) || (hidY && dy > 2)) {
      // only when a text owner inside really sticks out
      const r = el.getBoundingClientRect();
      const out = owners.find((o) => el.contains(o.el) && (o.box.right > r.right + 2 || o.box.bottom > r.bottom + 2 || o.box.left < r.left - 2 || o.box.top < r.top - 2));
      if (out) errors.push(`text is clipped by its box: "${out.text}" inside ${where(el)}`);
    }
  }

  // 4a. text that sticks out of the box it sits in (a card, a button, a demo frame): the nearest ancestor with a border or its own background
  const boxed = (el) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) > 0 || (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.display !== "inline")) return n; } return null; };
  const stuck = new Set();
  for (const o of owners) {
    const b = boxed(o.el);
    if (!b || scrolls(o.el) || stuck.has(b) || getComputedStyle(o.el).position === "absolute") continue;
    const r = b.getBoundingClientRect();
    if (o.box.right > r.right + 1.5 || o.box.left < r.left - 1.5) { stuck.add(b); errors.push(`text sticks out of its box: "${o.text}" leaves ${where(b)} by ${Math.round(Math.max(o.box.right - r.right, r.left - o.box.left))}px`); }
  }

  // 4. text past the screen edge
  const clips = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const ox = getComputedStyle(n).overflowX; if (ox === "hidden" || ox === "clip") return true; } return false; };
  for (const o of owners) {
    if (scrolls(o.el) || clips(o.el)) continue;
    if (o.box.right > vw + 2 || o.box.left < -2) errors.push(`text runs past the screen edge: "${o.text}" (${where(o.el)}), ${Math.round(o.box.left)}…${Math.round(o.box.right)}px of ${vw}`);
  }

  // 5. overlapping text blocks (neither contains the other)
  const area = (b) => (b.right - b.left) * (b.bottom - b.top);
  const fixed = (e) => { for (let n = e; n; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === "fixed" || p === "sticky") return true; } return false; };
  const hits = [];
  for (let i = 0; i < owners.length && hits.length < 6; i++) for (let j = i + 1; j < owners.length; j++) {
    const a = owners[i], b = owners[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (x > 2 && y > 3 && x * y > 0.15 * Math.min(area(a.box), area(b.box))) {
      // inline siblings share a line box
      if (a.el.parentElement === b.el.parentElement && getComputedStyle(a.el).display.startsWith("inline") && getComputedStyle(b.el).display.startsWith("inline")) continue;
      // fixed and sticky chrome is checked by eye on the scrolled screenshots
      if (fixed(a.el) || fixed(b.el)) continue;
      hits.push(`"${a.text}" overlaps "${b.text}" (${where(a.el)} / ${where(b.el)})`);
      if (hits.length >= 6) break;
    }
  }
  errors.push(...hits.map((h) => `text overlap: ${h}`));

  // 6. empty canvas, broken image, collapsed box
  for (const c of document.querySelectorAll("canvas")) {
    if (!visible(c) || !c.width || !c.height) { errors.push(`a <canvas> has no size (${where(c)})`); continue; }
    try {
      const ctx = c.getContext("2d");
      if (!ctx) continue;
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let ink = false;
      for (let i = 3; i < d.length; i += 4 * 97) if (d[i] !== 0) { ink = true; break; }
      if (!ink) errors.push(`a <canvas> is empty on load (${where(c)}); draw its first frame without waiting for a click`);
    } catch { /* a WebGL canvas: looked at by eye */ }
  }
  for (const img of document.images) if (img.complete && !img.naturalWidth) errors.push(`a broken image: ${img.getAttribute("src")?.slice(0, 60)}`);
  for (const el of document.querySelectorAll("main section, main figure, [data-demo]")) {
    if (el.textContent.trim() && el.getBoundingClientRect().height < 4 && !el.closest("details:not([open])")) errors.push(`${where(el)} has content but no height`);
  }

  // 7. contrast (warning: gradients and images behind text are not measured)
  const parse = (c) => {
    let m = c.match(/^rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a: p[3] ?? 1 }; }
    m = c.match(/^color\(srgb ([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; }
    return null;
  };
  const lum = ({ r, g, b }) => { const f = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage !== "none" && n !== document.body && n !== document.documentElement) return null;
      const c = parse(cs.backgroundColor);
      if (!c) return null;
      if (c.a > 0) layers.push(c);
      if (c.a >= 1) break;
    }
    let out = { r: 1, g: 1, b: 1, a: 1 };
    for (const l of layers.reverse()) out = over(l, out);
    return out;
  };
  const low = [];
  for (const o of owners) {
    const fg = parse(o.cs.color), bg = bgOf(o.el);
    if (!fg || !bg || o.el.closest("[disabled]")) continue;
    const c = over(fg, bg), l1 = lum(c), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = parseFloat(o.cs.fontSize), big = size >= 24 || (size >= 18.5 && parseInt(o.cs.fontWeight, 10) >= 700);
    if (ratio < (big ? 3 : 4.5)) low.push({ ratio, s: `"${o.text}" ${ratio.toFixed(1)}:1 (${where(o.el)})` });
  }
  if (low.length) warnings.push(`${low.length} text element(s) under 4.5:1 contrast, worst: ${low.sort((a, b) => a.ratio - b.ratio).slice(0, 4).map((x) => x.s).join("; ")}`);

  // 8. tap targets on the phone
  if (phone) {
    const tiny = [...document.querySelectorAll("button, input, select, summary, [role=button]")].filter((el) => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width && r.height && (r.height < 36 || r.width < 36);
    });
    if (tiny.length) warnings.push(`${tiny.length} control(s) smaller than 36px on the phone: ${tiny.slice(0, 4).map((el) => `${where(el)} ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`).join("; ")}`);
  }

  // 9. fonts: letters a font cannot draw fall back silently, so report families that never loaded
  const fonts = [...new Set(owners.slice(0, 400).map((o) => o.cs.fontFamily.split(",")[0].trim().replace(/["']/g, "")))];
  const loaded = [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")))];
  const missing = fonts.filter((f) => !loaded.includes(f) && !/^(system-ui|sans-serif|serif|monospace|ui-monospace|Georgia|Segoe UI|Arial|Helvetica)$/i.test(f));
  if (missing.length) warnings.push(`font(s) named in CSS but not loaded, so a fallback is drawn: ${missing.join(", ")}`);

  return { errors, warnings, stats: { textElements: owners.length, fonts: loaded, demos: document.querySelectorAll("[data-demo]").length, steppers: document.querySelectorAll(".ve-steps").length } };
}

const report = { file: path, errors: [], warnings: [], stats: {} };

// layer 1: the kit's check
if (!argv.includes("--no-kit")) {
  const { lookAt } = await import(`${KIT}/look.mjs`);
  const looked = await lookAt(path);
  if (looked.skipped) report.warnings.push(`kit check skipped: ${looked.skipped}`);
  else {
    report.errors.push(...looked.problems.map((p) => `[kit] ${p}`));
    report.sheets = looked.sheets;
    report.stats.smallestSvgLabel = Object.fromEntries(Object.entries(looked.widths).map(([w, m]) => [w, m.smallest?.px ?? null]));
  }
}

// layer 2: the HTML check
const browser = await launch();
try {
  for (const [name, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: "light", reducedMotion: "reduce", isMobile: name === "phone", hasTouch: name === "phone" });
    const page = await ctx.newPage();
    const net = new Set();
    page.on("request", (r) => { if (/^https?:/.test(r.url())) net.add(new URL(r.url()).host); });
    page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource: net::/.test(m.text())) report.errors.push(`[${name}] console: ${m.text().slice(0, 200)}`); });
    page.on("pageerror", (e) => report.errors.push(`[${name}] script error: ${e.message.slice(0, 200)}`));
    await page.goto(url, { waitUntil: "load", timeout: 20000 });
    await settle(page);
    await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
    const r = await page.evaluate(inspectHtml, name === "phone");
    report.errors.push(...r.errors.map((e) => `[${name}] ${e}`));
    report.warnings.push(...r.warnings.map((w) => `[${name}] ${w}`));
    if (name === "desktop") {
      Object.assign(report.stats, r.stats);
      if (net.size) report.warnings.push(`the page asks the network for: ${[...net].join(", ")} — it is not fully self-contained`);
    }
    await ctx.close();
  }
  // layer 3: alive by itself, and complete without scripts (SKILL.md section 8a)
  {
    const shots = path.replace(/\.html?$/i, ".shots");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(shots, { recursive: true });
    // 3a. nobody touches the page: every stepped figure and every demo must have changed between 2 s and 6 s after load
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 20000 });
    const movers = await page.$$(".ve-steps, [data-demo]");
    const snap = () => page.evaluate(() => [...document.querySelectorAll(".ve-steps, [data-demo]")].map((el) => el.matches(".ve-steps")
      ? [...el.querySelectorAll("[data-s]")].map((p) => p.className.baseVal ?? p.className).join("|") + "#" + [...el.querySelectorAll(".ve-cap li")].findIndex((c) => !c.hidden)
      : el.innerText + "#" + [...el.querySelectorAll("[aria-pressed]")].map((b) => b.getAttribute("aria-pressed")).join("")));
    await page.waitForTimeout(2000);
    const first = await snap();
    for (let k = 0; k < movers.length; k++) await movers[k].screenshot({ path: `${shots}/auto-${k + 1}-at-2s.png` });
    await page.waitForTimeout(4000);
    const second = await snap();
    for (let k = 0; k < movers.length; k++) await movers[k].screenshot({ path: `${shots}/auto-${k + 1}-at-6s.png` });
    const stuck = first.map((v, k) => (v === second[k] ? k + 1 : 0)).filter(Boolean);
    if (stuck.length) report.errors.push(`[alive] figure/demo no. ${stuck.join(", ")} did not change by itself between 2 s and 6 s after load: it waits for a click, hover or scroll`);
    report.stats.selfRunning = `${movers.length - stuck.length}/${movers.length}`;
    await ctx.close();
    // 3b. scripts off (a file preview, a blocked script): the page must still be the finished picture, nothing blank
    const off = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light", javaScriptEnabled: false, deviceScaleFactor: 2 });
    const bare = await off.newPage();
    await bare.goto(url, { waitUntil: "load", timeout: 20000 });
    await bare.waitForTimeout(600);
    await bare.screenshot({ path: `${shots}/nojs-phone.png`, fullPage: true });
    for (const [k, el] of (await bare.$$(".ve-steps, [data-demo]")).entries()) await el.screenshot({ path: `${shots}/nojs-${k + 1}.png` });
    // with scripts off the page cannot be asked to inspect itself, so the same page is loaded with scripts on but the page's own scripts removed
    const probe = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
    const pp = await probe.newPage();
    await pp.route("**/*", async (route) => {
      if (route.request().resourceType() !== "document") return route.continue();
      const { readFileSync } = await import("node:fs");
      route.fulfill({ contentType: "text/html; charset=utf-8", body: readFileSync(path, "utf8").replace(/<script\b[\s\S]*?<\/script>/gi, "") });
    });
    await pp.goto(url, { waitUntil: "load", timeout: 20000 });
    const blank = await pp.evaluate(() => {
      const out = [];
      const faint = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === "none") return null; if (c.visibility === "hidden") return 0; o *= +c.opacity; } return o; };
      for (const t of document.querySelectorAll("main svg text, main p, main li, main h2, main h3, main td, main figcaption")) {
        if (t.closest("noscript") || !t.textContent.trim()) continue;
        const o = faint(t);
        if (o !== null && o < 0.6) out.push(`"${t.textContent.trim().slice(0, 30)}" is ${o === 0 ? "hidden" : "faint"}`);
      }
      for (const el of document.querySelectorAll("[data-demo] [id]")) if (!el.hidden && !el.matches("button, input") && !el.textContent.trim()) out.push(`#${el.id} in a demo is empty`);
      if (document.querySelectorAll("main svg path.ve-e, main svg line").length && [...document.querySelectorAll("main svg [data-s]")].some((e) => +getComputedStyle(e).opacity < 0.6)) out.push("parts of a stepped figure are dimmed");
      return out;
    });
    if (blank.length) report.errors.push(`[no-js] without scripts the page is not complete: ${[...new Set(blank)].slice(0, 6).join("; ")}${blank.length > 6 ? ` … (${blank.length})` : ""}`);
    report.stats.noScript = blank.length ? "incomplete" : "complete";
    await probe.close(); await off.close();
  }
} finally {
  await browser.close();
}

if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  for (const e of report.errors) console.log(`✗ ${e}`);
  for (const w of report.warnings) console.log(`⚠ ${w}`);
  console.log(`${report.errors.length ? "✗" : "✓"} check: ${report.errors.length} error(s), ${report.warnings.length} warning(s) · ${JSON.stringify(report.stats)}`);
  if (report.sheets?.length) console.log(`Look at: ${report.sheets.join(", ")}`);
}
process.exit(report.errors.length ? 1 : 0);
