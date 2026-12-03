# Hydrogen

Hydrogen is a cross-platform Chromium desktop browser built with Electron.

## Get an installable desktop app

You do not need Node.js or a terminal to install a built app.

1. Open the [Build desktop apps workflow](https://github.com/baeseyun72/Hydrogen/actions/workflows/build-apps.yml).
2. Select **Run workflow**. It builds all three operating-system packages on their native GitHub Actions runners and runs the automated test suite first.
3. When it finishes, open that workflow run and download the matching artifact under **Artifacts**.

The workflow is manual-only. It does not run on every branch push, so routine code changes will not keep generating CI notification emails.

| Platform | Download inside the artifact | Install |
|---|---|---|
| macOS Intel + Apple Silicon | Universal `.dmg` and `.zip` containing `Hydrogen.app` | Open the DMG and drag Hydrogen to Applications. Launch it from Applications or Launchpad; right-click its Dock icon and choose Options → Keep in Dock. |
| Windows 10/11 x64 | NSIS `.exe` installer and `.zip` | Run the installer. It creates Start Menu and Desktop shortcuts. Pin Hydrogen to the taskbar from its Start Menu icon. |
| Linux x64 | `.AppImage` and `.deb` | Make the AppImage executable and run it, or install the DEB to add Hydrogen to the application menu. |

The repository also has a separate [release workflow](https://github.com/baeseyun72/Hydrogen/actions/workflows/release.yml). It runs only when a version tag such as `v0.7.3` is pushed, then publishes installers and update metadata to GitHub Releases. Do not tag a release until the manual desktop build workflow succeeds.

**Signing limitations:** the macOS app can be packaged without an Apple signing certificate, but macOS may show a security warning and automatic updates will not work. For trusted distribution and macOS auto-updates, configure Apple Developer signing and notarization credentials as GitHub Actions secrets. Windows installers are unsigned unless a Windows signing certificate is configured, so SmartScreen may show a warning.

## Run from source

Clone or download this repository, then run the matching extractor from the repository root:

- macOS / Linux: `./extract-source.sh`
- Windows PowerShell: `./extract-source.ps1`

The scripts create a `Hydrogen/` folder. Then open a terminal in that folder:

```bash
cd Hydrogen
npm install --no-audit --no-fund
npm run check
npm start
```

Windows users can also double-click the setup/start `.bat` files inside `Hydrogen/`; macOS users can use the `.command` launchers; Linux users can use the `.sh` launchers.

See `Hydrogen/README.md` and `Hydrogen/BROWSER-COMPATIBILITY.md` for feature details, limitations and the cross-browser comparison.
