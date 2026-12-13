'use strict';

// Static guards for renderer bugs that are hard to exercise without Electron.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '');

test('renderer never calls window.prompt(), which Electron does not implement', () => {
  const app = stripComments(read('src/renderer/app.js'));
  assert.doesNotMatch(app, /(^|[^.\w])prompt\(/m);
  assert.match(app, /async function createStack/);
  assert.match(app, /async function renameStack/);
  assert.match(app, /function showWorkspacePicker/);
});

test('deleting a workspace offers move, close and cancel as separate choices', () => {
  const app = read('src/renderer/app.js');
  assert.doesNotMatch(app, /confirm\(`Delete/);
  assert.match(app, /function removeWorkspace\(workspaceId, destination, closeTabs\)/);
  assert.match(app, /addPanelAction\(body, 'Cancel'/);
});

test('home button uses the selected search engine instead of a hard-coded site', () => {
  const app = read('src/renderer/app.js');
  assert.match(app, /home: \(\) => \{\s*\$\('#address'\)\.value = newTabURL\(\);/);
  assert.doesNotMatch(app, /value = 'https:\/\/www\.google\.com\/'/);
});

test('layout toggles are saved so they survive a restart', () => {
  const app = read('src/renderer/app.js');
  assert.match(app, /state\.verticalTabs = !state\.verticalTabs; renderTabs\(\); persist\(\);/);
  assert.match(app, /state\.openInCurrentStack = !state\.openInCurrentStack; renderTabs\(\); persist\(\);/);
});

test('bulk tab closes are recoverable and keep pinned tabs', () => {
  const app = read('src/renderer/app.js');
  assert.match(app, /function rememberClosedTab/);
  const closeOthers = app.slice(app.indexOf('function closeOtherTabs'), app.indexOf('// Electron has no window.prompt()'));
  assert.match(closeOthers, /!tab\.pinned/);
  assert.match(closeOthers, /rememberClosedTab/);
  const closeStack = app.slice(app.indexOf('function closeStack'), app.indexOf('function duplicateTab'));
  assert.match(closeStack, /rememberClosedTab/);
});

test('version text comes from the app instead of being hard-coded', () => {
  const app = read('src/renderer/app.js');
  assert.doesNotMatch(app, /Hydrogen 0\.\d+\.\d+ ·/);
  assert.doesNotMatch(app, /catch\(\(\) => '0\.6\.3'\)/);
});

test('toolbar exposes bookmark and loading state to the user', () => {
  const app = read('src/renderer/app.js');
  const html = read('src/renderer/index.html');
  assert.match(app, /classList\.toggle\('bookmarked', bookmarked\)/);
  assert.match(app, /'#i-close' : '#i-reload'/);
  assert.match(html, /id="bookmark-button"[^>]*aria-pressed="false"/);
  assert.match(html, /id="privacy-close"[^>]*aria-label=/);
});

test('main process uses the shared URL rules and avoids a double load for sleeping tabs', () => {
  const main = read('src/main.js');
  assert.match(main, /require\('\.\/navigation-url'\)/);
  assert.doesNotMatch(main, /function safeURL/);
  const navigate = main.slice(main.indexOf("ipcMain.handle('tabs:navigate'"), main.indexOf("ipcMain.handle('tabs:back'"));
  assert.ok(navigate.indexOf('record.url = target') < navigate.indexOf('ensureTabView(id)'));
});

test('Veritas sidebar is docked, wired to the bridge and only touches pages on request', () => {
  const app = read('src/renderer/app.js');
  const html = read('src/renderer/index.html');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  assert.match(html, /id="veritas-panel"[^>]*hidden/);
  for (const id of ['veritas-input', 'veritas-grab', 'veritas-improve', 'veritas-check', 'veritas-replace', 'veritas-copy', 'veritas-url']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(app, /viewport\.style\.right = `\$\{veritasWidth\}px`/);
  assert.match(app, /\['veritas', 'Veritas writing sidebar', 'spark', true, 'after'\]/);
  assert.doesNotMatch(app.slice(0, app.indexOf('const OVERLAY_SELECTOR')), /veritas-panel/);
  for (const channel of ['veritas:status', 'veritas:rewrite', 'veritas:review', 'veritas:get-selection', 'veritas:replace-selection']) {
    assert.match(main, new RegExp(`ipcMain\\.handle\\('${channel}'`));
    assert.match(preload, new RegExp(`'${channel}'`));
  }
  // Replacement text is embedded as a JSON literal, never concatenated as code.
  assert.match(main, /\}\)\(\$\{JSON\.stringify\(text\)\}\)`/);
  // The renderer never calls the Veritas server directly.
  assert.doesNotMatch(app, /fetch\(/);
});
