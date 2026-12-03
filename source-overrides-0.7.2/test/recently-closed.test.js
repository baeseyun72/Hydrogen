'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { MAX_RECENTLY_CLOSED, normalize, remember, take } = require('../src/recently-closed');

test('closed tabs are remembered newest-first and restored in the same order', () => {
  const first = remember([], { url: 'https://example.com/one', title: 'One', pinned: true, historyEntries: [{ url: 'https://example.com/start', title: 'Start' }], historyIndex: 0 }, 'workspace-main', 100);
  const second = remember(first, { url: 'https://example.com/two', title: 'Two' }, 'workspace-main', 200);
  const restored = take(second);
  assert.equal(restored.tab.title, 'Two');
  assert.equal(restored.tab.workspaceId, 'workspace-main');
  assert.equal(restored.tab.pinned, true);
  assert.equal(restored.remaining[0].historyEntries[0].title, 'Start');
  assert.equal(restored.remaining[0].title, 'One');
});

test('private tabs and non-web schemes are never persisted', () => {
  assert.deepEqual(remember([], { url: 'https://private.example', private: true }, 'workspace-main'), []);
  assert.deepEqual(remember([], { url: 'file:///secret.txt' }, 'workspace-main'), []);
  assert.deepEqual(remember([], { url: 'javascript:alert(1)' }, 'workspace-main'), []);
  const cleaned = remember([], { url: 'https://user:secret@example.com/private' }, 'workspace-main');
  assert.equal(cleaned[0].url, 'https://example.com/private');
});

test('history is bounded and sanitized before it is stored', () => {
  const entry = normalize([{
    url: 'https://example.com',
    historyEntries: [
      { url: 'https://example.com/ok', title: 'OK' },
      { url: 'file:///secret', title: 'Bad' }
    ],
    historyIndex: 99
  }])[0];
  assert.equal(entry.historyEntries.length, 1);
  assert.equal(entry.historyIndex, 0);
});

test('the recently closed list is capped at the newest 25 entries', () => {
  let entries = [];
  for (let i = 0; i < MAX_RECENTLY_CLOSED + 5; i++) {
    entries = remember(entries, { url: `https://example.com/${i}`, title: String(i) }, 'workspace-main', i);
  }
  assert.equal(entries.length, MAX_RECENTLY_CLOSED);
  assert.equal(entries[0].title, '29');
  assert.equal(entries.at(-1).title, '5');
});

test('malformed saved data is ignored safely', () => {
  assert.deepEqual(normalize(null), []);
  assert.deepEqual(normalize([{ url: 'not a URL' }, null, { url: 'https://valid.example', private: true }]), []);
});

test('restoring an empty list is a no-op', () => {
  assert.deepEqual(take([]), { tab: null, remaining: [] });
});


test('browser menu exposes a disabled-until-available reopen action', () => {
  const renderer = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  assert.match(renderer, /Reopen closed tab/);
  assert.match(renderer, /disabled: state\.recentlyClosed\.length === 0/);
  assert.match(renderer, /'reopen-tab': \(\) =>/);
});
