# Adobe Magic Eraser Credits Incident Reference

## Canonical Repo

`/Users/hodohimehime/Desktop/code/rework/adobe-magic-eraser`

Reference project used for comparison:

`/Users/hodohimehime/Downloads/adobe-image-text-editor`

Archived package state:

- `package.json` version: `1.0.5`
- `src/manifest.json` version: `1.0.5`
- `dist.zip` manifest version: `1.0.5`
- `dist.zip` timestamp observed locally after final credits fix: May 19 02:52
- The repo is not a git repository, so this reference records the current file-level behavior rather than a git diff.

## Symptoms Encountered

- Upload/selecting an image appeared to change credits, for example `20 -> 3 -> 1 -> 0`.
- Generate before/after showed `78 -> 0`, then Adobe Refresh restored `78`.
- Clicking Generate with `Use 1 of 78` showed a false no-credit warning and changed the footer to `Use 1 of 1` or `Use 1 of 0`.
- Successful generation deducted correctly, but Adobe Refresh restored the old balance.
- Payment increased credits only after manual Adobe Refresh.
- Payment return sometimes displayed `Use 1 of 0`.
- A later fix attempt made recharge work but restored a credit that had already been spent.
- Some images returned backend error `image invalid: 1719`.

## Major Fixes Applied

### 1. Separate Payment Refresh From Normal Refresh

Normal return/focus refresh was changed to preserve displayed credits. Payment return uses explicit `allowRemoteCreditIncrease`.

Key concepts:

- `PAYMENT_RETURN_REFRESH_OPTIONS`
- `PAYMENT_REFRESH_PENDING_KEY`
- `markPaymentRefreshPending()`
- `consumePaymentRefreshPending()`
- `clearPaymentRefreshPending()`
- `adobe-magic-eraser:payment-opened`

Files:

- `src/user/index.tsx`
- `src/components/footer/pay_link.tsx`

### 2. Prevent Old Remote Balance From Undoing Local Deductions

The earlier merge logic used `Math.max(remote, previous)` for normal refresh. That revived stale remote balances after a successful local deduction. The corrected normal-refresh strategy is:

- non-payment refresh: `Math.min(remoteFreeCount, previousFreeCount)`
- missing remote balance: preserve previous

This fixed the specific case where the UI showed a reduced balance after generation, but Adobe Refresh restored `78` from stale remote status.

For payment refresh, do not use `Math.max(previousFreeCount, remoteFreeCount)` as the final strategy. The final correct strategy is purchase-delta based:

- store `baselineCredits` from the last trusted remote balance before opening pricing
- if payment remote balance is not greater than `baselineCredits`, preserve current local balance
- if payment remote balance is greater than `baselineCredits`, add only `remoteFreeCount - baselineCredits` to the current local balance

This prevents both `Use 1 of 0` during incomplete payment refresh and restoration of credits already spent locally.

### 3. Stop Trusting Legacy Global Credits Key

The legacy key `adobe_magic_eraser_credits` was non-user-scoped and could revive stale balances. It should be removed during persistence and not used as an ongoing source of truth.

Current structured state key:

`adobe_magic_eraser_billing_state_v1`

### 4. Parse Paid-Credit Fields

`subscription.free_cnt` alone was insufficient. The parser was extended to read:

- `remaining`
- `remaining_credits`
- `credits`
- `credit`
- `balance`
- `additional`
- `additional_credits`
- `paid_credits`

Sources include `subscription`, `profile`, and the status root.

### 5. Keep Use Deduction Conservative

After successful generation:

- update UI optimistically
- clear stale payment pending state before applying/syncing usage
- call remote usage sync
- refresh with `preserveDisplayedCredits: true`
- do not allow stale remote status to increase credits

Usage sync endpoints:

- `/api/user/reduce-free-cnt`
- `/api/user/add-monthly-usage`

The wrappers in `src/user/apis.ts` validate business-level failure payloads so a JSON response with `success: false`, failure code, failure status, or explicit error rolls back the optimistic local deduction.

### 6. Use Remote Payment Baselines

The final payment-return logic uses `lastRemoteCreditsRef`, not the current local displayed balance, as the pricing-open baseline.

Why this matters:

- local balance may already be lower because a generation was deducted optimistically
- backend `user/status` may lag behind the deduction and still show the old higher balance
- using local balance as payment baseline makes that backend lag look like a purchased credit

Final formula:

```ts
if (remoteFreeCount > paymentBaselineCredits) {
  freeCount = previousFreeCount + (remoteFreeCount - paymentBaselineCredits);
} else {
  freeCount = previousFreeCount;
}
```

Final safeguards:

- invalid legacy pending values are cleared
- old pending is cleared before successful local usage deduction
- remote temporary `0` does not overwrite local balance
- `freeLimit` is kept at least as large as `freeCount` for free-plan display
- pending is cleared only after confirmed payment growth

### 7. Gate Generation On Ready, Trusted Status

Generation code now waits for a usable user id/status and does a conservative status refresh before spending. This avoids false no-credit alerts while the provider is still logging in or while `window.g_token` has not been refreshed.

Files:

- `src/pages/index.tsx`
- `src/user/index.tsx`

Rules:

- Disable/hold actions while account status is not ready.
- If `window.g_token` is missing, force a passport/status refresh before generation.
- Re-check `canUseLimit()` after the conservative pre-generation refresh.
- Deduct only after the inpaint request succeeds.

### 8. Debug Payment Return In Adobe DevTools

Temporary logs use:

`[MagicEraserCredits]`

Important events:

- `paylink-click`
- `paylink-start-sync`
- `paylink-interval-poll`
- `paylink-focus-return`
- `paylink-visible-return`
- `payment-refresh-pending-marked`
- `payment-refresh-pending-consumed`
- `poll-user-status-scheduled`
- `poll-user-status-tick`
- `poll-user-status-start`
- `poll-user-status-success`
- `poll-user-status-error`
- `login-user-status-success`

Important fields:

- `previousCredits`
- `credits`
- `remoteCredits`
- `paymentBaselineCredits`
- `refreshOptions.allowRemoteCreditIncrease`

### 9. Image Invalid 1719 Side Fix

The inpaint endpoint rejected some images. Fixes:

- Convert non-PNG/JPEG uploads to PNG before upload.
- Enforce `4096 x 4096` max dimensions for all modes, not only segment mode.
- Propagate `AbortSignal` through upload, segmentation, and inpaint polling so cancellation does not leave stale loading or spending state.

Files:

- `src/libs/file.ts`
- `src/utils/handle.ts`
- `src/pages/index.tsx`

## Served Bundle Verification

Adobe CLI serves under the nested test id route:

```bash
curl -k -sS https://localhost:5241/adobe-magic-eraser/manifest.json
curl -k -sS https://localhost:5241/adobe-magic-eraser/index.js | grep -n "MagicEraserCredits\\|payment-opened\\|allowRemoteCreditIncrease"
npm run lint:types
npm run package
unzip -p dist.zip manifest.json
```

Root `/manifest.json` may 404.

## Known Caveat

Standalone browser opening of `index.html` may render blank because the add-on depends on the Adobe Express SDK container. Final validation must happen in Adobe Express add-on development mode.
