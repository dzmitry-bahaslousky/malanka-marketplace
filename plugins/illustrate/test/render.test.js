'use strict';

// The renderer's own rules. Drawing itself needs @resvg/resvg-js and is skipped without it.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'skills', 'illustrate', 'scripts', 'render.mjs');
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'illustrate-'));
const run = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" width="120" height="60">${body}</svg>`;

function picture(body) {
  const file = path.join(folder(), 'a.svg');
  fs.writeFileSync(file, svg(body));
  return file;
}

test('says how to use it, and what is wrong with the arguments', () => {
  assert.match(run([]).stderr, /Usage/);
  const file = picture('');
  assert.match(run([file, '--width', 'wide']).stderr, /whole number/);
  assert.match(run([file, '--out', file]).stderr, /must not be the picture itself/);
  assert.match(run([path.join(folder(), 'none.svg')]).stderr, /Not found/);
});

test('refuses images from the network and names a missing one', () => {
  const remote = run([picture('<image href="https://example.com/a.png"/>')]);
  assert.strictEqual(remote.status, 1);
  assert.match(remote.stderr, /links to https/);
  assert.match(run([picture('<image href="none.png"/>')]).stderr, /Image not found/);
});

test('without the package it prints the install command and installs nothing', t => {
  const home = folder();
  const result = run([picture('<rect width="9" height="9"/>')], { HOME: home, USERPROFILE: home });
  if (result.status === 0) return t.skip('the package is installed next to the plugin');
  assert.strictEqual(result.status, 2);
  assert.match(result.stderr, /npm install --prefix/);
  assert.deepStrictEqual(fs.readdirSync(home), []);
});

test('draws at the asked width, with a local image inside', t => {
  const file = picture('<rect width="120" height="60" fill="#fff"/><image href="p.png" width="60" height="60"/>');
  fs.writeFileSync(path.join(path.dirname(file), 'p.png'), Buffer.from(PIXEL, 'base64'));
  const result = run([file, '--width', '240']);
  if (result.status === 2) return t.skip('@resvg/resvg-js is not installed');
  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(result.stdout, /240 x 120/);
  const png = fs.readFileSync(file.replace('.svg', '-240.png'));
  assert.strictEqual(png.readUInt32BE(16), 240);
});
