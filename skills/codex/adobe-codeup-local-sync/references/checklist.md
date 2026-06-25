# Adobe Codeup Local Sync Checklist

Use this checklist as the compact audit surface for each project.

## Before Sync

- Identify GitHub source path.
- Identify Codeup target path.
- Confirm remotes and `git status --short`.
- Confirm no unrelated local changes will be overwritten.
- Run focused business tests in GitHub source.
- Run `npm run lint:types`.
- Run changed-file ESLint when ESLint exists.
- Run `npm run build`.
- Run `npm run package` when package exists.
- Inspect package size and embedded `manifest.json`.

## Sync

- Use non-deleting `rsync -a`.
- Exclude `.git/`, `node_modules/`, build artifacts, `.env*`, archives, keys, `release/`, and `output/`.
- Do not use `--delete` without explicit approval.

## After Sync

- Re-run focused business tests in Codeup target.
- Re-run `lint:types`.
- Re-run changed-file ESLint.
- Re-run build/package if applicable.
- Inspect package artifact again.
- Clean generated artifacts and temporary dependency symlinks.
- Confirm no commit and no push happened.

## Report

- Source and target paths.
- Checks passed/failed.
- Known non-blocking historical failures.
- Cleanup status.
- Residual risks.
