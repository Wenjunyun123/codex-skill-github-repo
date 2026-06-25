#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"

mkdir -p "$ROOT/skills" "$ROOT/codex/rules" "$ROOT/inventories"

copy_skill_tree() {
  local source="$1"
  local target="$2"

  if [[ ! -d "$source" ]]; then
    echo "skip missing source: $source" >&2
    return 0
  fi

  mkdir -p "$target"
  case "$target" in
    "$ROOT"/skills/*) ;;
    *) echo "refusing to refresh unexpected target: $target" >&2; exit 1 ;;
  esac

  find "$target" -mindepth 1 -maxdepth 1 -exec rm -rf {} +

  rsync -a --no-links --max-size=1m \
    --exclude '.git/' \
    --exclude 'node_modules/' \
    --exclude '__pycache__/' \
    --exclude '.venv/' \
    --exclude '*.pyc' \
    --exclude '*.sqlite' \
    --exclude '*.sqlite-*' \
    --exclude '*.db' \
    --exclude '*.db-*' \
    --exclude '*.jsonl' \
    --exclude '*.bak' \
    --exclude '*.bak-*' \
    --exclude '.DS_Store' \
    --exclude '.env' \
    --exclude '.env.*' \
    "$source"/ "$target"/
}

copy_skill_tree "$HOME/.cc-switch/skills" "$ROOT/skills/cc-switch"
copy_skill_tree "$HOME/.agents/skills" "$ROOT/skills/agents"
copy_skill_tree "$CODEX_HOME/skills" "$ROOT/skills/codex"

find "$ROOT/skills" -type f -size -2048 -print0 | while IFS= read -r -d '' file; do
  perl -0pi -e 's#base64:[A-Za-z0-9+/=]{20,}#base64:<REDACTED_PUBLIC_SNAPSHOT>#g' "$file"
done

if [[ -d "$ROOT/skills/agents/lark-slides/assets/templates" ]]; then
  find "$ROOT/skills/agents/lark-slides/assets/templates" -type f -name '*.xml' -print0 | while IFS= read -r -d '' file; do
    perl -pi -e 's/[ \t]+$//' "$file"
  done
fi

if [[ -f "$CODEX_HOME/AGENTS.md" ]]; then
  cp "$CODEX_HOME/AGENTS.md" "$ROOT/AGENTS.md"
  cp "$CODEX_HOME/AGENTS.md" "$ROOT/codex/AGENTS.md"
fi

if [[ -f "$CODEX_HOME/SCALE-PROMPT.md" ]]; then
  cp "$CODEX_HOME/SCALE-PROMPT.md" "$ROOT/codex/SCALE-PROMPT.md"
fi

if [[ -f "$CODEX_HOME/version.json" ]]; then
  cp "$CODEX_HOME/version.json" "$ROOT/codex/version.json"
fi

if [[ -f "$CODEX_HOME/computer-use/config.json" ]]; then
  perl -pe 's#/Users/[^"/]+#\${HOME}#g' "$CODEX_HOME/computer-use/config.json" > "$ROOT/codex/computer-use.public.json"
fi

if [[ -f "$CODEX_HOME/hooks.json" ]]; then
  perl -pe 's#/Users/[^"/]+#\${HOME}#g' "$CODEX_HOME/hooks.json" > "$ROOT/codex/hooks.public.json"
fi

if [[ -f "$CODEX_HOME/rules/default.rules" ]]; then
  perl -pe 's#/Users/[^" ]+#\${HOME}#g' "$CODEX_HOME/rules/default.rules" > "$ROOT/codex/rules/default.public.rules"
fi

if [[ -f "$CODEX_HOME/config.toml" ]]; then
  {
    echo "# Public Codex configuration snapshot"
    echo "# Generated from \$CODEX_HOME/config.toml with secrets, auth, and project trust paths removed."
    echo "# Local project trust entries are intentionally omitted because they can expose private paths."
    echo
    perl -ne '
      if (/^\s*\[/) {
        $skip = /^\s*\[projects(?:\]|\.)/ ? 1 : 0;
      }
      next if $skip;
      s#/Users/[^"/\s]+#\${HOME}#g;
      s#sk-[A-Za-z0-9]{16,}#<REDACTED_SECRET>#g;
      if (/^\s*([A-Za-z0-9_.-]*(?:auth|token|secret|password|credential|api_key|status_line|base_url|wire_api)[A-Za-z0-9_.-]*)\s*=/i) {
        print "$1 = \"<REDACTED>\"\n";
        next;
      }
      print;
    ' "$CODEX_HOME/config.toml"
  } > "$ROOT/codex/config.public.toml"
fi

{
  echo "# Public Codex Skill Snapshot Inventory"
  echo
  echo "- Generated at: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "- Source: \$HOME/.cc-switch/skills -> skills/cc-switch"
  echo "- Source: \$HOME/.agents/skills -> skills/agents"
  echo "- Source: \$CODEX_HOME/skills -> skills/codex"
  echo "- Large files over 1 MiB, private state, logs, sessions, databases, backups, and nested git metadata are excluded."
  echo "- Symlinks are not copied. Codex skill symlink targets are listed in inventories/codex-symlinks.txt."
  echo
  echo "## Counts"
  echo
  for dir in skills/cc-switch skills/agents skills/codex; do
    if [[ -d "$ROOT/$dir" ]]; then
      printf -- "- %s: %s files, %s directories\n" \
        "$dir" \
        "$(find "$ROOT/$dir" -type f | wc -l | tr -d ' ')" \
        "$(find "$ROOT/$dir" -type d | wc -l | tr -d ' ')"
    fi
  done
} > "$ROOT/inventories/source-summary.md"

if [[ -d "$CODEX_HOME/skills" ]]; then
  find "$CODEX_HOME/skills" -type l -print | while IFS= read -r link; do
    printf '%s -> %s\n' "${link/#$CODEX_HOME\/skills\//}" "$(readlink "$link" | sed "s#$HOME#\$HOME#g")"
  done | sort > "$ROOT/inventories/codex-symlinks.txt"
fi

find "$ROOT" -type f \
  -not -path "$ROOT/.git/*" \
  -not -path "$ROOT/.omx/*" \
  | sed "s#^$ROOT/##" \
  | sort > "$ROOT/inventories/file-manifest.txt"

echo "Snapshot synced into $ROOT"
