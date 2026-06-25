# Code Patterns — old → new rewrite reference (Adobe)

Use this in **Phase 4 (Migrate business code)**. Each section is a recurring legacy pattern in the adobe/ workspace and the template-aligned replacement.

The general principle: migrate the transport layer without changing the backend request contract. The template adds request context, error normalization, and UI display, but does not replace endpoint-specific auth, headers, body fields, or polling semantics.

---

## Pattern 1: Direct axios POST → `appPost` (Tier 1, recommended)

**Frequency**: by far the most common. Affects every `src/api/*.ts`, `src/apis/*.ts`, `src/utils/handle.ts` style file in legacy Adobe projects.

**Before** (representative — `adobe-colorize-image/src/utils/handle.ts` style):

```ts
import axios from "axios";
import { uploadFile } from "src/libs/file";

const headers: Record<string, string> = { "Content-Type": "application/json" };

export const handle = async (image: string | File, token: string) => {
  headers["Authorization"] = "Bearer " + token;
  const fileR = await uploadFile(image, "image_upscaler");
  const imageUrl = fileR.fileUrl;

  const res = await axios
    .post(
      "https://ai.imgkits.com/api/deoldify",
      { img: imageUrl, user_id: window["g_user_id"] },
      { headers },
    )
    .then((res) => res.data.url);
  return res;
};
```

**After**:

```ts
import { appPost } from "src/api/app_request";
import { uploadFile } from "src/libs/file";

const headers: Record<string, string> = { "Content-Type": "application/json" };

export const handle = async (image: string | File, token: string) => {
  headers["Authorization"] = "Bearer " + token;
  const fileR = await uploadFile(image, "image_upscaler");
  const imageUrl = fileR.fileUrl;

  // appPost throws ApiError on business failure (response.data.code !== 0).
  // Public params (uid / platform_uid / platform=adobe_addon / app_channel) + Accept-Language
  // get auto-injected by the interceptor.
  const { data } = await appPost<{ url: string }>(
    "https://ai.imgkits.com/api/deoldify",
    { img: imageUrl, user_id: window["g_user_id"] },
    { headers },
  );
  return data.url;
};
```

**What changed**:
- ✅ Transport moved to `appPost`, so public query params and `Accept-Language` are added automatically for own-service URLs
- ✅ Keep endpoint-specific headers such as `Authorization: Bearer <token>` and `user_id` body field — `appPost` is additive, not a substitute
- ❌ Drop `if (response.data.code !== 0) throw new Error(msg)` — `appPost` throws an `ApiError` with `userMessage` populated from `msg`/`message`/`userMessage` already

**Pitfall**: If the original code's response shape is non-standard (e.g. nested `data.data` vs `result`), preserve the access path — `appPost` only handles the failure path, success shape is yours.

---

## Pattern 1b: Direct axios → `appAxios` (Tier 2, minimal change)

**When**: the function inspects `response.data.code` directly for branching, or returns raw response shape to callers, or has heavy existing tests that depend on the original throw semantics. Don't convert to Tier 1 — switch the import only.

**Before**:

```ts
import axios from "axios";

export async function fetchUserUsage() {
  const response = await axios.post("https://api.imgkits.com/api/user/usage");
  if (response.data.code === 100) {
    return { rateLimited: true };
  }
  if (response.data.code !== 0) {
    throw new Error(response.data.msg);
  }
  return response.data.data;
}
```

**After**:

```ts
import { appAxios as axios } from "src/api/axios_instance";

// Function body completely unchanged.
// Interceptor still injects public params + Accept-Language for ownHosts.
export async function fetchUserUsage() {
  const response = await axios.post("https://api.imgkits.com/api/user/usage");
  if (response.data.code === 100) {
    return { rateLimited: true };
  }
  if (response.data.code !== 0) {
    throw new Error(response.data.msg);
  }
  return response.data.data;
}
```

**What changed**:
- ✅ The only edit is the import line. Everything else stays.
- ✅ Interceptor handles public params + Accept-Language transparently.

**Pitfall**: Don't mix Tier 1 and Tier 2 in the same file. If you migrate one function to `appPost`, migrate the whole file consistently to make code review easier.

---

## Pattern 2: `fetch(...)` with custom headers → `appFetch` or `fetchWithContext`

**When**: the legacy code uses native `fetch` because of FormData uploads or streaming.

**Before**:
```ts
const response = await fetch("https://ai.imgkits.com/api/generate-presigned-url", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Channel: "node-nauth",
  },
  body: JSON.stringify({ bucketName, objectName: fileName }),
  signal: abortSignal,
});
const result = await response.json();
```

**After**:
```ts
import { fetchWithContext } from "src/api/request_context";
// or `appFetch` from src/api/app_request if you want the ApiError treatment

const response = await fetchWithContext(
  "https://ai.imgkits.com/api/generate-presigned-url",
  {
    method: "POST",
    headers: { "Content-Type": "application/json", Channel: "node-nauth" },
    body: JSON.stringify({ bucketName, objectName: fileName }),
    signal: abortSignal,
  },
);
const result = await response.json();
```

**Note**: For **R2 / S3 presigned PUT uploads**, do NOT use `appFetch` or `fetchWithContext` — the URL signature breaks if any query is added. Either keep raw `fetch` or use `appFetch(..., { skipRequestContext: true })`. `src/libs/upload_r2_cf.js` is already Tier 3 — leave it alone.

---

## Pattern 3: `MyAlert.show` / `setAlert` / `sp-toast` → `<ErrorAlert>` (**absolute rule for errors**)

**Frequency**: every business page that calls an API.

**Why**: the backend already translated the failure reason per `Accept-Language` (e.g. `{ "code": 1, "msg": "ファイルサイズが大きすぎます" }`). Replacing that with a hardcoded `MyAlert.show({ message: "Wait a few moments..." })` throws away a perfect localized message. `<ErrorAlert>` only falls back when `userMessage` is empty.

**Before** — `adobe-colorize-image/src/pages/index.tsx` style:

```tsx
const myAlertRef = useRef<MyAlertRef>(null);

async function handleGenerate() {
  try {
    const result = await handle(image, user.userStatus.jwt ?? "");
    // ...
  } catch (err) {
    myAlertRef.current?.show({
      tone: "negative",
      title: intl.formatMessage({
        defaultMessage: "We couldn't process your images.",
        description: "Processing error title",
      }),
      message: intl.formatMessage({
        defaultMessage: "Wait a few moments, then try again.",
        description: "Processing error suggestion",
      }),
    });
  }
}

// in render:
<MyAlert ref={myAlertRef} />
```

**After**:

```tsx
import { useState } from "react";
import { useIntl } from "react-intl";
import { ErrorAlert } from "src/components/error_alert";
import { MyAlert, type MyAlertRef } from "src/components/my_alert";

const intl = useIntl();
const [error, setError] = useState<unknown>(null);
const myAlertRef = useRef<MyAlertRef>(null);  // Keep for non-error info (upgrade prompts)

async function handleGenerate() {
  try {
    const result = await handle(image, user.userStatus.jwt ?? "");
    // ...
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return;   // user cancelled, silent
    setError(err);
    // No MyAlert.show for errors — ErrorAlert below handles it with backend-translated msg
  }
}

// in render:
{error ? (
  <ErrorAlert
    error={error}
    fallback={intl.formatMessage({
      defaultMessage: "Wait a few moments, then try again.",
      description: "Fallback when the processing API returned no localized message",
    })}
    onDismiss={() => setError(null)}
  />
) : null}

<MyAlert ref={myAlertRef} />  {/* Still here for upgrade prompts, policy notices */}
```

**What changed**:
- ❌ `myAlertRef.current?.show({ tone: "negative", ... })` for **errors** → `setError(err)`
- ✅ `<MyAlert>` stays for non-error info (subscription upsell, policy notices, free-tier limits)
- ✅ The old error message string moves into `fallback` (only shown if backend gave no `msg`)
- ✅ `AbortError` early-return prevents alert on user cancel

If the legacy code passed a successful info/warn alert through MyAlert, **don't** reroute that to `ErrorAlert` — only errors go there.

---

## Pattern 4: Hardcoded Feishu token in `feishu_report.ts`

**Frequency**: rare in adobe/ workspace today (Adobe projects don't have widespread Feishu integration yet — this skill is the first wave).

**Before**:
```ts
export const DEFAULT_FEISHU_REPORT_AUTH_TOKEN =
  "base64:<REDACTED_PUBLIC_SNAPSHOT>";
```

**After**:
```ts
// (the constant is gone; only config drives the token)
const authToken = config.authToken || "";
if (!enabled || !authToken) {
  return { success: true, data: { status: "skipped", reason: "..." } };
}
```

The token now lives only in `src/config.ts` `reporting.authToken`. When applying this change, **don't** hand-edit the existing file — overwrite the whole `feishu_report.ts` from the template to keep sanitization logic in sync.

---

## Pattern 5: `reportUsage` typos

**Frequency**: scattered. Adobe端 inherited Canva端 typos like `genetate_fail`, `succsss`, `cacenl`.

**Before**:
```ts
reportUsage({ sum_key: "genetate_fail", ... });
reportUsage({ sum_key: "succsss", ... });
```

**After**:
```ts
reportUsage({ sum_key: "generate_fail", ... });
reportUsage({ sum_key: "success", ... });
```

Find:
```bash
grep -rnE "genetate|succsss|cacenl|recieve|seperat" <app>/src
```

Coordinate with data team before mass-renaming long-deployed events — they may key dashboards off the bad name.

---

## Pattern 6: `app_key` hardcoded → derived

**Before**:
```ts
const app_key = "colorize_image_adobe";  // matches productName + suffix; easy to mistype
```

**After** — handled by the template's `src/utils/report.ts`:
```ts
import appConfig from "src/config";
function getAppKey(): string {
  return `${appConfig.productName}_adobe_addon`;
}
```

Adobe 端 suffix is **`_adobe_addon`** (not `_canva` from Canva端), so data team can split the two platforms in log analysis. If the app's existing `report.ts` uses `_canva` or other suffix, change to `_adobe_addon` per this pattern.

Coordinate with data team before changing — historical data is keyed off the existing suffix.

---

## Pattern 7: Provider chain in entry file

**Frequency**: every app — the entry file may or may not already have all the pieces.

**Before** (typical Adobe app — `adobe-colorize-image/src/index.tsx` + `app.tsx`):

```tsx
// index.tsx
AddOnSdk.ready.then(() => {
  const root = createRoot(document.getElementById("root") as Element);
  root.render(
    <IntlProvider locale="en" defaultLocale="en" messages={{}}>
      <AppContextProvider>
        <App />
      </AppContextProvider>
    </IntlProvider>,
  );
});

// app.tsx
export const App = () => {
  // ...
  return (
    <sp-theme system="express" scale="medium" color="light">
      <UserProvider
        onUpdateUserStatus={(userStatus) => {
          appContext.updateUserStatus(userStatus);
          window.g_user_id = userStatus.profile?.id || "";  // ❌ manual, bypasses helper
          window.g_token = userStatus.jwt || "";
        }}
      >
        <AppRouter routes={routes} />
      </UserProvider>
    </sp-theme>
  );
};
```

**After**:

```tsx
// index.tsx
import { installGlobalErrorReporting } from "src/utils/global_error_report";
import { AdobeErrorBoundary } from "src/utils/error_boundary";

AddOnSdk.ready.then(() => {
  installGlobalErrorReporting();   // ← first, catches first-paint errors

  const root = createRoot(document.getElementById("root") as Element);
  root.render(
    <IntlProvider
      locale={navigator.language || "en"}  // ← was hardcoded "en"
      defaultLocale="en"
      messages={{}}
    >
      <AppContextProvider>
        <AdobeErrorBoundary>           {/* ← new */}
          <App />
        </AdobeErrorBoundary>
      </AppContextProvider>
    </IntlProvider>,
  );
});

// app.tsx
import { setRequestUserContext } from "src/api/request_context";

export const App = () => {
  // ...
  return (
    <sp-theme system="express" scale="medium" color="light">
      <UserProvider
        onUpdateUserStatus={(userStatus) => {
          appContext.updateUserStatus(userStatus);
          setRequestUserContext(userStatus);   // ← replaces manual window writes
        }}
      >
        <AppRouter routes={routes} />
      </UserProvider>
    </sp-theme>
  );
};
```

**What changed**:
- ✅ `installGlobalErrorReporting()` called once before render
- ✅ `<AdobeErrorBoundary>` wraps deeper than IntlProvider/AppContext (so React errors get to Feishu)
- ✅ `IntlProvider locale={navigator.language || "en"}` — backend Accept-Language header aligns with UI language
- ✅ `setRequestUserContext` replaces inline `window.g_*` assignments — it writes `g_user_id`, `g_platform_uid`, `g_token`, `g_app_jwt` consistently

The **critical** wire is `setRequestUserContext` — without it, public params won't get populated and Feishu cards lack User ID.

---

## Pattern 8: `src/apis/` (plural) → `src/api/` (singular) — optional

**Why**: standardization. The template uses `src/api/`. ~Many Adobe apps use `src/apis/` (plural) inherited from earlier scaffolding.

**Decision**: Phase 4 may rename if it gives semantic clarity. **Skip if the app uses `src/apis/` extensively across many files** — relative imports get noisy. Document the decision in the migration summary.

If renaming:
```bash
cd <app>
git mv src/apis src/api    # if git repo; preserves history

# Fix imports (macOS BSD sed; on Linux drop the '' after -i):
SED_INPLACE=(-i '')

grep -rlnE "from ['\"]src/apis" src/ \
  | xargs sed "${SED_INPLACE[@]}" -E "s|from (['\"])src/apis|from \\1src/api|g"
grep -rlnE "import\\(['\"]src/apis" src/ \
  | xargs sed "${SED_INPLACE[@]}" -E "s|import\\((['\"])src/apis|import(\\1src/api|g"
grep -rlnE "from ['\"](\\.{1,2}/)+apis/" src/ \
  | xargs sed "${SED_INPLACE[@]}" -E "s|((\\.{1,2}/)+)apis/|\\1api/|g"
```

Then `npm run lint:types` — TS will surface any imports you missed.

---

## Pattern 9: Manual JWT plumbing — when to keep it

`appPost` / `appFetch` / `appAxios` do **not** add `Authorization`. Some legacy endpoints require a Bearer JWT, a static service token, a passport ticket, or a passed-in token parameter. Don't blindly delete that code.

**Rule**: if the old request had an auth-like field, keep it by default:
- `Authorization: Bearer ${window.g_token}` / `window.g_app_jwt`
- `Authorization: Bearer ${token}` from a function parameter
- static service tokens used by a specific backend endpoint
- `X-Access-Ticket`, passport headers
- auth-related body/query fields such as `user_id`, `canva_id`, `appid`, `passport`

Adobe-specific high-risk endpoints:
- **`/api/user/status`, `/api/user/reduce-free-cnt`, `/api/user/add-monthly-usage`** — the **only** auth is `X-Access-Ticket: <passport>`. Never delete.
- **`/api/user/canvaid-login`, `/api/user/canva-passport`** — body field is `canva_id`. **Don't rename** to `adobe_id` or anything else; backend keys off `canva_id` regardless of platform.
- **Replicate proxy endpoints** — keep `Channel: "ai"`, `Authorization: Bearer window.g_token` when present, `owner` / `name` / `version` model fields.
- **R2/S3/OSS upload helpers** — Tier 3, don't route through interceptor.

Remove auth only after a real Network-tab/API test proves the endpoint succeeds without it.

---

## Pattern 10: UI components — leave them alone

**Frequency**: this is the most common cleanup-creep failure. Migration LLMs see legacy `<img>` and "upgrade" it to `<MyImageCard>`; see a `<sp-button>` without `variant="accent"` and add it; restructure a flex layout that "looks cleaner" the new way.

**Rule**: every UI element in a file you touch in Phase 4 must end up byte-for-byte identical, except for:
- Pattern 3 / 4b: error display (MyAlert.show → ErrorAlert)
- Pattern 14: `confirm/alert/prompt` removal
- Pattern 15: `sp-picker` → `<select>` (only for form state)
- 4c: removal of dev-only debug buttons

If you find yourself "improving" a component while migrating it, stop and revert.

---

## Pattern 11: ~~Selection listener~~ (N/A for Adobe)

Adobe Add-on doesn't have an equivalent to Canva's `selection.registerOnChange`. This pattern is **deleted** from the Adobe skill's references.

---

## Pattern 12: Don't pass `route` / `activeTab` to `reportAdobeAppError`

Same as canva端 Pattern 12. The template's `reportAdobeAppError` (via shared `feishu_report.ts`) no longer accepts `route` / `activeTab` fields — `CanvaAppErrorReportParams` and `ApiReportContext` no longer have them, and `installGlobalErrorReporting()` no longer takes an options bag.

**Rule**: when migrating, drop both fields entirely. Don't put them under `context: {...}` either.

**Before**:
```ts
reportAdobeAppError({
  title: "translate_failed",
  source: "host_sdk",
  error,
  route: appContext.currentRoute || "result",
  activeTab: "result",
  context: { sum_key: "translate_fail", target_lang: "ja" },
});
```

**After**:
```ts
reportAdobeAppError({
  title: "translate_failed",
  source: "host_sdk",
  error,
  context: { sum_key: "translate_fail", target_lang: "ja" },
});
```

Same applies to `appPost(..., { reportContext: { route, activeTab, ... } })` — drop both, keep `eventName` and `context`.

---

## Pattern 13 (Adobe-only): Remove `adobe_` prefix in `getAdobeUserId`

**Source**: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §2.

**Why**: backend expects canonical IDs (shared with Canva user system). Adding `adobe_` prefix breaks cross-platform user identity, leads to duplicate user records, breaks billing/subscription continuity.

**Before** (older Adobe apps):
```ts
export async function getAdobeUserId(): Promise<string> {
  try {
    const sdk = await waitForSDK();
    const userId = await sdk.app.currentUser.userId();
    return "adobe_" + userId;  // ❌ wrong
  } catch {
    return getOrCreateDeviceId();
  }
}
```

**After**:
```ts
export async function getAdobeUserId(): Promise<string> {
  try {
    const sdk = await waitForSDK();
    const userId = await sdk.app.currentUser.userId();
    return userId;  // ✅ canonical, no prefix
  } catch {
    return getOrCreateDeviceId();
  }
}
```

`getOrCreateDeviceId()` keeps its `"adobe_device_"` prefix — that's an anonymous device-level fallback, not user identity. Don't confuse the two.

**After the prefix removal**:
1. Existing users with prefixed IDs in localStorage will hit the passport endpoint once with the canonical ID — backend creates fresh passport mapping
2. Document this in the migration summary so the user knows what to expect for active users

---

## Pattern 14 (Adobe-only): `confirm/alert/prompt` → inline behavior or sp-dialog

**Source**: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §3.

**Why**: Adobe Express sandbox **silently blocks** `confirm()`, `alert()`, `prompt()`. They don't throw — they just don't display, and `confirm()` returns `undefined`. Any code relying on these is broken.

**Before**:
```ts
function handleCancel() {
  const ok = confirm("Are you sure you want to cancel?");
  if (ok) abortController?.abort();
}
```

**After (option A — direct action, no confirmation)**:
```ts
function handleCancel() {
  // Cancel is reversible (the user can restart). Sandbox-blocked confirm() removed.
  abortController?.abort();
}
```

**After (option B — sp-dialog for non-reversible actions)**:
```tsx
const [showConfirmDialog, setShowConfirmDialog] = useState(false);

function handleCancel() {
  setShowConfirmDialog(true);
}

// in render:
{showConfirmDialog && (
  <div
    style={{
      position: "fixed", inset: 0,
      backgroundColor: "rgba(0,0,0,0.5)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 9999,
    }}
    onClick={() => setShowConfirmDialog(false)}
  >
    <div onClick={(e) => e.stopPropagation()} /* card */>
      <div>{intl.formatMessage({ defaultMessage: "Cancel processing?" })}</div>
      <sp-button variant="secondary" onClick={() => setShowConfirmDialog(false)}>
        {intl.formatMessage({ defaultMessage: "Continue" })}
      </sp-button>
      <sp-button variant="negative" onClick={() => {
        setShowConfirmDialog(false);
        abortController?.abort();
      }}>
        {intl.formatMessage({ defaultMessage: "Yes, cancel" })}
      </sp-button>
    </div>
  </div>
)}
```

**Pitfall**: `alert("Saved!")` is **not** OK either. Either remove (the UI state already shows the result) or use a `sp-toast` / inline `<div>` confirmation.

---

## Pattern 15 (Adobe-only): `sp-picker` form state → native `<select>`

**Source**: `CANVA_TO_ADOBE_FORM_SYNC_NOTES.md` §1.

**Why**: SWC `sp-picker` event model is incompatible with React controlled components. Visual selection updates, but React `selected` state doesn't, so submitted requests carry the **default** value, not the chosen value. Widespread bug — affected multiple Adobe projects until documented.

**Before**:
```tsx
const [duration, setDuration] = useState(5);

<sp-picker
  selected={duration}
  onChange={(e) => setDuration(Number(e.target.value))}
>
  <sp-menu-item value="5">5s</sp-menu-item>
  <sp-menu-item value="10">10s</sp-menu-item>
</sp-picker>
```

**After**:
```tsx
const [duration, setDuration] = useState(5);

<select
  value={duration}
  onChange={(e) => setDuration(Number(e.target.value))}
  style={{ /* match team's input styling */ }}
>
  <option value={5}>5s</option>
  <option value={10}>10s</option>
</select>
```

Detect with:
```bash
grep -rn "sp-picker" src/pages src/components --include='*.tsx'
```

For every match, ask: does this `sp-picker` hold form state that gets submitted? If yes, convert. If it's a passive display picker (no `useState` backing it), leave alone.

Critical form-state pickers (from notes §1): `Duration`, `Aspect Ratio`, `Model`, `Mode`, `Resolution`, credits/quota selectors.

---

## Quick checklist — "have I migrated this file?"

For an `src/api/<feature>.ts` / `src/utils/handle.ts` style file:
- [ ] No `import axios from "axios"` (or only for Tier 3 presigned upload helpers)
- [ ] Every old request has an old-vs-new contract table or equivalent notes
- [ ] Every old `Authorization`, `Channel`, `X-Access-Ticket`, `Content-Type`, token param is preserved (or removal verified)
- [ ] Every old body identity field (`canva_id`, `user_id`, `appid`, `passport`, model selectors) is preserved (or removal verified)
- [ ] No `if (response.data.code !== 0) throw new Error(msg)` (Tier 1) — `appPost` throws ApiError
- [ ] No inline `reportAdobeAppError` in catch blocks (move to UI layer)

For a page component:
- [ ] `setError(e)` in catch instead of `myAlertRef.current?.show({ tone: "negative", ... })` for **errors only**
- [ ] `<MyAlert>` retained for non-error info (upgrade prompts, policy notices)
- [ ] `<ErrorAlert error={...} fallback={intl.formatMessage(...)} />` in render
- [ ] `if (e.name === "AbortError") return` in catch before `setError`
- [ ] **No UI redesign**: `<img>` stays `<img>`, `<sp-button>` props unchanged
- [ ] **No "while I'm here" cleanup**: prop renames, extracted subcomponents, variant changes — all out of scope
- [ ] No `confirm/alert/prompt` (Pattern 14)
- [ ] Form-state `sp-picker` converted to native `<select>` (Pattern 15)

For `src/adobe_sdk.ts`:
- [ ] `getAdobeUserId()` does **not** prefix with `"adobe_"` (Pattern 13)
- [ ] `getOrCreateDeviceId()` keeps its `"adobe_device_"` prefix (different fallback path, harmless)

For the entry layer (`index.tsx` + `app.tsx`):
- [ ] `installGlobalErrorReporting()` called inside `AddOnSdk.ready.then(...)` before `createRoot`
- [ ] `<AdobeErrorBoundary>` in the provider chain
- [ ] `IntlProvider locale={navigator.language || "en"}` (not hardcoded `"en"`)
- [ ] `UserProvider.onUpdateUserStatus` calls `setRequestUserContext(userStatus)` (Pattern 7)

For `package.json`:
- [ ] All `@spectrum-web-components/*` versions match
- [ ] `"package": "ccweb-add-on-scripts package --use webpack"` script exists
- [ ] `axios` ^1.x present

For `src/manifest.json`:
- [ ] `entryPoints[0].permissions.sandbox` does NOT include `"allow-modals"`
- [ ] `version` bumped vs production
