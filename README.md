# Hydrogen source repository

Hydrogen is a desktop Electron browser. The runnable app source is reconstructed from the base archive and versioned overlays.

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

## Install the desktop app

Published releases contain native OS builds, so normal users do not need Node.js or a terminal:

- **macOS:** open the universal `.dmg`, drag `Hydrogen.app` into Applications, and launch it from Applications, Launchpad or the Dock.
- **Windows 10/11:** run the `.exe` installer. It creates Start Menu and Desktop shortcuts.
- **Linux:** run the `.AppImage`, or install the `.deb` to add Hydrogen to the application menu.

Installers are published in the repository's GitHub Releases. The tagged release workflow builds macOS, Windows and Linux packages. macOS auto-updates need Apple code-signing credentials; an unsigned DMG can still be installed manually but may require control-click → Open. Windows builds are unsigned unless a signing certificate is configured.

See `Hydrogen/README.md` and `Hydrogen/BROWSER-COMPATIBILITY.md` for the app's features, limitations and browser comparison.

## Publish the desktop installers

Before the first release, add the update-manifest signing key as a GitHub Actions secret:

1. Open **Settings → Secrets and variables → Actions → New repository secret**.
2. Set the name to `ELECTRON_BUILDER_UPDATE_SIGN_KEY`.
3. Paste the entire one-line contents of the signing-key file supplied with this release setup as the secret value. Never commit that value or paste it into a public issue or chat.

Then create a **draft GitHub release** at [Releases → Draft a new release](https://github.com/baeseyun72/Hydrogen/releases/new):
- Choose or create tag `v0.7.2`, targeting `main`.
- Save it as a draft. This tag starts the macOS, Windows and Linux build jobs.
- Wait for the release workflow to finish, confirm the DMG, EXE, AppImage and DEB assets are attached, and then publish the draft.

The release workflow signs the update manifests with the secret above. Keep the private key safe and use the same key for later releases, otherwise existing installations will reject update manifests signed by a different key.

### macOS signing

The DMG can be built without Apple signing credentials, but macOS auto-updating requires the app to be signed. To make the app Gatekeeper-trusted and enable macOS auto-updates, also add the Apple Developer ID certificate and notarization secrets: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID`. Without those, install the DMG manually; macOS may require Control-click → Open. Windows installers are also unsigned unless a Windows signing certificate is configured.
