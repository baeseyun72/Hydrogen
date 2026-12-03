'use strict';

const MAX_RECENTLY_CLOSED = 25;
const MAX_HISTORY_ENTRIES = 30;
const MAX_URL_LENGTH = 8192;

function safePageURL(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return null;
  const url = value.trim();
  if (url === 'about:blank') return url;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    // Never preserve URL-embedded credentials in the recently closed list.
    parsed.username = '';
    parsed.password = '';
    return parsed.href;
  } catch {
    return null;
  }
}

function normalize(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.slice(0, MAX_RECENTLY_CLOSED).flatMap((entry) => {
    if (!entry || entry.private) return [];
    const url = safePageURL(entry.url);
    if (!url) return [];
    const historyEntries = Array.isArray(entry.historyEntries)
      ? entry.historyEntries.slice(-MAX_HISTORY_ENTRIES).flatMap((item) => {
        const historyURL = safePageURL(item?.url);
        return historyURL ? [{ url: historyURL, title: String(item.title || '').slice(0, 500) }] : [];
      })
      : [];
    const historyIndex = Number.isInteger(entry.historyIndex)
      ? Math.max(-1, Math.min(historyEntries.length - 1, entry.historyIndex))
      : historyEntries.length - 1;
    return [{
      url,
      title: String(entry.title || 'New tab').slice(0, 500),
      favicon: typeof entry.favicon === 'string' && /^https:\/\//i.test(entry.favicon) ? entry.favicon.slice(0, MAX_URL_LENGTH) : null,
      pinned: Boolean(entry.pinned),
      workspaceId: typeof entry.workspaceId === 'string' ? entry.workspaceId.slice(0, 100) : null,
      historyEntries,
      historyIndex,
      closedAt: Number.isFinite(entry.closedAt) ? entry.closedAt : 0
    }];
  });
}

function remember(entries, tab, workspaceId, now = Date.now()) {
  if (!tab || tab.private) return normalize(entries);
  const url = safePageURL(tab.url);
  if (!url) return normalize(entries);
  const item = normalize([{
    ...tab,
    url,
    workspaceId,
    closedAt: now
  }])[0];
  if (!item) return normalize(entries);
  return [item, ...normalize(entries)].slice(0, MAX_RECENTLY_CLOSED);
}

function take(entries) {
  const normalized = normalize(entries);
  return {
    tab: normalized[0] || null,
    remaining: normalized.slice(1)
  };
}

const api = Object.freeze({ MAX_RECENTLY_CLOSED, normalize, remember, take });
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.HydrogenRecentlyClosed = api;
