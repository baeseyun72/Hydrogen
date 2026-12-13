'use strict';

const STORAGE_KEY = 'tern.browser.state.v1';
const ICONS = ['⌂', '◈', '✦', '▦', '◎', '◇', '◉', '△', '☼', '⌘'];
const STACK_COLORS = ['#07538f', '#6b83a1', '#9b7ca5', '#b18c62', '#728f9d', '#ad7973'];
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const makeId = (prefix = 'id') => `${prefix}-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const TOOLBAR_ACTIONS = [
  ['back', 'Back', 'back', true, 'back-button'],
  ['forward', 'Forward', 'forward', true, 'forward-button'],
  ['reload', 'Reload', 'reload', true, 'reload-button'],
  ['home', 'Home', 'home', true, 'before'],
  ['split', 'Split view', 'panel', false, 'after'],
  ['collapse', 'Collapse tabs', 'stack', true, 'before'],
  ['new-tab', 'New tab', 'plus', false, 'before'],
  ['media', 'Media controls', 'media', false, 'after'],
  ['tab-search', 'Tab search', 'search', true, 'after'],
  ['bookmarks', 'Bookmarks', 'star', false, 'after'],
  ['downloads', 'Downloads', 'download', true, 'downloads-button'],
  ['clear-data', 'Delete browsing data', 'trash', false, 'after'],
  ['private-tab', 'New private tab', 'lock', true, 'new-private-tab'],
  ['private-window', 'New private window', 'window', false, 'after'],
  ['print', 'Print', 'print', false, 'after'],
  ['qr', 'Create QR code', 'grid', false, 'after'],
  ['veritas', 'Veritas writing sidebar', 'spark', true, 'after'],
  ['main-menu', 'Main menu', 'more', true, 'page-menu-button']
];
const VERITAS_DEFAULT_URL = 'http://127.0.0.1:8000';
const VERITAS_TONES = ['clearer', 'concise', 'formal', 'conversational', 'academic'];
const VERITAS_STRATEGIES = ['fast', 'balanced', 'reviewed'];
const defaultVeritas = () => ({ open: false, url: VERITAS_DEFAULT_URL, tone: 'clearer', strategy: 'balanced' });
const OVERLAY_SELECTOR = '.popover, .context-menu, .modal-backdrop, .library-panel, .privacy-panel';

const defaultState = () => ({
  workspaces: [{ id: 'workspace-main', name: 'Main', icon: '⌂', color: '#07538f', tabs: [], stacks: [], lastActiveTabId: null }],
  activeWorkspaceId: 'workspace-main',
  activeTabId: null,
  stackLayout: 'two-level',
  verticalTabs: false,
  openInCurrentStack: false,
  darkMode: false,
  themeMode: 'system',
  searchEngine: 'google',
  memorySaverMode: 'balanced',
  toolbar: {},
  veritas: defaultVeritas(),
  tabsCollapsed: false,
  bookmarks: [],
  history: []
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!parsed || !Array.isArray(parsed.workspaces) || !parsed.workspaces.length) return defaultState();
    parsed.workspaces = parsed.workspaces.map((workspace) => ({
      id: String(workspace.id || makeId('workspace')),
      name: String(workspace.name || 'Workspace').slice(0, 48),
      icon: String(workspace.icon || '◈'),
      color: String(workspace.color || '#07538f'),
      tabs: Array.isArray(workspace.tabs) ? workspace.tabs.filter((tab) => tab && typeof tab.id === 'string').map((tab) => ({
        id: tab.id,
        url: String(tab.url || window.HydrogenSearch.searchEngineHome(parsed.searchEngine)),
        title: String(tab.title || 'New tab'),
        favicon: typeof tab.favicon === 'string' ? tab.favicon : null,
        stackId: typeof tab.stackId === 'string' ? tab.stackId : null,
        pinned: Boolean(tab.pinned),
        hibernated: Boolean(tab.hibernated),
        memoryProtectionReason: typeof tab.memoryProtectionReason === 'string' ? tab.memoryProtectionReason : null,
        historyEntries: Array.isArray(tab.historyEntries) ? tab.historyEntries.filter((entry) => entry && typeof entry.url === 'string').slice(-30) : [],
        historyIndex: Number.isInteger(tab.historyIndex) ? tab.historyIndex : -1
      })) : [],
      stacks: Array.isArray(workspace.stacks) ? workspace.stacks.filter((stack) => stack && typeof stack.id === 'string').map((stack) => ({
        id: stack.id,
        name: String(stack.name || 'Stack').slice(0, 48),
        color: String(stack.color || '#07538f')
      })) : [],
      lastActiveTabId: typeof workspace.lastActiveTabId === 'string' ? workspace.lastActiveTabId : null
    }));
    parsed.activeWorkspaceId = parsed.workspaces.some((workspace) => workspace.id === parsed.activeWorkspaceId)
      ? parsed.activeWorkspaceId : parsed.workspaces[0].id;
    parsed.activeTabId = typeof parsed.activeTabId === 'string' ? parsed.activeTabId : null;
    parsed.stackLayout = ['two-level', 'compact', 'accordion'].includes(parsed.stackLayout) ? parsed.stackLayout : 'two-level';
    parsed.verticalTabs = Boolean(parsed.verticalTabs);
    parsed.openInCurrentStack = Boolean(parsed.openInCurrentStack);
    parsed.darkMode = Boolean(parsed.darkMode);
    parsed.themeMode = ['system', 'light', 'dark'].includes(parsed.themeMode) ? parsed.themeMode : (parsed.darkMode ? 'dark' : 'system');
    parsed.searchEngine = Object.hasOwn(window.HydrogenSearch?.SEARCH_ENGINES || {}, parsed.searchEngine) ? parsed.searchEngine : 'google';
    parsed.memorySaverMode = ['balanced', 'maximum', 'off'].includes(parsed.memorySaverMode) ? parsed.memorySaverMode : 'balanced';
    parsed.bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks.slice(0, 8000) : [];
    parsed.history = Array.isArray(parsed.history) ? parsed.history.slice(0, 8000) : [];
    parsed.toolbar = Object.fromEntries(TOOLBAR_ACTIONS
      .filter(([id]) => typeof parsed.toolbar?.[id] === 'boolean')
      .map(([id]) => [id, parsed.toolbar[id]]));
    parsed.tabsCollapsed = parsed.tabsCollapsed === true;
    const veritas = parsed.veritas && typeof parsed.veritas === 'object' ? parsed.veritas : {};
    parsed.veritas = {
      open: veritas.open === true,
      url: typeof veritas.url === 'string' && veritas.url.length <= 200 ? veritas.url : VERITAS_DEFAULT_URL,
      tone: VERITAS_TONES.includes(veritas.tone) ? veritas.tone : 'clearer',
      strategy: VERITAS_STRATEGIES.includes(veritas.strategy) ? veritas.strategy : 'balanced'
    };
    return parsed;
  } catch {
    return defaultState();
  }
}

const state = loadState();
let selectedTabIds = new Set();
let toastTimer = null;
let modalResolver = null;
let currentContextTarget = null;
let lastFocusedTabId = null;
let privateWindow = false;
let overlayOpen = false;
let overlayRevision = 0;
let pendingPageFocus = null;
let splitTabs = [];
let findRequest = null;
let findTabId = null;
let lastMenuPoint = { x: 120, y: 120 };
let appVersion = '';
const closedTabs = [];
const MAX_CLOSED_TABS = 25;

function rememberClosedTab(tab, workspaceId) {
  if (!tab || tab.private) return;
  closedTabs.unshift({ ...tab, workspaceId });
  if (closedTabs.length > MAX_CLOSED_TABS) closedTabs.length = MAX_CLOSED_TABS;
}

let persistTimer = null;

function persistNow() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  try {
    const snapshot = structuredClone(state);
    for (const workspace of snapshot.workspaces) { workspace.tabs = workspace.tabs.filter((tab) => !tab.private); const liveStackIds = new Set(workspace.tabs.map((tab) => tab.stackId).filter(Boolean)); workspace.stacks = workspace.stacks.filter((stack) => liveStackIds.has(stack.id)); }
    if (snapshot.activeTabId && !snapshot.workspaces.some((workspace) => workspace.tabs.some((tab) => tab.id === snapshot.activeTabId))) snapshot.activeTabId = null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (error) {
    console.warn('Could not save browser state:', error);
  }
}

// Coalesce rapid title/loading/favicon events into one localStorage write.
// The browser chrome process is single-threaded, so synchronous writes on every
// page event can cause visible jank with many restored tabs.
function persist() {
  if (persistTimer) return;
  persistTimer = setTimeout(persistNow, 400);
}

window.addEventListener('pagehide', persistNow);
window.addEventListener('beforeunload', persistNow);

function currentWorkspace() {
  return state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId) || state.workspaces[0];
}

function findWorkspace(workspaceId) {
  return state.workspaces.find((workspace) => workspace.id === workspaceId) || null;
}

function findTab(tabId) {
  for (const workspace of state.workspaces) {
    const index = workspace.tabs.findIndex((tab) => tab.id === tabId);
    if (index >= 0) return { workspace, tab: workspace.tabs[index], index };
  }
  return null;
}

function activeTab() {
  return findTab(state.activeTabId)?.tab || null;
}

function activeStack() {
  const tab = activeTab();
  if (!tab?.stackId) return null;
  return currentWorkspace().stacks.find((stack) => stack.id === tab.stackId) || null;
}

function stackTabs(workspace, stackId) {
  return workspace.tabs.filter((tab) => tab.stackId === stackId);
}

function normalizeStackMembership(workspace) {
  for (const stack of [...workspace.stacks]) {
    const members = stackTabs(workspace, stack.id);
    if (members.length < 2) {
      members.forEach((tab) => { tab.stackId = null; });
      workspace.stacks = workspace.stacks.filter((item) => item.id !== stack.id);
    }
  }
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2300);
}

function setActiveTab(tabId, { focus = false } = {}) {
  const found = findTab(tabId);
  if (!found) return;
  if (state.activeTabId !== tabId) closeFind();
  state.activeWorkspaceId = found.workspace.id;
  window.hydrogen.setActiveWorkspace(found.workspace.id);
  state.activeTabId = tabId;
  found.workspace.lastActiveTabId = tabId;
  lastFocusedTabId = tabId;
  selectedTabIds = new Set([tabId]);
  persist();
  window.hydrogen.activateTab(tabId);
  render();
  if (focus) {
    if (overlayOpen) pendingPageFocus = tabId;
    else window.hydrogen.focusTab(tabId);
  }
}

function deactivatePage() {
  state.activeTabId = null;
  window.hydrogen.deactivateTab();
  updateAddressBar();
}

function updatePageBounds() {
  const chrome = $('#chrome');
  const viewport = $('#page-viewport');
  const sidebar = $('#vertical-sidebar');
  const chromeHeight = Math.ceil(chrome.getBoundingClientRect().height);
  const verticalWidth = sidebar.getBoundingClientRect().width;
  const veritasPanel = $('#veritas-panel');
  veritasPanel.style.top = `${chromeHeight}px`;
  const veritasWidth = veritasPanel.hidden ? 0 : Math.ceil(veritasPanel.getBoundingClientRect().width);
  viewport.style.left = `${verticalWidth}px`;
  viewport.style.top = `${chromeHeight}px`;
  viewport.style.right = `${veritasWidth}px`;
  viewport.style.bottom = '0';
  sidebar.style.top = `${chromeHeight}px`;
  const pageRect = viewport.getBoundingClientRect();
  window.hydrogen.setChromeBounds({
    x: pageRect.left,
    y: pageRect.top,
    width: pageRect.width,
    height: pageRect.height
  });
  const empty = $('#empty-workspace');
  empty.style.top = `${chromeHeight}px`;
  empty.style.left = `${verticalWidth}px`;
  empty.style.right = `${veritasWidth}px`;
  empty.style.bottom = '0';
}

function syncChromeOverlay() {
  const open = $$(OVERLAY_SELECTOR).some((element) => !element.hidden);
  $('#workspace-button').setAttribute('aria-expanded', String(!$('#workspace-menu').hidden));
  $('#settings-button').setAttribute('aria-expanded', String(!$('#settings-menu').hidden));
  if (open === overlayOpen) return;
  overlayOpen = open;
  const revision = ++overlayRevision;
  const preview = $('#page-preview');
  $('#overlay-dismiss').hidden = !open;
  preview.replaceChildren();
  if (open) {
    const bounds = $('#page-viewport').getBoundingClientRect();
    preview.style.inset = `${bounds.top}px 0 0 ${bounds.left}px`;
  }
  window.hydrogen.setChromeOverlay(open).then((images) => {
    if (revision !== overlayRevision) return;
    if (!open) {
      if (pendingPageFocus && pendingPageFocus === state.activeTabId) window.hydrogen.focusTab(pendingPageFocus);
      pendingPageFocus = null;
      return;
    }
    for (const frame of images) {
      const image = document.createElement('img');
      image.src = frame.url;
      image.alt = '';
      image.style.left = `${frame.x}px`;
      image.style.width = `${frame.width}px`;
      preview.append(image);
    }
  }).catch(console.warn);
}

function dismissChromeOverlays({ focusPage = false } = {}) {
  if (!$('#modal-backdrop').hidden) {
    if (modalResolver) closeModal(null);
    else $('#modal-backdrop').hidden = true;
    return;
  }
  if (focusPage && overlayOpen) pendingPageFocus = state.activeTabId;
  $$(OVERLAY_SELECTOR).forEach((element) => { element.hidden = true; });
}

function renderWorkspaceMenu() {
  const menu = $('#workspace-menu');
  const workspace = currentWorkspace();
  menu.innerHTML = '<div class="popover-heading">Workspaces</div>';
  state.workspaces.forEach((item) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `workspace-option${item.id === workspace.id ? ' active' : ''}`;
    row.innerHTML = `<span class="option-icon">${escapeHTML(item.icon)}</span><span class="option-name"></span><span class="option-meta">${item.tabs.length}</span><span class="option-check">${item.id === workspace.id ? '✓' : ''}</span>`;
    row.querySelector('.option-name').textContent = item.name;
    row.addEventListener('click', () => switchWorkspace(item.id));
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      showWorkspaceContext(item.id, event.clientX, event.clientY);
    });
    menu.appendChild(row);
  });
  const divider = document.createElement('div');
  divider.className = 'menu-divider';
  menu.appendChild(divider);
  const create = document.createElement('button');
  create.className = 'menu-button';
  create.innerHTML = '<svg class="icon"><use href="#i-plus"/></svg><span>New workspace</span>';
  create.addEventListener('click', createWorkspace);
  menu.appendChild(create);
  const fromTab = document.createElement('button');
  fromTab.className = 'menu-button';
  fromTab.innerHTML = '<svg class="icon"><use href="#i-window"/></svg><span>Move current tab to new workspace</span>';
  fromTab.disabled = !activeTab();
  fromTab.addEventListener('click', moveCurrentTabToNewWorkspace);
  menu.appendChild(fromTab);
}

function renderWorkspaceHeader() {
  const workspace = currentWorkspace();
  const strip = $('#workspace-tabs');
  const focusedWorkspace = strip.contains(document.activeElement) ? document.activeElement.dataset.workspace : null;
  const activeChanged = strip.dataset.active !== workspace.id;
  strip.dataset.active = workspace.id;
  strip.replaceChildren();
  for (const item of state.workspaces) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'workspace-tab';
    button.dataset.workspace = item.id;
    button.title = `${item.name} · ${item.tabs.length} ${item.tabs.length === 1 ? 'tab' : 'tabs'}`;
    button.setAttribute('aria-pressed', String(item.id === workspace.id));
    const label = document.createElement('span');
    label.textContent = item.name;
    button.append(item.icon, label);
    button.addEventListener('click', () => switchWorkspace(item.id));
    button.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      showWorkspaceContext(item.id, event.clientX, event.clientY);
    });
    strip.append(button);
    if (item.id === focusedWorkspace) button.focus({ preventScroll: true });
    if (item.id === workspace.id && activeChanged) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('#vertical-workspace-label').textContent = `${workspace.name} workspace`;
  renderWorkspaceMenu();
}

function createFavicon(tab) {
  const node = document.createElement('span');
  node.className = 'tab-favicon';
  if (tab.favicon && /^https:\/\//i.test(tab.favicon)) {
    const img = document.createElement('img');
    img.src = tab.favicon;
    img.alt = '';
    img.onerror = () => { node.textContent = '◉'; };
    node.appendChild(img);
  } else {
    node.textContent = '◉';
  }
  return node;
}

function setSelected(tabId, event) {
  if (event && (event.metaKey || event.ctrlKey)) {
    if (selectedTabIds.has(tabId)) selectedTabIds.delete(tabId);
    else selectedTabIds.add(tabId);
    if (!selectedTabIds.size) selectedTabIds.add(tabId);
    renderTabs();
    return true;
  }
  selectedTabIds = new Set([tabId]);
  return false;
}

function makeTabButton(tab, { compact = false, member = false, vertical = false } = {}) {
  const isActive = state.activeTabId === tab.id;
  const selected = selectedTabIds.has(tab.id);
  const button = document.createElement('button');
  button.type = 'button';
  const privateClass = tab.private ? ' private-tab' : '';
  button.className = vertical
    ? `vertical-tab-item${isActive ? ' active' : ''}${tab.hibernated ? ' hibernated' : ''}${privateClass}`
    : member
      ? `stack-member${isActive ? ' active' : ''}${tab.hibernated ? ' hibernated' : ''}${privateClass}`
      : `tab-item${isActive ? ' active' : ''}${tab.pinned ? ' pinned' : ''}${tab.hibernated ? ' hibernated' : ''}${privateClass}${selected && selectedTabIds.size > 1 ? ' selected' : ''}`;
  button.draggable = true;
  button.dataset.tabId = tab.id;
  button.title = `${tab.title}\n${tab.url}${tab.private ? '\nIncognito-style private session — not Tor.' : ''}${tab.hibernated ? '\nSleeping tab — select to reload and restore it.' : ''}${tab.memoryProtectionReason ? `\nKept awake: ${tab.memoryProtectionReason}` : ''}`;
  button.appendChild(createFavicon(tab));
  if (tab.hibernated) {
    const sleepIndicator = document.createElement('span');
    sleepIndicator.className = 'tab-sleep-indicator';
    sleepIndicator.textContent = 'z';
    sleepIndicator.setAttribute('aria-label', 'Sleeping tab');
    button.appendChild(sleepIndicator);
  }
  if (!compact || member || vertical) {
    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = tab.title || 'New tab';
    button.appendChild(title);
  }
  if (!tab.pinned || vertical) {
    const close = document.createElement('span');
    close.className = 'tab-close';
    close.innerHTML = '<svg class="icon" style="width:12px;height:12px"><use href="#i-close"/></svg>';
    close.title = 'Close tab';
    close.setAttribute('aria-hidden', 'true');
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      closeTab(tab.id);
    });
    button.appendChild(close);
  }
  button.setAttribute('aria-label', `${tab.title || 'New tab'}${tab.pinned ? ', pinned' : ''}${tab.private ? ', private' : ''}${tab.hibernated ? ', sleeping' : ''}`);
  if (isActive) button.setAttribute('aria-current', 'page');
  // Middle-click closes a tab, as in other desktop browsers. Suppress the
  // auto-scroll cursor that a middle mousedown would otherwise start.
  button.addEventListener('mousedown', (event) => { if (event.button === 1) event.preventDefault(); });
  button.addEventListener('auxclick', (event) => {
    if (event.button !== 1) return;
    event.preventDefault();
    closeTab(tab.id);
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Delete') { event.preventDefault(); closeTab(tab.id); }
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      event.preventDefault();
      const rect = button.getBoundingClientRect();
      showTabContext(tab.id, rect.left, rect.bottom + 4);
    }
  });
  button.addEventListener('click', (event) => {
    if (setSelected(tab.id, event)) return;
    setActiveTab(tab.id, { focus: false });
  });
  button.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    currentContextTarget = { type: 'tab', id: tab.id };
    showTabContext(tab.id, event.clientX, event.clientY);
  });
  button.addEventListener('dragstart', (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-hydrogen-tab', tab.id);
  });
  button.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  });
  button.addEventListener('drop', (event) => {
    event.preventDefault();
    const sourceTabId = event.dataTransfer.getData('application/x-hydrogen-tab');
    const sourceStackId = event.dataTransfer.getData('application/x-hydrogen-stack');
    if (!tab.pinned && sourceTabId && sourceTabId !== tab.id) createStack([sourceTabId, tab.id]);
    if (!tab.pinned && sourceStackId && tab.stackId !== sourceStackId) mergeStacks(sourceStackId, tab.stackId || createSingleTabStack(tab.id));
  });
  return button;
}

function createSingleTabStack(tabId) {
  const workspace = currentWorkspace();
  const stack = { id: makeId('stack'), name: 'Stack', color: STACK_COLORS[0] };
  workspace.stacks.push(stack);
  const tab = workspace.tabs.find((item) => item.id === tabId);
  if (tab) tab.stackId = stack.id;
  return stack.id;
}

function makeStackChip(stack, { compact = false } = {}) {
  const workspace = currentWorkspace();
  const members = stackTabs(workspace, stack.id);
  const isActive = members.some((tab) => tab.id === state.activeTabId);
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `stack-chip${isActive ? ' active' : ''}`;
  chip.dataset.stackId = stack.id;
  chip.draggable = true;
  chip.style.setProperty('--stack-color', stack.color);
  chip.title = `${stack.name} · ${members.length} tabs`;
  const bars = document.createElement('span');
  bars.className = 'stack-bars';
  for (let i = 0; i < Math.min(3, members.length); i += 1) {
    const bar = document.createElement('span');
    bars.appendChild(bar);
  }
  chip.appendChild(bars);
  const name = document.createElement('span');
  name.className = 'stack-name';
  name.textContent = stack.name;
  chip.appendChild(name);
  const count = document.createElement('span');
  count.className = 'stack-count';
  count.textContent = String(members.length);
  chip.appendChild(count);
  if (compact) {
    const dots = document.createElement('span');
    dots.className = 'stack-bars';
    members.slice(0, 4).forEach((tab) => {
      const dot = document.createElement('span');
      dot.className = `compact-dot${tab.id === state.activeTabId ? ' active' : ''}`;
      dot.style.setProperty('--stack-color', stack.color);
      dot.title = tab.title;
      dot.addEventListener('contextmenu', (event) => { event.preventDefault(); event.stopPropagation(); showTabContext(tab.id, event.clientX, event.clientY); });
      dot.addEventListener('click', (event) => { event.stopPropagation(); setActiveTab(tab.id); });
      dots.appendChild(dot);
    });
    chip.appendChild(dots);
  }
  chip.addEventListener('click', () => {
    const currentlyActive = members.find((tab) => tab.id === state.activeTabId);
    const next = currentlyActive || members[0];
    if (next) setActiveTab(next.id);
  });
  chip.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    currentContextTarget = { type: 'stack', id: stack.id };
    showStackContext(stack.id, event.clientX, event.clientY);
  });
  chip.addEventListener('dragstart', (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-hydrogen-stack', stack.id);
  });
  chip.addEventListener('dragover', (event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; });
  chip.addEventListener('drop', (event) => {
    event.preventDefault();
    const sourceTabId = event.dataTransfer.getData('application/x-hydrogen-tab');
    const sourceStackId = event.dataTransfer.getData('application/x-hydrogen-stack');
    if (sourceTabId) addTabToStack(sourceTabId, stack.id);
    if (sourceStackId && sourceStackId !== stack.id) mergeStacks(sourceStackId, stack.id);
  });
  return chip;
}

function makeStackMember(tab) {
  return makeTabButton(tab, { member: true });
}

function topLevelItems(workspace) {
  const items = [];
  const seenStacks = new Set();
  workspace.tabs.forEach((tab) => {
    if (tab.stackId) {
      if (seenStacks.has(tab.stackId)) return;
      const stack = workspace.stacks.find((item) => item.id === tab.stackId);
      if (stack) {
        seenStacks.add(stack.id);
        items.push({ type: 'stack', value: stack, firstIndex: workspace.tabs.findIndex((item) => item.stackId === stack.id) });
      }
    } else {
      items.push({ type: 'tab', value: tab, firstIndex: workspace.tabs.indexOf(tab) });
    }
  });
  return items.sort((a, b) => a.firstIndex - b.firstIndex);
}

function renderHorizontalTabs(workspace) {
  const primary = $('#primary-tabs');
  const secondary = $('#secondary-tabs');
  primary.replaceChildren();
  secondary.replaceChildren();
  secondary.hidden = true;
  secondary.classList.remove('empty');

  const activeStack = activeTab()?.stackId ? workspace.stacks.find((stack) => stack.id === activeTab().stackId) : null;
  const layout = state.stackLayout;
  topLevelItems(workspace).forEach((item) => {
    if (item.type === 'tab') {
      primary.appendChild(makeTabButton(item.value, { compact: false }));
      return;
    }
    const stack = item.value;
    const members = stackTabs(workspace, stack.id);
    if (layout === 'accordion') {
      const wrapper = document.createElement('div');
      wrapper.className = `accordion-stack${members.some((tab) => tab.id === state.activeTabId) ? ' active' : ''}`;
      wrapper.addEventListener('contextmenu', (event) => {
        if (event.target === wrapper) {
          event.preventDefault();
          showStackContext(stack.id, event.clientX, event.clientY);
        }
      });
      wrapper.appendChild(makeStackChip(stack));
      if (members.some((tab) => tab.id === state.activeTabId)) {
        members.forEach((tab) => wrapper.appendChild(makeStackMember(tab)));
      }
      primary.appendChild(wrapper);
    } else {
      primary.appendChild(makeStackChip(stack, { compact: layout === 'compact' }));
    }
  });

  if (layout === 'two-level' && activeStack) {
    secondary.hidden = false;
    secondary.style.setProperty('--active-accent', activeStack.color);
    stackTabs(workspace, activeStack.id).forEach((tab) => secondary.appendChild(makeStackMember(tab)));
  }
  if (layout === 'two-level' && !activeStack) secondary.hidden = true;
  // With many tabs the strip scrolls; keep the selected tab in view.
  const activeId = state.activeTabId;
  if (activeId && primary.dataset.active !== activeId) {
    primary.dataset.active = activeId;
    const activeNode = [...primary.querySelectorAll('[data-tab-id]')].find((node) => node.dataset.tabId === activeId)
      || primary.querySelector('.stack-chip.active');
    activeNode?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function renderVerticalTabs(workspace) {
  const list = $('#vertical-tab-list');
  list.replaceChildren();
  topLevelItems(workspace).forEach((item) => {
    if (item.type === 'tab') {
      list.appendChild(makeTabButton(item.value, { vertical: true }));
      return;
    }
    const stack = item.value;
    const label = document.createElement('div');
    label.className = 'vertical-stack-label';
    label.innerHTML = `<svg class="icon" style="width:13px;height:13px;color:${escapeHTML(stack.color)}"><use href="#i-stack"/></svg><span></span><span class="stack-count"></span>`;
    label.querySelector('span').textContent = stack.name;
    label.querySelector('.stack-count').textContent = String(stackTabs(workspace, stack.id).length);
    label.draggable = true;
    label.addEventListener('contextmenu', (event) => { event.preventDefault(); showStackContext(stack.id, event.clientX, event.clientY); });
    label.addEventListener('dragstart', (event) => event.dataTransfer.setData('application/x-hydrogen-stack', stack.id));
    label.addEventListener('dragover', (event) => event.preventDefault());
    label.addEventListener('drop', (event) => {
      event.preventDefault();
      const sourceTabId = event.dataTransfer.getData('application/x-hydrogen-tab');
      const sourceStackId = event.dataTransfer.getData('application/x-hydrogen-stack');
      if (sourceTabId) addTabToStack(sourceTabId, stack.id);
      if (sourceStackId && sourceStackId !== stack.id) mergeStacks(sourceStackId, stack.id);
    });
    list.appendChild(label);
    stackTabs(workspace, stack.id).forEach((tab) => list.appendChild(makeTabButton(tab, { vertical: true })));
  });
}

function renderTabs() {
  const workspace = currentWorkspace();
  $('#horizontal-tabs').hidden = state.verticalTabs || state.tabsCollapsed;
  $('#vertical-sidebar').hidden = !state.verticalTabs || state.tabsCollapsed;
  if (state.verticalTabs) renderVerticalTabs(workspace);
  else renderHorizontalTabs(workspace);
  $('#stack-layout').value = state.stackLayout;
  $('#memory-saver-mode').value = state.memorySaverMode;
  $('#vertical-check').textContent = state.verticalTabs ? '✓' : '○';
  $('#open-stack-check').textContent = state.openInCurrentStack ? '✓' : '○';
  $('#empty-workspace').hidden = workspace.tabs.length > 0;
  if (!workspace.tabs.length) deactivatePage();
  updatePageBounds();
}

let tabsRenderQueued = false;
function scheduleRenderTabs() {
  if (tabsRenderQueued) return;
  tabsRenderQueued = true;
  requestAnimationFrame(() => {
    tabsRenderQueued = false;
    renderTabs();
  });
}

function updateAddressBar() {
  const tab = activeTab();
  const address = $('#address');
  if (document.activeElement !== address) address.value = tab?.url || '';
  $('#back-button').disabled = !tab?.canGoBack;
  $('#forward-button').disabled = !tab?.canGoForward;
  $('#loading-indicator').hidden = !tab?.loading;
  const reload = $('#reload-button');
  reload.title = tab?.loading ? 'Stop loading (Esc)' : 'Reload (Ctrl/Cmd+R)';
  reload.setAttribute('aria-label', tab?.loading ? 'Stop loading' : 'Reload');
  reload.querySelector('use').setAttribute('href', tab?.loading ? '#i-close' : '#i-reload');
  reload.disabled = !tab;
  const secure = Boolean(tab?.url?.startsWith('https://'));
  const security = $('#address-security');
  security.classList.toggle('insecure', Boolean(tab) && !secure);
  security.querySelector('use').setAttribute('href', secure || !tab ? '#i-lock' : '#i-globe');
  security.setAttribute('aria-label', !tab ? '' : secure ? 'Secure connection (HTTPS)' : 'Connection is not secure');
  const bookmarked = Boolean(tab) && state.bookmarks.some((bookmark) => bookmark.url === tab.url);
  const bookmarkButton = $('#bookmark-button');
  bookmarkButton.classList.toggle('bookmarked', bookmarked);
  bookmarkButton.setAttribute('aria-pressed', String(bookmarked));
  bookmarkButton.title = bookmarked ? 'Remove bookmark (Ctrl/Cmd+D)' : 'Bookmark this page (Ctrl/Cmd+D)';
  bookmarkButton.disabled = !tab;
}

function render() {
  const workspace = currentWorkspace();
  if (splitTabs.length && (!splitTabs.includes(state.activeTabId) || splitTabs.some((id) => findTab(id)?.workspace.id !== workspace.id))) {
    splitTabs = [];
    window.hydrogen.splitTab(null);
  }
  const dark = state.themeMode === 'dark' || (state.themeMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('dark', dark);
  $('#theme-mode').value = state.themeMode;
  $('#search-engine').value = state.searchEngine;
  renderWorkspaceHeader();
  renderToolbar();
  renderTabs();
  updateAddressBar();
  persist();
}

function createTabRecord(url, options = {}) {
  const workspace = options.workspace || currentWorkspace();
  const tab = {
    id: makeId('tab'),
    url,
    title: options.title || 'New tab',
    favicon: null,
    stackId: options.stackId || null,
    pinned: Boolean(options.pinned),
    hibernated: false,
    memoryProtectionReason: null,
    historyEntries: options.historyEntries || [],
    historyIndex: options.historyIndex ?? -1,
    private: privateWindow || Boolean(options.private)
  };
  const active = options.active !== false;
  workspace.tabs.push(tab);
  if (active) {
    state.activeWorkspaceId = workspace.id;
    window.hydrogen.setActiveWorkspace(workspace.id);
    state.activeTabId = tab.id;
    workspace.lastActiveTabId = tab.id;
  }
  window.hydrogen.createTab({ id: tab.id, url: tab.url, active, workspaceId: workspace.id, pinned: tab.pinned, private: tab.private, historyEntries: tab.historyEntries, historyIndex: tab.historyIndex })
    .catch((error) => showToast(`Could not open tab: ${error.message}`));
  if (active) selectedTabIds = new Set([tab.id]);
  render();
  return tab;
}

function newTab(url = newTabURL(), options = {}) {
  const workspace = currentWorkspace();
  const current = activeTab();
  const privateMode = typeof options.private === 'boolean' ? options.private : Boolean(current?.private);
  const stackId = !privateMode && state.openInCurrentStack && current?.stackId ? current.stackId : null;
  const tab = createTabRecord(url, { workspace, stackId, active: true, private: privateMode });
  return tab;
}

function openPrivateTab() {
  $('#settings-menu').hidden = true;
  newTab(undefined, { private: true });
  showToast('Private tab opened. This is Incognito-style, not Tor.');
}

function newTabAfter(tabId) {
  const found = findTab(tabId);
  if (!found) return newTab();
  const privateMode = Boolean(found.tab.private);
  const tab = { id: makeId('tab'), url: newTabURL(), title: 'New tab', favicon: null, stackId: null, pinned: false, hibernated: false, memoryProtectionReason: null, historyEntries: [], historyIndex: -1, private: privateMode };
  found.workspace.tabs.splice(found.index + 1, 0, tab);
  state.activeWorkspaceId = found.workspace.id;
  window.hydrogen.setActiveWorkspace(found.workspace.id);
  state.activeTabId = tab.id;
  found.workspace.lastActiveTabId = tab.id;
  window.hydrogen.createTab({ id: tab.id, url: tab.url, active: true, workspaceId: found.workspace.id, pinned: tab.pinned, private: tab.private }).catch((error) => showToast(error.message));
  selectedTabIds = new Set([tab.id]);
  render();
}

function closeTab(tabId) {
  const found = findTab(tabId);
  if (!found) return;
  const { workspace, tab, index } = found;
  if (findTabId === tabId) closeFind();
  rememberClosedTab(tab, workspace.id);
  const wasActive = state.activeTabId === tabId;
  workspace.tabs.splice(index, 1);
  window.hydrogen.closeTab(tabId);
  selectedTabIds.delete(tabId);
  normalizeStackMembership(workspace);
  if (wasActive) {
    const next = workspace.tabs[Math.min(index, workspace.tabs.length - 1)] || workspace.tabs[index - 1] || null;
    if (next) {
      state.activeTabId = next.id;
      workspace.lastActiveTabId = next.id;
      window.hydrogen.activateTab(next.id);
    } else {
      state.activeTabId = null;
      workspace.lastActiveTabId = null;
      window.hydrogen.deactivateTab();
    }
  }
  render();
}

function closeStack(stackId) {
  const workspace = currentWorkspace();
  const members = stackTabs(workspace, stackId);
  if (!members.length) return;
  if (!confirm(`Close all ${members.length} tabs in this stack?`)) return;
  members.forEach((member) => {
    if (findTabId === member.id) closeFind();
    rememberClosedTab(member, workspace.id);
    workspace.tabs = workspace.tabs.filter((tab) => tab.id !== member.id);
    selectedTabIds.delete(member.id);
    window.hydrogen.closeTab(member.id);
  });
  workspace.stacks = workspace.stacks.filter((stack) => stack.id !== stackId);
  if (!workspace.tabs.some((tab) => tab.id === state.activeTabId)) {
    const next = workspace.tabs[0] || null;
    state.activeTabId = next?.id || null;
    workspace.lastActiveTabId = next?.id || null;
    if (next) window.hydrogen.activateTab(next.id); else window.hydrogen.deactivateTab();
  }
  render();
}

function duplicateTab(tabId) {
  const found = findTab(tabId);
  if (!found) return;
  const privateMode = Boolean(found.tab.private);
  createTabRecord(found.tab.url, { workspace: found.workspace, stackId: privateMode ? null : found.tab.stackId, private: privateMode, active: true });
}

function pinTab(tabId) {
  const found = findTab(tabId);
  if (!found) return;
  found.tab.pinned = !found.tab.pinned;
  if (found.tab.pinned && found.tab.stackId) unstackTab(tabId, false);
  found.workspace.tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  window.hydrogen.setTabMetadata({ id: tabId, workspaceId: found.workspace.id, pinned: found.tab.pinned });
  render();
}

async function createStack(tabIds) {
  const workspace = currentWorkspace();
  const ids = [...new Set(tabIds)].filter((id) => workspace.tabs.some((tab) => tab.id === id && !tab.pinned));
  if (ids.length < 2) return showToast('Select at least two tabs to create a stack. Ctrl/Cmd-click tabs to select more than one.');
  // Electron does not implement window.prompt(), so use the in-app dialog.
  const name = await openModal({ title: 'Create tab stack', label: 'Stack name', value: 'New stack', confirmText: 'Create stack' });
  if (name === null) return;
  if (ids.some((id) => !workspace.tabs.some((tab) => tab.id === id))) return showToast('Those tabs changed while the dialog was open. Try again.');
  const stack = { id: makeId('stack'), name: name.trim().slice(0, 48) || 'New stack', color: STACK_COLORS[workspace.stacks.length % STACK_COLORS.length] };
  ids.forEach((id) => {
    const tab = workspace.tabs.find((item) => item.id === id);
    if (tab) tab.stackId = stack.id;
  });
  workspace.stacks.push(stack);
  selectedTabIds = new Set([state.activeTabId || ids[0]]);
  render();
  showToast(`Created stack “${stack.name}”.`);
}

function addTabToStack(tabId, stackId) {
  const workspace = currentWorkspace();
  const tab = workspace.tabs.find((item) => item.id === tabId);
  const stack = workspace.stacks.find((item) => item.id === stackId);
  if (!tab || !stack || tab.stackId === stackId || tab.pinned) return;
  tab.stackId = stackId;
  normalizeStackMembership(workspace);
  render();
}

function unstackTab(tabId, shouldRender = true) {
  const found = findTab(tabId);
  if (!found || !found.tab.stackId) return;
  found.tab.stackId = null;
  normalizeStackMembership(found.workspace);
  if (shouldRender) render();
}

function mergeStacks(sourceStackId, targetStackId) {
  const workspace = currentWorkspace();
  const source = workspace.stacks.find((stack) => stack.id === sourceStackId);
  const target = workspace.stacks.find((stack) => stack.id === targetStackId);
  if (!source || !target || source.id === target.id) return;
  stackTabs(workspace, source.id).forEach((tab) => { tab.stackId = target.id; });
  workspace.stacks = workspace.stacks.filter((stack) => stack.id !== source.id);
  render();
  showToast('Stacks merged.');
}

async function renameStack(stackId) {
  const stack = currentWorkspace().stacks.find((item) => item.id === stackId);
  if (!stack) return;
  const name = await openModal({ title: 'Rename stack', label: 'Stack name', value: stack.name, confirmText: 'Save' });
  if (name === null) return;
  stack.name = name.trim().slice(0, 48) || stack.name;
  render();
}

function cycleStackColor(stackId) {
  const stack = currentWorkspace().stacks.find((item) => item.id === stackId);
  if (!stack) return;
  const index = STACK_COLORS.indexOf(stack.color);
  stack.color = STACK_COLORS[(index + 1 + STACK_COLORS.length) % STACK_COLORS.length];
  render();
}

function moveTabToWorkspace(tabId, targetWorkspaceId) {
  const found = findTab(tabId);
  const target = findWorkspace(targetWorkspaceId);
  if (!found || !target || found.workspace.id === target.id) return;
  const source = found.workspace;
  const wasActive = state.activeTabId === tabId;
  source.tabs.splice(found.index, 1);
  found.tab.stackId = null;
  target.tabs.push(found.tab);
  window.hydrogen.setTabMetadata({ id: tabId, workspaceId: target.id, pinned: found.tab.pinned });
  normalizeStackMembership(source);
  if (wasActive) {
    const next = source.tabs[Math.min(found.index, source.tabs.length - 1)] || source.tabs[found.index - 1] || null;
    state.activeTabId = next?.id || null;
    source.lastActiveTabId = next?.id || null;
    if (next) window.hydrogen.activateTab(next.id); else window.hydrogen.deactivateTab();
  }
  if (target.id === state.activeWorkspaceId) {
    state.activeTabId = tabId;
    target.lastActiveTabId = tabId;
    window.hydrogen.activateTab(tabId);
  }
  render();
  showToast(`Moved tab to ${target.name}.`);
}

function moveStackToWorkspace(stackId, targetWorkspaceId) {
  const source = currentWorkspace();
  const target = findWorkspace(targetWorkspaceId);
  const stack = source.stacks.find((item) => item.id === stackId);
  if (!stack || !target || target.id === source.id) return;
  const members = stackTabs(source, stackId);
  source.stacks = source.stacks.filter((item) => item.id !== stackId);
  members.forEach((tab) => source.tabs.splice(source.tabs.indexOf(tab), 1));
  const newStack = { ...stack, id: makeId('stack') };
  target.stacks.push(newStack);
  members.forEach((tab) => {
    tab.stackId = newStack.id;
    target.tabs.push(tab);
    window.hydrogen.setTabMetadata({ id: tab.id, workspaceId: target.id, pinned: tab.pinned });
  });
  if (members.some((tab) => tab.id === state.activeTabId)) {
    const next = source.tabs[0] || null;
    state.activeTabId = next?.id || null;
    source.lastActiveTabId = next?.id || null;
    if (next) window.hydrogen.activateTab(next.id); else window.hydrogen.deactivateTab();
    if (target.id === state.activeWorkspaceId) {
      state.activeTabId = members[0].id;
      target.lastActiveTabId = members[0].id;
      window.hydrogen.activateTab(members[0].id);
    }
  }
  render();
  showToast(`Moved stack to ${target.name}.`);
}

function switchWorkspace(workspaceId) {
  const target = findWorkspace(workspaceId);
  if (!target || target.id === state.activeWorkspaceId) {
    $('#workspace-menu').hidden = true;
    $('#workspace-button').setAttribute('aria-expanded', 'false');
    return;
  }
  const previous = currentWorkspace();
  closeFind();
  if (state.activeTabId) previous.lastActiveTabId = state.activeTabId;
  state.activeWorkspaceId = target.id;
  window.hydrogen.setActiveWorkspace(target.id);
  const nextId = target.lastActiveTabId && target.tabs.some((tab) => tab.id === target.lastActiveTabId)
    ? target.lastActiveTabId : target.tabs[0]?.id || null;
  state.activeTabId = nextId;
  if (nextId) window.hydrogen.activateTab(nextId);
  else window.hydrogen.deactivateTab();
  selectedTabIds = new Set(nextId ? [nextId] : []);
  $('#workspace-menu').hidden = true;
  $('#workspace-button').setAttribute('aria-expanded', 'false');
  $('#settings-menu').hidden = true;
  render();
}

function makeWorkspace(name) {
  return {
    id: makeId('workspace'),
    name: String(name || '').trim().slice(0, 48) || 'New workspace',
    icon: ICONS[state.workspaces.length % ICONS.length],
    color: STACK_COLORS[state.workspaces.length % STACK_COLORS.length],
    tabs: [], stacks: [], lastActiveTabId: null
  };
}

function createWorkspace() {
  $('#workspace-menu').hidden = true;
  $('#workspace-button').setAttribute('aria-expanded', 'false');
  openModal({ title: 'Create workspace', label: 'Workspace name', value: '', confirmText: 'Create' }).then((name) => {
    if (name === null) return;
    const workspace = makeWorkspace(name);
    state.workspaces.push(workspace);
    state.activeWorkspaceId = workspace.id;
    window.hydrogen.setActiveWorkspace(workspace.id);
    state.activeTabId = null;
    window.hydrogen.deactivateTab();
    render();
    newTab();
  });
}

function moveCurrentTabToNewWorkspace() {
  const tab = activeTab();
  if (!tab) return;
  const source = currentWorkspace();
  const tabId = tab.id;
  $('#workspace-menu').hidden = true;
  openModal({ title: 'Create workspace', label: 'Workspace name', value: '', confirmText: 'Move tab' }).then((name) => {
    if (name === null) return;
    if (!findTab(tabId)) return;
    const workspace = makeWorkspace(name);
    state.workspaces.push(workspace);
    moveTabToWorkspace(tabId, workspace.id);
    switchWorkspace(workspace.id);
  });
}

function renameWorkspace(workspaceId) {
  const workspace = findWorkspace(workspaceId);
  if (!workspace) return;
  openModal({ title: 'Rename workspace', label: 'Workspace name', value: workspace.name, confirmText: 'Save' }).then((name) => {
    if (name === null) return;
    workspace.name = name.trim().slice(0, 48) || workspace.name;
    render();
  });
}

function deleteWorkspace(workspaceId) {
  if (state.workspaces.length <= 1) return showToast('At least one workspace must remain.');
  const workspace = findWorkspace(workspaceId);
  if (!workspace) return;
  const destination = state.workspaces.find((item) => item.id !== workspaceId);
  const count = workspace.tabs.length;
  if (!count) return removeWorkspace(workspaceId, destination, false);
  // Native confirm() could only offer OK/Cancel, where Cancel silently moved
  // tabs instead of cancelling. Offer each outcome as its own labelled action.
  const body = showToolsPanel(`Delete “${workspace.name}”?`);
  const summary = document.createElement('p');
  summary.className = 'tools-summary';
  summary.textContent = `This workspace has ${count} ${count === 1 ? 'tab' : 'tabs'}.`;
  body.append(summary);
  addPanelAction(body, `Move ${count === 1 ? 'the tab' : `all ${count} tabs`} to “${destination.name}”`, () => {
    $('#tools-panel').hidden = true;
    removeWorkspace(workspaceId, destination, false);
  }, 'Then delete the workspace');
  const closeAction = addPanelAction(body, `Close ${count === 1 ? 'the tab' : `all ${count} tabs`} and delete`, () => {
    $('#tools-panel').hidden = true;
    removeWorkspace(workspaceId, destination, true);
  }, 'Closed tabs can be reopened with Ctrl/Cmd+Shift+T');
  closeAction.classList.add('danger');
  addPanelAction(body, 'Cancel', () => { $('#tools-panel').hidden = true; });
}

function removeWorkspace(workspaceId, destination, closeTabs) {
  const workspace = findWorkspace(workspaceId);
  if (!workspace || !findWorkspace(destination.id)) return;
  if (findTabId && workspace.tabs.some((tab) => tab.id === findTabId)) closeFind();
  if (closeTabs) {
    workspace.tabs.forEach((tab) => {
      rememberClosedTab(tab, destination.id);
      window.hydrogen.closeTab(tab.id);
    });
  } else {
    const moved = workspace.tabs.slice();
    moved.forEach((tab) => {
      tab.stackId = null;
      destination.tabs.push(tab);
      window.hydrogen.setTabMetadata({ id: tab.id, workspaceId: destination.id, pinned: tab.pinned });
    });
  }
  state.workspaces = state.workspaces.filter((item) => item.id !== workspaceId);
  if (state.activeWorkspaceId === workspaceId) {
    state.activeWorkspaceId = destination.id;
    window.hydrogen.setActiveWorkspace(destination.id);
    const nextId = destination.lastActiveTabId && destination.tabs.some((tab) => tab.id === destination.lastActiveTabId) ? destination.lastActiveTabId : destination.tabs[0]?.id || null;
    state.activeTabId = nextId;
    if (nextId) window.hydrogen.activateTab(nextId); else window.hydrogen.deactivateTab();
  }
  normalizeStackMembership(destination);
  render();
}

function showWorkspaceContext(workspaceId, x, y) {
  const workspace = findWorkspace(workspaceId);
  if (!workspace) return;
  const items = [
    ['Rename workspace', () => renameWorkspace(workspaceId)],
    ['Change workspace icon', () => { workspace.icon = ICONS[(ICONS.indexOf(workspace.icon) + 1 + ICONS.length) % ICONS.length]; render(); }],
    ['Change workspace colour', () => { const i = STACK_COLORS.indexOf(workspace.color); workspace.color = STACK_COLORS[(i + 1 + STACK_COLORS.length) % STACK_COLORS.length]; render(); }],
    ['Move workspace up', () => reorderWorkspace(workspaceId, -1)],
    ['Move workspace down', () => reorderWorkspace(workspaceId, 1)],
    ['Delete workspace', () => deleteWorkspace(workspaceId)]
  ];
  showContextMenu(x, y, items);
}

function reorderWorkspace(workspaceId, direction) {
  const index = state.workspaces.findIndex((item) => item.id === workspaceId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= state.workspaces.length) return;
  [state.workspaces[index], state.workspaces[next]] = [state.workspaces[next], state.workspaces[index]];
  render();
}

function showTabContext(tabId, x, y) {
  const found = findTab(tabId);
  if (!found) return;
  const selected = selectedTabIds.has(tabId) ? [...selectedTabIds] : [tabId];
  const workspace = found.workspace;
  const items = [
    ['New tab after', () => newTabAfter(tabId)],
    ['Reload tab', () => window.hydrogen.reload(tabId)],
    ['Duplicate tab', () => duplicateTab(tabId)],
    [found.tab.pinned ? 'Unpin tab' : 'Pin tab', () => pinTab(tabId)]
  ];
  if (selected.length > 1 && selected.every((id) => workspace.tabs.some((tab) => tab.id === id))) {
    items.push(['Stack selected tabs', () => createStack(selected)]);
  }
  if (found.tab.stackId) items.push(['Remove from stack', () => unstackTab(tabId)]);
  items.push(['Move to workspace…', () => chooseWorkspaceForTab(tabId)]);
  items.push(['Close tab', () => closeTab(tabId)]);
  if (workspace.tabs.length > 1) items.push(['Close other tabs', () => closeOtherTabs(tabId)]);
  items.push(['Inspect tab (DevTools)', () => window.hydrogen.toggleDevTools(tabId)]);
  showContextMenu(x, y, items);
}

function showStackContext(stackId, x, y) {
  const items = [
    ['Rename stack', () => renameStack(stackId)],
    ['Change stack colour', () => cycleStackColor(stackId)],
    ['Move stack to workspace…', () => chooseWorkspaceForStack(stackId)],
    ['Unstack all tabs', () => { const workspace = currentWorkspace(); stackTabs(workspace, stackId).forEach((tab) => { tab.stackId = null; }); workspace.stacks = workspace.stacks.filter((stack) => stack.id !== stackId); render(); }],
    ['Close stack', () => closeStack(stackId)]
  ];
  showContextMenu(x, y, items);
}

function closeOtherTabs(keepId) {
  const found = findTab(keepId);
  if (!found) return;
  const workspace = found.workspace;
  // Pinned tabs survive "Close other tabs", matching other browsers.
  const removed = workspace.tabs.filter((tab) => tab.id !== keepId && !tab.pinned);
  if (!removed.length) return showToast('There are no other unpinned tabs to close.');
  if (findTabId && removed.some((tab) => tab.id === findTabId)) closeFind();
  removed.forEach((tab) => {
    rememberClosedTab(tab, workspace.id);
    selectedTabIds.delete(tab.id);
    window.hydrogen.closeTab(tab.id);
  });
  const removedIds = new Set(removed.map((tab) => tab.id));
  workspace.tabs = workspace.tabs.filter((tab) => !removedIds.has(tab.id));
  normalizeStackMembership(workspace);
  state.activeTabId = keepId;
  workspace.lastActiveTabId = keepId;
  window.hydrogen.activateTab(keepId);
  render();
}

// Electron has no window.prompt(), so workspace choices are offered as a menu
// at the spot where the previous context menu was opened.
function showWorkspacePicker(excludeId, onPick, newWorkspaceLabel) {
  const options = state.workspaces.filter((workspace) => workspace.id !== excludeId);
  const items = options.map((workspace) => [`${workspace.icon}  ${workspace.name}`, () => onPick(workspace.id)]);
  if (items.length) items.push('divider');
  items.push([newWorkspaceLabel, async () => {
    const name = await openModal({ title: 'Create workspace', label: 'Workspace name', value: '', confirmText: 'Create and move' });
    if (name === null) return;
    const workspace = makeWorkspace(name);
    state.workspaces.push(workspace);
    onPick(workspace.id);
  }]);
  showContextMenu(lastMenuPoint.x, lastMenuPoint.y, items);
}

function chooseWorkspaceForTab(tabId) {
  showWorkspacePicker(findTab(tabId)?.workspace.id, (workspaceId) => moveTabToWorkspace(tabId, workspaceId), 'New workspace…');
}

function chooseWorkspaceForStack(stackId) {
  showWorkspacePicker(state.activeWorkspaceId, (workspaceId) => moveStackToWorkspace(stackId, workspaceId), 'New workspace…');
}

function showContextMenu(x, y, items) {
  const menu = $('#context-menu');
  lastMenuPoint = { x, y };
  menu.replaceChildren();
  items.forEach((item) => {
    if (item === 'divider') {
      const divider = document.createElement('div');
      divider.className = 'context-divider';
      menu.appendChild(divider);
      return;
    }
    const [label, action, options = {}] = item;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `context-item${options.danger ? ' danger' : ''}`;
    button.textContent = label;
    button.disabled = Boolean(options.disabled);
    button.addEventListener('click', () => {
      menu.hidden = true;
      action();
    });
    menu.appendChild(button);
  });
  menu.hidden = false;
  menu.setAttribute('role', 'menu');
  menu.querySelectorAll('.context-item').forEach((button) => button.setAttribute('role', 'menuitem'));
  const maxX = window.innerWidth - menu.offsetWidth - 8;
  const maxY = window.innerHeight - menu.offsetHeight - 8;
  menu.style.left = `${Math.max(8, Math.min(x, maxX))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
  menu.querySelector('.context-item:not(:disabled)')?.focus({ preventScroll: true });
}

function moveMenuFocus(menu, direction) {
  const items = [...menu.querySelectorAll('.context-item:not(:disabled)')];
  if (!items.length) return;
  const index = items.indexOf(document.activeElement);
  items[(index + direction + items.length) % items.length].focus();
}

function openModal({ title, label, value, confirmText }) {
  // Resolve any dialog that is still open so its caller does not hang.
  if (modalResolver) closeModal(null);
  $('#context-menu').hidden = true;
  $('#modal-title').textContent = title;
  $('#modal-label').textContent = label;
  $('#modal-input').value = value;
  $('#modal-confirm').textContent = confirmText || 'Save';
  $('#modal-backdrop').hidden = false;
  window.hydrogen.focusChrome();
  $('#modal-input').focus();
  $('#modal-input').select();
  return new Promise((resolve) => { modalResolver = resolve; });
}

function closeModal(value) {
  $('#modal-backdrop').hidden = true;
  if (modalResolver) modalResolver(value);
  modalResolver = null;
}

function focusAddress() {
  const address = $('#address');
  window.hydrogen.focusChrome();
  address.focus();
  address.select();
}

function searchURL(value) {
  return window.HydrogenSearch.searchURL(value, state.searchEngine);
}

function newTabURL() {
  return window.HydrogenSearch.searchEngineHome(state.searchEngine);
}

async function navigateAddress() {
  const tab = activeTab();
  const input = $('#address');
  const value = searchURL(input.value);
  if (!value) return;
  if (tab && findTabId) closeFind();
  const id = tab?.id || newTab(value).id;
  input.blur();
  if (tab) {
    try { await window.hydrogen.navigate({ id, url: value }); }
    catch { return; } // The page's load-error event reports navigation failures.
  }
  if (state.activeTabId === id && !overlayOpen) window.hydrogen.focusTab(id);
}

function updateNavigation(tabState) {
  if (!tabState || tabState.id !== state.activeTabId) return;
  const found = findTab(tabState.id);
  if (!found) return;
  found.tab.url = tabState.url || found.tab.url;
  found.tab.title = tabState.title || found.tab.title;
  found.tab.loading = Boolean(tabState.loading);
  found.tab.canGoBack = Boolean(tabState.canGoBack);
  found.tab.canGoForward = Boolean(tabState.canGoForward);
  updateAddressBar();
  renderTabs();
  persist();
}

const browserActions = {
  'new-tab': () => { newTab(); focusAddress(); },
  'private-tab': openPrivateTab,
  'private-window': () => window.hydrogen.openPrivateWindow(state.searchEngine),
  'close-active-tab': () => closeTab(state.activeTabId),
  'reopen-tab': () => {
    const tab = closedTabs.shift();
    if (!tab) return showToast('No recently closed tabs.');
    createTabRecord(tab.url, { ...tab, stackId: null, workspace: findWorkspace(tab.workspaceId) || currentWorkspace() });
  },
  'focus-address': focusAddress,
  'next-workspace': () => cycleWorkspace(1),
  'previous-workspace': () => cycleWorkspace(-1),
  'next-tab': () => cycleTab(1),
  'previous-tab': () => cycleTab(-1),
  back: () => state.activeTabId && window.hydrogen.back(state.activeTabId),
  forward: () => state.activeTabId && window.hydrogen.forward(state.activeTabId),
  reload: () => state.activeTabId && window.hydrogen.reload(state.activeTabId),
  'hard-reload': () => state.activeTabId && window.hydrogen.reload(state.activeTabId, true),
  home: () => {
    $('#address').value = newTabURL();
    return navigateAddress();
  },
  find: showFind,
  'find-next': () => $('#find-bar').hidden ? showFind() : searchPage(true, true),
  'find-previous': () => $('#find-bar').hidden ? showFind() : searchPage(true, false),
  'tab-search': () => showTabPicker(),
  split: () => showTabPicker(true),
  collapse: () => {
    state.tabsCollapsed = !state.tabsCollapsed;
    render();
  },
  bookmark: toggleBookmark,
  bookmarks: () => openLibraryPanel('bookmarks'),
  history: () => openLibraryPanel('history'),
  downloads: async () => {
    if (await window.hydrogen.openDownloads()) showToast('Could not open the downloads folder.');
  },
  fullscreen: () => window.hydrogen.toggleFullscreen(),
  'zoom-in': () => window.hydrogen.zoomTab(state.activeTabId, 1),
  'zoom-out': () => window.hydrogen.zoomTab(state.activeTabId, -1),
  'zoom-reset': () => window.hydrogen.zoomTab(state.activeTabId, 0),
  print: () => state.activeTabId && window.hydrogen.printTab(state.activeTabId),
  devtools: () => state.activeTabId && window.hydrogen.toggleDevTools(state.activeTabId),
  'clear-data': clearBrowsingData,
  media: showMediaControls,
  qr: showPageQR,
  veritas: () => toggleVeritas()
};

function handleShortcut(action) {
  if (action.startsWith('tab-') && /^[1-9]$/.test(action.slice(4))) {
    const tabs = currentWorkspace().tabs;
    const position = Number(action.slice(4));
    const tab = position === 9 ? tabs.at(-1) : tabs[position - 1];
    if (tab) setActiveTab(tab.id, { focus: true });
    return;
  }
  if (findTabId && action !== 'find' && !action.startsWith('find-')) closeFind();
  dismissChromeOverlays();
  Promise.resolve(browserActions[action]?.()).catch((error) => showToast(error.message));
}

function showFind() {
  if (!activeTab()) return;
  findTabId = state.activeTabId;
  window.hydrogen.focusChrome();
  $('#find-bar').hidden = false;
  $('#find-input').focus();
  $('#find-input').select();
  if ($('#find-input').value) searchPage(false);
}

function closeFind({ focusPage = false } = {}) {
  if (!findTabId) return;
  const id = findTabId;
  findTabId = null;
  findRequest = null;
  $('#find-bar').hidden = true;
  $('#find-count').textContent = '';
  window.hydrogen.findInTab({ id, text: '' });
  if (focusPage && state.activeTabId === id) window.hydrogen.focusTab(id);
}

async function searchPage(next, forward = true) {
  if (!findTabId) return;
  const id = findTabId;
  const text = $('#find-input').value;
  if (!text) $('#find-count').textContent = '';
  const request = await window.hydrogen.findInTab({ id, text, next, forward });
  if (findTabId === id && $('#find-input').value === text) findRequest = request;
}

function toolbarVisible(id, enabledByDefault) {
  return state.toolbar[id] ?? enabledByDefault;
}

function renderToolbar() {
  for (const [id, label, , enabledByDefault, placement] of TOOLBAR_ACTIONS) {
    const custom = placement === 'before' || placement === 'after';
    const button = $(custom ? `#toolbar-${id}` : `#${placement}`);
    button.hidden = !toolbarVisible(id, enabledByDefault);
    if (id === 'veritas') button.setAttribute('aria-pressed', String(state.veritas.open));
    if (id === 'collapse') {
      button.setAttribute('aria-pressed', String(state.tabsCollapsed));
      button.title = state.tabsCollapsed ? 'Show tab bar' : label;
    }
  }
}

function showToolsPanel(title) {
  dismissChromeOverlays();
  $('#tools-title').textContent = title;
  const body = $('#tools-body');
  body.replaceChildren();
  $('#tools-panel').hidden = false;
  window.hydrogen.focusChrome();
  $('#tools-close').focus();
  return body;
}

function customizeToolbar() {
  const body = showToolsPanel('Customize Hydrogen toolbar');
  for (const [id, label, , enabledByDefault] of TOOLBAR_ACTIONS) {
    const row = document.createElement('label');
    row.className = 'toolbar-option';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = toolbarVisible(id, enabledByDefault);
    toggle.addEventListener('change', () => {
      state.toolbar[id] = toggle.checked;
      renderToolbar();
      persist();
    });
    row.append(label, toggle);
    body.append(row);
  }
}

function addPanelAction(parent, title, action, detail = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'library-item tool-result';
  const name = document.createElement('strong');
  name.textContent = title;
  button.append(name);
  if (detail) {
    const subtitle = document.createElement('small');
    subtitle.textContent = detail;
    button.append(subtitle);
  }
  button.addEventListener('click', () => Promise.resolve(action()).catch((error) => showToast(error.message)));
  parent.append(button);
  return button;
}

function showTabPicker(forSplit = false) {
  const anchor = activeTab();
  if (forSplit && !anchor) { showToast('Open a tab to start split view.'); return; }
  const body = showToolsPanel(forSplit ? 'Open in split view' : 'Search tabs');
  if (forSplit && splitTabs.length) {
    addPanelAction(body, 'Exit split view', async () => {
      splitTabs = [];
      $('#tools-panel').hidden = true;
      await window.hydrogen.splitTab(null);
    });
  }
  const input = document.createElement('input');
  input.className = 'tool-search';
  input.type = 'search';
  input.placeholder = 'Search titles and addresses';
  input.setAttribute('aria-label', input.placeholder);
  const results = document.createElement('div');
  body.append(input, results);
  const eligible = (forSplit ? [currentWorkspace()] : state.workspaces).flatMap((workspace) =>
    workspace.tabs.filter((tab) => forSplit ? tab.id !== anchor.id && Boolean(tab.private) === Boolean(anchor.private) : !tab.private || anchor?.private)
      .map((tab) => ({ workspace, tab })));
  function filterTabs() {
    results.replaceChildren();
    const query = input.value.trim().toLowerCase();
    for (const { workspace, tab } of eligible) {
      if (!`${tab.title} ${tab.url} ${workspace.name}`.toLowerCase().includes(query)) continue;
      addPanelAction(results, tab.title, async () => {
        $('#tools-panel').hidden = true;
        if (!forSplit) setActiveTab(tab.id, { focus: true });
        else if (await window.hydrogen.splitTab(tab.id)) splitTabs = [anchor.id, tab.id];
      }, `${workspace.name} · ${tab.url}`);
    }
    if (!results.children.length) {
      const empty = document.createElement('p');
      empty.className = 'library-empty';
      empty.textContent = eligible.length ? 'No matching tabs.' : forSplit ? 'Open another tab in this workspace to use split view.' : 'No open tabs.';
      results.append(empty);
    }
  }
  input.addEventListener('input', filterTabs);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') results.querySelector('button')?.click(); });
  filterTabs();
  input.focus();
}

function showMediaControls() {
  const body = showToolsPanel('Media controls');
  const tabs = state.workspaces.flatMap((workspace) => workspace.tabs)
    .filter((tab) => (tab.mediaPlaying || tab.muted) && (!tab.private || activeTab()?.private));
  if (!tabs.length) {
    body.textContent = 'No tabs are playing media.';
    return;
  }
  for (const tab of tabs) {
    const button = addPanelAction(body, tab.muted ? 'Unmute' : 'Mute', async () => {
      const muted = !tab.muted;
      await window.hydrogen.muteTab(tab.id, muted);
      button.querySelector('strong').textContent = muted ? 'Unmute' : 'Mute';
    }, tab.title);
  }
}

function clearBrowsingData() {
  const body = showToolsPanel('Delete browsing data');
  const summary = document.createElement('p');
  summary.textContent = privateWindow
    ? 'Delete cookies, site storage and cache in this private window? This will sign you out of websites opened here.'
    : 'Delete regular browsing history, cookies, site storage and cache across all workspaces? This will sign you out of websites.';
  body.append(summary);
  const button = addPanelAction(body, 'Delete browsing data', async () => {
    button.disabled = true;
    try {
      await window.hydrogen.clearBrowsingData();
      state.history = [];
      for (const tab of state.workspaces.flatMap((workspace) => workspace.tabs)) {
        if (Boolean(tab.private) !== privateWindow) continue;
        tab.historyEntries = [];
        tab.historyIndex = -1;
        tab.canGoBack = false;
        tab.canGoForward = false;
      }
      closedTabs.length = 0;
      persistNow();
      updateAddressBar();
      $('#tools-panel').hidden = true;
      showToast('Browsing data deleted.');
    } finally {
      button.disabled = false;
    }
  });
}

async function showPageQR() {
  const tab = activeTab();
  if (!tab || !/^https?:\/\//i.test(tab.url)) return;
  const body = showToolsPanel('Page QR code');
  const image = document.createElement('img');
  image.className = 'page-qr';
  image.alt = 'QR code for the current page';
  image.src = await window.hydrogen.pageQR(tab.id);
  if (body.isConnected && $('#tools-title').textContent === 'Page QR code') body.replaceChildren(image);
}

function cycleWorkspace(direction) {
  const index = state.workspaces.findIndex((workspace) => workspace.id === state.activeWorkspaceId);
  const next = (index + direction + state.workspaces.length) % state.workspaces.length;
  switchWorkspace(state.workspaces[next].id);
}

function cycleTab(direction) {
  const workspace = currentWorkspace();
  if (!workspace.tabs.length) return;
  const index = workspace.tabs.findIndex((tab) => tab.id === state.activeTabId);
  const next = (index + direction + workspace.tabs.length) % workspace.tabs.length;
  setActiveTab(workspace.tabs[next].id, { focus: true });
}

function toggleBookmark() {
  const tab = activeTab();
  if (!tab) return;
  const index = state.bookmarks.findIndex((bookmark) => bookmark.url === tab.url);
  if (index >= 0) {
    state.bookmarks.splice(index, 1);
    showToast('Bookmark removed.');
  } else {
    state.bookmarks.unshift({ url: tab.url, title: tab.title, addedAt: Date.now() });
    showToast('Bookmark saved.');
  }
  updateAddressBar();
  persist();
}

function mergeImportedBookmarks(entries, source = 'Imported browser') {
  const known = new Set(state.bookmarks.map((item) => item.url));
  let added = 0;
  for (const entry of entries || []) {
    if (!entry || typeof entry.url !== 'string' || known.has(entry.url)) continue;
    known.add(entry.url);
    state.bookmarks.unshift({
      url: entry.url,
      title: String(entry.title || entry.url).slice(0, 500),
      folder: String(entry.folder || '').slice(0, 500),
      source,
      addedAt: Date.now()
    });
    added += 1;
    if (state.bookmarks.length >= 8000) break;
  }
  return added;
}

function mergeImportedHistory(entries, source = 'Imported browser') {
  const keys = new Set(state.history.map((item) => `${item.url}|${item.visitedAt}`));
  let added = 0;
  for (const entry of entries || []) {
    if (!entry || typeof entry.url !== 'string') continue;
    const visitedAt = Number.isFinite(entry.visitedAt) ? entry.visitedAt : Date.now();
    const key = `${entry.url}|${visitedAt}`;
    if (keys.has(key)) continue;
    keys.add(key);
    state.history.unshift({
      url: entry.url,
      title: String(entry.title || entry.url).slice(0, 500),
      visitedAt,
      visitCount: Math.max(1, Number(entry.visitCount) || 1),
      source
    });
    added += 1;
    if (state.history.length >= 8000) break;
  }
  state.history.sort((a, b) => (b.visitedAt || 0) - (a.visitedAt || 0));
  return added;
}

function openLibraryPanel(type) {
  const panel = $('#library-panel');
  const list = $('#library-list');
  list.replaceChildren();
  $('#library-title').textContent = type === 'history' ? 'Browsing history' : 'Bookmarks';
  const entries = type === 'history'
    ? [...state.history].sort((a, b) => (b.visitedAt || 0) - (a.visitedAt || 0)).slice(0, 1000)
    : state.bookmarks.slice(0, 1000);
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'library-empty';
    empty.textContent = type === 'history' ? 'No browsing history yet.' : 'No bookmarks yet.';
    list.appendChild(empty);
  } else {
    entries.forEach((entry) => {
      const link = document.createElement('a');
      link.className = 'library-item';
      link.href = '#';
      const icon = document.createElement('span');
      icon.textContent = type === 'history' ? '◷' : '★';
      icon.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = entry.title || entry.url;
      const detail = document.createElement('small');
      detail.textContent = type === 'history'
        ? `${entry.url} · ${entry.visitedAt ? new Date(entry.visitedAt).toLocaleString() : 'Imported'}`
        : `${entry.url}${entry.folder ? ` · ${entry.folder}` : ''}`;
      text.append(title, detail);
      link.append(icon, text);
      link.addEventListener('click', (event) => {
        event.preventDefault();
        panel.hidden = true;
        newTab(entry.url);
      });
      list.appendChild(link);
    });
  }
  panel.hidden = false;
  $('#settings-menu').hidden = true;
}

function renderImportProfiles(profiles) {
  const select = $('#import-profile');
  select.replaceChildren();
  if (!profiles.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No supported browser profiles found';
    select.appendChild(option);
    $('#import-profile-detail').textContent = 'Use the HTML, password CSV or URL-list import buttons below instead.';
    $('#import-bookmarks-check').disabled = true;
    $('#import-history-check').disabled = true;
    $('#import-start').disabled = true;
    return;
  }
  for (const profile of profiles) {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = `${profile.label} — ${profile.profileName}`;
    option.dataset.bookmarks = String(profile.hasBookmarks);
    option.dataset.history = String(profile.hasHistory);
    option.dataset.kind = profile.kind;
    option.dataset.openTabs = String(profile.hasOpenTabs);
    select.appendChild(option);
  }
  $('#import-bookmarks-check').disabled = false;
  $('#import-history-check').disabled = false;
  $('#import-start').disabled = false;
  updateImportProfileDetail();
}

function updateImportProfileDetail() {
  const select = $('#import-profile');
  const option = select.selectedOptions[0];
  if (!option || !option.value) return;
  const features = [];
  if (option.dataset.bookmarks === 'true') features.push('bookmarks');
  if (option.dataset.history === 'true') features.push('history');
  if (option.dataset.openTabs === 'true') features.push('saved session files detected (tab URLs are not read directly)');
  $('#import-bookmarks-check').disabled = option.dataset.bookmarks !== 'true';
  $('#import-history-check').disabled = option.dataset.history !== 'true';
  $('#import-bookmarks-check').checked = option.dataset.bookmarks === 'true';
  $('#import-history-check').checked = option.dataset.history === 'true';
  const browser = option.textContent.split(' — ')[0];
  const extra = browser === 'Vivaldi'
    ? ' For Vivaldi, copy all links from a workspace first, then copy each stack separately and import it with the Tab Stack option enabled.'
    : browser === 'Helium'
      ? ' Hydrogen reads Helium bookmarks and history from its local Chromium profile. The source profile remains read-only; cookies, signed-in sessions and extensions are not copied.'
      : '';
  $('#import-profile-detail').textContent = `Available: ${features.join(', ') || 'no supported data found'}. Source profile is read-only.${extra}`;
}

async function openImportDialog() {
  $('#settings-menu').hidden = true;
  $('#import-result').hidden = true;
  $('#password-import-status').textContent = '';
  $('#import-backdrop').hidden = false;
  $('#import-profile-detail').textContent = 'Scanning common profile locations…';
  try {
    const profiles = await window.hydrogen.discoverImportProfiles();
    renderImportProfiles(profiles);
  } catch (error) {
    $('#import-profile-detail').textContent = `Could not scan browser profiles: ${error.message}`;
  }
}

function showImportResult(message, warnings = []) {
  const box = $('#import-result');
  box.hidden = false;
  box.classList.toggle('warning', warnings.length > 0);
  box.textContent = [message, ...warnings].join('\n');
}

async function importProfileSelection() {
  const profileId = $('#import-profile').value;
  if (!profileId) return;
  const bookmarks = $('#import-bookmarks-check').checked;
  const history = $('#import-history-check').checked;
  if (!bookmarks && !history) { showImportResult('Select bookmarks, browsing history, or both.'); return; }
  const button = $('#import-start');
  button.disabled = true;
  button.textContent = 'Importing…';
  try {
    const result = await window.hydrogen.importProfileData({ profileId, bookmarks, history });
    const bookmarkCount = mergeImportedBookmarks(result.bookmarks, result.source);
    const historyCount = mergeImportedHistory(result.history, result.source);
    persist();
    const message = `Imported ${bookmarkCount.toLocaleString()} bookmarks and ${historyCount.toLocaleString()} history entries from ${result.source} (${result.profileName}).`;
    showImportResult(message, result.warnings || []);
    showToast(`Imported ${bookmarkCount} bookmarks and ${historyCount} history entries.`);
  } catch (error) {
    showImportResult(`Import failed: ${error.message}`, [
      'Hydrogen did not modify the source browser profile.'
    ]);
  } finally {
    button.disabled = false;
    button.textContent = 'Import selected data';
  }
}

async function importBookmarkFile() {
  try {
    const result = await window.hydrogen.importBookmarkHTML();
    if (result.canceled) return;
    const added = mergeImportedBookmarks(result.bookmarks, result.source || 'Bookmark HTML');
    persist();
    showImportResult(`Imported ${added.toLocaleString()} new bookmarks from ${result.source || 'HTML file'}.`);
    showToast(`Imported ${added} bookmarks.`);
  } catch (error) { showImportResult(`Bookmark import failed: ${error.message}`, ['The source file was not modified.']); }
}

async function importPasswordFile() {
  try {
    const result = await window.hydrogen.importPasswordCSV();
    if (result.canceled) return;
    const status = `${result.added ?? result.imported ?? 0} added · ${result.skipped || 0} duplicates skipped · ${result.total || 0} stored`;
    $('#password-import-status').textContent = result.message ? `${status}. ${result.message}` : status;
    showImportResult(`Password import complete: ${status}. The CSV remains on disk; delete the export file securely when you no longer need it.`);
  } catch (error) {
    $('#password-import-status').textContent = error.message;
    showImportResult(`Password import stopped: ${error.message}`, ['No plaintext password file was created by Hydrogen.']);
  }
}

async function importURLListFile() {
  try {
    const result = await window.hydrogen.importURLList();
    if (result.canceled || !result.tabs.length) return;
    await createWorkspaceFromImportedURLs(result);
  } catch (error) {
    $('#import-backdrop').hidden = false;
    showImportResult(`Tab-list import failed: ${error.message}`);
  }
}

async function importClipboardURLList() {
  try {
    const result = await window.hydrogen.importClipboardURLList();
    if (!result.tabs.length) {
      showImportResult('No web links were found on the clipboard. In Vivaldi, right-click a workspace and choose “Copy all links” first.');
      return;
    }
    await createWorkspaceFromImportedURLs(result);
  } catch (error) { showImportResult(`Clipboard import failed: ${error.message}`); }
}

async function createWorkspaceFromImportedURLs(result) {
  $('#import-backdrop').hidden = true;
  const fallbackName = result.source === 'Clipboard links' ? 'Vivaldi workspace' : result.source.replace(/\.(txt|csv|html?)$/i, '').slice(0, 48) || 'Imported tabs';
  const workspaceName = await openModal({ title: 'Import tabs into workspace', label: 'Workspace name (existing name appends or organizes tabs)', value: fallbackName, confirmText: 'Import tabs' });
  if (workspaceName === null) { $('#import-backdrop').hidden = false; return; }
  const urls = (result.tabs || []).slice(0, 200);
  const asStack = $('#import-as-stack').checked;
  let requestedStackName = 'Imported stack';
  if (asStack) {
    const value = await openModal({ title: 'Name imported Tab Stack', label: 'Use the original Vivaldi stack name', value: 'Imported stack', confirmText: 'Create stack' });
    if (value === null) { $('#import-backdrop').hidden = false; return; }
    requestedStackName = value.trim().slice(0, 48) || 'Imported stack';
  }
  const cleanName = workspaceName.trim().slice(0, 48) || 'Imported tabs';
  let workspace = state.workspaces.find((item) => item.name.toLowerCase() === cleanName.toLowerCase());
  const existingWorkspace = Boolean(workspace);
  if (!workspace) {
    workspace = {
      id: makeId('workspace'), name: cleanName, icon: '🌐', color: '#07538f',
      tabs: [], stacks: [], lastActiveTabId: null
    };
    state.workspaces.push(workspace);
  }

  const incomingUrls = new Set(urls.map((entry) => entry.url));
  // When a user first imports all Vivaldi workspace links, then imports each
  // Vivaldi stack's links, organize the existing matching tabs into stacks
  // instead of duplicating them.
  const matchedTabs = asStack ? workspace.tabs.filter((tab) => incomingUrls.has(tab.url)) : [];
  const existingUrls = new Set(workspace.tabs.map((tab) => tab.url));
  const missingEntries = urls.filter((entry) => !existingUrls.has(entry.url));
  const stackMembersWillExist = matchedTabs.length + missingEntries.length;
  const makeStack = asStack && stackMembersWillExist >= 2;
  if (!missingEntries.length && !makeStack) {
    $('#import-backdrop').hidden = false;
    showImportResult(`No new tabs or stack changes were needed. ${workspace.name} already contains these URLs.`);
    return;
  }

  const stackId = makeStack ? makeId('stack') : null;
  let stackName = null;
  if (stackId) {
    stackName = requestedStackName;
    // Move matched tabs out of any old stack before joining this new stack.
    for (const tab of matchedTabs) tab.stackId = null;
  }

  const newTabs = missingEntries.map((entry) => ({
    id: makeId('tab'), url: entry.url, title: String(entry.title || entry.url).slice(0, 500),
    favicon: null, stackId: stackId || null, pinned: false, hibernated: true, memoryProtectionReason: null,
    historyEntries: [], historyIndex: -1
  }));
  if (stackId) {
    workspace.stacks.push({ id: stackId, name: stackName, color: '#07538f' });
    matchedTabs.forEach((tab) => { tab.stackId = stackId; });
  }
  workspace.tabs.push(...newTabs);
  normalizeStackMembership(workspace);

  state.activeWorkspaceId = workspace.id;
  window.hydrogen.setActiveWorkspace(workspace.id);
  await Promise.all(newTabs.map(async (tab) => {
    const snapshot = await window.hydrogen.createTab({ id: tab.id, url: tab.url, active: false, workspaceId: workspace.id, title: tab.title });
    tab.hibernated = Boolean(snapshot?.hibernated);
  }));
  const first = newTabs[0] || matchedTabs[0] || workspace.tabs.find((tab) => tab.stackId === stackId) || workspace.tabs[0];
  state.activeTabId = first?.id || null;
  workspace.lastActiveTabId = first?.id || null;
  if (first) await window.hydrogen.activateTab(first.id);
  else await window.hydrogen.deactivateTab();
  selectedTabIds = new Set(first ? [first.id] : []);
  persist();
  render();
  $('#import-backdrop').hidden = false;

  const detail = existingWorkspace ? `Used existing workspace “${workspace.name}”.` : `Created workspace “${workspace.name}”.`;
  const stackDetail = stackId ? ` Organized ${matchedTabs.length + newTabs.length} tabs into Tab Stack “${stackName}”.` : '';
  const tabDetail = newTabs.length ? ` Added ${newTabs.length} new tabs.` : ' No duplicate tabs were created.';
  showImportResult(`${detail}${tabDetail}${stackDetail} Only the selected tab was loaded; other imported tabs remain asleep until selected.`);
  showToast(stackId ? `Organized ${matchedTabs.length + newTabs.length} tabs into ${stackName}.` : `Imported ${newTabs.length} tabs into ${workspace.name}.`);
}

async function chooseCustomImportProfile() {
  try {
    const result = await window.hydrogen.chooseImportProfileFolder();
    if (result.canceled || !result.profile) return;
    const select = $('#import-profile');
    const option = document.createElement('option');
    option.value = result.profile.id;
    option.textContent = `${result.profile.label} — ${result.profile.profileName}`;
    option.dataset.bookmarks = String(result.profile.hasBookmarks);
    option.dataset.history = String(result.profile.hasHistory);
    option.dataset.kind = result.profile.kind;
    option.dataset.openTabs = String(result.profile.hasOpenTabs);
    select.appendChild(option);
    select.value = option.value;
    $('#import-start').disabled = false;
    updateImportProfileDetail();
  } catch (error) { showImportResult(`Could not use that folder: ${error.message}`); }
}

function addHistoryEntry(entry) {
  if (!entry || typeof entry.url !== 'string' || !/^https?:\/\//i.test(entry.url)) return;
  const last = state.history[0];
  const visitedAt = Number.isFinite(entry.visitedAt) ? entry.visitedAt : Date.now();
  if (last && last.url === entry.url && Math.abs((last.visitedAt || 0) - visitedAt) < 1500) return;
  state.history.unshift({ url: entry.url, title: String(entry.title || entry.url).slice(0, 500), visitedAt, visitCount: 1, source: 'Hydrogen' });
  if (state.history.length > 8000) state.history.length = 8000;
  persist();
}

// ---- Veritas writing sidebar -------------------------------------------
// Veritas is a separate local app. Requests go through the main process, which
// only talks to a server on this computer. Page text is read or replaced only
// when the user presses a sidebar button.
let veritasSource = null;
let veritasRequest = 0;
let veritasLastRevision = null;

function setVeritasError(message = '') {
  const node = $('#veritas-error');
  node.textContent = message;
  node.hidden = !message;
}

function setVeritasStatus(stateName, text) {
  const node = $('#veritas-status');
  node.dataset.state = stateName;
  node.textContent = text;
}

async function checkVeritasStatus() {
  setVeritasStatus('checking', 'Connecting…');
  const response = await window.hydrogen.veritasStatus(state.veritas.url).catch(() => null);
  if (response?.ok) setVeritasStatus('online', `Connected${response.result.version ? ` · v${response.result.version}` : ''}`);
  else setVeritasStatus('offline', response?.code === 'not-local' ? 'Address not allowed' : 'Not running');
  return Boolean(response?.ok);
}

function toggleVeritas(force) {
  const open = typeof force === 'boolean' ? force : !state.veritas.open;
  state.veritas.open = open;
  $('#veritas-panel').hidden = !open;
  renderToolbar();
  updatePageBounds();
  persist();
  if (!open) return;
  checkVeritasStatus();
  if (!$('#veritas-input').value.trim()) grabVeritasSelection({ quiet: true });
  else $('#veritas-input').focus();
}

function describeVeritasSource() {
  const node = $('#veritas-source');
  const tab = veritasSource && findTab(veritasSource.tabId)?.tab;
  if (!tab) { node.hidden = true; return; }
  node.hidden = false;
  node.textContent = `From “${tab.title || tab.url}” · ${veritasSource.editable ? 'editable — can be replaced on the page' : 'page text — copy the result to use it'}`;
}

function updateVeritasButtons() {
  const sourceTab = veritasSource && findTab(veritasSource.tabId);
  const replace = $('#veritas-replace');
  replace.disabled = !veritasSource?.editable || !sourceTab;
  replace.title = replace.disabled ? 'Select text inside an editable field on the page to replace it' : 'Replace the selected text on the page';
}

async function grabVeritasSelection({ quiet = false } = {}) {
  const tab = activeTab();
  if (!tab) { if (!quiet) setVeritasError('Open a page and select some text first.'); return; }
  const selection = await window.hydrogen.getPageSelection(tab.id).catch(() => null);
  const text = selection?.text?.trim() ? selection.text : '';
  if (!text) {
    if (!quiet) setVeritasError('No text is selected on this page. Highlight some text, then try again.');
    $('#veritas-input').focus();
    return;
  }
  setVeritasError();
  $('#veritas-input').value = text;
  veritasSource = { tabId: tab.id, editable: Boolean(selection.editable), text };
  describeVeritasSource();
  updateVeritasButtons();
}

function setVeritasBusy(busy, label) {
  for (const id of ['#veritas-improve', '#veritas-check', '#veritas-grab']) $(id).disabled = busy;
  const improve = $('#veritas-improve span');
  improve.textContent = busy && label ? label : 'Improve writing';
  $('#veritas-panel').setAttribute('aria-busy', String(busy));
}

function renderVeritasPreservation(data) {
  const target = $('#veritas-preservation');
  target.replaceChildren();
  if (!data) return;
  const clean = Boolean(data.passed) && data.needs_review !== true;
  target.className = `veritas-preservation ${clean ? 'passed' : 'warning'}`;
  const heading = document.createElement('strong');
  heading.textContent = !data.passed
    ? 'Some details from your text are missing or changed'
    : clean ? 'Names, numbers, links and quotes were kept' : 'Details kept, but some changes need a look';
  target.append(heading);
  const warnings = Array.isArray(data.warnings) ? data.warnings : [];
  if (warnings.length) {
    const list = document.createElement('ul');
    for (const warning of warnings.slice(0, 8)) {
      const item = document.createElement('li');
      item.textContent = String(warning);
      list.append(item);
    }
    target.append(list);
  }
}

async function improveWithVeritas() {
  const text = $('#veritas-input').value;
  if (!text.trim()) { setVeritasError('Select or type some text first.'); return; }
  if (veritasSource && text !== veritasSource.text) veritasSource = { ...veritasSource, editable: false };
  const request = ++veritasRequest;
  setVeritasError();
  $('#veritas-feedback').hidden = true;
  setVeritasBusy(true, state.veritas.strategy === 'reviewed' ? 'Drafting and reviewing…' : 'Improving…');
  const response = await window.hydrogen.veritasRewrite(state.veritas.url, { text, tone: state.veritas.tone, strategy: state.veritas.strategy })
    .catch(() => ({ ok: false, error: 'Veritas could not complete that request.' }));
  if (request !== veritasRequest) return;
  setVeritasBusy(false);
  if (!response.ok) {
    setVeritasError(response.error);
    if (response.code === 'offline') setVeritasStatus('offline', 'Not running');
    return;
  }
  setVeritasStatus('online', 'Connected');
  const result = response.result;
  veritasLastRevision = result.revision;
  $('#veritas-output').value = result.revision;
  const passes = `${result.passes} pass${result.passes === 1 ? '' : 'es'}`;
  $('#veritas-meta').textContent = [result.models.join(' → '), passes, result.repair === 'applied' ? 'details restored' : ''].filter(Boolean).join(' · ');
  renderVeritasPreservation(result.preservation);
  $('#veritas-result').hidden = false;
  describeVeritasSource();
  updateVeritasButtons();
}

async function checkWithVeritas() {
  const text = $('#veritas-input').value;
  if (!text.trim()) { setVeritasError('Select or type some text first.'); return; }
  const request = ++veritasRequest;
  setVeritasError();
  setVeritasBusy(true);
  const response = await window.hydrogen.veritasReview(state.veritas.url, { text })
    .catch(() => ({ ok: false, error: 'Veritas could not complete that request.' }));
  if (request !== veritasRequest) return;
  setVeritasBusy(false);
  if (!response.ok) { setVeritasError(response.error); return; }
  const { summary, suggestions, longSentences } = response.result;
  const panel = $('#veritas-feedback');
  panel.replaceChildren();
  const heading = document.createElement('strong');
  const plural = (count, word) => `${count ?? '?'} ${word}${count === 1 ? '' : 's'}`;
  heading.textContent = `${plural(summary.words, 'word')} · ${plural(summary.sentences, 'sentence')} · ${summary.average_sentence_words ?? '?'} words per sentence`;
  panel.append(heading);
  const items = [
    ...suggestions.map((item) => item.original ? `“${item.original}” → “${item.suggestion}”: ${item.explanation}` : String(item.explanation || '')),
    ...longSentences.map((item) => `Long sentence (${item.word_count} words): “${String(item.sentence).slice(0, 90)}${String(item.sentence).length > 90 ? '…' : ''}”`)
  ].filter(Boolean);
  if (items.length) {
    const list = document.createElement('ul');
    for (const text of items.slice(0, 30)) {
      const item = document.createElement('li');
      item.textContent = text;
      list.append(item);
    }
    panel.append(list);
  } else {
    const ok = document.createElement('p');
    ok.textContent = 'No rule-based suggestions. Nice and tidy.';
    panel.append(ok);
  }
  panel.hidden = false;
}

async function replaceOnPage() {
  const text = $('#veritas-output').value;
  if (!veritasSource?.editable || !text) return;
  const tabId = veritasSource.tabId;
  if (!findTab(tabId)) { setVeritasError('That tab was closed. Copy the revision instead.'); return; }
  if (state.activeTabId !== tabId) setActiveTab(tabId);
  await window.hydrogen.focusTab(tabId);
  const replaced = await window.hydrogen.replacePageSelection(tabId, text).catch(() => false);
  if (replaced) {
    veritasSource = { ...veritasSource, editable: false };
    updateVeritasButtons();
    $('#veritas-source').textContent = 'Replaced on the page. Select the text again to make another change.';
    showToast('Replaced the selected text. Use Ctrl/Cmd+Z on the page to undo.');
  } else {
    await window.hydrogen.copyText(text);
    setVeritasError('The selection on the page changed, so nothing was replaced. The revision was copied instead.');
  }
}

function initVeritasEvents() {
  const panel = $('#veritas-panel');
  panel.hidden = !state.veritas.open;
  $('#veritas-tone').value = state.veritas.tone;
  $('#veritas-strategy').value = state.veritas.strategy;
  $('#veritas-url').value = state.veritas.url;
  $('#veritas-close').addEventListener('click', () => toggleVeritas(false));
  $('#veritas-grab').addEventListener('click', () => grabVeritasSelection());
  $('#veritas-improve').addEventListener('click', improveWithVeritas);
  $('#veritas-check').addEventListener('click', checkWithVeritas);
  $('#veritas-replace').addEventListener('click', replaceOnPage);
  $('#veritas-copy').addEventListener('click', async () => {
    if (await window.hydrogen.copyText($('#veritas-output').value)) showToast('Revision copied.');
  });
  $('#veritas-reuse').addEventListener('click', () => {
    $('#veritas-input').value = $('#veritas-output').value;
    veritasSource = veritasSource ? { ...veritasSource, editable: false } : null;
    $('#veritas-result').hidden = true;
    updateVeritasButtons();
    $('#veritas-input').focus();
  });
  $('#veritas-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); improveWithVeritas(); }
  });
  $('#veritas-input').addEventListener('input', () => {
    if (veritasSource && $('#veritas-input').value !== veritasSource.text) {
      veritasSource = { ...veritasSource, editable: false };
      updateVeritasButtons();
    }
  });
  $('#veritas-output').addEventListener('input', () => {
    $('#veritas-meta').textContent = $('#veritas-output').value === veritasLastRevision ? $('#veritas-meta').textContent : 'edited by you';
  });
  $('#veritas-tone').addEventListener('change', (event) => { state.veritas.tone = event.target.value; persist(); });
  $('#veritas-strategy').addEventListener('change', (event) => { state.veritas.strategy = event.target.value; persist(); });
  const connect = async () => {
    state.veritas.url = $('#veritas-url').value.trim() || VERITAS_DEFAULT_URL;
    $('#veritas-url').value = state.veritas.url;
    persist();
    if (await checkVeritasStatus()) setVeritasError();
    else setVeritasError('Could not reach Veritas at that address. Start Veritas on this computer, then press Connect.');
  };
  $('#veritas-connect').addEventListener('click', connect);
  $('#veritas-url').addEventListener('keydown', (event) => { if (event.key === 'Enter') connect(); });
  new ResizeObserver(updatePageBounds).observe(panel);
  updateVeritasButtons();
  if (state.veritas.open) checkVeritasStatus();
}

function initEvents() {
  for (const [id, label, icon, , placement] of TOOLBAR_ACTIONS) {
    if (placement !== 'before' && placement !== 'after') continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `toolbar-${id}`;
    button.className = 'nav-button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg class="icon"><use href="#i-${icon}"/></svg>`;
    button.addEventListener('click', () => handleShortcut(id));
    $(`#toolbar-${placement}`).append(button);
  }
  $('#customize-toolbar').addEventListener('click', customizeToolbar);
  $('#tools-close').addEventListener('click', () => { $('#tools-panel').hidden = true; });
  $('#overlay-dismiss').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dismissChromeOverlays({ focusPage: true });
  });
  const overlayObserver = new MutationObserver(syncChromeOverlay);
  $$(OVERLAY_SELECTOR).forEach((element) =>
    overlayObserver.observe(element, { attributes: true, attributeFilter: ['hidden'] }));
  $('#find-input').addEventListener('input', () => { findRequest = null; searchPage(false); });
  $('#find-bar').addEventListener('submit', (event) => { event.preventDefault(); searchPage(true); });
  $('#find-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.shiftKey) { event.preventDefault(); searchPage(true, false); }
  });
  $('#find-previous').addEventListener('click', () => searchPage(true, false));
  $('#find-next').addEventListener('click', () => searchPage(true, true));
  $('#find-close').addEventListener('click', () => closeFind({ focusPage: true }));
  $('#workspace-button').addEventListener('click', () => {
    const menu = $('#workspace-menu');
    menu.hidden = !menu.hidden;
    $('#workspace-button').setAttribute('aria-expanded', String(!menu.hidden));
    $('#settings-menu').hidden = true;
  });
  $('#new-workspace').addEventListener('click', createWorkspace);
  $('#new-tab').addEventListener('click', () => newTab());
  $('#vertical-new-tab').addEventListener('click', () => newTab());
  $('#empty-new-tab').addEventListener('click', () => newTab());
  $('#settings-button').addEventListener('click', () => {
    const menu = $('#settings-menu');
    menu.hidden = !menu.hidden;
    $('#settings-button').setAttribute('aria-expanded', String(!menu.hidden));
    $('#workspace-menu').hidden = true;
    $('#workspace-button').setAttribute('aria-expanded', 'false');
  });
  $('#theme-mode').addEventListener('change', (event) => { state.themeMode = event.target.value; state.darkMode = state.themeMode === 'dark'; persist(); render(); });
  $('#search-engine').addEventListener('change', (event) => { state.searchEngine = event.target.value; persist(); showToast(`Search engine: ${event.target.selectedOptions[0].text}.`); });
  $('#new-private-tab').addEventListener('click', openPrivateTab);
  $('#new-private-tab-menu').addEventListener('click', openPrivateTab);
  $('#new-private-window').addEventListener('click', () => handleShortcut('private-window'));
  $('#stack-layout').addEventListener('change', (event) => { state.stackLayout = event.target.value; renderTabs(); persist(); });
  $('#memory-saver-mode').addEventListener('change', async (event) => {
    state.memorySaverMode = ['balanced', 'maximum', 'off'].includes(event.target.value) ? event.target.value : 'balanced';
    persist();
    const status = await window.hydrogen.setMemorySaverMode(state.memorySaverMode).catch(() => null);
    if (status) updateMemoryStatus(status);
    showToast(`Memory saver: ${state.memorySaverMode === 'off' ? 'Off' : state.memorySaverMode === 'maximum' ? 'Maximum' : 'Balanced'}.`);
  });
  $('#check-for-updates').addEventListener('click', async () => {
    const status = await window.hydrogen.checkForUpdates().catch((error) => ({ state: 'error', message: error.message }));
    updateUpdateStatus(status);
  });
  $('#install-update').addEventListener('click', async () => {
    const status = await window.hydrogen.installUpdate().catch((error) => ({ state: 'error', message: error.message }));
    updateUpdateStatus(status);
  });
  $('#hibernate-now').addEventListener('click', async () => {
    const status = await window.hydrogen.hibernateInactiveTabs().catch(() => null);
    if (status) updateMemoryStatus(status);
    showToast('Eligible inactive tabs were put to sleep.');
  });
  $('#import-browser-data').addEventListener('click', openImportDialog);
  $('#import-close').addEventListener('click', () => { $('#import-backdrop').hidden = true; });
  $('#import-cancel').addEventListener('click', () => { $('#import-backdrop').hidden = true; });
  $('#import-rescan').addEventListener('click', openImportDialog);
  $('#import-profile-folder').addEventListener('click', chooseCustomImportProfile);
  $('#import-profile').addEventListener('change', updateImportProfileDetail);
  $('#import-start').addEventListener('click', importProfileSelection);
  $('#import-bookmark-file').addEventListener('click', importBookmarkFile);
  $('#import-passwords').addEventListener('click', importPasswordFile);
  $('#import-url-list').addEventListener('click', importURLListFile);
  $('#import-clipboard').addEventListener('click', importClipboardURLList);
  $('#view-bookmarks').addEventListener('click', () => openLibraryPanel('bookmarks'));
  $('#view-history').addEventListener('click', () => openLibraryPanel('history'));
  $('#library-close').addEventListener('click', () => { $('#library-panel').hidden = true; });
  $('#vertical-toggle').addEventListener('click', () => { state.verticalTabs = !state.verticalTabs; renderTabs(); persist(); });
  $('#open-stack-toggle').addEventListener('click', () => { state.openInCurrentStack = !state.openInCurrentStack; renderTabs(); persist(); });
  $('#vertical-settings').addEventListener('click', () => $('#settings-button').click());
  $('#about-button').addEventListener('click', () => showToast(`Hydrogen ${appVersion ? `v${appVersion}` : ''} · independent Chromium-based prototype`.replace('  ', ' ')));
  $('#privacy-button').addEventListener('click', () => { $('#privacy-panel').hidden = !$('#privacy-panel').hidden; $('#settings-menu').hidden = true; });
  $('#privacy-close').addEventListener('click', () => { $('#privacy-panel').hidden = true; });
  $('#bookmark-button').addEventListener('click', toggleBookmark);
  $('#downloads-button').addEventListener('click', () => handleShortcut('downloads'));
  $('#back-button').addEventListener('click', () => state.activeTabId && window.hydrogen.back(state.activeTabId));
  $('#forward-button').addEventListener('click', () => state.activeTabId && window.hydrogen.forward(state.activeTabId));
  $('#reload-button').addEventListener('click', () => {
    if (!state.activeTabId) return;
    const tab = activeTab();
    if (tab?.loading) window.hydrogen.stop(tab.id); else window.hydrogen.reload(tab.id);
  });
  $('#address').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); navigateAddress(); }
    if (event.key === 'Escape') { $('#address').blur(); updateAddressBar(); }
  });
  $('#modal-cancel').addEventListener('click', () => closeModal(null));
  $('#modal-confirm').addEventListener('click', () => closeModal($('#modal-input').value));
  $('#modal-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') closeModal($('#modal-input').value);
    if (event.key === 'Escape') closeModal(null);
  });
  $('#modal-backdrop').addEventListener('click', (event) => { if (event.target.id === 'modal-backdrop') closeModal(null); });
  $('#import-backdrop').addEventListener('click', (event) => { if (event.target.id === 'import-backdrop') $('#import-backdrop').hidden = true; });
  $('#vertical-tab-list').addEventListener('dragover', (event) => event.preventDefault());
  for (const strip of [$('#primary-tabs'), $('#vertical-tab-list')]) {
    strip.addEventListener('dblclick', (event) => { if (event.target === strip) newTab(); });
  }
  $('#context-menu').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); moveMenuFocus($('#context-menu'), 1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); moveMenuFocus($('#context-menu'), -1); }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.workspace-control-wrap')) {
      $('#workspace-menu').hidden = true;
      $('#workspace-button').setAttribute('aria-expanded', 'false');
    }
    if (!event.target.closest('.topbar-actions')) $('#settings-menu').hidden = true;
    if (!event.target.closest('#context-menu')) $('#context-menu').hidden = true;
    if (!event.target.closest('#privacy-panel') && !event.target.closest('#privacy-button')) $('#privacy-panel').hidden = true;
    if (!event.target.closest('#library-panel') && !event.target.closest('#settings-menu') && !event.target.closest('#view-bookmarks') && !event.target.closest('#view-history')) $('#library-panel').hidden = true;
    if (!event.target.closest('#tools-panel')) $('#tools-panel').hidden = true;
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape') {
      if (overlayOpen) dismissChromeOverlays({ focusPage: true });
      else closeFind({ focusPage: true });
      return;
    }
    if (modalResolver) return;
    const action = window.browserShortcut({
      key: event.key, code: event.code, shift: event.shiftKey, alt: event.altKey,
      meta: event.metaKey, control: event.ctrlKey, repeat: event.repeat
    }, navigator.platform.toLowerCase().includes('mac'));
    if (action) { event.preventDefault(); handleShortcut(action); }
  });
  $('#page-menu-button').addEventListener('click', (event) => {
    const tab = activeTab();
    showContextMenu(event.clientX - 130, event.clientY + 18, [
      ['New tab', () => handleShortcut('new-tab')],
      ['Find in page', () => handleShortcut('find'), { disabled: !tab }],
      ['Search tabs', () => handleShortcut('tab-search')],
      ['Open in split view', () => handleShortcut('split'), { disabled: !tab }],
      ['Print', () => handleShortcut('print'), { disabled: !tab }],
      ['Create QR code', () => handleShortcut('qr'), { disabled: !tab }],
      ['Improve writing with Veritas', () => { toggleVeritas(true); grabVeritasSelection({ quiet: true }); }],
      'divider',
      ['Duplicate current tab', () => duplicateTab(tab.id), { disabled: !tab }],
      ['Stack selected tabs', () => createStack([...selectedTabIds]), { disabled: !tab }],
      [state.tabsCollapsed ? 'Show tab bar' : 'Collapse tab bar', () => handleShortcut('collapse')],
      ['Customize toolbar', customizeToolbar],
      ['Inspect page (DevTools)', () => handleShortcut('devtools'), { disabled: !tab }]
    ]);
  });
}

async function restoreTabs() {
  const allTabs = state.workspaces.flatMap((workspace) => workspace.tabs.map((tab) => ({ ...tab, workspaceId: workspace.id })));
  if (!allTabs.length) {
    newTab();
    return;
  }
  await Promise.all(allTabs.map(async (tab) => {
    try {
      const snapshot = await window.hydrogen.createTab({
        id: tab.id,
        url: tab.url,
        active: false,
        workspaceId: tab.workspaceId,
        pinned: tab.pinned,
        historyEntries: tab.historyEntries,
        historyIndex: tab.historyIndex,
        title: tab.title
      });
      const found = findTab(tab.id);
      if (found) {
        found.tab.hibernated = Boolean(snapshot.hibernated);
        found.tab.canGoBack = Boolean(snapshot.canGoBack);
        found.tab.canGoForward = Boolean(snapshot.canGoForward);
      }
    } catch (error) {
      showToast(`Could not restore ${tab.title}: ${error.message}`);
    }
  }));
  const workspace = currentWorkspace();
  const desired = workspace.lastActiveTabId && workspace.tabs.some((tab) => tab.id === workspace.lastActiveTabId)
    ? workspace.lastActiveTabId : workspace.tabs[0]?.id || null;
  state.activeTabId = desired;
  if (desired) await window.hydrogen.activateTab(desired);
  else await window.hydrogen.deactivateTab();
  selectedTabIds = new Set(desired ? [desired] : []);
  render();
}

function updateUpdateStatus(status) {
  const label = $('#update-status');
  const checkButton = $('#check-for-updates');
  const installButton = $('#install-update');
  if (!label || !status) return;
  label.textContent = status.message || 'Update status unavailable.';
  label.title = status.message || '';
  if (checkButton) {
    const busy = ['checking', 'downloading', 'installing'].includes(status.state);
    checkButton.disabled = busy || status.supported === false;
    checkButton.textContent = status.supported === false ? 'Updates unavailable' : busy ? 'Checking…' : 'Check for updates';
  }
  if (installButton) installButton.hidden = status.state !== 'downloaded';
}

function updateMemoryStatus(status) {
  const label = $('#memory-status');
  if (!label || !status) return;
  const parts = [
    `${status.sleepingTabs} sleeping`,
    `${status.liveTabs} live page${status.liveTabs === 1 ? '' : 's'}`
  ];
  if (Number.isFinite(status.rendererProcesses)) {
    parts.push(`${status.rendererProcesses} renderer${status.rendererProcesses === 1 ? '' : 's'}`);
  }
  if (Number.isFinite(status.approximateWorkingSetMB)) {
    parts.push(`~${status.approximateWorkingSetMB} MB process working set`);
  }
  if (status.systemMemory?.pressure && !['normal', 'unknown'].includes(status.systemMemory.pressure)) {
    parts.push(`${status.systemMemory.pressure} system memory`);
  }
  label.textContent = parts.join(' · ');
  label.title = 'Sleeping tabs release their WebContents and page renderer. Process working-set totals are approximate and may count shared Chromium memory more than once.';
}

function initBridgeEvents() {
  window.hydrogen.onPaneActivated(({ id }) => setActiveTab(id));
  window.hydrogen.onFindResult(({ id, requestId, matches, activeMatchOrdinal, finalUpdate }) => {
    if (id === findTabId && requestId === findRequest && finalUpdate) {
      $('#find-count').textContent = matches ? `${activeMatchOrdinal} / ${matches}` : '0 matches';
    }
  });
  window.hydrogen.onHistoryEntry((entry) => addHistoryEntry(entry));
  window.hydrogen.onTabState((tabState) => {
    const found = findTab(tabState.id);
    if (!found) return;
    found.tab.url = tabState.url || found.tab.url;
    found.tab.title = tabState.title || found.tab.title;
    found.tab.loading = Boolean(tabState.loading);
    found.tab.canGoBack = Boolean(tabState.canGoBack);
    found.tab.canGoForward = Boolean(tabState.canGoForward);
    found.tab.hibernated = Boolean(tabState.hibernated);
    found.tab.memoryProtectionReason = tabState.memoryProtectionReason || null;
    found.tab.mediaPlaying = tabState.mediaPlaying;
    found.tab.muted = tabState.muted;
    if (Array.isArray(tabState.historyEntries)) found.tab.historyEntries = tabState.historyEntries.slice(-30);
    if (Number.isInteger(tabState.historyIndex)) found.tab.historyIndex = tabState.historyIndex;
    if (tabState.id === state.activeTabId) updateAddressBar();
    scheduleRenderTabs();
    persist();
  });
  window.hydrogen.onTabClosed(({ id }) => {
    const found = findTab(id);
    if (!found) return;
    found.workspace.tabs = found.workspace.tabs.filter((tab) => tab.id !== id);
    normalizeStackMembership(found.workspace);
    render();
  });
  window.hydrogen.onTabFavicon(({ id, favicon }) => {
    const found = findTab(id);
    if (!found || !favicon) return;
    found.tab.favicon = favicon;
    scheduleRenderTabs();
    persist();
  });
  window.hydrogen.onLoadError(({ id, errorDescription }) => {
    const found = findTab(id);
    if (found && id === state.activeTabId) showToast(`Page failed to load: ${errorDescription || 'network error'}`);
  });
  window.hydrogen.onRendererGone(({ id, reason }) => {
    const found = findTab(id);
    if (found) showToast(`A tab renderer stopped unexpectedly (${reason}). Select the tab to reload it.`);
  });
  window.hydrogen.onMemoryStatus(updateMemoryStatus);
  window.hydrogen.onUpdateStatus(updateUpdateStatus);
  window.hydrogen.onNewTabRequested(({ url, sourceTabId }) => { const source = findTab(sourceTabId)?.tab; newTab(url, { private: Boolean(source?.private) }); });
  window.hydrogen.onShortcut(({ action }) => handleShortcut(action));
}

async function init() {
  initEvents();
  initVeritasEvents();
  initBridgeEvents();
  privateWindow = await window.hydrogen.isPrivateWindow();
  if (privateWindow) {
    const inheritedEngine = new URLSearchParams(window.location.search).get('searchEngine');
    if (Object.hasOwn(window.HydrogenSearch.SEARCH_ENGINES, inheritedEngine)) state.searchEngine = inheritedEngine;
    document.title = 'Hydrogen — Private';
    $('#import-browser-data').hidden = true;
  }
  appVersion = await window.hydrogen.getVersion().catch(() => '');
  $('#app-version').textContent = appVersion ? `v${appVersion}` : '';
  const updateStatus = await window.hydrogen.getUpdateStatus().catch(() => null);
  if (updateStatus) updateUpdateStatus(updateStatus);
  await window.hydrogen.setActiveWorkspace(state.activeWorkspaceId);
  const memoryStatus = await window.hydrogen.setMemorySaverMode(state.memorySaverMode).catch(() => null);
  if (memoryStatus) updateMemoryStatus(memoryStatus);
  await restoreTabs();
  requestAnimationFrame(() => {
    updatePageBounds();
    setTimeout(updatePageBounds, 80);
  });
  const resizeObserver = new ResizeObserver(updatePageBounds);
  resizeObserver.observe($('#chrome'));
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (state.themeMode === 'system') render(); });
  window.addEventListener('resize', updatePageBounds);
}

init().catch((error) => {
  console.error(error);
  showToast(`Hydrogen failed to initialize: ${error.message}`);
});
