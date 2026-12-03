#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
BASE_PARTS="$ROOT/source-archive"
UPDATE_PARTS="$ROOT/source-update"
BASE_ARCHIVE="$ROOT/Hydrogen-0.7.0-One-ZIP-Setup.zip"
UPDATE_ARCHIVE="$ROOT/Hydrogen-0.7.1-update.zip"
TMP="$ROOT/.hydrogen-source.b64"

decode_base64() {
  if base64 --decode </dev/null >/dev/null 2>&1; then
    base64 --decode
  else
    base64 -D
  fi
}

cat "$BASE_PARTS"/Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-* > "$TMP"
decode_base64 < "$TMP" > "$BASE_ARCHIVE"
rm -f "$TMP"
unzip -t "$BASE_ARCHIVE" >/dev/null
unzip -oq "$BASE_ARCHIVE" -d "$ROOT"

cat "$UPDATE_PARTS"/Hydrogen-0.7.1-update.zip.b64.part-* > "$TMP"
decode_base64 < "$TMP" > "$UPDATE_ARCHIVE"
rm -f "$TMP"
unzip -t "$UPDATE_ARCHIVE" >/dev/null
unzip -oq "$UPDATE_ARCHIVE" -d "$ROOT"

echo "Hydrogen 0.7.1 source extracted and updated. Read Hydrogen/README.md."
