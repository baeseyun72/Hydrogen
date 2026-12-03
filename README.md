# Hydrogen source repository

Hydrogen is a desktop Electron browser. The runnable app source is reconstructed from the base archive and versioned overlays.

## Build and download the desktop apps

You do not need Node.js or a terminal to install a built app.

1. Open the [Build desktop apps workflow](https://github.com/baeseyun72/Hydrogen/actions/workflows/build-apps.yml).
2. Select **Run workflow** and confirm.
3. When all three jobs finish, open the workflow run and download the matching file under **Artifacts**.

The workflow runs the automated test suite before packaging and creates:

| Platform | Installer | Install behaviour |
|---|---|---|
| macOS Intel + Apple Silicon | Universal `.dmg` and `.zip` containing `Hydrogen.app` | Drag Hydrogen into Applications; launch from Applications/Launchpad and use Dock → Options → Keep in Dock. |
| Windows 10/11 x64 | NSIS `.exe` installer and `.zip` | Creates Start Menu and Desktop shortcuts. Pin Hydrogen to the taskbar from its Start Menu entry. |
| Linux x64 | `.AppImage` and `.deb` | AppImage can be launched directly; DEB installation adds Hydrogen to the application menu. |

This workflow is manual-only. It does not run on normal branch pushes or pull requests, so routine repository updates do not generate repeated CI emails.

## Publish an update release

A separate release workflow runs only when a `v*` version tag is pushed. Before the first release, add the update-manifest signing key as a GitHub Actions secret:

1. Open **Settings → Secrets and variables → Actions → New repository secret**.
2. Set the name to `ELECTRON_BUILDER_UPDATE_SIGN_KEY`.
3. Paste the private key value supplied for the release setup. Never commit that value or paste it into a public issue or chat.

Then create a draft GitHub release at [Releases → Draft a new release](https://github.com/baeseyun72/Hydrogen/releases/new), using a tag matching the app version (currently `v0.7.2`) and targeting `main`. The tag runs the macOS, Windows and Linux build jobs. Verify the DMG, EXE, AppImage and DEB assets, then publish the draft.

Keep the same manifest-signing key for later releases; installed copies use it to verify future update manifests.

macOS auto-updates require an Apple Developer signing certificate. For Gatekeeper-trusted distribution and automatic updates, also add `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` secrets. Without those, the DMG can still be built and installed manually, but macOS may require Control-click → Open and automatic updates will not work. Windows builds are unsigned unless a Windows signing certificate is configured.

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

See `Hydrogen/README.md` and `Hydrogen/BROWSER-COMPATIBILITY.md` for app features, limitations and the cross-browser comparison.
