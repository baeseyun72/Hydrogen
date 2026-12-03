# Hydrogen source repository

The runnable application source is stored as a base ZIP archive plus versioned update overlays. To reconstruct the complete source tree, clone or download this repository and run the matching script from the repository root:

- macOS / Linux: `./extract-source.sh`
- Windows PowerShell: `./extract-source.ps1`

The scripts extract the project files **into the current repository directory** (they do not create a `Hydrogen/` subfolder). The reconstructed `package.json`, `src/`, `test/`, setup launchers and project `README.md` will appear beside the archive folders.

Then install dependencies and launch the browser:

```bash
npm install --no-audit --no-fund
npm run check
npm start
```

Windows users can also double-click `Setup Hydrogen.bat` and then `Start Hydrogen.bat`. macOS users can double-click `Setup Hydrogen.command` and then `Start Hydrogen.command`. Linux users can run `./Setup Hydrogen.sh` and `./Start Hydrogen.sh`.

The current source overlay is Hydrogen 0.7.2. Read the reconstructed project `README.md` and `BROWSER-COMPATIBILITY.md` for features, limitations, updater support and the browser comparison.
