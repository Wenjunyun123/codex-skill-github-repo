---
name: adobe-add-on-login-loop-fix
description: Audit and repair Adobe Express add-on login/status request loops caused by unstable React callbacks, pollUserStatus re-running full login, payment-return refresh calling canvaid-login, focus/visibility refresh loops, and unstable Adobe device-id fallbacks. Use when canvaid-login, canva-passport, user/status, onUpdateUserStatus, login loop, or status loop issues appear.
argument-hint: "[project-path]"
---

# Adobe Add-on Login/Status Loop Repair

## When To Use

Use this skill when an Adobe Express add-on repeatedly calls auth/status endpoints or behaves like it is stuck in login/status refresh:

- `canvaid-login`, `canva-passport`, or `user/status` repeats while the page is idle.
- Payment return, focus, `visibilitychange`, `pageshow`, or retry triggers a full login again.
- `onUpdateUserStatus` appears in a provider callback dependency chain.
- `pollUserStatus` is aliased to `login` or calls a function that performs full login.
- `getAdobeUserId` falls back to unstable `device_...` IDs.

If the issue is primarily credit balance drift after login succeeds, also use the Adobe credits-flow skill.

## Related Adobe Skills

Keep this skill focused on login/status loop repair, but pair it with other Adobe skills when the loop appears inside a broader fix:

- Pair with `adobe-add-on-credits-flow` when login/status refresh affects credits, payment-return balance, stale user status, or deduction rollback.
- Pair with `subscription-credits-guardrails` when repeated status refresh affects subscribed-state detection, monthly quota, subscribed footer totals, or upgrade return.
- Pair with `adobe-add-on-request-params` when fixing callback identity or user context also needs `setRequestUserContext`, public params, or Accept-Language wiring.
- Pair with `migrate-adobe-app-to-template-v2` when the loop is discovered during template-v2 migration; keep this skill's login/poll split rules.
- Pair with `adobe-addons-collaboration` before editing YiChongmimi repos, and `adobe-addons-push` when the repaired project needs PR or management sync.

Do not remove the optimization points below. Other Adobe skills may reference this skill for callback refs, first-login/status-poll split, refresh dedupe, and stable Adobe fallback IDs.

## Workflow

1. Locate the user/auth provider.
   - Check `src/shims/yichong-canva.tsx`, `src/user/index.tsx`, `src/layouts/AdobeUserProvider/index.tsx`, `src/app.tsx`, and `src/adobe_sdk.ts`.
   - Confirm the active runtime before editing; many migrated repos contain old files.

2. Detect callback dependency loops.
   - Search for `onUpdateUserStatus?.(...)` inside `useCallback`.
   - Check whether `refreshUserStatus`, `doLogin`, or `login` depends on `onUpdateUserStatus`.
   - Check whether `useEffect` depends on one of those callbacks.
   - Parent inline callbacks can amplify the issue, but the provider-level fix is required.

3. Stabilize provider callbacks.
   - Store `onUpdateUserStatus` in a ref.
   - Replace direct calls with `onUpdateUserStatusRef.current?.(status)`.
   - Remove `onUpdateUserStatus` from provider `useCallback` dependencies when the ref is used.

4. Split first login from later status polling.
   - Initial login may run `getAdobeUserId -> canvaid-login -> canva-passport -> status`.
   - Later `pollUserStatus()` should use the existing user id and refresh only `canva-passport -> status`.
   - Payment return and focus/visibility refresh should not call full login unless no user id exists.

5. Normalize fallback device IDs.
   - New fallback values should use `adobe_device_...`, not `device_...`.
   - Do not rename existing localStorage keys unless the target repo requires it; avoid breaking existing users.

6. Verify with Network and Console.
   - Initial load may call `canvaid-login` once.
   - Idle page should not keep calling `canvaid-login` or `status`.
   - Payment return should refresh passport/status without repeated full login.
   - Adobe host telemetry failures such as `IngestAPIError` or startup otel noise are not by themselves proof of app request loops.

## Search Commands

```bash
rg -n "onUpdateUserStatus|onUpdateUserStatusRef|refreshUserStatus|pollUserStatus|canvaid-login" src
rg -n "pollUserStatus\\s*:\\s*login|pollUserStatus.*refreshUserStatus|await refreshUserStatus|void login\\(" src
rg -n "device_|adobe_device_" src/adobe_sdk.ts src
```

## Required Fix Patterns

Provider callback ref:

```tsx
const onUpdateUserStatusRef = useRef(onUpdateUserStatus);

useEffect(() => {
  onUpdateUserStatusRef.current = onUpdateUserStatus;
}, [onUpdateUserStatus]);

onUpdateUserStatusRef.current?.(nextStatus);
```

Split login/poll:

```tsx
const doLogin = useCallback(async () => {
  const userId = await getAdobeUserId();
  await loginByCanvaId(userId);
  const passport = await fetchPassport(userId);
  const status = await fetchStatusByPassport(passport);
  updateUserStatus(enrichStatus(status, userId));
}, [updateUserStatus]);

const pollUserStatus = useCallback(async () => {
  const userId = userStatusRef.current.userId;
  if (!userId) {
    await doLogin();
    return;
  }
  const passport = await fetchPassport(userId);
  const status = await fetchStatusByPassport(passport);
  updateUserStatus(enrichStatus(status, userId));
}, [doLogin, updateUserStatus]);
```

Fallback id:

```ts
const id =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `adobe_device_${crypto.randomUUID()}`
    : `adobe_device_${Math.random().toString(36).slice(2, 12)}`;
```

## Reference

Read `references/status-login-loop-fix-plan.md` when you need the full original plan, project priority examples, and detailed per-project notes.
