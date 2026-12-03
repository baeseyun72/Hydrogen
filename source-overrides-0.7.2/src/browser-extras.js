'use strict';

const BLOCKED_HOSTS = Object.freeze([
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'adservice.google.com', 'adnxs.com', 'criteo.com', 'scorecardresearch.com',
  'outbrain.com', 'taboola.com', 'zedo.com', 'adform.net', 'openx.net',
  'rubiconproject.com', 'pubmatic.com', 'casalemedia.com', 'quantserve.com'
]);

function normalizeHost(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\\./, ''); }
  catch { return ''; }
}

function isTrackerURL(value, extraHosts = []) {
  const host = normalizeHost(value);
  if (!host) return false;
  return [...BLOCKED_HOSTS, ...extraHosts]
    .some((blocked) => host === blocked || host.endsWith('.' + blocked));
}

function sanitizeExtensionManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || !Number.isInteger(manifest.manifest_version)
    || ![2, 3].includes(manifest.manifest_version) || typeof manifest.name !== 'string'
    || typeof manifest.version !== 'string') return { valid: false, reason: 'Invalid Chromium extension manifest.' };
  return { valid: true, name: manifest.name.slice(0, 120), version: manifest.version, manifestVersion: manifest.manifest_version };
}

function validateBackup(payload) {
  if (!payload || payload.format !== 'hydrogen-backup' || payload.version !== 1
    || !payload.state || typeof payload.state !== 'object'
    || !Array.isArray(payload.state.workspaces)) return { valid: false, reason: 'Unsupported or invalid Hydrogen backup.' };
  if (payload.state.workspaces.length > 100) return { valid: false, reason: 'Backup contains too many workspaces.' };
  return { valid: true };
}

function buildReaderHTML(article) {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const title = escape(article?.title || 'Reader view');
  const text = String(article?.text || '').slice(0, 500000);
  const paragraphs = text.split(/\\n{2,}/).map((p) => '<p>' + escape(p.trim()) + '</p>').join('');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
    + title + '</title><style>body{max-width:760px;margin:48px auto;padding:0 24px;font:18px/1.75 Georgia,serif;color:#252525;background:#faf9f6}h1{font:700 2.2rem/1.2 system-ui;margin-bottom:2rem}p{margin:0 0 1.3em} @media(prefers-color-scheme:dark){body{background:#171717;color:#eee}}</style></head><body><main><h1>'
    + title + '</h1>' + paragraphs + '</main></body></html>';
}

module.exports = { BLOCKED_HOSTS, normalizeHost, isTrackerURL, sanitizeExtensionManifest, validateBackup, buildReaderHTML };
