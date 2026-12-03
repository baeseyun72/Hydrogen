#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
TMP="$ROOT/.hydrogen-source.b64"

assemble_archive() {
  local parts_dir="$1"
  local prefix="$2"
  local count="$3"
  local output="$4"
  : > "$TMP"
  for ((i = 0; i < count; i++)); do
    local part
    printf -v part '%s/%s%02d' "$parts_dir" "$prefix" "$i"
    if [[ ! -f "$part" ]]; then
      echo "Missing source archive chunk: $part" >&2
      exit 1
    fi
    cat "$part" >> "$TMP"
  done
  if base64 --decode </dev/null >/dev/null 2>&1; then
    base64 --decode < "$TMP" > "$output"
  else
    base64 -D < "$TMP" > "$output"
  fi
  rm -f "$TMP"
  unzip -tq "$output"
  unzip -oq "$output" -d "$ROOT"
}

assemble_archive "$ROOT/source-archive" "Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-" 11 "$ROOT/Hydrogen-0.7.0-One-ZIP-Setup.zip"
assemble_archive "$ROOT/source-update" "Hydrogen-0.7.1-update.zip.b64.part-" 22 "$ROOT/Hydrogen-0.7.1-update.zip"
assemble_archive "$ROOT/source-update-0.7.2" "Hydrogen-0.7.2-update.zip.b64.part-" 8 "$ROOT/Hydrogen-0.7.2-update.zip"

OVERRIDES="$ROOT/source-overrides-0.7.2"
if [[ -f "$OVERRIDES/package.json" ]]; then cp "$OVERRIDES/package.json" "$ROOT/Hydrogen/package.json"; fi
if [[ -f "$OVERRIDES/README.md" ]]; then cp "$OVERRIDES/README.md" "$ROOT/Hydrogen/README.md"; fi
for directory in src test; do
  if [[ -d "$OVERRIDES/$directory" ]]; then
    cp -R "$OVERRIDES/$directory/." "$ROOT/Hydrogen/$directory/"
  fi
done

if [[ ! -f "$ROOT/Hydrogen/package.json" ]]; then
  echo "Source extraction completed, but Hydrogen/package.json is missing." >&2
  exit 1
fi

echo "Hydrogen 0.7.2 source extracted into $ROOT/Hydrogen."
