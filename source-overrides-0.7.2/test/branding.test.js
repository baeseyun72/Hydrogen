'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('package and installer identity use Hydrogen', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.name, 'hydrogen-browser');
  assert.equal(pkg.version, '0.7.2');
  assert.equal(pkg.build.productName, 'Hydrogen');
  assert.equal(pkg.build.appId, 'com.hydrogen.browser');
  assert.equal(pkg.build.mac.icon, 'assets/icon.icns');
  assert.equal(pkg.build.win.icon, 'assets/icon.ico');
  assert.equal(pkg.build.linux.icon, 'assets/icon.png');
});

test('all platform icon assets are present and non-empty', () => {
  for (const file of [
    'assets/source-icon.webp',
    'assets/icon.png',
    'assets/icon-ui.png',
    'assets/favicon.png',
    'assets/icon.ico',
    'assets/icon.icns'
  ]) {
    const stat = fs.statSync(path.join(root, file));
    assert.ok(stat.isFile() && stat.size > 100, `${file} should exist and contain image data`);
  }
  const icns = fs.readFileSync(path.join(root, 'assets/icon.icns'));
  assert.equal(icns.toString('ascii', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
});

test('main process and preload bridge expose Hydrogen identity', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  assert.match(main, /app\.setName\('Hydrogen'\)/);
  assert.match(main, /title: 'Hydrogen'/);
  assert.match(main, /com\.hydrogen\.browser/);
  assert.match(preload, /exposeInMainWorld\('hydrogen'/);
  assert.doesNotMatch(preload, /exposeInMainWorld\('solivane'/i);
});

test('browser chrome displays supplied Hydrogen icon and current name', () => {
  const html = read('src/renderer/index.html');
  const app = read('src/renderer/app.js');
  assert.match(html, /<title>Hydrogen<\/title>/);
  assert.match(html, /\.\.\/\.\.\/assets\/icon-ui\.png/);
  assert.match(html, /\.\.\/\.\.\/assets\/favicon\.png/);
  assert.match(html, /class="brand-name">hydrogen</);
  assert.match(app, /window\.hydrogen\./);
  assert.match(app, /appVersion = await window\.hydrogen\.getVersion\(\)/);
  assert.match(app, /Hydrogen \$\{appVersion/);
  assert.match(html, /id="theme-mode"/);
  assert.match(html, /id="search-engine"/);
  assert.match(html, /id="new-private-tab"/);
  assert.match(html, /id="new-private-tab-menu"/);
  assert.match(html, /not Tor/i);
  assert.match(app, /searchURL/);
  assert.match(app, /tab\.private/);
  assert.doesNotMatch(app, /window\.solivane\./i);
});

test('legacy data identifiers are retained for profile continuity', () => {
  const main = read('src/main.js');
  const app = read('src/renderer/app.js');
  assert.match(main, /persist:tern-main-profile/);
  assert.match(main, /'Tern Browser'/);
  assert.match(app, /tern\.browser\.state\.v1/);
});
