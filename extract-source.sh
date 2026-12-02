#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
PARTS="$ROOT/source-archive"
ARCHIVE="$ROOT/Hydrogen-0.7.0-One-ZIP-Setup.zip"
TMP="$ROOT/.hydrogen-source.b64"
cat "$PARTS"/Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-* > "$TMP"
base64 --decode "$TMP" > "$ARCHIVE"
rm -f "$TMP"
unzip -t "$ARCHIVE" >/dev/null
unzip -oq "$ARCHIVE" -d "$ROOT"
echo "Hydrogen 0.7.0 source extracted. Read Hydrogen/README.md."
