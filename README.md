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
