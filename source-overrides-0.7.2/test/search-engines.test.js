'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SEARCH_ENGINES, searchEngineHome, searchURL } = require('../src/search-engines');

test('Google remains the default search provider and the list is broad', () => {
  assert.equal(SEARCH_ENGINES.google.label, 'Google (Chrome default)');
  assert.ok(Object.keys(SEARCH_ENGINES).length >= 14);
  assert.equal(searchURL('pixel art'), 'https://www.google.com/search?q=pixel%20art');
});

test('each provider uses its own search endpoint', () => {
  assert.equal(searchURL('cats', 'duckduckgo'), 'https://duckduckgo.com/?q=cats');
  assert.equal(searchURL('cats', 'bing'), 'https://www.bing.com/search?q=cats');
  assert.equal(searchURL('cats', 'brave'), 'https://search.brave.com/search?q=cats');
  assert.equal(searchURL('cats', 'mojeek'), 'https://www.mojeek.com/search?q=cats');
  assert.equal(searchURL('cats', 'swisscows'), 'https://swisscows.com/en/web?query=cats');
});

test('new tabs use the selected provider start page with a fallback for unknown settings', () => {
  assert.equal(searchEngineHome('duckduckgo'), 'https://duckduckgo.com/');
  assert.equal(searchEngineHome('brave'), 'https://search.brave.com/');
  assert.equal(searchEngineHome('yahoo'), 'https://search.yahoo.com/');
  assert.equal(searchEngineHome('swisscows'), 'https://swisscows.com/en');
  assert.equal(searchEngineHome('not-an-engine'), 'https://www.google.com/');
  for (const engine of Object.keys(SEARCH_ENGINES)) {
    const home = new URL(searchEngineHome(engine));
    assert.equal(home.protocol, 'https:');
    assert.equal(home.search, '');
  }
});

test('search preserves direct URLs and domain-like input', () => {
  assert.equal(searchURL('https://example.com/path', 'bing'), 'https://example.com/path');
  assert.equal(searchURL('example.com', 'bing'), 'example.com');
  assert.equal(searchURL('  ', 'bing'), '');
  assert.equal(searchURL('term', 'not-an-engine'), 'https://www.google.com/search?q=term');
});

test('address-bar input with a host, port, query or IP address is navigated, not searched', () => {
  assert.equal(searchURL('192.168.0.10', 'bing'), '192.168.0.10');
  assert.equal(searchURL('192.168.0.10:8080/admin', 'bing'), '192.168.0.10:8080/admin');
  assert.equal(searchURL('localhost:5173', 'bing'), 'localhost:5173');
  assert.equal(searchURL('example.com?ref=1', 'bing'), 'example.com?ref=1');
  assert.equal(searchURL('mailto:a@example.com', 'bing'), 'mailto:a@example.com');
});

test('text containing spaces is searched even when it mentions a domain', () => {
  assert.equal(searchURL('what is node.js', 'duckduckgo'), 'https://duckduckgo.com/?q=what%20is%20node.js');
  assert.equal(searchURL('1.2.3.4 is my ip', 'duckduckgo'), 'https://duckduckgo.com/?q=1.2.3.4%20is%20my%20ip');
});
