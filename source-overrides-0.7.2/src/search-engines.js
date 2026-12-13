'use strict';

const SEARCH_ENGINES = Object.freeze({
  google: Object.freeze({ label: 'Google (Chrome default)', url: 'https://www.google.com/search?q=', home: 'https://www.google.com/' }),
  bing: Object.freeze({ label: 'Bing', url: 'https://www.bing.com/search?q=', home: 'https://www.bing.com/' }),
  duckduckgo: Object.freeze({ label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=', home: 'https://duckduckgo.com/' }),
  brave: Object.freeze({ label: 'Brave Search', url: 'https://search.brave.com/search?q=', home: 'https://search.brave.com/' }),
  startpage: Object.freeze({ label: 'Startpage', url: 'https://www.startpage.com/sp/search?query=', home: 'https://www.startpage.com/' }),
  kagi: Object.freeze({ label: 'Kagi', url: 'https://kagi.com/search?q=', home: 'https://kagi.com/' }),
  ecosia: Object.freeze({ label: 'Ecosia', url: 'https://www.ecosia.org/search?q=', home: 'https://www.ecosia.org/' }),
  yahoo: Object.freeze({ label: 'Yahoo', url: 'https://search.yahoo.com/search?p=', home: 'https://search.yahoo.com/' }),
  qwant: Object.freeze({ label: 'Qwant', url: 'https://www.qwant.com/?q=', home: 'https://www.qwant.com/' }),
  mojeek: Object.freeze({ label: 'Mojeek', url: 'https://www.mojeek.com/search?q=', home: 'https://www.mojeek.com/' }),
  swisscows: Object.freeze({ label: 'Swisscows', url: 'https://swisscows.com/en/web?query=', home: 'https://swisscows.com/en' }),
  metager: Object.freeze({ label: 'MetaGer', url: 'https://metager.org/meta/meta.ger3?eingabe=', home: 'https://metager.org/' }),
  yep: Object.freeze({ label: 'Yep', url: 'https://yep.com/web?q=', home: 'https://yep.com/' }),
  you: Object.freeze({ label: 'You.com', url: 'https://you.com/search?q=', home: 'https://you.com/' })
});

function searchEngine(engine) {
  return Object.hasOwn(SEARCH_ENGINES, engine) ? SEARCH_ENGINES[engine] : SEARCH_ENGINES.google;
}

function searchEngineHome(engine) {
  return searchEngine(engine).home;
}

// Address-bar input that names a host (domain, localhost or IPv4 address,
// optionally with a port, path, query or fragment) is navigated to directly;
// anything else is sent to the selected search engine.
const HOST_INPUT = [
  /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(:\d+)?([/?#]|$)/i,
  /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]|$)/,
  /^([\w-]+\.)+[a-z]{2,}(:\d+)?([/?#]|$)/i
];

function looksLikeAddress(raw) {
  if (/^(https?:\/\/|about:blank$|mailto:|tel:)/i.test(raw)) return true;
  return !/\s/.test(raw) && HOST_INPUT.some((pattern) => pattern.test(raw));
}

function searchURL(value, engine) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (looksLikeAddress(raw)) return raw;
  return searchEngine(engine).url + encodeURIComponent(raw);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { SEARCH_ENGINES, searchEngineHome, searchURL, looksLikeAddress };
if (typeof window !== 'undefined') window.HydrogenSearch = { SEARCH_ENGINES, searchEngineHome, searchURL, looksLikeAddress };
