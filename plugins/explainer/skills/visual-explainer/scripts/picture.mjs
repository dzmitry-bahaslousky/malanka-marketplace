#!/usr/bin/env node
// Shows one picture as the page will show it: at the width of a desktop column and of a phone, on the page's background.
//   node scripts/picture.mjs <picture.svg|png|jpg|webp> [--bg "#faf7f0"] [-o <picture>.look.png] [--send <picture>.png]
// --send also writes the picture alone as a sharp PNG, for a chat: most messengers do not show an SVG.
// Uses the browser of the page check, so no other package is needed to look at an SVG. READ the PNG it writes.
import { readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { arg, exists, IMAGE_TYPES, launch } from "./lib.mjs";

const argv = process.argv.slice(2);
const input = argv.find((a, i) => !a.startsWith("-") && !["-o", "--bg", "--send"].includes(argv[i - 1]));
if (!input) { console.error('usage: node scripts/picture.mjs <picture> [--bg "#ffffff"] [-o out.png] [--send picture.png]'); process.exit(2); }
const file = resolve(input), out = resolve(arg(argv, "-o") ?? file.replace(/\.[^.]+$/, "") + ".look.png");
if (!exists(file) || !statSync(file).isFile()) { console.error(`✗ picture not found: ${file}`); process.exit(2); }
const send = argv.includes("--send") ? resolve(arg(argv, "--send") ?? "") : null;
if (send && !/\.png$/i.test(send)) { console.error("--send needs the name of a .png file"); process.exit(2); }
if (send && send === out) { console.error("--send and -o must be different files"); process.exit(2); }
if (out === file || send === file) { console.error("the output must not be the picture itself"); process.exit(2); }

const type = IMAGE_TYPES[extname(file).toLowerCase()];
if (!type) { console.error("✗ not a picture: use SVG, PNG, JPEG, WebP or GIF"); process.exit(2); }

const DESKTOP = 900, PHONE = 358; // 358: a 390 px phone minus the page's margins
let browser;
try { browser = await launch(); } catch (e) { console.error(`✗ nobody has looked at this picture: ${e.message}`); process.exit(3); }
try {
  const page = await browser.newPage({ viewport: { width: DESKTOP + PHONE + 72, height: 100 }, deviceScaleFactor: send ? 2 : 1 });
  const bg = arg(argv, "--bg") ?? "#ffffff";
  await page.setContent('<body style="margin:0;padding:24px;display:flex;gap:24px;align-items:flex-start"></body>');
  const size = await page.evaluate(async ({ src, bg, widths }) => {
    document.body.style.background = bg;
    let first;
    for (const w of widths) {
      const img = document.createElement("img");
      img.style.cssText = `width:${w}px;height:auto;display:block;flex:none`;
      img.src = src;
      document.body.append(img);
      try { await img.decode(); } catch { return null; }
      first ??= [img.naturalWidth, img.naturalHeight];
    }
    return first;
  }, { src: `data:${type};base64,${readFileSync(file).toString("base64")}`, bg, widths: [DESKTOP, PHONE] });
  if (!size) { console.error("✗ the browser cannot draw this picture; for an SVG, check that it is valid XML (escaped & and <, closed tags)"); process.exitCode = 1; }
  else {
    await page.screenshot({ path: out, fullPage: true, scale: "css" });
    console.log(`✓ ${out}  ${size.join(" x ")}, shown at ${DESKTOP} and ${PHONE} px. Now look at it.`);
    if (send) { await page.locator("img").first().screenshot({ path: send }); console.log(`✓ ${send}  the picture alone, to attach to a chat`); }
  }
} finally { await browser.close(); }
