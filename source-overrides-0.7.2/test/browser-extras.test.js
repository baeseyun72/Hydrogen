'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const extras = require('../src/browser-extras');

test('tracker matching is exact and includes subdomains', () => {
  assert.equal(extras.isTrackerURL('https://doubleclick.net/a'), true);
  assert.equal(extras.isTrackerURL('https://ads.doubleclick.net/a'), true);
  assert.equal(extras.isTrackerURL('https://notdoubleclick.net/a'), false);
  assert.equal(extras.isTrackerURL('not a url'), false);
});

test('extension manifests require supported Chromium manifest versions', () => {
  assert.equal(extras.sanitizeExtensionManifest({ manifest_version: 3, name: 'Test', version: '1.0' }).valid, true);
  assert.equal(extras.sanitizeExtensionManifest({ manifest_version: 4, name: 'Test', version: '1.0' }).valid, false);
  assert.equal(extras.sanitizeExtensionManifest({ name: 'Missing fields' }).valid, false);
});

test('backup validation rejects unknown formats and excessive workspaces', () => {
  assert.equal(extras.validateBackup({ format: 'hydrogen-backup', version: 1, state: { workspaces: [] } }).valid, true);
  assert.equal(extras.validateBackup({ format: 'other', version: 1, state: { workspaces: [] } }).valid, false);
  assert.equal(extras.validateBackup({ format: 'hydrogen-backup', version: 1, state: { workspaces: Array(101).fill({}) } }).valid, false);
});

test('reader output escapes page-controlled text', () => {
  const html = extras.buildReaderHTML({ title: '<script>alert(1)</script>', text: '<img src=x onerror=alert(1)>\n\nHello' });
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
  assert.equal(html.includes('&lt;img'), true);
  assert.equal(html.includes('<p>Hello</p>'), true);
});
