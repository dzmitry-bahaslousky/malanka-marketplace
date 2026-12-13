#!/usr/bin/env node
// Self-test (a) of SKILL.md section 0: what is left of a page when every diagram, picture and demo
// is removed. Writes <name>.text.md next to the page and prints its size.
//   node scripts/textonly.mjs <page.html> [out.md]
// Kept: headings, paragraphs, lists, tables, the answers inside <details>.
// Also kept: the written step captions and captions of a figure.
// Removed: <figure>, <svg>, <canvas>, <img>, [data-demo], kit flow tags, the stepper player, nav, scripts.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, settle } from "./lib.mjs";

const [input, outArg] = process.argv.slice(2);
if (!input) { console.error("usage: textonly.mjs <page.html> [out.md]"); process.exit(2); }
const file = resolve(input), out = outArg ? resolve(outArg) : file.replace(/\.html?$/i, ".text.md");

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(pathToFileURL(file).href);
await settle(page);
const result = await page.evaluate(() => {
  const gone = "figure, svg, canvas, img, picture, video, [data-demo], ve-flow, .ve-player, nav, script, style, noscript";
  // the written captions of a stepped figure are text, not drawing: lift them out before the figure goes
  for (const fig of document.querySelectorAll("figure")) {
    const keep = document.createElement("div");
    for (const li of fig.querySelectorAll(".ve-cap li")) { const p = document.createElement("p"); p.textContent = `${li.dataset.n ?? ""}. ${li.textContent.trim()}`; keep.append(p); }
    for (const c of fig.querySelectorAll("figcaption, .path-notes p")) { const p = document.createElement("p"); p.textContent = c.textContent.trim(); keep.append(p); }
    fig.before(keep);
  }
  const removed = document.querySelectorAll(gone).length;
  for (const el of document.querySelectorAll(gone)) el.remove();
  for (const d of document.querySelectorAll("details")) d.open = true;
  const lines = [];
  const walk = (el) => {
    for (const node of el.children) {
      const tag = node.tagName.toLowerCase();
      const text = node.innerText?.replace(/\s+\n/g, "\n").trim();
      if (!text) continue;
      if (/^h[1-6]$/.test(tag)) lines.push(`${"#".repeat(+tag[1])} ${text.replace(/\n+/g, " ")}`);
      else if (tag === "p" || tag === "summary" || tag === "blockquote" || tag === "figcaption") lines.push(text.replace(/\n+/g, " "));
      else if (tag === "ul" || tag === "ol") [...node.children].forEach((li, i) => lines.push(`${tag === "ol" ? `${i + 1}.` : "-"} ${li.innerText.replace(/\s*\n+\s*/g, " ").trim()}`));
      else if (tag === "table") for (const tr of node.querySelectorAll("tr")) lines.push(`| ${[...tr.children].map((c) => c.innerText.replace(/\s*\n+\s*/g, " ").trim()).join(" | ")} |`);
      else if (tag === "dl") for (const c of node.children) lines.push(`${c.tagName === "DT" ? "**" + c.innerText.trim() + "**" : c.innerText.replace(/\s*\n+\s*/g, " ").trim()}`);
      else walk(node);
    }
  };
  walk(document.querySelector("main") ?? document.body);
  return { removed, lines };
});
await browser.close();

const text = result.lines.join("\n\n") + "\n";
writeFileSync(out, text);
const words = text.split(/\s+/).filter(Boolean).length;
console.log(`✓ ${out}  ${words} words left after removing ${result.removed} figure/demo element(s)`);
console.log("  Read it alone: does it say why the thing exists, what it gives and what it consists of?");
