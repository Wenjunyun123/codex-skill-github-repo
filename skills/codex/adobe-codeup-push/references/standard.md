# Adobe Codeup Push Standard

This is the compact standard for Codeup company-repo submission.

## Default Flow

1. Complete `adobe-codeup-local-sync`.
2. Ensure the handoff is current.
3. Create a short Codeup branch.
4. Stage only source and handoff files.
5. Commit with a simple conventional title.
6. Push branch to Codeup.
7. Create Codeup MR.
8. Self-merge for ordinary verified syncs; request review for high-risk changes.

## Commit

Keep it short:

```text
sync(project): align verified local source
fix(project): repair focused behavior
test(project): add regression coverage
chore(project): update handoff
```

No `hu`, `1`, `update`, or vague messages.

## Handoff

The handoff is the source of context. It should work as a previous-episode recap for future AI work, not a rigid status report.

Required minimum:

- current state
- decision history
- relevant code paths
- verification evidence
- known historical noise
- suggested commit module
- next-step boundary

## Review Levels

- Level 0 direct push: only explicit tiny low-risk changes.
- Level 1 MR self-merge: default for verified single-project sync.
- Level 2 MR reviewer: multi-project, auth/payment/credits/login, deletes/moves, CI/secrets, skipped checks, or uncertainty.

## Never Stage

- `.env`, `.env.*`, `.npmrc`
- `node_modules/`
- `dist/`, `dist.zip`, `*.zip`
- `*.pem`, `*.key`, `*.csr`, `*.srl`
- `release/`, `output/`, logs, screen recordings

## Boundary

- GitHub remote push uses `adobe-addons-push`.
- GitHub local to Codeup local sync uses `adobe-codeup-local-sync`.
- Codeup remote branch/MR/main merge uses `adobe-codeup-push`.
