# Subscription & Credits Guardrails

Use this as the source of truth when changing Adobe add-on subscription, credits, payment-return, footer, status polling, or deduction logic.

## Relationship to the credits-flow skill

This reference keeps all existing subscription+credits guardrails, but it should be read as the subscription overlay on top of `adobe-add-on-credits-flow`:

- Use `adobe-add-on-credits-flow` for the normalized credit balance, remote field parsing, stale-status merge policy, local cache rules, payment-return baseline handling, PayLink polling mechanics, API wrapper failure handling, and generic successful-use deduction safety.
- Use this reference for subscribed-state detection, monthly quota math, subscribed footer quota, allowing purchased/free credits after monthly quota exhaustion, and monthly-first deduction order.
- In formulas below, `purchasedCredits` means the already-normalized usable free/purchased credit balance from the provider. Do not reinterpret it as `free_cnt + paid_credits` or any other raw-field sum unless the backend contract and captured product-specific `/api/user/status` payload prove that shape.
- If no trusted provider/cache/remote credit value exists yet, legacy defaults such as `freeTimes` may initialize state. They should not overwrite a known `0` or a preserved provider/cache balance.

## Division of responsibility

Use this reference to decide subscription behavior after a usable purchased/free credit value has been normalized. Do not duplicate the lower-level credits-flow implementation here.

Credits-flow owns:

- raw remote field selection across `subscription`, `profile`, and status root
- normal-refresh preservation of local deductions
- payment-return baseline and idempotent purchase growth
- structured user-scoped cache behavior
- PayLink polling details and cleanup
- usage-sync failure detection and rollback

This guardrail owns:

- whether the user counts as subscribed
- how monthly quota contributes to permission and footer totals
- when subscribed users fall through to purchased/free credits
- which backend usage endpoint should be called first for subscribed deductions
- which subscription-specific regression scenarios must pass

## Required behavior

1. Refresh after buying credits
   - After the user returns from pricing/payment, refresh status automatically.
   - Update `subscription.free_cnt`, `profile.usage_limits`, JWT/passport status, and any derived footer values.

2. Footer follows the quota messaging state machine
   - Do not present subscribed monthly quota and purchased/free credits as one always-combined footer total.
   - For subscribed users whose monthly quota still has remaining balance, footer shows only monthly subscription remaining quota for the current period.
   - Purchased/free credits in `subscription.free_cnt` are displayed as pay-as-you-go only after monthly quota is exhausted, except unlimited subscribers may show it as an extra available balance.
   - When a user buys/upgrades to a subscription while already holding credits, the post-upgrade usable total must be the subscription monthly quota remaining plus that pre-existing purchased/free balance. Example: 20 existing credits + 100 monthly quota = 120 usable credits before any new usage.
   - A status refresh after subscription must not overwrite a trusted existing purchased/free balance with `0`, `null`, an omitted field, or the monthly quota value. Preserve the trusted balance unless a product-specific status payload proves a real changed purchased/free balance.
   - Any local-deduction preservation branch must preserve/compare the full subscribed total, not only `purchasedCredits`. A branch named like `preserveDisplayedCredits` should use `remoteMonthlyRemaining + remotePurchasedCredits` when clamping against the previous displayed total.
   - Formula:
     ```ts
     totalUsable = monthlyRemaining + purchasedCredits;
     monthlyRemaining = monthly_usage_limit === -1
       ? Infinity
       : Math.max(0, monthly_usage_limit - monthly_usage_cnt);
     ```
   - If monthly quota is unlimited (`monthly_usage_limit === -1`), treat the footer limit as unlimited/null per project UI convention.
   - Footer messaging should follow the quota state, not only the total number:
     - Free with balance: show remaining free balance and an upgrade CTA.
     - Free with no balance: show trial exhausted and an upgrade CTA.
     - Subscriber with monthly remaining: show the monthly remaining balance for this period.
     - Subscriber with monthly exhausted and pay-as-you-go credits: show `You have reached your monthly usage limit for the current subscription period.` and separately show `Now using your pay-as-you-go balance: {balance} remaining.`
     - Subscriber with monthly exhausted and no pay-as-you-go credits: show the monthly-exhausted title and a reset/purchase pay-as-you-go CTA.
     - Subscription plan/manage text should be its own line below the quota message.
   - Current standard copy for subscribed monthly-exhausted footer states:
     - With pay-as-you-go balance:
       - `You have reached your monthly usage limit for the current subscription period.`
       - `Now using your pay-as-you-go balance: {payAsYouGo} {unitLabel} remaining.`
       - `You're on the {appName} {planName} plan.`
       - `Manage subscription`
     - Without pay-as-you-go balance:
       - `You have reached your monthly usage limit for the current subscription period.`
       - `Refreshes on {resetDate} or purchase pay-as-you-go.`
       - `You're on the {appName} {planName} plan.`
       - `Manage subscription`
   - Use project-specific units in the pay-as-you-go line, for example `puzzles`, `mazes`, or `times`.
   - `purchase pay-as-you-go` and `Manage subscription` should be actionable links when the host/runtime supports opening the relevant pricing/subscription URL.

3. Recognize subscribed users reliably
   - Do not rely only on `subscription.is_subscribed === true`.
   - Active subscription periods take priority over `subscription.is_subscribed === false`.
   - Treat a user as subscribed if any of these are true:
     - `subscription.detail` exists and `detail.ends_at` is empty/null
     - `subscription.detail.ends_at` exists and is in the future
     - `team_subscription.detail` exists
     - `subscription.is_subscribed === true`, when no expired/inactive detail says otherwise
   - If `subscription.is_subscribed === false` but `subscription.detail.ends_at` is in the future, treat the user as subscribed until `ends_at`.
   - `subscription.is_subscribed === false` should only mean not subscribed when there is no active `subscription.detail` period, or `detail.ends_at` is already expired.
   - `subscription.detail.cancelled === true` means renewal was cancelled; it must not remove subscription rights before `detail.ends_at`.

4. Allow purchased credits after subscription quota is used
   - A subscribed user with exhausted monthly quota must still be allowed if they have purchased/free credits.
   - `canUseLimit()` must check total usable quota, not monthly quota only.
   - Required check:
     ```ts
     if (monthly_usage_limit === -1) return { canUse: true };
     const monthlyRemaining = Math.max(0, monthly_usage_limit - monthly_usage_cnt);
     const totalUsable = monthlyRemaining + purchasedCredits;
     return { canUse: totalUsable >= cost };
     ```
   - Do not let `use()` deduct purchased credits while `canUseLimit()` blocks generation first.

5. No repeated login/status request loops
   - Status refresh must not continuously call `canvaid-login`.
   - Payment-return polling must be short-lived and explicitly stopped.
   - Focus/visibility refresh should be throttled or debounced.
   - Concurrent refreshes should be deduped.
   - Prefer a status-only endpoint using existing user id/passport; fall back to login only when status refresh cannot recover the user.

## Required quota model

- `monthlyRemaining`: subscription quota still available in the current billing cycle.
- `purchasedCredits`: the normalized usable purchased/free credit balance. In many projects this comes from `subscription.free_cnt` or from `profile.usage_limits.free_limit` when `free_cnt` is null or missing, but only after applying the credits-flow rules for zero preservation, cache precedence, and raw-field fallback.
- On subscription-upgrade refresh, `purchasedCredits` must include the user's pre-upgrade purchased/free balance unless the backend returns a trusted purchased/free balance field that explicitly changes it. Never derive `purchasedCredits` from the monthly quota itself.
- `totalUsable`: amount used for pre-generation permission checks and deduction eligibility. Do not automatically use this combined value as the subscribed footer display.
- Fallback symbols are project-specific. If a reference project uses `DEFAULT_FREE_TIMES = appConfig.freeTimes`, do not paste `DEFAULT_FREE_TIMES` into a Provider that uses a `freeTimes` prop unless you also add a local definition that matches the target project. Prefer reusing the target file's existing fallback variable.

Example helpers:

```ts
const purchasedCredits = (() => {
  if (free_cnt === null) {
    if (free_limit === -1) return Infinity;
    return free_limit;
  }
  if (typeof free_cnt === "number") return Math.max(0, free_cnt);
  return freeTimes;
})();

const monthlyRemaining = (() => {
  if (!isSubscribed) return 0;
  if (monthly_usage_limit === -1) return Infinity;
  return Math.max(0, monthly_usage_limit - monthly_usage_cnt);
})();

const totalUsable = isSubscribed
  ? monthly_usage_limit === -1
    ? Infinity
    : monthlyRemaining + purchasedCredits
  : purchasedCredits;
```

## Required deduction order

When generation succeeds and one credit is consumed:

1. If subscribed and monthly quota remains, call `addMonthlyUsage` and increment local `monthly_usage_cnt`.
2. If subscribed and monthly quota is exhausted, call `reduceFreeTimes` and decrement local `free_cnt` / purchased credits.
3. If not subscribed, call `reduceFreeTimes` and decrement local `free_cnt` / free credits.

For costs greater than 1:

```ts
const monthlyUsed = Math.min(cost, monthlyRemaining);
const creditUsed = cost - monthlyUsed;
```

Then upload both parts to the backend and update local state accordingly.

## Payment return refresh requirements

- Mark when a payment/upgrade flow was opened.
- On return/focus/visibility change, refresh status.
- Optionally short-poll for a limited window, such as 10-20 seconds.
- Stop polling once updated status is detected or max attempts/time is reached.
- Do not leave an interval running indefinitely.

Recommended protections:

- `lastRefreshAtRef` to throttle focus/visibility refresh.
- `refreshInFlightRef` to dedupe concurrent refreshes.
- `userIdRef` so refresh callbacks do not depend on stale React closures.
- `onUpdateUserStatusRef` so status updates do not recreate login effects.

## Regression checklist

- `npm run lint:types` passes before `npm run build`; build-only checks are not enough when webpack transpiles TypeScript without type checking.
- Any use of `DEFAULT_FREE_TIMES` has a same-file definition or verified import, and any use of `appConfig` has a same-file definition or verified import.
- Free user with credits can generate and credits decrease.
- Free user without credits is blocked with `no_credits`.
- Subscribed user with monthly quota can generate and `monthly_usage_cnt` increases.
- Subscribed user with exhausted monthly quota but purchased credits can still generate.
- In the exhausted-monthly-quota case, purchased credits decrease after successful generation.
- Subscribed user with no monthly quota and no purchased credits is blocked.
- Cancelled subscription with future `ends_at` is treated as subscribed until `ends_at`.
- Cancelled subscription with expired `ends_at` is treated as not subscribed unless another active subscription source exists.
- Footer follows quota state messaging: monthly remaining only before monthly exhaustion; pay-as-you-go shown only after monthly exhaustion or as extra balance for unlimited subscriptions.
- Buying credits updates footer/status after returning to the add-on without manual refresh.
- Buying a subscription updates subscribed state after returning to the add-on without manual refresh.
- Buying a subscription with existing credits keeps those credits and adds the monthly quota on top.
- Network panel does not show repeated `canvaid-login` loops.
- Network panel does not show endless `/status` polling while idle.
- Payment-return polling stops after success or timeout.

## Known bad pattern

Avoid this mismatch:

```ts
function canUseLimit() {
  if (isSubscribed) {
    return monthlyRemaining > 0;
  }
  return purchasedCredits > 0;
}

function use() {
  if (isSubscribed && monthlyRemaining <= 0) {
    reduceFreeTimes(...);
  }
}
```

This is wrong because the user is blocked before `use()` can deduct purchased credits.

## Headshot reference implementation

The headshot fix follows these rules in:

- `adobe-ai-headshot/src/layouts/AdobeUserProvider/index.tsx`
- `adobe-ai-headshot/src/components/footer/index.tsx`
- `adobe-ai-headshot/src/components/footer/pay_link.tsx`

Use it as the current Adobe reference when porting fixes to other add-ons.

## Cancellation semantics notes

- `subscription.detail.cancelled === true` means auto-renewal was cancelled, not that the current subscription period ended.
- A future `subscription.detail.ends_at` must keep the user subscribed even when `subscription.is_subscribed === false`.
- Only treat the user as unsubscribed after `detail.ends_at` has passed, unless another active source such as `team_subscription.detail` exists.
- Always test the cancelled-but-not-expired state with monthly quota remaining, monthly quota exhausted plus purchased credits, and no quota/credits left.
