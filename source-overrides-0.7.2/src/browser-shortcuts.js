'use strict';

function browserShortcut(input, isMac) {
  const key = String(input.key || '').toLowerCase();
  const { shift, alt, meta, control } = input;
  if (input.isComposing || input.repeat || (isMac ? meta && control : meta)) return null;
  const primary = isMac ? meta : control;

  if (isMac && meta && alt && !shift) {
    return { arrowleft: 'previous-tab', arrowright: 'next-tab', i: 'devtools' }[key] || null;
  }
  if (!isMac && alt && !control && !shift) {
    return { arrowleft: 'back', arrowright: 'forward', home: 'home', d: 'focus-address' }[key] || null;
  }
  if (!alt && control && !meta && ['tab', 'pagedown', 'pageup'].includes(key)) {
    return key === 'pageup' || (key === 'tab' && shift) ? 'previous-tab' : 'next-tab';
  }
  if (alt) return null;
  if (primary && shift) {
    if (input.code === 'BracketLeft') return 'previous-workspace';
    if (input.code === 'BracketRight') return 'next-workspace';
    return { a: 'tab-search', e: 'veritas', g: 'find-previous', i: 'devtools', n: 'private-window', t: 'reopen-tab', r: 'hard-reload', delete: 'clear-data', '+': 'zoom-in' }[key] || null;
  }
  if (primary) {
    if (/^[1-9]$/.test(key)) return `tab-${key}`;
    return { d: 'bookmark', f: 'find', g: 'find-next', h: 'history', j: 'downloads', k: 'focus-address', l: 'focus-address', p: 'print', r: 'reload', t: 'new-tab', w: 'close-active-tab', '=': 'zoom-in', '+': 'zoom-in', '-': 'zoom-out', '0': 'zoom-reset' }[key] || null;
  }
  if (meta || control) return null;
  if (key === 'f5') return shift ? 'hard-reload' : 'reload';
  if (shift) return key === 'f3' ? 'find-previous' : null;
  return { f3: 'find-next', f6: 'focus-address', f11: 'fullscreen', f12: 'devtools' }[key] || null;
}

if (typeof module !== 'undefined') module.exports = { browserShortcut };
if (typeof window !== 'undefined') window.browserShortcut = browserShortcut;
