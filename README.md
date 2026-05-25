# Codex Skill And Configuration Mirror

Public-safe mirror of Dario's Codex skill setup and selected system configuration.

This repository is intentionally not a raw copy of `~/.codex`. It keeps the reusable parts that are useful in a public GitHub repository and leaves out private runtime state.

## Included

- `skills/cc-switch/`: main skill source from `~/.cc-switch/skills`
- `skills/agents/`: Lark skill source from `~/.agents/skills`
- `skills/codex/`: local Codex skills from `~/.codex/skills`
- `codex/AGENTS.md`: personal operating protocol
- `codex/config.public.toml`: redacted Codex config snapshot
- `codex/hooks.public.json`: redacted hook config snapshot
- `codex/rules/default.public.rules`: redacted approval rule snapshot
- `inventories/`: generated source and file manifests

## Excluded

The sync intentionally excludes auth files, API keys, tokens, sqlite databases, sessions, archived sessions, logs, history, shell snapshots, memories, automations, caches, generated images, nested `.git` folders, dependency folders, and large local binaries.

The public config files use placeholders such as `<REDACTED>` and `${HOME}` where the real local setup contains private values or personal paths.

## Refresh The Snapshot

Run this from the repository root:

```bash
./scripts/sync_public_snapshot.sh
./scripts/scan_public_snapshot.sh
```

Then review and commit the diff.
