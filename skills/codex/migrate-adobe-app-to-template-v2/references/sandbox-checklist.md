# Adobe Sandbox Checklist

Index of sandbox-specific compliance items, all cross-referenced against `adobe/CANVA_TO_ADOBE_FORM_SYNC_NOTES.md`. Use this in Phase 4c (cleanup) and Phase 5 (verify).

This file is intentionally short — the authoritative source is `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md`. Read here first to know **which section to read in detail**.

---

## What Adobe Express sandbox blocks

| API | Behavior | Fix |
|---|---|---|
| `window.confirm()` | Silent failure (returns `undefined`, no dialog) | Pattern 14: direct action OR inline `<div>` modal |
| `window.alert()` | Silent failure | Remove (UI state shows result) OR `sp-toast` / inline div |
| `window.prompt()` | Silent failure | Inline `<input>` in an inline dialog |

The sandbox declaration is in `manifest.json`:

```json
"entryPoints": [{
  "permissions": {
    "sandbox": ["allow-popups", "allow-popups-to-escape-sandbox"]
    // ✗ DO NOT add "allow-modals" — that's a sandbox规范 violation
  }
}]
```

Adding `allow-modals` is **not** the fix. The规范 forbids native modals because they:
1. Break keyboard navigation inside the Add-on iframe
2. Aren't styled to match Spectrum
3. Get inconsistently blocked across Adobe Express versions

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §3.

---

## What sp-picker breaks (form state)

| Symptom | Cause | Fix |
|---|---|---|
| User selects new value visually, but submitted request uses default | SWC event model is incompatible with React controlled components | Pattern 15: use native `<select value={x} onChange={(e) => setX(Number(e.target.value))}>` |

Critical pickers to audit (notes §1):
- Duration / Aspect Ratio / Model / Mode / Resolution
- Credit / quota selectors
- Any picker whose value gets sent to the backend

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §1.

---

## What `adobe_` prefix breaks (user identity)

| Symptom | Cause | Fix |
|---|---|---|
| User shows up as "new" on every project, billing/subscription broken across apps | `getAdobeUserId()` returns `"adobe_" + userId`; backend expects canonical id | Pattern 13: drop the prefix in `src/adobe_sdk.ts` |

`getOrCreateDeviceId()` keeps `"adobe_device_"` — that's an anonymous device-level fallback, harmless.

After removal, existing prefixed-ID users get one fresh passport bootstrap on next login. No data loss; subscription continues by canonical id.

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §2.

---

## What missing AbortController breaks (cancel)

| Symptom | Cause | Fix |
|---|---|---|
| User hits Cancel, UI hides loading but request actually completes in background | `signal` not threaded into fetch/axios | Pass `signal` through all generate/upload entry points |

Coverage checklist:
- Top-level `handle()` or `generate()` function accepts `signal` parameter
- `signal` passed to `axios.post(url, body, { signal })` / `appPost(url, body, { signal })`
- `signal` passed to `fetch(url, { signal })` for uploads
- `signal` checked between polls: `if (signal?.aborted) throw new DOMException("aborted", "AbortError")`
- Cancel button calls `abortController.abort()`
- Catch identifies AbortError: `if ((e as Error).name === "AbortError") return;`

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §5.

---

## What mixed SWC versions break

| Symptom | Cause | Fix |
|---|---|---|
| `sp-button` works but `sp-progress-circle` doesn't render; or component renders but events don't fire | `@spectrum-web-components/button: 1.6.0` while `@spectrum-web-components/progress-circle: 1.0.5` | All `@spectrum-web-components/*` must use the **same** version |

Check:
```bash
grep '@spectrum-web-components' package.json | grep -oE '"[^"]+"$' | sort -u
# Must produce exactly 1 line
```

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §8.

---

## What missing `package` script breaks (packaging)

| Symptom | Cause | Fix |
|---|---|---|
| `npm run package` fails or produces nothing | Some older `package.json` files have no `package` script | Add `"package": "ccweb-add-on-scripts package --use webpack"` |

Older apps may have `"package": "ccweb-add-on-scripts build --use webpack"` — same effect but wrong semantically. The canonical form uses `package` not `build`.

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §8.

---

## What missing manifest version bump breaks (deployment)

| Symptom | Cause | Fix |
|---|---|---|
| User packages and submits, but Adobe Express still shows old version | `src/manifest.json` version not bumped before `npm run package` | Always bump version before packaging; verify with `unzip -p dist.zip manifest.json \| jq .version` |

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §8.

---

## What iframe caching breaks (debugging)

| Symptom | Cause | Fix |
|---|---|---|
| Code change deployed, dev server reloaded, but Adobe Express panel shows old UI | Adobe Express iframe caches the panel | Close the Add-on panel completely (not just reload the iframe), then reopen |

If you ever think "my code change isn't taking effect," check this first.

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §9.

---

## When to test in real Adobe Express vs standalone browser

| Test type | Where to run |
|---|---|
| Public params in URL query | Standalone browser (faster iteration) |
| Accept-Language header value | Standalone browser |
| ErrorAlert renders backend translation | Standalone browser |
| Feishu card delivery | Either |
| Cancel button + AbortController | Real Adobe Express (cancel UI may differ in iframe vs standalone) |
| sp-picker form sync | **Real Adobe Express** — bug only manifests in Express's SWC version |
| Sandbox-blocked confirm/alert | **Real Adobe Express** — standalone browser allows confirm() and you'd miss the bug |
| `getAdobeUserId` canonical id | **Real Adobe Express** — needs `AddOnSdk.app.currentUser.userId()` to be real |
| Repeated login requests | **Real Adobe Express** — callback identity loops show up as repeated `/api/user/canvaid-login` calls after bootstrap |
| Document sandbox bridge | **Real Adobe Express** — only if `documentSandbox` is present; verify no startup Feishu card like `apply of undefined` |
| Manifest version on packaged zip | Either |

In general: when in doubt, test in real Adobe Express. Standalone browser is faster but masks sandbox-specific bugs.

Reference: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §9.

---

## Phase 4c run order

When doing the cleanup sweep, do these in order. Each catches a different class of bug:

```bash
cd <adobe-app>

# 1. confirm/alert/prompt (Pattern 14)
grep -rnE '\balert\(|\bconfirm\(|\bprompt\(' src --include='*.ts' --include='*.tsx'

# 2. sp-picker form state (Pattern 15)
grep -rn "sp-picker" src/pages src/components --include='*.tsx'
# For each match, manually inspect: does it hold submitted form state?

# 3. adobe_ prefix (Pattern 13)
grep -n 'return "adobe_"\|return `adobe_' src/adobe_sdk.ts

# 4. AbortController coverage
grep -rn "AbortController\|AbortSignal" src --include='*.ts' --include='*.tsx'
# Compare against generate/upload entry points

# 5. SWC version unification
grep '@spectrum-web-components' package.json | grep -oE '"[^"]+"$' | sort -u

# 6. route / activeTab leftovers (Pattern 12)
grep -rnE "(route|activeTab):\\s*[\"']" src --include='*.tsx' --include='*.ts' \
  | grep -v "currentRoute|updateCurrentRoute|router/"

# 7. reportUsage typos (Pattern 5)
grep -rnE "genetate|succsss|cacenl|recieve|seperat" src

# 8. Debug logs
grep -rn "console.log" src
# Terser drops these in prod, but lint may flag; review for sensitive data leaks

# 9. Manifest sandbox compliance
jq '.entryPoints[0].permissions.sandbox' src/manifest.json | grep -q 'allow-modals' \
  && echo "✗ allow-modals in manifest" \
  || echo "✓ sandbox clean"

# 10. Optional documentSandbox bridge
jq -e '.entryPoints[0] | has("documentSandbox")' src/manifest.json >/dev/null \
  && echo "⚠ documentSandbox present — document why it is required; otherwise remove it" \
  || echo "✓ no optional documentSandbox bridge"
```

All 10 should come back clean (or have a documented exception) before Phase 5.

Document sandbox exception rule: if `documentSandbox` remains, the migration report must name the exact user-facing feature that needs it. Do not keep selection auto-import as a default convenience. A startup-only bridge can generate false Feishu noise from Adobe SDK internals, especially `TypeError: cannot read property 'apply' of undefined`.

---

## Phase 5 sanity tests in real Adobe Express

In addition to the technical checks in SKILL.md Phase 5, do these UX-level smoke tests:

1. **Cold start** — close Express completely, reopen, load the Add-on. Login flow completes. No console errors. No Feishu cards from startup. Network calls `/api/user/canvaid-login` only during bootstrap, not in a render loop.
2. **Document sandbox cold start** — only when `documentSandbox` remains: close/reopen the panel and interact once with the document; no Feishu card with `apply of undefined` or `add-on-sdk-document-sandbox` stack.
3. **Generate flow happy path** — pick inputs, click Generate, wait, see Result. Network shows all expected requests.
4. **Generate flow with cancel** — start, hit cancel mid-flight. UI returns to input state. No Feishu card for the abort. Network request is actually aborted (check Status column for `cancelled` or `(canceled)`).
5. **Generate flow with backend failure** — manipulate input to force a known 4xx (oversized file, invalid prompt). `<ErrorAlert>` shows the backend's `msg` in the user's language. No Feishu card by default (unless this endpoint opts into `reportApiErrors: true`).
6. **Language switch** — change Adobe Express UI language (Settings → Language). Reload the Add-on. Trigger the same backend failure. `<ErrorAlert>` now shows the same `msg` in the new language.
7. **Subscription edge** — log in as a free user near the limit, hit "Generate" with insufficient credits. `<MyAlert>` (not `<ErrorAlert>`) shows the upgrade prompt with PayLink. PayLink opens external URL.
8. **Packaging** — `npm run package` succeeds. `unzip -p dist.zip manifest.json | jq .version` matches `src/manifest.json` `version`. Zip size reasonable (< 5 MB typical).
