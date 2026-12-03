#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
BASE_PARTS="$ROOT/source-archive"
UPDATE_PARTS="$ROOT/source-update"
UPDATE_072_PARTS="$ROOT/source-update-0.7.2"
BASE_ARCHIVE="$ROOT/Hydrogen-0.7.0-One-ZIP-Setup.zip"
UPDATE_ARCHIVE="$ROOT/Hydrogen-0.7.1-update.zip"
UPDATE_072_ARCHIVE="$ROOT/Hydrogen-0.7.2-update.zip"
TMP="$ROOT/.hydrogen-source.b64"

decode_base64() {
  if base64 --decode </dev/null >/dev/null 2>&1; then
    base64 --decode
  else
    base64 -D
  fi
}

echo "Checking and extracting the base Hydrogen 0.7.0 source archive..."
cat "$BASE_PARTS"/Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-* > "$TMP"
decode_base64 < "$TMP" > "$BASE_ARCHIVE"
rm -f "$TMP"
unzip -t "$BASE_ARCHIVE" >/dev/null
unzip -oq "$BASE_ARCHIVE" -d "$ROOT"

echo "Checking and extracting the Hydrogen 0.7.1 update archive..."
cat "$UPDATE_PARTS"/Hydrogen-0.7.1-update.zip.b64.part-* > "$TMP"
decode_base64 < "$TMP" > "$UPDATE_ARCHIVE"
rm -f "$TMP"
unzip -t "$UPDATE_ARCHIVE" >/dev/null
unzip -oq "$UPDATE_ARCHIVE" -d "$ROOT"

echo "Checking and extracting the Hydrogen 0.7.2 update archive..."
: > "$TMP"
for part in 00 01 02 03 04 05 06 07; do
  file="$UPDATE_072_PARTS/Hydrogen-0.7.2-update.zip.b64.part-$part"
  if [[ ! -f "$file" ]]; then
    echo "Missing 0.7.2 update archive chunk: $file" >&2
    exit 1
  fi
  cat "$file" >> "$TMP"
done
decode_base64 < "$TMP" > "$UPDATE_072_ARCHIVE"
rm -f "$TMP"
unzip -t "$UPDATE_072_ARCHIVE" >/dev/null
unzip -oq "$UPDATE_072_ARCHIVE" -d "$ROOT"

echo "Hydrogen 0.7.2 source extracted and updated in $ROOT. Read README.md."
