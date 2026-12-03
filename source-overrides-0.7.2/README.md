# Hydrogen

Hydrogen is an independently implemented, cross-platform Chromium desktop browser prototype. Its interface takes general design cues from privacy-focused, minimalist browsers, while its tab organization adds Vivaldi-style workspaces and tab stacks.

Hydrogen is **not Helium**, is not affiliated with imputnet, and does not contain copied Helium source code or Helium branding/assets. Browser pages are rendered by Electron's bundled Chromium runtime.

Hydrogen uses the supplied four-point blue mark as its application icon, browser wordmark companion, favicon and platform icon. The original image is kept in `assets/source-icon.webp`; platform sizes are generated from that source.

## Features in this prototype (0.7.2)

- Chromium-backed web pages in native Electron `WebContentsView` instances.
- Multiple workspaces with names, icons, accent colours and independent tab collections.
- Workspace switching without closing the previous workspace's tabs.
- A shared browser profile across workspaces. Cookies, sign-ins, local storage and site permissions are not separated by workspace.
- Tab stacks with names and colours. A tab can belong to at most one stack; nested stacks are not supported.
- Three stack layouts: Two-level, Compact and Accordion.
- Drag a tab onto another tab to create a stack; drag a tab onto a stack to add it. Drag a stack onto another stack to merge them.
- Vertical tabs mode.
- Pinning, duplicating, closing and moving tabs; moving complete stacks between workspaces.
- Workspace and stack metadata plus open tab URLs and recent navigation history are saved locally and restored on restart.
- Recently closed regular tabs (including tabs closed in bulk) are saved locally, limited to the latest 25, and can be reopened with Ctrl+Shift+T (Cmd+Shift+T on macOS), including after restarting Hydrogen. Private tabs are never added to this list.
- Memory Saver with Balanced, Maximum and Off modes. Balanced now targets 4 live page views; Maximum targets 2. These remain soft limits to avoid discarding active or protected work.
- Light, dark and system-following browser chrome themes.
- Private tabs using an ephemeral in-memory Chromium session; private history is not added to normal browser history and private tabs are omitted from saved sessions.
- Background page timers and animations are throttled by Chromium.
- Background tabs are hibernated by removing their `WebContentsView` and closing the associated `WebContents`; selecting a sleeping tab recreates it from its saved navigation history or current URL.
- Tabs in inactive workspaces use shorter hibernation delays. Tabs restored at startup are loaded on demand, so only the selected tab needs a page renderer immediately. On low system memory, the targets tighten automatically to 3 live pages; at critical pressure they tighten to 2.
- Pinned tabs remain eligible for hibernation because pinning controls tab order, not memory residency. Audible/playing media, active downloads, screen/media capture, detectable unsaved form edits, focused non-empty contenteditable fields and pages with a detectable `window.onbeforeunload` handler are protected from automatic hibernation. Audio/video playback is checked through Electron media events, current audible state and a final page-level scan of media elements.
- Basic navigation, address/search bar, downloads through a save dialog, and keyboard shortcuts.
- No analytics or telemetry service is included.
- Browser-data importer discovers common Chrome, Brave, Vivaldi, Edge, Chromium, Opera, Arc, Firefox and Safari profiles on each supported desktop OS.
- Imports Chromium-family bookmarks and history directly, Firefox bookmarks and history from `places.sqlite`, preserving the folder path for bookmarks, and Safari bookmarks/history on macOS, preserving nested bookmark folders.
- Imports Netscape bookmark HTML from any browser and password CSV exports from common Chromium/Firefox/Safari formats. Password records are encrypted in a separate local vault using Electron `safeStorage` with an OS-backed key provider.
- Imports open tabs from newline-delimited URL lists or the clipboard. This supports Vivaldi's Copy All Links workflow and can recreate a workspace or a Tab Stack when imported.

See [BROWSER-COMPATIBILITY.md](BROWSER-COMPATIBILITY.md) for a feature-by-feature review against Chrome, Firefox, Brave and Vivaldi, including the features that remain missing.

## Experimental browser capabilities on the feature branch

The following additions are being developed on the `feature/unfinished-browser-features` branch and are not part of the current `main` branch until reviewed and merged:

- **Unpacked Chromium extensions:** install and remove a local extension folder containing `manifest.json`; installed paths are restored on the next launch. This is not a Chrome Web Store client, and extension API / Manifest V3 compatibility varies with Electron.
- **Website permissions:** permission requests are denied unless the user approves them in a native prompt. Approvals last only for the current app session and can be cleared from Settings.
- **Basic tracker blocking:** an optional built-in list blocks requests to a small set of known advertising / tracking domains. It is not a full filter-list engine and is not equivalent to uBlock Origin.
- **Reader view:** extracts the current page's visible article text and displays a simplified reading layout in the same tab. Complex pages may extract poorly; images, links and rich formatting are not preserved.
- **Tor SOCKS proxy connection:** can route browser sessions through a local SOCKS5 endpoint (default port 9050). A separate Tor daemon or Tor Browser must already be installed and running. Hydrogen does not install Tor or guarantee anonymity; verify the circuit and DNS behaviour independently.
- **Encrypted local backup / restore:** exports workspace state, bookmarks and history as an OS-key-store-encrypted backup file. Private tabs are excluded. The encryption key is tied to the local OS user/profile, so this is not a portable cross-device sync format. Cookies, site storage, extensions and the imported password vault are not included. This is manual file backup, not automatic cloud sync.
- **Download manager:** tracks current-session downloads, shows progress and status, cancels active downloads, opens completed files, and clears completed entries. It does not persist a download history across restarts.
- **PDF handling:** PDFs can be opened by Chromium's built-in PDF viewer where supported, and existing print support remains available. A custom PDF annotation / management UI is not included.

These are early implementations. The branch must pass the full application test suite and manual platform testing before release.

## Important limitations

This is an early browser prototype, not a full Helium replacement. The feature branch adds basic unpacked extension loading, session-only website permission prompts, a small tracker-domain blocklist, reader view, optional local Tor SOCKS proxying, encrypted local backup/restore, a current-session download manager, and Chromium's built-in PDF viewer. It still does not include Helium's tracker-blocking filter lists, uBlock Origin integration, extension proxy, full privacy-hardening patches, cloud sync, password viewing/autofill, a complete download manager, or multi-window workspace ownership. Electron's Chromium version and security behaviour are also different from Helium's Chromium build.

Memory Saver releases a sleeping tab's `WebContents` and associated page view, then recreates it when selected. Cookies and persistent site storage remain in the shared browser profile. Electron's `navigationHistory.restore()` restores the back/forward history and makes a best-effort attempt to recover individual navigation-entry state, which can include form values or scroll position, but this is not guaranteed for every site. A discarded page does not retain its live JavaScript heap, active media session, open WebSocket connections, or other in-memory application state. The unsaved-state checks are conservative best-effort checks, not a guarantee for every web application; keep important work saved before leaving a tab for a long time.

Balanced uses a 4-live-page soft target (3 minutes for background tabs in the active workspace and 45 seconds in other workspaces). Maximum uses a 2-live-page soft target (45 seconds and 10 seconds respectively). These are targets, not fixed limits: the active tab and protected pages are not discarded just to meet the count. Under constrained memory, the target tightens to 2 live pages; under critical pressure, it tightens to 1. Linux uses the operating system's `MemAvailable` estimate where Electron exposes it; macOS includes purgeable memory where available.

The Performance panel also shows live page count, distinct page-renderer process count, and an approximate sum of the browser's process working sets. The working-set sum is not the same as unique physical RAM: shared Chromium pages can be counted in more than one process, and operating systems report memory differently. It is a diagnostic trend, not a benchmark or a hard cap. No real-world cross-platform RAM benchmark has been completed yet. This Electron prototype may still have a higher baseline memory cost than Helium's native Chromium build.

Website permissions (camera, microphone, geolocation, notifications, etc.) are denied by default unless the user approves a request in the experimental session-only permission prompt on the feature branch. New-session restoration lazily reloads saved tab URLs and available navigation-history snapshots; restoration of individual page state such as form values or scroll position is best-effort and site-dependent. In-memory JavaScript state and live connections are not restored. Multi-window workspace ownership is not implemented yet.

Do not use this prototype for sensitive browsing or as a security-equivalent substitute for Helium.

## Automatic updates

Hydrogen checks for updates after startup and also provides Settings → Software updates for a manual check. When an update is available, it downloads in the background and asks you to restart to install it. Update packages are published through the project's GitHub Releases.

Automatic updates are supported for installed Windows NSIS builds, signed macOS builds, and Linux AppImage builds. macOS auto-updating requires an Apple Developer signing certificate; unsigned builds can still be opened manually but cannot use the macOS update path. The Linux AppImage can update itself. The `.deb` package is updated by installing the newer `.deb` with your system package manager. Running from the extracted source folder does not auto-update.

The release workflow runs when a `v*` tag is pushed. To publish a release, update the version in `package.json`, create a matching tag such as `v0.7.3`, and push the tag. GitHub Actions builds a universal macOS DMG/ZIP containing `Hydrogen.app`, a Windows NSIS `.exe` installer, and Linux AppImage/DEB packages, then publishes the installers and update metadata to GitHub Releases. macOS auto-updates require the repository's Apple signing secrets to be configured; otherwise the DMG still builds but is unsigned. Windows builds are also unsigned unless a signing certificate is configured.

## Import data from another browser

Open Settings → Your browser data → **Import from another browser…**.

Hydrogen scans common local profile folders and shows the profiles it can read. You can also choose a custom Chromium or Firefox profile directory; this is the fallback for browsers Hydrogen does not recognize by name. The import process reads from the source profile and never writes into it. For the cleanest history snapshot, close the source browser before importing.

### Direct profile import

| Browser family | Bookmarks | History | Notes |
|---|---|---|---|
| Chrome / Chrome Canary / Unstable | Yes | Yes | All detected local profiles are listed. |
| Helium | Yes, when its profile is in a detected Chromium-compatible location | Yes, when its History database is present | Helium profile discovery is best-effort; custom profile-folder selection remains available. |
| Brave, Beta and Nightly | Yes | Yes | Includes profile folders under their standard user-data paths. |
| Vivaldi / Vivaldi Snapshot | Yes | Yes | Vivaldi bookmarks folders are flattened to folder-path labels in Hydrogen's bookmark list. |
| Microsoft Edge, Beta, Dev and Canary | Yes | Yes | Uses the Chromium profile format. |
| Chromium, Opera, Opera GX, Arc and compatible Chromium browsers | Yes, where a standard Chromium `Bookmarks` file exists | Yes, where a standard Chromium `History` database exists | Common Flatpak and Vivaldi/Firefox/Chromium Snap profile roots are also scanned on Linux; custom profile-folder selection is available for other Chromium browsers. |
| Firefox and compatible Firefox-family browsers (including common Waterfox, Floorp and LibreWolf profile locations) | Yes | Yes | Reads bookmarks and history from `places.sqlite`. |
| Safari (macOS) | Yes | Yes | Reads `Bookmarks.plist` and `History.db`; Safari data is not discovered on Windows or Linux. |

### Open tabs and Vivaldi workspaces/stacks

Hydrogen does not copy Chromium's binary session files or Vivaldi's private workspace metadata directly. Use Vivaldi's built-in **Copy All Links** command instead:

1. In Vivaldi, right-click a Workspace and choose **Copy All Links**.
2. In Hydrogen, open **Import from another browser…** and choose **Import copied links…**.
3. Enter the workspace name you want to create in Hydrogen. The imported links become ordinary tabs.
4. To recreate a Vivaldi Tab Stack, right-click that stack in Vivaldi and choose **Copy All Links**. In Hydrogen, enable **Put this URL list into one Tab Stack**, then import those copied links using the exact same workspace name and enter the original stack name when prompted. Hydrogen matches the URLs already in that workspace and organizes those existing tabs into a stack instead of duplicating them.
5. Repeat for each workspace and stack. This recreates workspace/stack membership and tab URLs, but not the original live page state, stack colour, or exact Vivaldi session metadata.

You can also import a text file containing one URL per line. Up to 200 tabs are added per import; imported bookmarks and history are capped at 8,000 each to keep the browser state file bounded; only the first imported tab is loaded immediately and the others remain asleep to limit memory use.

### Passwords

Password imports require a CSV exported by the source browser. Hydrogen recognizes common `name/url/username/password`, `url/username/password`, and `Title/URL/Username/Password` column formats. For Vivaldi, use its password manager export; for Chrome/Brave/Edge, export passwords from the browser's password manager; Firefox and Safari also provide password export options in their respective password settings. Hydrogen encrypts imported credentials using the operating system's Keychain, DPAPI, or Secret Service/keyring through Electron `safeStorage`. On Linux, password import is refused if Electron reports the insecure `basic_text` backend.

**Password limitation:** Hydrogen 0.6.2 stores imported credentials in an encrypted local vault, but it does not yet include a password manager UI or autofill. The imported credentials are preserved for the future manager; they cannot currently be viewed or used to autofill from Hydrogen. The exported CSV remains on disk after import, so delete it securely when you no longer need it.

### Data that is not copied

Hydrogen does not migrate cookies, signed-in sessions, browser payment methods, passkeys, extension installations/settings, downloads, per-site permissions, private/private-session data, or live JavaScript state. Browser-specific encrypted stores and session databases are not copied wholesale because doing so can break profile encryption, identity or database integrity. Extensions are not supported in this prototype yet.

## One-ZIP installation (recommended)

You only need to download and extract this Hydrogen ZIP. You do **not** need to separately install Node.js, npm, Electron or Chromium by hand. The included setup script checks for Node.js 22.16.0 or newer; if it is missing or too old, it downloads a private copy into `.runtime/` inside this folder. It then installs the exact Electron version used by this project and runs the validation tests.

An internet connection is required on first setup because the installer downloads the Node.js runtime (when needed) and npm packages, including Electron's Chromium runtime. These downloads are stored locally and are not downloaded again on subsequent launches unless dependencies change.

### macOS

1. Extract the ZIP.
2. Double-click **Setup Hydrogen.command**. If macOS blocks the script, control-click it, choose **Open**, then confirm.
3. When setup finishes, double-click **Start Hydrogen.command** to open the browser.

Alternatively, in Terminal from the extracted folder:

```bash
chmod +x "Setup Hydrogen.command" "Start Hydrogen.command"
./"Setup Hydrogen.command"
./"Start Hydrogen.command"
```

### Windows 10 / 11

1. Extract the ZIP.
2. Double-click **Setup Hydrogen.bat** and let it complete.
3. Double-click **Start Hydrogen.bat** to open the browser.

The `.bat` launcher runs the included PowerShell setup with a temporary execution-policy override; it does not change your system-wide PowerShell policy.

### Linux

1. Extract the ZIP.
2. Open a terminal in the extracted folder.
3. Run:

```bash
chmod +x "Setup Hydrogen.sh" "Start Hydrogen.sh"
./"Setup Hydrogen.sh"
```

After setup, launch Hydrogen with `./"Start Hydrogen.sh"`.

### What the setup script downloads

| Component | Included in ZIP? | How it is obtained |
|---|---|---|
| Hydrogen source, UI and supplied icon | Yes | Already in the ZIP |
| Setup and launch scripts | Yes | Already in the ZIP |
| Node.js 22.16.0 | Not bundled for every OS/CPU | Uses your existing Node 22.16+ or downloads the matching private runtime |
| npm | With the private Node runtime | No separate manual install |
| Electron 45.5.0 and Chromium | Not bundled | Downloaded by `npm install` during setup |
| electron-builder | Not needed to run Hydrogen | Downloaded only if you choose to build an installer |

The portable Node runtime is kept inside this project folder under `.runtime/`; it does not replace or modify a system-wide Node.js installation. The setup scripts support macOS and Linux on x64/ARM64, and Windows on x64/ARM64.

## Manual development setup

For developers who already have Node.js 22.16.0+ and npm installed:

```bash
npm install
npm start
```

The first launch creates the `Main` workspace and opens Google. Workspace, tab metadata, Memory Saver preference and recent navigation history are stored in the Electron app's local renderer storage. Website cookies and other profile data remain in Electron's persistent `tern-main-profile` session. For upgrade compatibility, the app intentionally keeps the existing `Tern Browser` user-data directory and `tern-main-profile` Chromium partition. These are legacy on-disk identifiers, not visible product branding, and preserve existing workspace state, cookies and site storage.

## Keyboard shortcuts

| Action | macOS | Windows / Linux |
|---|---|---|
| New tab | `Cmd+T` | `Ctrl+T` |
| Close active tab | `Cmd+W` | `Ctrl+W` |
| Focus address bar | `Cmd+L` | `Ctrl+L` |
| Next / previous tab | `Cmd+Option+Right` / `Cmd+Option+Left` | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Next / previous workspace | `Cmd+Shift+]` / `Cmd+Shift+[` | `Ctrl+Shift+]` / `Ctrl+Shift+[` |
| Reload | `Cmd+R` | `Ctrl+R` |
| Developer tools for active page | `Cmd+Alt+I` | `Ctrl+Alt+I` |

Some desktop environments reserve particular key combinations. The browser's shortcut handler applies to browser content views as well as the chrome UI.

## Appearance, search and private tabs

Hydrogen supports Light, Dark and System themes. Search can use Google (default, matching the common Chrome default), Bing, DuckDuckGo, Brave Search, Startpage, Kagi, Ecosia, Yahoo, Qwant, Mojeek, Swisscows, MetaGer, Yep or You.com. Chrome is a browser, not a separate search provider. Private tabs use a separate ephemeral Chromium session shared by private tabs in the current app session. Private browsing history is not added to normal history and private tabs are not saved to disk. Closing the final private tab clears its temporary session data. Downloads are still saved through the normal save dialog. Private browsing does not hide traffic from websites, networks, employers or ISPs. Tor routing is not implemented.

## Memory Saver

Open Settings → Performance → Memory saver:

| Mode | Background tabs in active workspace | Tabs in other workspaces |
|---|---:|---:|
| Balanced (default) | 3 minutes | 45 seconds |
| Maximum | 45 seconds | 10 seconds |
| Off | No automatic hibernation | No automatic hibernation |

Balanced targets at most 4 live page views; Maximum targets at most 2. These are soft targets, not hard limits. The active tab and pages with detected work that could be lost are kept alive even when this means exceeding the target.

The scheduler checks approximately every 20 seconds and after tab activation. Its timer is unreferenced so it does not keep the application process alive on its own, and it is stopped entirely when Memory Saver is Off or no tabs remain. Use **Sleep inactive tabs now** to immediately hibernate eligible background tabs. Pinned tabs can sleep; active media, downloads, capture sessions, detectable unsaved form edits and `window.onbeforeunload` handlers are protected. This prototype cannot detect every site's unsaved state, especially custom editors or unload listeners registered only with `addEventListener`, so save important work before leaving it.

Memory pressure is sampled from operating-system information when Electron exposes it. Under constrained memory, Hydrogen targets 2 live pages; under critical pressure, 1. Off disables automatic hibernation and pressure overrides, but the manual **Sleep inactive tabs now** action remains available.

The status line reports sleeping/live pages, distinct page renderer processes and an approximate sum of process working sets. That sum can double-count shared Chromium memory; use Activity Monitor, Task Manager or the system monitor for authoritative physical-memory readings.

A sleeping tab reloads when selected. Its URL and recent back/forward history are restored where possible, while its original JavaScript memory and live connections are not. All workspaces continue to share the same cookies and persistent site storage.

## Tab stacks

- **Two-level** (default): stacks appear in the primary row; tabs inside the active stack appear in the second row.
- **Compact**: stacks occupy one compact control, with small member indicators.
- **Accordion**: the active stack expands inline to show its member tabs.

To create a stack, drag one tab onto another or multi-select tabs with `Cmd`/`Ctrl`-click and use the tab context menu. Right-click a stack to rename it, change its accent colour, move it, unstack its tabs, or close it.

## Build installers (optional)

You do not need to build an installer to run Hydrogen from the extracted folder. The setup scripts above are sufficient for normal use.

The project can produce native installers. You do not need to run these commands yourself when downloading a published release:

| Operating system | Download from GitHub Releases | Install / launch |
|---|---|---|
| macOS (Intel + Apple Silicon) | Universal `.dmg` (contains `Hydrogen.app`) and `.zip` | Open the DMG, drag Hydrogen to Applications, then launch it from Applications, Launchpad or the Dock |
| Windows 10 / 11 (x64) | `.exe` NSIS installer and `.zip` | Run the installer; it creates a Start Menu shortcut and a Desktop shortcut by default |
| Linux (x64) | `.AppImage` and `.deb` | Launch the AppImage after making it executable, or install the DEB to add Hydrogen to the application menu |

For developers building locally, run the matching command on the target operating system:

- macOS: `npm run dist:mac` (universal `.app`, DMG and ZIP)
- Windows: `npm run dist:win` (NSIS `.exe` and ZIP)
- Linux: `npm run dist:linux` (AppImage and DEB)

The pinned `electron-builder` 26.18.1 package is fetched by `npx` only when you build. The updater is installed as the pinned `electron-updater` 6.8.12 production dependency. Build jobs run on native GitHub Actions runners for macOS, Windows and Linux. Artifacts are written to `release/`. Unsigned macOS builds may require control-click → Open on first launch; signing and notarization are needed for normal Gatekeeper trust and macOS automatic updates. An unsigned Windows installer may display a SmartScreen warning.

## Project layout

```text
hydrogen-browser/
├── assets/                 # User-supplied master logo and generated platform icons
├── installer/              # Portable Node bootstrap and launch helpers
├── Setup Hydrogen.command  # macOS double-click setup
├── Start Hydrogen.command  # macOS double-click launcher
├── Setup Hydrogen.bat      # Windows double-click setup
├── Start Hydrogen.bat      # Windows double-click launcher
├── Setup Hydrogen.sh       # Linux setup launcher
├── Start Hydrogen.sh       # Linux launch helper
├── src/
│   ├── browser-import.js  # Safe parsers and cross-platform browser-profile discovery
│   ├── import-service.js  # Read-only profile readers and encrypted credential import
│   ├── memory-policy.js    # Adaptive low-memory policy and candidate rules
│   ├── main.js              # Window, Chromium views, navigation and IPC
│   ├── preload.js           # Restricted bridge between UI and main process
│   └── renderer/
│       ├── index.html       # Browser chrome
│       ├── styles.css       # Independent browser interface styling
│       └── app.js           # Workspace and tab-stack state/UI
├── test/
│   ├── browser-import.test.js
│   └── memory-policy.test.js
├── package.json
├── .gitignore              # Excludes local runtimes, dependencies and build output
├── README.md
└── CHANGELOG.md
```

## Development checks

```bash
npm run check
```

This runs Node's syntax checks and automated tests for the memory policy and browser import parsers. SQLite history import uses the built-in `node:sqlite` module supplied by the Node.js runtime packaged with Electron. It is not a substitute for launching the app and testing real browser profiles on each target platform.

## License

The Hydrogen independent prototype is provided under the MIT License. See `LICENSE`.