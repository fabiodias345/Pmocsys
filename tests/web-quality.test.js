const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const webDir = path.join(__dirname, '..', 'apps', 'web');
const read = (name) => fs.readFileSync(path.join(webDir, name), 'utf8');

test('internal navigation points to real pages and exposes a mobile menu control', () => {
  const html = read('agenda.html');
  const access = read('access.js');
  assert.match(access, /href === '#relatorios'/);
  assert.match(access, /href === '#documentacao'/);
  assert.match(access, /data-menu-toggle/);
  assert.match(html, /class="topnav"/);
});

test('shared styles provide accessible focus and reduced-motion rules', () => {
  const css = read('shared.css');
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);
  assert.doesNotMatch(css, /outline\s*:\s*none\s*;/);
});

test('dynamic team photos reserve layout space and lazy-load', () => {
  const js = read('equipes.js');
  assert.match(js, /loading="lazy"/);
  assert.match(js, /width="/);
  assert.match(js, /height="/);
});

test('overview keeps its data blocks while exposing the approved visual layout hooks', () => {
  const html = read('dashboard.html');
  const css = read('dashboard.css');
  assert.match(html, /class="main overview-main"/);
  assert.match(html, /class="panel teams overview-panel"/);
  assert.match(html, /class="panel os overview-panel"/);
  assert.match(html, /overview-hospital-remote\.png/);
  assert.doesNotMatch(html, /class="banner-caption"/);
  assert.doesNotMatch(html, /class="promo-(left|right)"/);
  assert.match(css, /\.overview-main/);
  assert.match(css, /\.overview-team-list/);
  assert.match(css, /\.overview-stat-grid/);
  assert.doesNotMatch(css, /overflow:\s*hidden;\s*}/);
});
