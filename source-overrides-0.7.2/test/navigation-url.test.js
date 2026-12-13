'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { safeURL, isBlockedScheme, isExternalScheme } = require('../src/navigation-url');

test('web addresses pass through unchanged', () => {
  assert.equal(safeURL('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(safeURL('http://example.com'), 'http://example.com');
  assert.equal(safeURL('about:blank'), 'about:blank');
});

test('bare domains get https, including ones with a query or fragment', () => {
  assert.equal(safeURL('example.com'), 'https://example.com');
  assert.equal(safeURL('example.com/path'), 'https://example.com/path');
  assert.equal(safeURL('example.com?q=1'), 'https://example.com?q=1');
  assert.equal(safeURL('docs.example.co.uk#intro'), 'https://docs.example.co.uk#intro');
  assert.equal(safeURL('example.com:8443'), 'https://example.com:8443');
});

test('loopback and IPv4 hosts default to http for local servers', () => {
  assert.equal(safeURL('localhost:3000'), 'http://localhost:3000');
  assert.equal(safeURL('localhost'), 'http://localhost');
  assert.equal(safeURL('127.0.0.1:8080/api'), 'http://127.0.0.1:8080/api');
  assert.equal(safeURL('192.168.1.1'), 'http://192.168.1.1');
});

test('free text and blocked schemes become searches', () => {
  assert.equal(safeURL('what is node.js'), 'https://www.google.com/search?q=what%20is%20node.js');
  assert.equal(safeURL('javascript:alert(1)'), 'https://www.google.com/search?q=javascript%3Aalert(1)');
  assert.equal(safeURL('file:///etc/passwd').startsWith('https://www.google.com/search?q='), true);
  assert.equal(safeURL('data:text/html,hi').startsWith('https://www.google.com/search?q='), true);
});

test('empty input falls back to the configured home page', () => {
  assert.equal(safeURL(''), 'https://www.google.com/');
  assert.equal(safeURL('   ', { home: 'https://duckduckgo.com/' }), 'https://duckduckgo.com/');
});

test('mailto and tel are recognised as external, script schemes as blocked', () => {
  assert.equal(safeURL('mailto:someone@example.com'), 'mailto:someone@example.com');
  assert.ok(isExternalScheme('tel:+15551234'));
  assert.ok(isBlockedScheme('  JavaScript:void(0)'));
  assert.ok(isBlockedScheme('blob:https://example.com/x'));
  assert.ok(!isBlockedScheme('https://example.com'));
});
