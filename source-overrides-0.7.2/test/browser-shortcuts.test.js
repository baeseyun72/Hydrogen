'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { browserShortcut } = require('../src/browser-shortcuts');

test('Chrome-style shortcuts distinguish shifted actions from basic tab and navigation actions', () => {
  assert.equal(browserShortcut({ key: 't', control: true }, false), 'new-tab');
  assert.equal(browserShortcut({ key: 'T', control: true, shift: true }, false), 'reopen-tab');
  assert.equal(browserShortcut({ key: 'N', control: true, shift: true }, false), 'private-window');
  assert.equal(browserShortcut({ key: 'R', control: true, shift: true }, false), 'hard-reload');
  assert.equal(browserShortcut({ key: '9', control: true }, false), 'tab-9');
  assert.equal(browserShortcut({ key: 'ArrowLeft', alt: true }, false), 'back');
});

test('macOS primary shortcuts and shifted workspace brackets use their platform modifiers', () => {
  assert.equal(browserShortcut({ key: 'l', meta: true }, true), 'focus-address');
  assert.equal(browserShortcut({ key: 'l', control: true }, true), null);
  assert.equal(browserShortcut({ key: '{', code: 'BracketLeft', meta: true, shift: true }, true), 'previous-workspace');
  assert.equal(browserShortcut({ key: 'ArrowRight', meta: true, alt: true }, true), 'next-tab');
});

test('site text input is not mistaken for a shortcut during composition or AltGr', () => {
  assert.equal(browserShortcut({ key: 't' }, false), null);
  assert.equal(browserShortcut({ key: 't', control: true, isComposing: true }, false), null);
  assert.equal(browserShortcut({ key: 't', control: true, alt: true }, false), null);
  assert.equal(browserShortcut({ key: 't', control: true, repeat: true }, false), null);
});

test('Ctrl/Cmd+Shift+E toggles the Veritas writing sidebar', () => {
  const { browserShortcut } = require('../src/browser-shortcuts');
  assert.equal(browserShortcut({ key: 'E', shift: true, control: true }, false), 'veritas');
  assert.equal(browserShortcut({ key: 'e', shift: true, meta: true }, true), 'veritas');
  assert.equal(browserShortcut({ key: 'e', control: true }, false), null);
});
