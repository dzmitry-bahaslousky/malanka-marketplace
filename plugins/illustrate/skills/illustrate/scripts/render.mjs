#!/usr/bin/env node
// Turns an SVG into a PNG, so that the picture can be looked at and used where SVG is not.
// Usage: node render.mjs <picture.svg> [--width 900] [--out picture.png]
// Local images inside the SVG are included. Needs @resvg/resvg-js, no browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const CACHE = path.join(os.homedir(), '.cache', 'illustrate');
const PACKAGE = '@resvg/resvg-js@2';
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

function stop(message, code) {
  console.error(message);
  process.exit(code);
}

function parse(argv) {
  const options = { width: 0, out: '' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--width') options.width = Number(argv[++i]);
    else if (argv[i] === '--out') options.out = argv[++i] || '';
    else if (!options.file) options.file = argv[i];
    else stop(`Unknown argument: ${argv[i]}`, 1);
  }
  if (!options.file) stop('Usage: node render.mjs <picture.svg> [--width 900] [--out picture.png]', 1);
  if (!Number.isInteger(options.width) || options.width < 0 || options.width > 8000) stop('--width must be a whole number up to 8000', 1);
  options.out ||= options.file.replace(/\.svg$/i, '') + (options.width ? `-${options.width}` : '') + '.png';
  if (path.resolve(options.out) === path.resolve(options.file)) stop('--out must not be the picture itself', 1);
  return options;
}

function loadResvg() {
  for (const from of [import.meta.url, path.join(CACHE, 'package.json')]) {
    try { return createRequire(from)('@resvg/resvg-js').Resvg; } catch { /* try the next place */ }
  }
  return stop(`Missing package. Install it once (MPL-2.0, a few MB, only into ${CACHE}):\n  npm install --prefix "${CACHE}" ${PACKAGE}`, 2);
}

// The renderer does not open files named in the SVG: put them in as data.
function includeImages(svg, folder) {
  return svg.replace(/(<image\b[^>]*?\b(?:xlink:)?href=)(["'])(.*?)\2/gs, (whole, start, quote, href) => {
    if (/^data:/i.test(href)) return whole;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return stop(`The picture links to ${href}. Save the image next to it and use the file name.`, 1);
    const file = path.resolve(folder, href);
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!type) stop(`Cannot include ${href}: use PNG, JPEG, GIF or WebP`, 1);
    if (!fs.existsSync(file)) stop(`Image not found: ${file}`, 1);
    return `${start}${quote}data:${type};base64,${fs.readFileSync(file).toString('base64')}${quote}`;
  });
}

// Without this, "sans-serif" becomes a serif font on a Linux machine that has no Arial.
function systemFont(kind) {
  const found = spawnSync('fc-match', ['-f', '%{family[0]}', kind], { encoding: 'utf8' });
  return found.status === 0 ? found.stdout.trim() : '';
}

const options = parse(process.argv.slice(2));
if (!fs.existsSync(options.file)) stop(`Not found: ${options.file}`, 1);
const svg = includeImages(fs.readFileSync(options.file, 'utf8'), path.dirname(path.resolve(options.file)));
const Resvg = loadResvg();
const font = { loadSystemFonts: true };
for (const [option, kind] of [['sansSerifFamily', 'sans-serif'], ['serifFamily', 'serif'], ['monospaceFamily', 'monospace']]) {
  const family = systemFont(kind);
  if (family) font[option] = family;
}
if (font.sansSerifFamily) font.defaultFontFamily = font.sansSerifFamily;
try {
  const image = new Resvg(svg, {
    font,
    ...(options.width ? { fitTo: { mode: 'width', value: options.width } } : {}),
  }).render();
  fs.writeFileSync(options.out, image.asPng());
  console.log(`${options.out} (${image.width} x ${image.height})`);
} catch (error) {
  stop(`This SVG cannot be drawn: ${error.message || error}`, 1);
}
