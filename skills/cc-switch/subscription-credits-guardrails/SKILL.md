---
name: subscription-credits-guardrails
description: Use when changing Adobe add-on subscription, credits, payment-return, footer quota, status refresh, or usage deduction logic.
---

# Subscription Credits Guardrails

Use this skill when reviewing or changing Adobe add-on code that touches login/status refresh, pricing return flows, subscription detection, quota display, or credit deduction.

## Related Adobe Skills

Keep this skill as the subscription/quota guardrail layer. Use it together with related Adobe skills when the same project has adjacent repair work:

- Pair with `adobe-add-on-credits-flow` whenever subscription logic depends on free credits, paid credits, `free_cnt`, payment-return refresh, credit cache, balance drift, or successful-use deduction. This skill consumes the normalized credit balance; it does not replace the credits-flow rules.
- Pair with `adobe-add-on-login-loop-fix` when subscription refresh, payment return, focus, `pageshow`, or `visibilitychange` causes repeated login/status calls.
- Pair with `adobe-add-on-request-params` when subscription, status, or credit endpoints also need Adobe public request params or Accept-Language wiring.
- Pair with `migrate-adobe-app-to-template-v2` when subscription/credits are being corrected during a larger template-v2 migration.
- Pair with `adobe-addons-collaboration` before editing YiChongmimi repos, and `adobe-addons-push` when the completed subscription/credits fix needs PR or management sync.

Do not remove the existing subscription optimization points. Add clarifying conditions instead: `purchasedCredits` means the usable credit balance already normalized by the credits-flow skill, not an unverified sum of raw remote fields.

## Specialization Boundary

This skill is the subscription quota overlay. It assumes the generic credit balance has already been normalized by the app/provider, preferably following `adobe-add-on-credits-flow`.

Own here:

- Detecting subscribed users from reliable server indicators.
- Computing `monthlyRemaining` from `monthly_usage_limit` and `monthly_usage_cnt`.
- Composing subscribed usable quota as `monthlyRemaining + normalizedPurchasedCredits`.
- Ensuring `canUseLimit()` and `use()` agree for subscribed users.
- Deducting monthly quota first, then purchased/free credits when monthly quota is exhausted.
- Regression scenarios for subscribed users, upgrade return, subscribed footer totals, and monthly quota exhaustion.

Do not make this skill the owner of raw credit field parsing, cache fallback, payment-return baselines, or PayLink polling mechanics. Keep those optimization points available by pairing with `adobe-add-on-credits-flow` when a task crosses into generic credit lifecycle behavior.

## What to enforce

- Refresh user status automatically after payment or upgrade return.
- Keep footer quota in sync with the real usable total for subscribed users.
- Treat subscription state as any reliable server indicator, not only `subscription.is_subscribed`.
- Let `canUseLimit()` and `use()` agree on permission and deduction.
- Prevent repeated `canvaid-login` calls and unbounded status polling.

## Reference

Read [references/guardrails.md](references/guardrails.md) before changing behavior. It contains the canonical formulas, deduction order, and regression checklist for this skill.

## Implementation notes

- Prefer status-only refreshes using existing user identity/session data.
- Deduplicate concurrent refreshes and throttle focus/visibility triggers.
- Keep polling short-lived and stop after success or timeout.
- Validate against the regression checklist in the reference file.
