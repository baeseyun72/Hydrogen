# Hydrogen

Hydrogen 0.7.0 is an independent Electron/Chromium desktop browser prototype with Vivaldi-style Workspaces and Tab Stacks.

## Get the complete source

The full cross-platform source and one-ZIP installer are in `source-archive/` as 11 base64 chunks. This keeps the binary ZIP intact while using Git's text-content API.

- macOS / Linux: run `./extract-source.sh`
- Windows PowerShell: run `./extract-source.ps1`

The scripts reconstruct `Hydrogen-0.7.0-One-ZIP-Setup.zip` and extract the complete `Hydrogen/` project. Then follow `Hydrogen/README.md` and the included Setup Hydrogen launcher for your OS.

## 0.7.0 changes

- Light, Dark and System themes.
- Google is the default search engine; Bing, DuckDuckGo, Brave Search, Startpage, Kagi, Ecosia, Yahoo and Qwant are available.
- Helium Chromium-profile discovery/import where a known local profile path exists. Custom Chromium profile selection remains available as a fallback.
- Private tabs use a temporary in-memory Chromium session, exclude visits from normal history and are not persisted.
- Toolbar wraps and compacts at narrower window widths to prevent overlapping controls.
- Balanced and Maximum Memory Saver targets are reduced to 5 and 2 live page views respectively. These are soft limits; active tabs and protected pages are not discarded just to meet them.

## Important privacy note

Private browsing is not Tor. It reduces local traces and uses a separate temporary session, but does not hide traffic from websites, networks, employers or ISPs. Tor routing is not implemented. Hydrogen is an early Electron browser prototype, not a security-equivalent replacement for Helium, Brave, Firefox or Tor Browser.

## Cross-browser review

The implementation was checked against the documented Vivaldi Workspaces/Tab Stacks model and Chrome Memory Saver behaviour. Hydrogen retains its Workspaces + three Tab Stack layouts, and its memory scheduler continues to protect active media, downloads and detectable unsaved edits. The README in the extracted project documents known limitations and import coverage.

- Vivaldi Workspaces: https://help.vivaldi.com/desktop/tabs/workspaces/
- Vivaldi Tab Stacks: https://help.vivaldi.com/desktop/tabs/tab-stacks/
- Chrome Memory Saver: https://support.google.com/chrome/answer/12929150
- Helium source repository: https://github.com/imputnet/helium

## Build and test

Inside the extracted `Hydrogen/` folder, run `npm run check`. First-time setup downloads the pinned Node.js runtime when required and the Electron runtime; an internet connection is needed.
