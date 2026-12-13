'use strict';

// Turns address-bar or page-supplied input into a URL that is safe to load in
// a page view. Shared by the main process and the unit tests so the rules
// cannot drift apart.

const DEFAULT_SEARCH = 'https://www.google.com/search?q=';
const DEFAULT_HOME = 'https://www.google.com/';
const BLOCKED_SCHEME = /^(javascript|file|data|vbscript|blob):/i;
const EXTERNAL_SCHEME = /^(mailto|tel):/i;
// Local development servers rarely have TLS certificates, so loopback and
// private-network style hosts default to http:// like other browsers do.
const LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(:\d+)?([/?#]|$)/i;
const IPV4_HOST = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]|$)/;
const DOMAIN_HOST = /^([\w-]+\.)+[a-z]{2,}(:\d+)?([/?#]|$)/i;

function isBlockedScheme(value) {
  return BLOCKED_SCHEME.test(String(value || '').trim());
}

function isExternalScheme(value) {
  return EXTERNAL_SCHEME.test(String(value || '').trim());
}

function safeURL(input, { searchPrefix = DEFAULT_SEARCH, home = DEFAULT_HOME } = {}) {
  const value = String(input || '').trim();
  if (!value) return home;
  if (/^(about:blank$|https?:\/\/)/i.test(value)) return value;
  if (isBlockedScheme(value)) return searchPrefix + encodeURIComponent(value);
  if (isExternalScheme(value)) return value;
  if (!/\s/.test(value)) {
    if (LOCAL_HOST.test(value) || IPV4_HOST.test(value)) return 'http://' + value;
    if (DOMAIN_HOST.test(value)) return 'https://' + value;
  }
  return searchPrefix + encodeURIComponent(value);
}

module.exports = { safeURL, isBlockedScheme, isExternalScheme, DEFAULT_SEARCH, DEFAULT_HOME };
