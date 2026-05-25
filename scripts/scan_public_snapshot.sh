#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

echo "Scanning public snapshot for high-confidence secret patterns..."

find "$ROOT" -type f \( \
  -name '*.sqlite' -o \
  -name '*.sqlite-*' -o \
  -name '*.db' -o \
  -name '*.db-*' -o \
  -name '*.jsonl' -o \
  -name 'auth.json' -o \
  -name 'installation_id' \
\) -not -path "$ROOT/.git/*" -not -path "$ROOT/.omx/*" > "$TMP"

if [[ -s "$TMP" ]]; then
  echo "Blocked private-state file names:"
  cat "$TMP"
  exit 1
fi

rg -n --hidden \
  --glob '!.git/**' \
  --glob '!.omx/**' \
  --glob '!handoff.html' \
  --glob '!scripts/scan_public_snapshot.sh' \
  -e '-----BEGIN [A-Z ]*PRIVATE KEY-----' \
  -e 'sk-[A-Za-z0-9]{20,}' \
  -e 'ghp_[A-Za-z0-9_]{20,}' \
  -e 'github_pat_[A-Za-z0-9_]{20,}' \
  -e 'xox[baprs]-[A-Za-z0-9-]{20,}' \
  -e 'base64:[A-Za-z0-9+/=]{20,}' \
  -e 'AKIA[0-9A-Z]{16}' \
  -e '(?i)(api[_-]?key|secret|password|credential)\s*[:=]\s*["'\'']?[A-Za-z0-9_./+=-]{32,}' \
  "$ROOT" > "$TMP" || true

if [[ -s "$TMP" ]]; then
  echo "High-confidence secret scan findings:"
  cat "$TMP"
  exit 1
fi

echo "Secret scan passed."
