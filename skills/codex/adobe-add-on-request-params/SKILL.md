---
name: adobe-add-on-request-params
description: Add, audit, or repair Adobe Express add-on public request parameters. Use for 传参数, appRequest, uid, platform_uid, platform=adobe_addon, app_channel, Accept-Language injection, request_context wiring, appPost/appGet/appFetch/appAxios migration, and CSV progress updates for the request-parameter column.
argument-hint: "[project-path] [csv-path]"
---

# Adobe Add-on Request Params

## Scope

Use this skill only for the Adobe add-on public-parameter contract:

- Add `uid`, `platform_uid`, `platform=adobe_addon`, and `app_channel` to own-service API requests.
- Add canonical `Accept-Language` handling for own-service requests.
- Wire user status into request context via `setRequestUserContext`.
- Replace direct own-service `axios` / `fetch` calls with the smallest safe wrapper.
- Update the CSV `传参数` column after a verified project passes.

Do not expand the task into the full template-v2 migration unless the user explicitly asks. In particular, this skill does not own credits, payment refresh, ErrorAlert rollout, Feishu reporting, sandbox modal cleanup, or general UI refactors.

## Related Adobe Skills

Keep this skill focused on request parameter repair, but connect it to adjacent Adobe work when the same files or flows are involved:

- Pair with `adobe-add-on-login-loop-fix` when wiring `setRequestUserContext` or provider callbacks could retrigger `canvaid-login`, `canva-passport`, or `/status`.
- Pair with `adobe-add-on-credits-flow` when credit/status/generation endpoints need both public params and correct credit refresh or deduction behavior.
- Pair with `subscription-credits-guardrails` when subscription/status endpoints need public params and the task also changes quota, footer, or subscription deduction logic.
- Pair with `migrate-adobe-app-to-template-v2` when public params are only one part of a larger template-v2 migration.
- Pair with `adobe-addons-collaboration` before editing YiChongmimi repos, and `adobe-addons-push` when verified parameter fixes need PR or management sync.

Do not remove the parameter-specific guardrails below. Other Adobe skills may reference this skill for request context, ownHosts, app wrappers, and CSV `传参数` updates.

## Workflow

Follow the same staged rollout used for credits work:

1. Pick one test project first.
2. Audit and patch only the parameter path.
3. Let the user test in Adobe.
4. If the test exposes a recurring issue, update this skill before touching more projects.
5. After one project passes cleanly, batch the remaining projects. For batch work, one project per agent is allowed when the user asks for agents.
6. Keep the progress CSV synchronized.

## Required Files

Find the app's active Adobe runtime before editing. Mixed repos may contain dead Canva or old Adobe files.

Required or expected files:

- `src/manifest.json`
- `src/index.tsx`
- `src/app.tsx`
- `src/app_config.ts` or `src/config.ts`
- user provider/context files, often `src/user/index.tsx`, `src/user/apis.ts`
- API files under `src/api/`, `src/apis/`, `src/utils/`, `src/libs/`, and sometimes `src/pages/`

Infrastructure files needed for this skill:

- `src/api/accept_language.ts`
- `src/api/request_context.ts`
- `src/api/axios_instance.ts`
- `src/api/app_request.ts`
- `src/api/api_error.ts` only if `app_request.ts` imports it
- `declarations/declarations.d.ts` must include `Window.g_user_id`, `g_platform_uid`, and related globals if TypeScript needs them

Copy missing infrastructure from the local Adobe template-v2 source or from a known already-correct project, but do not overwrite business files.

## Config Contract

Use whichever config file already exists. Do not create a parallel `config.ts` when the app uses `app_config.ts`.

Ensure the config exports the existing app identity plus:

```ts
platform: "adobe_addon",
request: {
  ownHosts: [
    "ai.imgkits.com",
    "api.imgkits.com",
    "usa.imgkits.com",
    "www.livepolls.app",
    "log.aibabygenerator.io",
    "report.imgkits.com",
  ],
  appendAcceptLanguageQuery: true,
  setAcceptLanguageHeaderFallback: true,
},
```

Preserve existing `appName`, `productName`, `appId`, `baseUrl`, `freeTimes`, and `version`. `app_channel` should derive from the confirmed app identity used by the backend, usually `productName`. Do not invent or rename the product channel during a parameter-only repair.

If the app uses additional own backend hosts, add them to `request.ownHosts`. Do not add third-party upload targets, CDN asset hosts, or pre-signed storage URLs.

## User Context Wiring

`setRequestUserContext(status)` is mandatory. Without it, public params and reports use empty IDs.

Find `UserProvider` usage, often in `src/app.tsx`. The callback passed to `onUpdateUserStatus` must be memoized:

```tsx
const handleUpdateUserStatus = useCallback((status) => {
  appContext.updateUserStatus?.(status);
  setRequestUserContext(status);
}, [appContext]);

<UserProvider onUpdateUserStatus={handleUpdateUserStatus}>
```

Rules:

- Never pass a fresh inline callback if it can retrigger provider login/status effects.
- Preserve existing app state updates, login state, and user globals. Add `setRequestUserContext`; do not replace the old behavior blindly.
- If a project already uses callback refs to avoid login loops, keep that pattern and add request-context sync inside it.
- Do not add the `adobe_` prefix to user IDs. Use canonical backend IDs.

## Request Migration

Before editing each API file, read the full file and write a short contract table for exported request functions:

| Field | Check |
|---|---|
| URL + host | Preserve exact host and path |
| Method | Preserve GET/POST/PUT and upload behavior |
| Headers | Preserve `Authorization`, `Channel`, `X-Access-Ticket`, custom tokens, and content type |
| Body/query | Preserve `user_id`, file URLs, model params, app params, and business flags |
| Response shape | Preserve the success return path |
| Special behavior | Preserve polling, abort signal, progress, retries, and business-code branching |

Wrapper choice:

- Tier 1: Use `appPost` / `appGet` when the function wants normalized business failures and returns a simple success payload.
- Tier 2: Use `appAxios as axios` when the function branches on raw `response.data.code` or must keep old response semantics.
- Tier 3: Use `fetchWithContext` / `appFetch` for own-service native fetch calls when adding query params is safe.
- Leave raw: login endpoints (`canvaid-login`, `canva-passport`), payment URLs, external APIs, analytics pixels, CDN requests, and pre-signed R2/S3 upload URLs.

The wrappers are additive. They do not replace endpoint-specific auth, user body fields, tokens, or headers.

## Verification

Run the lightest available checks for the project:

- `npm run lint:types` if present
- `npm run build` or `npm run package` when the user asks for a package or when the codebase lacks type checks
- Start the Adobe dev server only when needed for runtime verification

Runtime verification target:

- In Adobe DevTools Network, own-service API calls contain `uid`, `platform_uid`, `platform=adobe_addon`, and `app_channel`.
- Requests include canonical language handling, either query or header depending on the wrapper.
- Login and payment requests do not loop.
- Generation still works and credits behavior is unchanged.

If you cannot runtime-test inside Adobe, say so and report which static checks passed.

## CSV Progress

When the user-provided CSV has columns like `项目名称`, `传参数`, `积分更新`, and `功能正常`:

- Mark `传参数` as `✅` only after the user confirms the project passes or runtime verification proves the parameter contract.
- Keep existing `积分更新` and `功能正常` values intact.
- Do not mark skipped or untested projects.
- When batch-processing, update rows incrementally as each project passes.

## Common Failure Modes

- Params missing after patch: `onUpdateUserStatus` never calls `setRequestUserContext`, or it runs before canonical profile IDs exist.
- Params missing only for one endpoint: host not listed in `request.ownHosts`, or that API still uses raw `axios`.
- Signature/upload failure: a pre-signed URL was wrapped and had extra query params added. Revert that request to raw fetch or `skipRequestContext`.
- Login loop after patch: callback identity changed. Memoize or ref-back callbacks before touching endpoint logic.
- Existing API auth broke: migration dropped headers/body fields. Restore the old request contract.
