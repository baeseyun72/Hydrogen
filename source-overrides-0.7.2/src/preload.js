'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Map();
function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const wrapped = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, wrapped);
  const remove = () => {
    ipcRenderer.removeListener(channel, wrapped);
    listeners.delete(wrapped);
  };
  listeners.set(wrapped, remove);
  return remove;
}

contextBridge.exposeInMainWorld('hydrogen', {
  createTab: (payload) => ipcRenderer.invoke('tabs:create', payload),
  activateTab: (id) => ipcRenderer.invoke('tabs:activate', id),
  deactivateTab: () => ipcRenderer.invoke('tabs:deactivate'),
  closeTab: (id) => ipcRenderer.invoke('tabs:close', id),
  setTabMetadata: (payload) => ipcRenderer.invoke('tabs:set-metadata', payload),
  setActiveWorkspace: (id) => ipcRenderer.invoke('tabs:set-active-workspace', id),
  navigate: (payload) => ipcRenderer.invoke('tabs:navigate', payload),
  back: (id) => ipcRenderer.invoke('tabs:back', id),
  forward: (id) => ipcRenderer.invoke('tabs:forward', id),
  reload: (id, hard) => ipcRenderer.invoke('tabs:reload', id, hard),
  stop: (id) => ipcRenderer.invoke('tabs:stop', id),
  focusTab: (id) => ipcRenderer.invoke('tabs:focus', id),
  setChromeBounds: (bounds) => ipcRenderer.invoke('ui:set-chrome-bounds', bounds),
  setChromeOverlay: (open) => ipcRenderer.invoke('ui:overlay', open),
  focusChrome: () => ipcRenderer.invoke('ui:focus-chrome'),
  splitTab: (id) => ipcRenderer.invoke('tabs:split', id),
  findInTab: (options) => ipcRenderer.invoke('tabs:find', options),
  zoomTab: (id, step) => ipcRenderer.invoke('tabs:zoom', id, step),
  printTab: (id) => ipcRenderer.invoke('tabs:print', id),
  pageQR: (id) => ipcRenderer.invoke('tabs:qr', id),
  muteTab: (id, muted) => ipcRenderer.invoke('tabs:set-muted', id, muted),
  clearBrowsingData: () => ipcRenderer.invoke('app:clear-browsing-data'),
  toggleFullscreen: () => ipcRenderer.invoke('ui:fullscreen'),
  getMemoryStatus: () => ipcRenderer.invoke('memory:get-status'),
  setMemorySaverMode: (mode) => ipcRenderer.invoke('memory:set-mode', mode),
  hibernateInactiveTabs: () => ipcRenderer.invoke('memory:hibernate-now'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  isPrivateWindow: () => ipcRenderer.invoke('app:is-private-window'),
  openPrivateWindow: (searchEngine) => ipcRenderer.invoke('app:open-private-window', searchEngine),
  getUpdateStatus: () => ipcRenderer.invoke('updates:get-status'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  openDownloads: () => ipcRenderer.invoke('app:open-downloads'),
  listDownloads: () => ipcRenderer.invoke('downloads:list'),
  cancelDownload: (id) => ipcRenderer.invoke('downloads:cancel', id),
  openDownloadedFile: (id) => ipcRenderer.invoke('downloads:open-file', id),
  clearCompletedDownloads: () => ipcRenderer.invoke('downloads:clear-completed'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  toggleDevTools: (id) => ipcRenderer.invoke('ui:devtools', id),
  discoverImportProfiles: () => ipcRenderer.invoke('import:discover-profiles'),
  chooseImportProfileFolder: () => ipcRenderer.invoke('import:choose-profile-folder'),
  importProfileData: (options) => ipcRenderer.invoke('import:profile-data', options),
  importBookmarkHTML: () => ipcRenderer.invoke('import:bookmark-html'),
  importURLList: () => ipcRenderer.invoke('import:url-list'),
  importClipboardURLList: () => ipcRenderer.invoke('import:clipboard-url-list'),
  importPasswordCSV: () => ipcRenderer.invoke('import:password-csv'),
  listExtensions: () => ipcRenderer.invoke('extensions:list'),
  installExtension: () => ipcRenderer.invoke('extensions:install'),
  removeExtension: (id) => ipcRenderer.invoke('extensions:remove', id),
  getTrackerStatus: () => ipcRenderer.invoke('privacy:tracker-status'),
  setTrackerProtection: (enabled) => ipcRenderer.invoke('privacy:tracker-toggle', enabled),
  clearSessionPermissions: () => ipcRenderer.invoke('permissions:clear-session'),
  connectTor: (port) => ipcRenderer.invoke('privacy:tor-connect', port),
  disconnectTor: () => ipcRenderer.invoke('privacy:tor-disconnect'),
  createReaderView: (sourceId) => ipcRenderer.invoke('tabs:reader', sourceId),
  exportBackup: (state) => ipcRenderer.invoke('backup:export', state),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  onTabState: (callback) => subscribe('page:tab-state', callback),
  onPaneActivated: (callback) => subscribe('page:pane-activated', callback),
  onFindResult: (callback) => subscribe('page:find-result', callback),
  onTabClosed: (callback) => subscribe('page:tab-closed', callback),
  onTabFavicon: (callback) => subscribe('page:tab-favicon', callback),
  onLoadError: (callback) => subscribe('page:load-error', callback),
  onRendererGone: (callback) => subscribe('page:renderer-gone', callback),
  onMemoryStatus: (callback) => subscribe('memory:status', callback),
  onUpdateStatus: (callback) => subscribe('updates:status', callback),
  onDownloadChanged: (callback) => subscribe('downloads:changed', callback),
  onHistoryEntry: (callback) => subscribe('page:history-entry', callback),
  onNewTabRequested: (callback) => subscribe('browser:open-requested-url', callback),
  onShortcut: (callback) => subscribe('browser:shortcut', callback)
});
