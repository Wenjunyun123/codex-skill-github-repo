# File Manifest — what to copy from `adobe-app-template-v2`

This is the file list for **Phase 2 (Inject)** of the migration. Each entry says:

- **path** — relative to the app root
- **action** — `copy` (overwrite if missing or stale), `merge` (preserve app-local additions), `keep` (verify exists, don't touch)
- **why** — what need it serves; helps decide whether to skip if a particular need isn't relevant for this app

Source root: use the user-confirmed `adobe-app-template-v2` path. On this Mac, if the user does not provide it, search likely roots such as `/Users/hodohimehime/Desktop/code`, `/Users/hodohimehime/Desktop/vscode`, `/Users/hodohimehime/Downloads`, and the current workspace.

---

## Required (covers all four core needs)

| Path | Action | Why / Notes |
|---|---|---|
| `src/api/accept_language.ts` | copy | Need 3. Canonical browser-locale → backend-language-code dictionary (~103 codes). `request_context.ts` imports it; copying request_context without this file fails `lint:types`. Backend translation contract — **don't trim entries**, missing variants silently fall back to `en` and the user sees English instead of their language. |
| `src/api/api_error.ts` | copy | Need 3. `ApiError` + `getUserFacingErrorMessage`, drives `<ErrorAlert>` text. |
| `src/api/request_context.ts` | copy | Need 1 + 3. `setRequestUserContext` / `isOwnServiceUrl` / `withRequestContext` / Accept-Language injection. Adobe-flavored: reads `g_platform_uid` not `g_canva_id`. |
| `src/api/axios_instance.ts` | copy | Need 1. `appAxios` (axios instance with the interceptor). Adobe-specific — Canva 端没有这个文件，是 Adobe 模板的关键差异。 |
| `src/api/app_request.ts` | copy | Need 1. `appRequest` / `appPost` / `appGet` / `appFetch`. Re-exports `appAxios` for Tier 2 use. `reportApiErrors` defaults to `false` — intentional. |
| `src/utils/feishu_report.ts` | **always overwrite** | Need 2. Historical projects may have hardcoded tokens at file:line — must go. **File is byte-identical to canva-app-template-v2's** — function name `createCanvaAppErrorReporter` is preserved (Platform: adobe_addon distinguishes source). |
| `src/utils/adobe_error_report.ts` | copy | Need 2. `reportAdobeAppError` singleton; reads from `config.ts`. Wraps `createCanvaAppErrorReporter` with `platform: "adobe_addon"` and `runtime: "Adobe Express Add-on sandbox"`. |
| `src/utils/error_boundary.tsx` | copy | Need 2. `AdobeErrorBoundary` — React render error capture. Inline `<div>` fallback (doesn't depend on SWC registration). |
| `src/utils/global_error_report.ts` | copy | Need 2. `installGlobalErrorReporting` for `window.error` / `unhandledrejection`. Calls `reportAdobeAppError`. |
| `src/components/error_alert/index.tsx` | copy | Need 3. The mandated UI for displaying API errors. SWC-compatible inline div; same props shape as canva端 ErrorAlert. |
| `declarations/declarations.d.ts` | merge | Adobe SDK module + SWC JSX intrinsic types + `Window.g_*` extensions. App-local additions (rare) preserved. |
| `__mocks__/adobe_sdk.ts` | copy (only if app has tests) | Adobe SDK loaded via HTTPS URL, Jest can't resolve it; stub it out. |

---

## Configuration — extend, don't overwrite

These already exist in the app; **merge** template fields in.

### `src/config.ts` (or `src/app_config.ts`)

**Filename naming**: Most Adobe projects use `src/app_config.ts` (older scaffolding). The template uses `src/config.ts` (matches Canva端 + shorter). **Whichever file already exists is the merge target — do NOT introduce a parallel file.** Throughout this skill, "`config.ts`" means whichever name the app actually uses.

Don't replace. Extend the existing config to add (paste from template if any of these are absent):

- `platform: "adobe_addon"` (literal — type also tightens to `"adobe_addon"`)
- `request: { ownHosts, appendAcceptLanguageQuery, setAcceptLanguageHeaderFallback }`
- `reporting: { enabled, reportUrl, authToken, defaultRobot, directFromFrontend, legacyReport }`

Keep the app's existing `appName` / `productName` / `appId` / `baseUrl` / `freeTimes` / `version` exactly as they were.

`request.ownHosts` baseline (extend if the app uses other own backend hostnames):

```
"ai.imgkits.com",
"api.imgkits.com",
"usa.imgkits.com",
"www.livepolls.app",
"log.aibabygenerator.io",
"report.imgkits.com",
```

`reporting.authToken` — use the canonical token `base64:<REDACTED_PUBLIC_SNAPSHOT>` (the user has confirmed this lives in the frontend bundle for now; do not invent your own; **same as Canva端**).

### `src/manifest.json` — audit, don't overwrite

Don't copy. Audit against the template:

- `entryPoints[0].permissions.sandbox` **must not** include `"allow-modals"`. If it does, the project violates sandbox规范 — remove and verify confirm/alert/prompt isn't used.
- `entryPoints[0].documentSandbox` is **optional**. Do not add it during template migration. Keep it only if the app already had a required document-selection/page-node feature; otherwise remove it and do not copy `src/code.js` just because the template has one.
- `name` field should match `config.ts` `appName`.
- `testId` should match the project folder name (e.g. `adobe-colorize-image` → `testId: "adobe-colorize-image"`).
- `version` is independent of `config.ts` `version` — this is the **deployment** version that must be bumped before `npm run package` (see Phase 5 step 8).

### `src/adobe_sdk.ts`

**Overwrite only if** `getAdobeUserId()` still has the `"adobe_" + userId` prefix bug (Pattern 13 trigger). Otherwise leave alone — many apps have project-specific additions like image upload helpers, drag-to-document handlers.

If overwriting: only the `getAdobeUserId()` body needs to change. Diff carefully — don't drop project-specific exports.

### `package.json` — merge

Required updates:
- Ensure `axios` exists (template uses `^1.9.0`)
- Ensure `react-intl` exists
- All `@spectrum-web-components/*` versions **must match** (notes §8). If currently mixed, pin to the version the largest set already uses, run `npm install`, smoke-test.
- Ensure `"package": "ccweb-add-on-scripts package --use webpack"` script exists (some older apps have `"package": "ccweb-add-on-scripts build --use webpack"` — fix to canonical form per notes §8).

### `jest.config.mjs` (only if the app has tests)

Add `moduleNameMapper` mapping the Adobe SDK HTTPS URL to `<rootDir>/__mocks__/adobe_sdk.ts`. If the app already has a `moduleNameMapper`, merge.

### `webpack.config.cjs` — keep, don't overwrite

Do not overwrite. Many apps have project-specific tweaks (alias paths, asset rules, custom plugins). Note in the migration report: "app has custom webpack config — manual review needed if SWC version changes."

### `tsconfig.json` — usually no change

Verify `paths` / `baseUrl` resolves `src/*`. Add `"src/*": ["./src/*"]` to `paths` if missing.

---

## Optional (skip unless the app already uses or wants the equivalent)

These belong to the厚-template additions. **Don't copy them just because the template has them** — only copy if the app explicitly wants the upgrade.

| Path | When to copy |
|---|---|
| `src/components/footer/` | If the app's existing footer is broken or absent. |
| `src/components/my_alert/` | If the app currently has no command-style alert. |
| `src/loadding/AppLoading.tsx` | If the app has no global loading layout. |
| `src/context/*` (AppContext) | If the app wants standardized global state. |
| `src/router/index.tsx` (AppRouter) | If the app wants standardized routing. |
| `src/hooks/use_errors.ts` | If the app uses object-style form error state and doesn't have its own helper. |
| `src/user/user_provider.tsx` | Only on a brand-new app; existing apps have their own UserProvider — re-wire `onUpdateUserStatus` instead. |
| `src/user/apis.ts`, `login.ts`, `request.ts`, `interface.ts` | Same — existing apps have these; don't overwrite. |
| `src/libs/file.ts`, `fileToBase64.ts`, `upload_r2_cf.js` | Only if missing. |
| `src/utils/payment_url.ts` | Only if the app's existing PayLink doesn't normalize URLs. |
| `src/utils/report.ts` | Only if the app currently has no `reportUsage`. Most apps already do — leave them, just nudge them to use `_adobe_addon` suffix in `app_key`. |
| `src/pages/index.tsx`, `src/pages/result.tsx` | **Never.** Pages are business — don't overwrite. |
| `src/app.tsx`, `src/index.tsx` | **Never auto-copy.** Wire entry separately in Phase 3 — these have Provider chain that may have app-local extras. |
| `src/code.js` / document sandbox bridge | Only if the app already has required document-selection/page-node features. Never copy merely for template parity; default migration should not introduce `documentSandbox`. |
| `src/index.html` | Verify `<div id="root"></div>` exists. Don't overwrite — apps sometimes inject project-specific meta tags or analytics. |
| `styles/components.css` | Only if missing. |

---

## Files NOT in the template

These are app-local. Don't introduce them, don't remove them — they're business code.

- `src/api/<feature>.ts` — Phase 4 will rewrite these in place.
- `src/apis/` (plural) — many older Adobe projects use this. Phase 4 may rename to `src/api/` if it gives semantic clarity, but it's optional.
- `src/components/<app-business>/` — leave alone.
- `src/pages/*.tsx` — Phase 4 may touch error display lines, nothing else.
- `src/types/*.ts` — leave alone.
- `src/utils/<business>.ts` (e.g. `handle.ts`, `data.ts`) — leave structure alone; Phase 4 only touches API calls inside.
- `assets/` — leave alone.

---

## Sanity checks after Phase 2

```bash
cd <app>
npm run lint:types       # should pass — copied files are TS-clean against template's tsconfig
test -f src/api/accept_language.ts && echo "✓ accept_language"
test -f src/api/request_context.ts && echo "✓ request_context"
test -f src/api/axios_instance.ts && echo "✓ axios_instance"
test -f src/api/app_request.ts && echo "✓ app_request"
test -f src/api/api_error.ts && echo "✓ api_error"
test -f src/utils/feishu_report.ts && echo "✓ feishu_report"
test -f src/utils/adobe_error_report.ts && echo "✓ adobe_error_report"
test -f src/utils/global_error_report.ts && echo "✓ global_error_report"
test -f src/utils/error_boundary.tsx && echo "✓ error_boundary"
test -f src/components/error_alert/index.tsx && echo "✓ error_alert"

# Token-in-feishu_report check:
grep -nE 'base64:[A-Za-z0-9+/=]{20,}' src/utils/feishu_report.ts 2>/dev/null \
  && echo "✗ TOKEN STILL IN feishu_report.ts — overwrite from template" \
  || echo "✓ feishu_report.ts has no embedded token"

# Token presence in config — should be present:
{ grep -qE 'base64:[A-Za-z0-9+/=]{20,}' src/config.ts 2>/dev/null \
   || grep -qE 'base64:[A-Za-z0-9+/=]{20,}' src/app_config.ts 2>/dev/null; } \
  && echo "✓ reporting.authToken set in config" \
  || echo "✗ reporting.authToken missing — copy from template's config.ts"

# Lock the language dictionary against drift:
diff src/api/accept_language.ts <template>/src/api/accept_language.ts \
  && echo "✓ accept_language matches template" \
  || echo "✗ accept_language has drifted from template — re-copy unless this app has a documented reason"

# Sandbox compliance baseline:
jq '.entryPoints[0].permissions.sandbox' src/manifest.json | grep -q 'allow-modals' \
  && echo "✗ manifest.json sandbox contains allow-modals — fix" \
  || echo "✓ manifest sandbox excludes allow-modals"

# SWC version unification:
versions=$(grep '@spectrum-web-components' package.json | grep -oE '"[^"]+"$' | sort -u | wc -l)
[ "$versions" -eq 1 ] && echo "✓ SWC versions unified" || echo "✗ SWC mixed versions — pin them"
```

If `lint:types` fails, the cause is almost always one of:
- `request_context` imports `normalizeAcceptLanguage` from `./accept_language` but `accept_language.ts` wasn't copied
- `error_alert` imports `getUserFacingErrorMessage` from `src/api/api_error` but `api_error.ts` wasn't copied
- `adobe_error_report` imports `createCanvaAppErrorReporter` from `feishu_report` but `feishu_report.ts` is the old version
- The config file (`src/config.ts` or `src/app_config.ts`) doesn't have the new `reporting` shape — fix the config merge before chasing TS errors elsewhere
