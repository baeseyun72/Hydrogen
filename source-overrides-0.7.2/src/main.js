'use strict';

const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, dialog, safeStorage, clipboard } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn } = require('node:child_process');
const net = require('node:net');
const fs = require('node:fs');
const browserExtras = require('./browser-extras');
const { mkdtempSync } = require('node:fs');
const path = require('node:path');
const { MEMORY_MODES, classifyMemoryPressure, effectiveMemoryPolicy, shouldHibernateCandidate } = require('./memory-policy');
const browserImport = require('./import-service');
const { createUpdateController } = require('./update-controller');
const { attachBrowserSessionHandlers } = require('./session-handlers');
const { browserShortcut } = require('./browser-shortcuts');
const { SEARCH_ENGINES } = require('./search-engines');

const PROFILE_PARTITION = 'persist:tern-main-profile';
const PRIVATE_PARTITION = 'temp:hydrogen-private-session';
const PRIVATE_WINDOW_ARG = '--hydrogen-private-window';
const SEARCH_ENGINE_ARG = '--hydrogen-search-engine=';
const privateWindow = process.argv.includes(PRIVATE_WINDOW_ARG);
const DEFAULT_SEARCH = 'https://www.google.com/search?q=';
const MIN_PAGE_HEIGHT = 120;
const MEMORY_SWEEP_INTERVAL_MS = 20_000;
const MAX_SAVED_HISTORY_ENTRIES = 30;
const MEMORY_METRICS_CACHE_MS = 10_000;

let mainWindow = null;
let chromeBounds = { x: 0, y: 154, width: 1200, height: 700 };
let activeTabId = null;
let splitTabIds = [];
let chromeOverlayOpen = false;
let chromeOverlayRevision = 0;
let activeWorkspaceId = null;
let memorySaverMode = 'balanced';
let memorySweepTimer = null;
let memorySweepRunning = false;
let cachedMemoryMetrics = null;
let cachedMemoryMetricsAt = 0;
let updateController = null;
const tabs = new Map();
const browserImportProfiles = new Map();
const pagePreviews = new WeakMap();
const extensionPaths = new Map();
const downloadRecords = new Map();
const downloadItems = new Map();
const permissionGrants = new WeakMap();
const trackerProtection = new WeakMap();
let trackerProtectionEnabled = false;
let torConnected = false;

app.setName('Hydrogen');
app.setAppUserModelId?.('com.hydrogen.browser');
// Keep the original on-disk profile directory so existing workspaces, website
// sessions, Chromium cookies and local state survive the product rename.
// The legacy folder name is intentionally not a visible product identifier.
app.setPath('userData', privateWindow
  ? mkdtempSync(path.join(app.getPath('temp'), 'hydrogen-private-window-'))
  : path.join(app.getPath('appData'), 'Tern Browser'));

function safeURL(input) {
  const value = String(input || '').trim();
  if (!value) return 'https://duckduckgo.com/';
  if (/^(about:blank|https?:\/\/)/i.test(value)) return value;
  if (/^(javascript:|file:|data:|vbscript:)/i.test(value)) return DEFAULT_SEARCH + encodeURIComponent(value);
  if (/^(mailto:|tel:)/i.test(value)) return value;
  if (/^localhost(:\d+)?([/]|$)/i.test(value) || /^([\w-]+\.)+[a-z]{2,}(:\d+)?([/]|$)/i.test(value) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/]|$)/.test(value)) {
    return 'https://' + value;
  }
  return DEFAULT_SEARCH + encodeURIComponent(value);
}

function sendToChrome(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function normalizeHistory(entries, index) {
  if (!Array.isArray(entries)) return { entries: [], index: -1 };
  const safeEntries = entries
    .filter((entry) => entry && typeof entry.url === 'string' && entry.url.length <= 8192)
    .slice(-MAX_SAVED_HISTORY_ENTRIES)
    .map((entry) => ({ ...entry }));
  if (!safeEntries.length) return { entries: [], index: -1 };
  const removed = Math.max(0, entries.length - safeEntries.length);
  const safeIndex = Number.isInteger(index) ? index - removed : safeEntries.length - 1;
  return {
    entries: safeEntries,
    index: Math.max(0, Math.min(safeEntries.length - 1, safeIndex))
  };
}

function captureHistory(record) {
  if (!record.view || record.view.webContents.isDestroyed()) return;
  try {
    const navigationHistory = record.view.webContents.navigationHistory;
    const normalized = normalizeHistory(
      navigationHistory.getAllEntries(),
      navigationHistory.getActiveIndex()
    );
    record.historyEntries = normalized.entries;
    record.historyIndex = normalized.index;
    record.canGoBack = navigationHistory.canGoBack();
    record.canGoForward = navigationHistory.canGoForward();
  } catch {
    // History capture is best-effort. The current URL remains available for reload.
  }
}

function updateRecordFromContents(record, { captureNavigation = false } = {}) {
  if (!record.view || record.view.webContents.isDestroyed()) return;
  const wc = record.view.webContents;
  const currentURL = wc.getURL();
  if (currentURL && currentURL !== 'about:blank') record.url = currentURL;
  record.title = wc.getTitle() || record.title || 'New tab';
  record.loading = wc.isLoading();
  if (captureNavigation) captureHistory(record);
}

function tabSnapshot(tabId, record, { includeHistory = false } = {}) {
  if (record.view && !record.view.webContents.isDestroyed()) updateRecordFromContents(record);
  const snapshot = {
    id: tabId,
    url: record.url,
    title: record.title || 'New tab',
    loading: Boolean(record.loading),
    canGoBack: Boolean(record.canGoBack),
    canGoForward: Boolean(record.canGoForward),
    isActive: tabId === activeTabId,
    mediaPlaying: Boolean(record.mediaPlaying || record.audioPlaying),
    muted: Boolean(record.muted),
    hibernated: !record.view || record.view.webContents.isDestroyed(),
    memoryProtectionReason: record.memoryProtectionReason || null
  };
  // Navigation entries are sizeable. Send them only after a navigation or
  // immediately before hibernation/close, not on every title/loading update.
  if (includeHistory) {
    snapshot.historyEntries = record.historyEntries;
    snapshot.historyIndex = record.historyIndex;
  }
  return snapshot;
}

function publishTab(tabId, options = {}) {
  const record = tabs.get(tabId);
  if (record) sendToChrome('page:tab-state', tabSnapshot(tabId, record, options));
}

function collectMemoryMetrics() {
  const now = Date.now();
  if (cachedMemoryMetrics && now - cachedMemoryMetricsAt < MEMORY_METRICS_CACHE_MS) return cachedMemoryMetrics;

  let liveTabs = 0;
  const rendererPids = new Set();
  for (const record of tabs.values()) {
    if (!record.view || record.view.webContents.isDestroyed()) continue;
    liveTabs += 1;
    try {
      const pid = record.view.webContents.getOSProcessId();
      if (Number.isInteger(pid) && pid > 0) rendererPids.add(pid);
    } catch { /* Process may be exiting while metrics are collected. */ }
  }

  let approximateWorkingSetMB = null;
  let appProcessCount = null;
  try {
    const metrics = app.getAppMetrics();
    const seenPids = new Set();
    let workingSetKB = 0;
    let hasWorkingSet = false;
    for (const metric of metrics) {
      if (!Number.isInteger(metric.pid) || seenPids.has(metric.pid)) continue;
      seenPids.add(metric.pid);
      const size = metric.memory?.workingSetSize;
      if (Number.isFinite(size) && size > 0) {
        workingSetKB += size;
        hasWorkingSet = true;
      }
    }
    appProcessCount = seenPids.size;
    if (hasWorkingSet) approximateWorkingSetMB = Math.round(workingSetKB / 1024);
  } catch { /* App metrics are best-effort and vary by platform. */ }

  let systemMemory = null;
  try {
    if (typeof process.getSystemMemoryInfo === 'function') {
      const info = process.getSystemMemoryInfo();
      const availableKB = Number.isFinite(info.available)
        ? info.available
        : (Number.isFinite(info.free) ? info.free : 0) + (Number.isFinite(info.purgeable) ? info.purgeable : 0);
      systemMemory = {
        availableMB: Math.round(availableKB / 1024),
        totalMB: Math.round(info.total / 1024),
        pressure: classifyMemoryPressure(info)
      };
    }
  } catch { /* Memory-pressure adaptation is optional on unsupported platforms. */ }

  cachedMemoryMetrics = {
    liveTabs,
    rendererProcesses: rendererPids.size,
    appProcessCount,
    approximateWorkingSetMB,
    systemMemory
  };
  cachedMemoryMetricsAt = now;
  return cachedMemoryMetrics;
}

function memoryStatus() {
  const metrics = collectMemoryMetrics();
  return {
    mode: memorySaverMode,
    totalTabs: tabs.size,
    liveTabs: metrics.liveTabs,
    sleepingTabs: Math.max(0, tabs.size - metrics.liveTabs),
    rendererProcesses: metrics.rendererProcesses,
    appProcessCount: metrics.appProcessCount,
    approximateWorkingSetMB: metrics.approximateWorkingSetMB,
    systemMemory: metrics.systemMemory
  };
}

function publishMemoryStatus() {
  sendToChrome('memory:status', memoryStatus());
}

function layoutPages() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const [windowWidth, windowHeight] = mainWindow.getContentSize();
  const x = Math.max(0, Math.round(chromeBounds.x));
  const y = Math.max(0, Math.round(chromeBounds.y));
  const width = Math.max(0, Math.min(Math.round(chromeBounds.width || windowWidth), windowWidth - x));
  const availableHeight = Math.max(0, windowHeight - y);
  const splitWidth = Math.floor((width - 4) / 2);

  for (const [tabId, record] of tabs) {
    if (!record.view || record.view.webContents.isDestroyed()) continue;
    const pane = splitTabIds.indexOf(tabId);
    const left = pane === 1 ? splitWidth + 4 : 0;
    const paneWidth = pane === 0 ? splitWidth : width - left;
    record.view.setBounds({ x: x + left, y, width: Math.max(0, paneWidth), height: availableHeight });
    record.view.setVisible(!chromeOverlayOpen && isDisplayedTab(tabId) && availableHeight > 0 && paneWidth > 0);
  }
}

function isDisplayedTab(tabId) {
  return tabId === activeTabId || splitTabIds.includes(tabId);
}

async function setChromeOverlay(open) {
  const revision = ++chromeOverlayRevision;
  if (!open || chromeOverlayOpen) {
    chromeOverlayOpen = open;
    layoutPages();
    return [];
  }
  const captures = [];
  for (const [id, record] of tabs) {
    const view = record.view;
    if (!isDisplayedTab(id) || !view || view.webContents.isDestroyed()) continue;
    const { x, width } = view.getBounds();
    const offset = x - chromeBounds.x;
    captures.push(view.webContents.capturePage().then((image) => {
      if (!image.isEmpty()) pagePreviews.set(view, `data:image/jpeg;base64,${image.toJPEG(82).toString('base64')}`);
    }).catch(() => {}).then(() => {
      const url = pagePreviews.get(view);
      return url ? { x: offset, width, url } : null;
    }));
  }
  // A native view sits above the browser renderer. Capture it while visible so
  // the chrome can present a backdrop while the live view is temporarily hidden.
  let timeout;
  const frames = await Promise.race([
    Promise.all(captures),
    new Promise((resolve) => { timeout = setTimeout(() => resolve([]), 180); })
  ]).finally(() => clearTimeout(timeout));
  if (revision !== chromeOverlayRevision) return [];
  chromeOverlayOpen = true;
  layoutPages();
  mainWindow?.webContents.focus();
  return frames.filter(Boolean);
}

function makeTabRecord(payload) {
  const isPrivate = privateWindow || Boolean(payload.private);
  const history = normalizeHistory(payload.historyEntries, payload.historyIndex);
  return {
    view: null,
    url: safeURL(payload.url),
    title: String(payload.title || 'New tab').slice(0, 500),
    favicon: typeof payload.favicon === 'string' ? payload.favicon : null,
    loading: false,
    canGoBack: false,
    canGoForward: false,
    historyEntries: history.entries,
    historyIndex: history.index,
    workspaceId: typeof payload.workspaceId === 'string' ? payload.workspaceId : 'workspace-main',
    private: isPrivate,
    privatePartition: isPrivate ? PRIVATE_PARTITION : null,
    pinned: Boolean(payload.pinned),
    activeDownloadCount: 0,
    mediaPlaying: false,
    audioPlaying: false,
    lastUsedAt: Date.now(),
    lastHibernateAt: null,
    memoryProtectionReason: null,
    hibernating: false
  };
}

function attachTabView(tabId, record) {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('Browser window is not ready.');
  if (record.view && !record.view.webContents.isDestroyed()) return record.view;

  const view = new WebContentsView({
    webPreferences: {
      partition: record.private ? record.privatePartition : PROFILE_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: true
    }
  });

  record.view = view;
  cachedMemoryMetricsAt = 0;
  record.loading = true;
  record.memoryProtectionReason = null;
  record.lastUsedAt = Date.now();
  mainWindow.contentView.addChildView(view);
  view.setBounds({ x: 0, y: chromeBounds.y, width: chromeBounds.width, height: MIN_PAGE_HEIGHT });
  view.setVisible(!chromeOverlayOpen && isDisplayedTab(tabId));

  const wc = view.webContents;
  wc.setBackgroundThrottling(true);
  wc.setAudioMuted(Boolean(record.muted));

  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const action = browserShortcut({ ...input, repeat: input.isAutoRepeat }, process.platform === 'darwin');
    if (action) {
      event.preventDefault();
      sendToChrome('browser:shortcut', { action });
    } else record.lastUsedAt = Date.now();
  });
  wc.on('before-mouse-event', (_event, input) => {
    if (input.type !== 'mouseDown' || tabId === activeTabId || !splitTabIds.includes(tabId)) return;
    activateTab(tabId);
    sendToChrome('page:pane-activated', { id: tabId });
  });
  wc.on('found-in-page', (_event, result) => sendToChrome('page:find-result', { id: tabId, ...result }));

  wc.setWindowOpenHandler(({ url: targetURL }) => {
    if (/^(mailto:|tel:)/i.test(targetURL)) {
      shell.openExternal(targetURL).catch(() => {});
      return { action: 'deny' };
    }
    const accepted = safeURL(targetURL);
    sendToChrome('browser:open-requested-url', { url: accepted, sourceTabId: tabId });
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, targetURL) => {
    if (/^(javascript:|file:|data:|vbscript:)/i.test(targetURL)) event.preventDefault();
    if (/^(mailto:|tel:)/i.test(targetURL)) {
      event.preventDefault();
      shell.openExternal(targetURL).catch(() => {});
    }
  });

  wc.on('did-start-loading', () => {
    record.loading = true;
    publishTab(tabId);
  });
  wc.on('did-stop-loading', () => {
    record.loading = false;
    updateRecordFromContents(record);
    publishTab(tabId);
  });
  wc.on('page-title-updated', (_event, title) => {
    record.title = title || 'Untitled';
    publishTab(tabId);
  });
  wc.on('did-navigate', () => {
    pagePreviews.delete(view);
    record.mediaPlaying = false;
    record.audioPlaying = false;
    updateRecordFromContents(record, { captureNavigation: true });
    if (!record.private && /^https?:\/\//i.test(record.url)) sendToChrome('page:history-entry', { url: record.url, title: record.title, visitedAt: Date.now() });
    publishTab(tabId, { includeHistory: true });
  });
  wc.on('did-navigate-in-page', () => {
    pagePreviews.delete(view);
    updateRecordFromContents(record, { captureNavigation: true });
    if (!record.private && /^https?:\/\//i.test(record.url)) sendToChrome('page:history-entry', { url: record.url, title: record.title, visitedAt: Date.now() });
    publishTab(tabId, { includeHistory: true });
  });
  wc.on('media-started-playing', () => {
    record.mediaPlaying = true;
    record.memoryProtectionReason = 'Media playback active';
    publishTab(tabId);
  });
  wc.on('media-paused', () => {
    record.mediaPlaying = false;
    if (!record.audioPlaying && record.memoryProtectionReason === 'Media playback active') record.memoryProtectionReason = null;
    scheduleMemorySweep();
    publishTab(tabId);
  });
  wc.on('audio-state-changed', (event) => {
    // Electron emits the audible flag on the event object, not as a second argument.
    record.audioPlaying = Boolean(event?.audible);
    if (record.audioPlaying) record.memoryProtectionReason = 'Media playback active';
    else if (!record.mediaPlaying && record.memoryProtectionReason === 'Media playback active') record.memoryProtectionReason = null;
    scheduleMemorySweep();
    publishTab(tabId);
  });
  wc.on('page-favicon-updated', (_event, favicons) => {
    record.favicon = Array.isArray(favicons) ? favicons[0] || null : null;
    sendToChrome('page:tab-favicon', { id: tabId, favicon: record.favicon });
  });
  wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) {
      record.loading = false;
      sendToChrome('page:load-error', { id: tabId, errorCode, errorDescription, url: validatedURL });
    }
  });
  wc.on('render-process-gone', (_event, details) => {
    sendToChrome('page:renderer-gone', { id: tabId, reason: details.reason });
  });
  wc.on('destroyed', () => {
    if (record.view !== view) return;
    try { mainWindow?.contentView.removeChildView(view); } catch { /* Already detached. */ }
    record.view = null;
    record.loading = false;
    record.canGoBack = false;
    record.canGoForward = false;
    publishTab(tabId);
    publishMemoryStatus();
  });

  const normalized = normalizeHistory(record.historyEntries, record.historyIndex);
  const restorePromise = normalized.entries.length
    ? wc.navigationHistory.restore({ index: normalized.index, entries: normalized.entries })
    : wc.loadURL(record.url);

  Promise.resolve(restorePromise).catch(async (error) => {
    console.warn(`Could not restore navigation history for tab ${tabId}; loading its current URL instead.`, error);
    try {
      if (!wc.isDestroyed()) await wc.loadURL(record.url);
    } catch (loadError) {
      sendToChrome('page:load-error', { id: tabId, errorCode: -2, errorDescription: loadError.message, url: record.url });
    }
  });

  publishTab(tabId);
  publishMemoryStatus();
  return view;
}

function ensureTabView(tabId) {
  const record = tabs.get(tabId);
  if (!record) return null;
  if (record.view && !record.view.webContents.isDestroyed()) return record.view;
  return attachTabView(tabId, record);
}

function activateTab(tabId) {
  const record = tabs.get(tabId);
  if (!record) return false;
  if (!splitTabIds.includes(tabId)) splitTabIds = [];
  activeTabId = tabId;
  activeWorkspaceId = record.workspaceId || activeWorkspaceId;
  record.lastUsedAt = Date.now();
  record.memoryProtectionReason = null;
  ensureTabView(tabId);
  layoutPages();
  publishTab(tabId);
  scheduleMemorySweep();
  runMemorySweep().catch((error) => console.warn('Memory saver sweep failed:', error));
  return true;
}

function destroyTabView(tabId, record) {
  const view = record.view;
  if (!view) return;
  const wc = view.webContents;
  try { updateRecordFromContents(record, { captureNavigation: true }); } catch { /* Retain last known URL. */ }
  record.view = null;
  cachedMemoryMetricsAt = 0;
  record.loading = false;
  record.lastHibernateAt = Date.now();
  record.hibernating = false;
  try { mainWindow?.contentView.removeChildView(view); } catch { /* It may already be detached. */ }
  try {
    if (!wc.isDestroyed()) wc.close({ waitForBeforeUnload: false });
  } catch { /* Chromium may have closed it already. */ }
  publishTab(tabId, { includeHistory: true });
  publishMemoryStatus();
}

function closeTab(tabId) {
  const record = tabs.get(tabId);
  if (!record) return false;
  if (splitTabIds.includes(tabId)) splitTabIds = [];
  if (record.view) destroyTabView(tabId, record);
  const wasPrivate = record.private;
  const privatePartition = record.privatePartition;
  tabs.delete(tabId);
  if (wasPrivate && ![...tabs.values()].some((item) => item.private)) {
    try {
      const privateSession = session.fromPartition(privatePartition);
      Promise.allSettled([privateSession.clearStorageData(), privateSession.clearCache()]).catch(() => {});
    } catch {}
  }
  if (activeTabId === tabId) activeTabId = null;
  if (tabs.size === 0) stopMemorySweep();
  layoutPages();
  sendToChrome('page:tab-closed', { id: tabId });
  publishMemoryStatus();
  return true;
}

function createPageTab(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('Browser window is not ready.');
  if (!payload || typeof payload.id !== 'string' || payload.id.length > 100) throw new Error('Invalid tab identifier.');

  let record = tabs.get(payload.id);
  if (!record) {
    record = makeTabRecord(payload);
    tabs.set(payload.id, record);
  } else {
    record.url = safeURL(payload.url || record.url);
    record.workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : record.workspaceId;
    record.pinned = Boolean(payload.pinned);
    if (Array.isArray(payload.historyEntries) && !record.historyEntries.length) {
      const history = normalizeHistory(payload.historyEntries, payload.historyIndex);
      record.historyEntries = history.entries;
      record.historyIndex = history.index;
    }
  }

  // Restored/background tabs stay as lightweight metadata until first activation.
  if (payload.active) activateTab(payload.id);
  publishMemoryStatus();
  return tabSnapshot(payload.id, record);
}

async function canHibernateSafely(tabId, record) {
  if (!record.view || record.view.webContents.isDestroyed()) return { allowed: false, reason: 'Already sleeping' };
  if (isDisplayedTab(tabId)) return { allowed: false, reason: 'Visible tab' };
  // Pinning controls tab order, not memory residency. Pinned tabs can sleep.
  if (record.loading || record.view.webContents.isLoadingMainFrame()) return { allowed: false, reason: 'Page is loading' };
  if (record.activeDownloadCount > 0) return { allowed: false, reason: 'Download in progress' };

  const wc = record.view.webContents;
  try {
    if (record.mediaPlaying || record.audioPlaying || wc.isCurrentlyAudible()) return { allowed: false, reason: 'Playing audio or video' };
    if (typeof wc.isBeingCaptured === 'function' && wc.isBeingCaptured()) return { allowed: false, reason: 'Screen or media capture active' };
  } catch {
    return { allowed: false, reason: 'Page state unavailable' };
  }

  // Check likely-to-lose work only when a tab is actually a hibernation
  // candidate. Avoid broad contenteditable checks: many sites keep populated
  // editors in the DOM even when no user edits are pending.
  try {
    const pageProtection = await wc.executeJavaScript(`(() => {
      const fields = document.querySelectorAll('input, textarea, select');
      for (const field of fields) {
        if (field instanceof HTMLInputElement && ['button', 'submit', 'reset', 'file', 'hidden'].includes(field.type)) continue;
        if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) {
          if (field.checked !== field.defaultChecked) return { protected: true, reason: 'Unsaved form changes' };
          continue;
        }
        if (field instanceof HTMLSelectElement) {
          for (const option of field.options) {
            if (option.selected !== option.defaultSelected) return { protected: true, reason: 'Unsaved form changes' };
          }
          continue;
        }
        if (field.value !== field.defaultValue) return { protected: true, reason: 'Unsaved form changes' };
      }
      // Electron media events are the primary signal; this page-level check
      // catches media elements whose events raced with a hibernation sweep.
      const media = document.querySelectorAll('audio, video');
      for (const element of media) {
        if (!element.paused && !element.ended && element.readyState >= 2) {
          return { protected: true, reason: 'Playing audio or video' };
        }
      }
      const active = document.activeElement;
      if (active && active.isContentEditable && (active.innerText || '').trim()) {
        return { protected: true, reason: 'Focused editor has content' };
      }
      if (window.onbeforeunload) return { protected: true, reason: 'Page has an unload guard' };
      return { protected: false, reason: null };
    })()`, true);
    if (pageProtection?.protected) return { allowed: false, reason: pageProtection.reason };
  } catch {
    return { allowed: false, reason: 'Could not safely inspect page state' };
  }

  return { allowed: true, reason: null };
}

async function hibernateTab(tabId, record) {
  if (record.hibernating || !record.view) return false;
  record.hibernating = true;
  const safety = await canHibernateSafely(tabId, record);
  if (!safety.allowed || isDisplayedTab(tabId) || !record.view) {
    record.hibernating = false;
    record.memoryProtectionReason = safety.reason;
    publishTab(tabId);
    return false;
  }

  record.memoryProtectionReason = null;
  destroyTabView(tabId, record);
  return true;
}

function currentSystemMemoryInfo() {
  try {
    return typeof process.getSystemMemoryInfo === 'function' ? process.getSystemMemoryInfo() : null;
  } catch {
    return null;
  }
}

function hibernationThreshold(record, policy) {
  if (!policy) return Infinity;
  return record.workspaceId === activeWorkspaceId ? policy.activeWorkspaceMs : policy.inactiveWorkspaceMs;
}

async function runMemorySweep({ force = false } = {}) {
  if (memorySweepRunning) return;
  memorySweepRunning = true;
  try {
    const now = Date.now();
    const policy = effectiveMemoryPolicy(memorySaverMode, currentSystemMemoryInfo());
    if (!policy && !force) return;

    const candidates = [...tabs.entries()]
      .filter(([tabId, record]) => record.view && !record.view.webContents.isDestroyed() && !isDisplayedTab(tabId))
      .sort((left, right) => left[1].lastUsedAt - right[1].lastUsedAt);
    let liveCount = memoryStatus().liveTabs;

    for (const [tabId, record] of candidates) {
      const threshold = hibernationThreshold(record, policy);
      const shouldHibernate = shouldHibernateCandidate({
        force,
        liveCount,
        maxLiveTabs: policy?.maxLiveTabs,
        now,
        lastUsedAt: record.lastUsedAt,
        threshold
      });
      if (!shouldHibernate) continue;
      const didHibernate = await hibernateTab(tabId, record);
      if (didHibernate) {
        liveCount = Math.max(0, liveCount - 1);
        // A tab close can release a whole renderer process; invalidate metrics
        // so the next status reflects the reclamation promptly.
        cachedMemoryMetricsAt = 0;
      }
    }
  } finally {
    memorySweepRunning = false;
    publishMemoryStatus();
    if (!hasLivePageViews()) stopMemorySweep();
  }
}

function hasLivePageViews() {
  for (const record of tabs.values()) {
    if (record.view && !record.view.webContents.isDestroyed()) return true;
  }
  return false;
}

function stopMemorySweep() {
  if (memorySweepTimer) clearInterval(memorySweepTimer);
  memorySweepTimer = null;
}

function scheduleMemorySweep() {
  // Off and all-sleeping states should be truly idle: no periodic polling or
  // timer wakeups until a page view is attached again.
  if (memorySaverMode === 'off' || !mainWindow || tabs.size === 0 || !hasLivePageViews()) {
    stopMemorySweep();
    return;
  }
  if (memorySweepTimer) return;
  memorySweepTimer = setInterval(() => {
    runMemorySweep().catch((error) => console.warn('Memory saver sweep failed:', error));
  }, MEMORY_SWEEP_INTERVAL_MS);
  // Do not keep the browser process alive just for the maintenance timer.
  memorySweepTimer.unref?.();
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: '#f5f6f5',
    title: 'Hydrogen',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      ...(privateWindow ? { partition: 'hydrogen-private-chrome' } : {}),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const inheritedEngine = privateWindow && process.argv.find((arg) => arg.startsWith(SEARCH_ENGINE_ARG))?.slice(SEARCH_ENGINE_ARG.length);
  const options = Object.hasOwn(SEARCH_ENGINES, inheritedEngine) ? { query: { searchEngine: inheritedEngine } } : {};
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'), options);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('resize', layoutPages);
  mainWindow.on('closed', () => {
    for (const [tabId, record] of tabs) {
      if (record.view) destroyTabView(tabId, record);
    }
    tabs.clear();
    stopMemorySweep();
    mainWindow = null;
    activeTabId = null;
    activeWorkspaceId = null;
    splitTabIds = [];
    chromeOverlayOpen = false;
    chromeOverlayRevision++;
  });
}


function configureBrowserExtras(browserSession) {
  if (!permissionGrants.has(browserSession)) permissionGrants.set(browserSession, new Map());
  const grants = permissionGrants.get(browserSession);
  if (!trackerProtection.has(browserSession)) {
    const listener = (_details, callback) => {
      const blocked = trackerProtectionEnabled && browserExtras.isTrackerURL(_details.url);
      callback({ cancel: blocked });
    };
    try {
      browserSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, listener);
      trackerProtection.set(browserSession, listener);
    } catch (error) {
      console.warn('Tracker protection could not attach:', error.message);
    }
  }
  browserSession.setPermissionRequestHandler(async (webContents, permission, callback, details = {}) => {
    const origin = details.requestingUrl || webContents.getURL();
    let host = '';
    try { host = new URL(origin).origin; } catch { callback(false); return; }
    const key = host + '|' + permission;
    if (grants.get(key) === true) { callback(true); return; }
    if (!mainWindow || mainWindow.isDestroyed()) { callback(false); return; }
    const choice = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['Block', 'Allow for this session'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      message: 'Allow website permission?',
      detail: host + ' is requesting: ' + permission + '.'
    });
    const allowed = choice.response === 1;
    if (allowed) grants.set(key, true);
    callback(allowed);
  });
  browserSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    let host = '';
    try { host = new URL(requestingOrigin).origin; } catch { return false; }
    return grants.get(host + '|' + permission) === true;
  });
}

function torSocketAvailable(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const finish = (value) => { socket.destroy(); resolve(value); };
    socket.setTimeout(1200, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}



ipcMain.handle('downloads:list', () => [...downloadRecords.values()].map((entry) => ({ ...entry })));
ipcMain.handle('downloads:cancel', (_event, id) => {
  const item = downloadItems.get(id);
  if (!item || item.isDone()) return false;
  item.cancel();
  return true;
});
ipcMain.handle('downloads:open-file', async (_event, id) => {
  const entry = downloadRecords.get(id);
  if (!entry?.savePath || entry.state !== 'completed' || !fs.existsSync(entry.savePath)) return false;
  return shell.openPath(entry.savePath);
});
ipcMain.handle('downloads:clear-completed', () => {
  for (const [id, entry] of downloadRecords) {
    if (entry.state === 'completed' || entry.state === 'cancelled' || entry.state === 'interrupted') {
      downloadRecords.delete(id);
      downloadItems.delete(id);
    }
  }
  return true;
});

ipcMain.handle('extensions:list', () => [...extensionPaths.entries()].map(([id, extensionPath]) => ({ id, path: extensionPath })));
ipcMain.handle('extensions:install', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Select an unpacked Chromium extension folder', properties: ['openDirectory'] });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const extensionPath = result.filePaths[0];
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(extensionPath, 'manifest.json'), 'utf8')); }
  catch { throw new Error('The selected folder does not contain a readable manifest.json.'); }
  const validation = browserExtras.sanitizeExtensionManifest(manifest);
  if (!validation.valid) throw new Error(validation.reason);
  const targetSession = session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION);
  const extension = await targetSession.loadExtension(extensionPath, { allowFileAccess: false });
  extensionPaths.set(extension.id, extensionPath);
  fs.writeFileSync(path.join(app.getPath('userData'), 'extensions.json'), JSON.stringify([...extensionPaths.values()]), { mode: 0o600 });
  return { canceled: false, id: extension.id, name: extension.name || validation.name, version: extension.version || validation.version };
});
ipcMain.handle('extensions:remove', async (_event, id) => {
  if (typeof id !== 'string') return false;
  const targetSession = session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION);
  if (!targetSession.getExtension(id)) return false;
  targetSession.removeExtension(id);
  extensionPaths.delete(id);
  fs.writeFileSync(path.join(app.getPath('userData'), 'extensions.json'), JSON.stringify([...extensionPaths.values()]), { mode: 0o600 });
  return true;
});
ipcMain.handle('privacy:tracker-status', () => ({ enabled: trackerProtectionEnabled, blockedDomains: browserExtras.BLOCKED_HOSTS.length }));
ipcMain.handle('permissions:clear-session', () => {
  const partitions = [session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION)];
  if (!privateWindow) partitions.push(session.fromPartition(PRIVATE_PARTITION));
  for (const target of partitions) permissionGrants.get(target)?.clear();
  return true;
});
ipcMain.handle('privacy:tracker-toggle', (_event, enabled) => {
  trackerProtectionEnabled = enabled === true;
  return { enabled: trackerProtectionEnabled, blockedDomains: browserExtras.BLOCKED_HOSTS.length };
});
ipcMain.handle('privacy:tor-connect', async (_event, port = 9050) => {
  const safePort = Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 9050;
  if (!await torSocketAvailable(safePort)) throw new Error('No Tor SOCKS service is listening on 127.0.0.1:' + safePort + '. Start a Tor daemon or Tor Browser first.');
  const partitions = [session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION)];
  if (!privateWindow) partitions.push(session.fromPartition(PRIVATE_PARTITION));
  for (const target of partitions) await target.setProxy({ proxyRules: 'socks5://127.0.0.1:' + safePort });
  for (const target of partitions) await target.closeAllConnections();
  torConnected = true;
  return { connected: true, port: safePort, note: 'Traffic is proxied through the local SOCKS endpoint; verify the Tor circuit independently.' };
});
ipcMain.handle('privacy:tor-disconnect', async () => {
  const partitions = [session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION)];
  if (!privateWindow) partitions.push(session.fromPartition(PRIVATE_PARTITION));
  for (const target of partitions) await target.setProxy({ mode: 'direct' });
  for (const target of partitions) await target.closeAllConnections();
  torConnected = false;
  return { connected: false };
});
ipcMain.handle('tabs:reader', async (_event, sourceId) => {
  const source = tabs.get(sourceId);
  if (!source?.view || source.view.webContents.isDestroyed()) throw new Error('The active page is not ready for reader mode.');
  const article = await source.view.webContents.executeJavaScript(`(() => {
    const root = document.querySelector('article') || document.querySelector('main') || document.body;
    return { title: document.title || 'Reader view', text: (root?.innerText || '').slice(0, 500000) };
  })()`, true);
  const html = browserExtras.buildReaderHTML(article);
  await source.view.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  return true;
});
ipcMain.handle('backup:export', async (_event, state) => {
  if (!state || typeof state !== 'object' || !Array.isArray(state.workspaces)) throw new Error('Invalid browser state.');
  const payload = JSON.stringify({ format: 'hydrogen-backup', version: 1, exportedAt: new Date().toISOString(), state });
  const encrypted = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(payload) : null;
  if (!encrypted) throw new Error('Secure backup encryption is unavailable on this system.');
  const result = await dialog.showSaveDialog(mainWindow, { title: 'Export encrypted Hydrogen backup', defaultPath: 'Hydrogen-backup.hydrogen', filters: [{ name: 'Hydrogen encrypted backup', extensions: ['hydrogen'] }] });
  if (result.canceled || !result.filePath) return { canceled: true };
  fs.writeFileSync(result.filePath, encrypted, { mode: 0o600 });
  return { canceled: false, path: result.filePath };
});
ipcMain.handle('backup:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Import encrypted Hydrogen backup', properties: ['openFile'], filters: [{ name: 'Hydrogen encrypted backup', extensions: ['hydrogen'] }] });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure backup decryption is unavailable on this system.');
  const stat = fs.statSync(result.filePaths[0]);
  if (stat.size > 20 * 1024 * 1024) throw new Error('Backup file is too large.');
  const payload = JSON.parse(safeStorage.decryptString(fs.readFileSync(result.filePaths[0])));
  const validation = browserExtras.validateBackup(payload);
  if (!validation.valid) throw new Error(validation.reason);
  return { canceled: false, state: payload.state, exportedAt: payload.exportedAt || null };
});

ipcMain.handle('tabs:create', (_event, payload) => createPageTab(payload));
ipcMain.handle('tabs:activate', (_event, id) => activateTab(id));
ipcMain.handle('tabs:deactivate', () => {
  activeTabId = null;
  splitTabIds = [];
  layoutPages();
  scheduleMemorySweep();
  return true;
});
ipcMain.handle('tabs:close', (_event, id) => closeTab(id));
ipcMain.handle('tabs:set-metadata', (_event, payload) => {
  if (!payload || typeof payload.id !== 'string') return false;
  const record = tabs.get(payload.id);
  if (!record) return false;
  if (typeof payload.workspaceId === 'string') record.workspaceId = payload.workspaceId;
  if (splitTabIds.includes(payload.id) && splitTabIds.some((id) => tabs.get(id)?.workspaceId !== activeWorkspaceId)) {
    splitTabIds = [];
    layoutPages();
  }
  if (typeof payload.pinned === 'boolean') record.pinned = payload.pinned;
  if (record.memoryProtectionReason === 'Pinned tab') record.memoryProtectionReason = null;
  scheduleMemorySweep();
  return true;
});
ipcMain.handle('tabs:set-active-workspace', (_event, workspaceId) => {
  if (typeof workspaceId !== 'string') return false;
  activeWorkspaceId = workspaceId;
  scheduleMemorySweep();
  return true;
});
ipcMain.handle('tabs:navigate', async (_event, { id, url }) => {
  const record = tabs.get(id);
  if (!record) return false;
  const target = safeURL(url);
  if (/^(mailto:|tel:)/i.test(target)) {
    await shell.openExternal(target);
    return true;
  }
  const view = ensureTabView(id);
  record.historyEntries = [];
  record.historyIndex = -1;
  record.url = target;
  record.lastUsedAt = Date.now();
  await view.webContents.loadURL(target);
  return true;
});
ipcMain.handle('tabs:back', async (_event, id) => {
  const view = ensureTabView(id);
  if (view?.webContents.navigationHistory.canGoBack()) view.webContents.navigationHistory.goBack();
});
ipcMain.handle('tabs:forward', async (_event, id) => {
  const view = ensureTabView(id);
  if (view?.webContents.navigationHistory.canGoForward()) view.webContents.navigationHistory.goForward();
});
ipcMain.handle('tabs:reload', (_event, id, hard) => {
  const contents = ensureTabView(id)?.webContents;
  if (hard) contents?.reloadIgnoringCache();
  else contents?.reload();
});
ipcMain.handle('tabs:stop', (_event, id) => tabs.get(id)?.view?.webContents.stop());
ipcMain.handle('tabs:focus', (_event, id) => {
  const view = ensureTabView(id);
  if (view) {
    activateTab(id);
    if (!chromeOverlayOpen) view.webContents.focus();
  }
});
ipcMain.handle('ui:overlay', (_event, open) => setChromeOverlay(open === true));
ipcMain.handle('ui:focus-chrome', () => mainWindow?.webContents.focus());
ipcMain.handle('tabs:split', (_event, id) => {
  if (id === null) {
    splitTabIds = [];
  } else {
    const left = tabs.get(activeTabId);
    const right = tabs.get(id);
    if (!left || !right || id === activeTabId || left.workspaceId !== right.workspaceId || left.private !== right.private) return false;
    splitTabIds = [activeTabId, id];
    ensureTabView(id);
  }
  layoutPages();
  return true;
});
ipcMain.handle('tabs:find', (_event, { id, text, next, forward }) => {
  const contents = tabs.get(id)?.view?.webContents;
  if (!contents) return;
  if (typeof text === 'string' && text.length) return contents.findInPage(text.slice(0, 1000), { findNext: next === true, forward: forward !== false });
  contents.stopFindInPage('clearSelection');
});
ipcMain.handle('tabs:zoom', (_event, id, step) => {
  const contents = tabs.get(id)?.view?.webContents;
  if (contents && [-1, 0, 1].includes(step)) contents.zoomLevel = step ? Math.max(-3, Math.min(6, contents.zoomLevel + step)) : 0;
});
ipcMain.handle('tabs:print', (_event, id) => {
  const contents = tabs.get(id)?.view?.webContents;
  if (contents) contents.print({ printBackground: true });
});
ipcMain.handle('tabs:qr', (_event, id) => {
  const url = tabs.get(id)?.url;
  if (!url || !/^https?:\/\//i.test(url)) throw new Error('Open a website to make a QR code.');
  return require('qrcode').toDataURL(url, { width: 260, margin: 3 });
});
ipcMain.handle('tabs:set-muted', (_event, id, muted) => {
  const record = tabs.get(id);
  if (!record) return;
  record.muted = muted === true;
  record.view?.webContents.setAudioMuted(record.muted);
  publishTab(id);
});
ipcMain.handle('ui:fullscreen', () => mainWindow?.setFullScreen(!mainWindow.isFullScreen()));
ipcMain.handle('app:clear-browsing-data', async () => {
  const profile = session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION);
  await Promise.all([profile.clearStorageData(), profile.clearCache()]);
  for (const record of tabs.values()) {
    if (record.private !== privateWindow) continue;
    record.view?.webContents.navigationHistory.clear();
    record.historyEntries = [];
    record.historyIndex = -1;
  }
});
ipcMain.handle('ui:set-chrome-bounds', (_event, bounds) => {
  if (!bounds || !Number.isFinite(bounds.y) || !Number.isFinite(bounds.width)) return;
  chromeBounds = {
    x: Math.max(0, Math.round(bounds.x || 0)),
    y: Math.max(0, Math.round(bounds.y)),
    width: Math.max(0, Math.round(bounds.width)),
    height: Math.max(0, Math.round(bounds.height || 0))
  };
  layoutPages();
});
ipcMain.handle('memory:get-status', () => memoryStatus());
ipcMain.handle('memory:set-mode', (_event, mode) => {
  if (!Object.hasOwn(MEMORY_MODES, mode)) return memoryStatus();
  memorySaverMode = mode;
  for (const record of tabs.values()) record.memoryProtectionReason = null;
  scheduleMemorySweep();
  runMemorySweep().catch((error) => console.warn('Memory saver sweep failed:', error));
  return memoryStatus();
});
ipcMain.handle('memory:hibernate-now', async () => {
  await runMemorySweep({ force: true });
  return memoryStatus();
});
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:is-private-window', () => privateWindow);
ipcMain.handle('app:open-private-window', (_event, searchEngine) => new Promise((resolve, reject) => {
  const args = process.defaultApp ? [app.getAppPath(), PRIVATE_WINDOW_ARG] : [PRIVATE_WINDOW_ARG];
  if (Object.hasOwn(SEARCH_ENGINES, searchEngine)) args.push(SEARCH_ENGINE_ARG + searchEngine);
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
  child.once('error', reject);
  child.once('spawn', () => {
    child.unref();
    resolve();
  });
}));
ipcMain.handle('updates:get-status', () => updateController?.getStatus() || { state: 'unavailable', message: 'The update service is not ready.', supported: false });
ipcMain.handle('updates:check', () => updateController?.checkForUpdates() || { state: 'unavailable', message: 'The update service is not ready.', supported: false });
ipcMain.handle('updates:install', () => updateController?.installUpdate() || { state: 'unavailable', message: 'The update service is not ready.', supported: false });
ipcMain.handle('app:open-downloads', () => shell.openPath(app.getPath('downloads')));
ipcMain.handle('app:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https:\/\//i.test(url)) return shell.openExternal(url);
  return false;
});
ipcMain.handle('ui:devtools', (_event, id) => {
  const view = ensureTabView(id);
  if (view) view.webContents.toggleDevTools();
});


// Browser import is deliberately read-only against source profiles. The main
// process owns filesystem access; renderer code receives only sanitized data.
ipcMain.handle('import:discover-profiles', () => {
  browserImportProfiles.clear();
  const profiles = browserImport.discoverBrowserProfiles();
  for (const profile of profiles) browserImportProfiles.set(profile.id, profile);
  return profiles.map((profile) => ({
    id: profile.id,
    browser: profile.browser,
    label: profile.label,
    profileName: profile.profileName,
    hasBookmarks: profile.hasBookmarks,
    hasHistory: profile.hasHistory,
    hasOpenTabs: profile.hasOpenTabs,
    kind: profile.kind
  }));
});

ipcMain.handle('import:choose-profile-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose a browser profile folder',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const fs = require('node:fs');
  let profileDir = result.filePaths[0];
  const isFirefoxProfile = (dir) => fs.existsSync(path.join(dir, 'places.sqlite'));
  const isChromiumProfile = (dir) => fs.existsSync(path.join(dir, 'Bookmarks')) || fs.existsSync(path.join(dir, 'History'));
  if (!isFirefoxProfile(profileDir) && !isChromiumProfile(profileDir)) {
    // Accept a Chromium User Data root as a convenience; choose its Default
    // profile. Additional Profile N folders can be selected individually.
    const defaultProfile = path.join(profileDir, 'Default');
    if (isFirefoxProfile(defaultProfile) || isChromiumProfile(defaultProfile)) profileDir = defaultProfile;
  }
  const firefox = isFirefoxProfile(profileDir);
  const chromium = isChromiumProfile(profileDir);
  if (!firefox && !chromium) throw new Error('This folder does not look like a supported Chromium or Firefox profile. Choose a profile folder (for example “Default”) or its Chromium User Data root.');
  const profile = {
    id: `custom:${require('node:crypto').randomUUID()}`,
    browser: firefox ? 'Firefox-compatible' : 'Chromium-compatible',
    label: `Custom ${firefox ? 'Firefox' : 'Chromium'} profile`,
    profileName: path.basename(profileDir),
    profileDir,
    kind: firefox ? 'firefox' : 'chromium',
    hasBookmarks: firefox ? fs.existsSync(path.join(profileDir, 'places.sqlite')) : fs.existsSync(path.join(profileDir, 'Bookmarks')),
    hasHistory: fs.existsSync(path.join(profileDir, firefox ? 'places.sqlite' : 'History')),
    hasOpenTabs: fs.existsSync(path.join(profileDir, 'Sessions'))
  };
  browserImportProfiles.set(profile.id, profile);
  return { canceled: false, profile: { id: profile.id, browser: profile.browser, label: profile.label, profileName: profile.profileName, hasBookmarks: profile.hasBookmarks, hasHistory: profile.hasHistory, hasOpenTabs: profile.hasOpenTabs, kind: profile.kind } };
});

ipcMain.handle('import:profile-data', async (_event, options = {}) => {
  const profile = browserImportProfiles.get(String(options.profileId || ''));
  if (!profile) throw new Error('That browser profile is no longer available. Scan for browsers again.');
  const data = await browserImport.readProfileData(profile, {
    bookmarks: options.bookmarks !== false,
    history: options.history !== false
  });
  return {
    source: profile.label,
    profileName: profile.profileName,
    bookmarks: data.bookmarks,
    history: data.history,
    warnings: data.warnings
  };
});

ipcMain.handle('import:bookmark-html', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import bookmarks',
    properties: ['openFile'],
    filters: [{ name: 'Bookmark HTML', extensions: ['html', 'htm'] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true, bookmarks: [] };
  const fs = require('node:fs');
  const stat = fs.statSync(result.filePaths[0]);
  if (stat.size > 32 * 1024 * 1024) throw new Error('Bookmark file is larger than 32 MB.');
  const bookmarks = browserImport.parseBookmarkHTML(fs.readFileSync(result.filePaths[0], 'utf8'));
  return { canceled: false, bookmarks, source: path.basename(result.filePaths[0]) };
});

ipcMain.handle('import:url-list', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import open tabs from a URL list',
    properties: ['openFile'],
    filters: [{ name: 'Text or CSV URL list', extensions: ['txt', 'csv', 'html', 'htm'] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true, tabs: [] };
  const fs = require('node:fs');
  const stat = fs.statSync(result.filePaths[0]);
  if (stat.size > 8 * 1024 * 1024) throw new Error('URL list is larger than 8 MB.');
  const text = fs.readFileSync(result.filePaths[0], 'utf8');
  const urls = /<a\b/i.test(text) ? browserImport.parseBookmarkHTML(text) : browserImport.parseURLList(text);
  return { canceled: false, tabs: urls.slice(0, 500), source: path.basename(result.filePaths[0]) };
});

ipcMain.handle('import:clipboard-url-list', () => ({
  tabs: browserImport.parseURLList(clipboard.readText()),
  source: 'Clipboard links'
}));

ipcMain.handle('import:password-csv', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import passwords from CSV',
    properties: ['openFile'],
    filters: [{ name: 'Password CSV', extensions: ['csv'] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true, imported: 0 };
  const imported = await browserImport.importPasswordCsv({
    filePath: result.filePaths[0],
    safeStorage,
    userDataPath: app.getPath('userData')
  });
  return { canceled: false, ...imported };
});

app.whenReady().then(async () => {
  // All workspaces share this profile; sleeping tabs release page renderers but retain cookies and site storage.
  const profile = session.fromPartition(privateWindow ? PRIVATE_PARTITION : PROFILE_PARTITION);
  const attachSession = (browserSession) => {
    attachBrowserSessionHandlers(browserSession, {
    dialog,
    getMainWindow: () => mainWindow,
    getSourceRecord: (sourceContents) => [...tabs.values()].find((record) => record.view?.webContents === sourceContents) || null,
    getDownloadsDirectory: () => app.getPath('downloads'),
    joinPath: path.join,
    scheduleMemorySweep,
    warn: (...args) => console.warn(...args)
    });
    configureBrowserExtras(browserSession);
    browserSession.on('will-download', (_event, item) => {
      if (browserSession === session.fromPartition(PRIVATE_PARTITION)) return;
      const id = require('node:crypto').randomUUID();
      const entry = {
        id,
        filename: item.getFilename(),
        url: item.getURL(),
        savePath: item.getSavePath() || '',
        state: 'progressing',
        receivedBytes: item.getReceivedBytes(),
        totalBytes: item.getTotalBytes()
      };
      downloadRecords.set(id, entry);
      downloadItems.set(id, item);
      const refresh = () => {
        entry.filename = item.getFilename();
        entry.savePath = item.getSavePath() || entry.savePath;
        entry.receivedBytes = item.getReceivedBytes();
        entry.totalBytes = item.getTotalBytes();
      };
      item.on('updated', (_updateEvent, state) => {
        refresh();
        if (state === 'interrupted') entry.state = 'interrupted';
        else if (state === 'progressing') entry.state = 'progressing';
        sendToChrome('downloads:changed', { ...entry });
      });
      item.once('done', (_doneEvent, state) => {
        refresh();
        entry.state = state === 'completed' ? 'completed' : state;
        sendToChrome('downloads:changed', { ...entry });
      });
      sendToChrome('downloads:changed', { ...entry });
    });
  };
  // Private tabs use the same download UX and active-download memory protection,
  // but their cookies and browsing data remain in the temporary session.
  attachSession(profile);
  if (!privateWindow) attachSession(session.fromPartition(PRIVATE_PARTITION));
  if (!privateWindow) {
    try {
      const savedPaths = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'extensions.json'), 'utf8'));
      if (Array.isArray(savedPaths)) for (const extensionPath of savedPaths.slice(0, 50)) {
        if (!fs.existsSync(path.join(extensionPath, 'manifest.json'))) continue;
        try {
          const extension = await profile.loadExtension(extensionPath, { allowFileAccess: false });
          extensionPaths.set(extension.id, extensionPath);
        } catch (error) { console.warn('Could not restore extension:', error.message); }
      }
    } catch { /* First launch or no extension registry. */ }
  }

  updateController = createUpdateController({
    app,
    autoUpdater,
    send: (status) => sendToChrome('updates:status', status)
  });

  createMainWindow();
  scheduleMemorySweep();
  // Check after the UI has opened; source runs and unsupported Linux packages
  // return an explanatory status without attempting a network update.
  if (!privateWindow) {
    const updateCheckTimer = setTimeout(() => updateController?.checkForUpdates(), 15_000);
    updateCheckTimer.unref?.();
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
}).catch((error) => {
  console.error('Failed to start Hydrogen:', error);
});

app.on('before-quit', stopMemorySweep);

app.on('window-all-closed', () => {
  if (privateWindow || process.platform !== 'darwin') app.quit();
});
