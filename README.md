# Hydrogen

Hydrogen 0.7.1 is an independent Electron/Chromium desktop browser prototype with Workspaces, Tab Stacks and adaptive memory-saving hibernation.

## Get the complete source

This repository keeps the 0.7.0 project archive in `source-archive/` and the 0.7.1 changed files in `source-update/`. The extraction scripts reconstruct the original source, extract it, and apply the 0.7.1 update so the resulting `Hydrogen/` folder contains the complete updated project.

- macOS / Linux: run `./extract-source.sh`
- Windows PowerShell: run `./extract-source.ps1`

Then follow `Hydrogen/README.md` and use the included Setup Hydrogen launcher for your operating system.

## 0.7.1 changes

- Light, Dark and System themes, including native controls, menus and all tab layouts.
- Google is the default search provider (the common Chrome default; Chrome itself is a browser, not a search engine). Fourteen choices are available: Google, Bing, DuckDuckGo, Brave Search, Startpage, Kagi, Ecosia, Yahoo, Qwant, Mojeek, Swisscows, MetaGer, Yep and You.com.
- Helium profile discovery and read-only bookmark/history import on current macOS, Windows and Linux profile paths, with legacy path fallbacks. Cookies, signed-in sessions and extensions are not migrated.
- Incognito-style private tabs use an ephemeral Chromium session and are excluded from normal history and saved sessions. Private browsing is not Tor.
- The top toolbar uses a responsive three-area layout to prevent overlapping controls and truncation.
- Balanced and Maximum Memory Saver targets are 4 and 2 live page views. Constrained/critical system-memory pressure tightens those targets to 2 and 1. Active media, downloads and detectable unsaved work remain protected.

## Privacy and Tor

Private browsing removes some local browser traces; it does not hide traffic from websites, networks, employers or ISPs, and does not change your IP address. Tor routing is not implemented. Hydrogen is an early Electron browser prototype, not a security-equivalent replacement for Helium, Brave, Firefox or Tor Browser.

## Cross-browser review

The implementation was checked against Chrome Memory Saver, Firefox tab unloading, Brave Memory Saver, and Vivaldi hibernation / Workspaces / Tab Stacks behaviour. The project retains Electron's normal process isolation rather than weakening site isolation to pursue lower RAM use. Soft hibernation targets are not a RAM cap, and no real-world cross-platform RAM benchmark has been completed.

- Chrome Memory Saver: https://support.google.com/chrome/answer/12929150
- Firefox tab unloading: https://support.mozilla.org/en-US/kb/unload-inactive-tabs-save-system-memory-firefox
- Brave Memory Saver: https://support.brave.com/hc/en-us/articles/360050634931-How-do-I-use-Brave-s-Memory-Saver
- Vivaldi Workspaces: https://help.vivaldi.com/desktop/tabs/workspaces/
- Vivaldi Tab Stacks: https://help.vivaldi.com/desktop/tabs/tab-stacks/
- Helium: https://github.com/imputnet/helium

## Build and test

Inside the extracted `Hydrogen/` folder, run `npm run check` to run syntax checks and automated tests. First-time setup downloads the pinned Node.js runtime when required and the Electron runtime; an internet connection is needed.
