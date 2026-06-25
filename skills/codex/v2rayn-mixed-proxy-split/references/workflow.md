# v2rayN Mixed Proxy Split Workflow

## 1. Source-of-Truth Map

Inspect these surfaces before deciding anything.

macOS common paths:

- v2rayN config: `~/Library/Application Support/v2rayN/guiConfigs/guiNConfig.json`
- v2rayN DB: `~/Library/Application Support/v2rayN/guiConfigs/guiNDB.db`
- v2rayN cores: `~/Library/Application Support/v2rayN/bin/`
- Local rule sets: `~/Library/Application Support/v2rayN/bin/srss/*.srs`
- System proxy: `scutil --proxy`, `networksetup -getwebproxy <service>`
- GUI env: `launchctl getenv HTTP_PROXY`
- Terminal env: `env | sort | rg -i 'proxy'`

Windows common paths:

- v2rayN config: `%APPDATA%\v2rayN\guiConfigs\guiNConfig.json`
- v2rayN DB: `%APPDATA%\v2rayN\guiConfigs\guiNDB.db`
- Portable installs: ask the user for the v2rayN folder or search under Downloads/Desktop cautiously.
- Listeners: `netstat -ano | findstr LISTENING`
- Proxy: `netsh winhttp show proxy`, Settings proxy page, and v2rayN system proxy mode.
- Environment: PowerShell `Get-ChildItem Env:*proxy*`.

Minimum preflight surfaces:

- Static config: v2rayN JSON/DB, selected profile, routing, TUN, full config templates.
- Runtime core: live process/listener ports and active local entrypoint.
- Failing app surface: exact error text, the local endpoint it tried, whether the app has its own proxy settings, and whether it was restarted after proxy changes.
- Terminal path: interactive shell proxy variables, not only the current agent shell.
- GUI/session path: launch/session environment variables where the OS supports them.
- System path: OS system proxy settings.
- Network path: one live request per routing bucket through the intended local entrypoint.

If any of these disagree, resolve the disagreement before deployment. Example: a config says HTTP inbound is `10809` but no listener exists; treat the listener as the truth and do not point apps to `10809`.
If the user is offline, restore a proven temporary path first, then return to the intended smart-split path after the app is usable again.

Tables to inspect in `guiNDB.db`:

- `ProfileItem`: node definitions. Redact `Password`, `Id`, `Subid`, `Address` unless the user explicitly needs them.
- `ProfileExItem`: delay/speed/message history.
- `SubItem`: subscription labels and counts.
- `RoutingItem`: GUI routing rules.
- `FullConfigTemplateItem`: full core templates.

Important v2rayN profile hints:

- `ConfigType=4` commonly means an HTTP proxy-style upstream.
- `ConfigType=3` can mean SOCKS or Shadowsocks. If `ProtoExtra` contains `SsMethod`, treat it as Shadowsocks and generate sing-box `shadowsocks`, not `socks`.
- v2rayN GUI labels are not enough. Always inspect extra fields and run a real connection test.

## 2. Three-Bucket Policy

Use this policy unless the user supplies a stricter domain list.

Domestic direct:

- `.cn`
- China geosite/geoip rule sets
- LAN/private IP ranges
- domestic media and banking when clearly domestic
- examples: Baidu, Bilibili, local NAS, router admin

Ordinary overseas proxy:

- OpenAI, ChatGPT, Codex, Gemini, Google AI
- YouTube and YouTube Music
- GitHub
- Telegram
- ordinary SaaS and unknown non-China traffic
- default exit: US for AI/SaaS, HK/JP/TW for video when useful, and a separate ordinary global group for GitHub/Telegram/unknown overseas traffic

High-risk overseas:

- Claude and Anthropic
- TikTok and ByteDance overseas domains
- PayPal and payment surfaces
- Meta apps: Facebook, Instagram, Messenger
- Netflix and streaming accounts with strict household/location checks
- account-risk surfaces where IP reputation matters more than latency
- default exit: static residential or user-designated account-safe node

Separate exchange bucket:

- OKX, Binance, Gemini Exchange and similar crypto exchanges
- use a stable jurisdiction-specific normal node, often SG, unless the user has account-country requirements
- do not reuse the exchange bucket as the default global overseas bucket unless live evidence proves every better ordinary-global candidate fails

## 2.1 Node Selection Algorithm

Pick nodes by service compatibility first, then latency. Do not collapse all ordinary traffic into the fastest region.

Required candidate groups:

- `residential`: static residential or account-safe exit for high-risk services.
- `ordinary_ai`: ordinary node for AI/SaaS. Prefer US when available because OpenAI/Codex, Gemini AI, Tabbit, and many SaaS products behave predictably there.
- `ordinary_video`: ordinary media node. Prefer HK/JP/TW if YouTube/video latency or availability is better.
- `ordinary_exchange`: exchange-specific region, often SG.
- `ordinary_global`: fallback for GitHub, Telegram, package registries, docs, and unknown non-China traffic. Prefer a broad-compatible US or fastest verified ordinary node, not the exchange node by default.

Decision procedure:

1. List candidate nodes by region and subscription source.
2. For each candidate group, run at least one target probe:
   - `ordinary_ai`: Codex/OpenAI endpoint, Gemini or the user's AI/SaaS target.
   - `ordinary_video`: YouTube `generate_204`.
   - `ordinary_exchange`: OKX/Binance/Gemini Exchange target.
   - `residential`: Claude/TikTok/PayPal target.
   - `ordinary_global`: GitHub and one generic overseas SaaS or docs site.
3. Assign the first region that works reliably for the group.
4. If a non-default region wins, record the reason. Example: "OpenAI assigned to SG because US candidates timed out in two probes and SG returned 405/200."
5. If a group has no verified candidate, do not deploy that group. Stop or ask the user for a node.

Default preferences when multiple candidates pass:

| Bucket | Preferred region | Rationale |
|---|---|---|
| AI/SaaS: OpenAI, Codex, Gemini AI, Tabbit | US ordinary | Broad compatibility for AI/SaaS and fewer region-unavailable surprises |
| Video: YouTube/googlevideo/ytimg | HK/JP/TW ordinary | Lower latency/media performance for many users |
| GitHub/Telegram/generic overseas | ordinary_global, usually US or fastest verified non-exchange group | Avoid contaminating generic traffic with exchange-specific routing |
| Exchanges | SG or user account jurisdiction | Keep financial/exchange traffic isolated |
| High-risk accounts | Residential/static | Account reputation matters more than speed |

Red-flag configuration:

```text
OpenAI / ChatGPT / GitHub / Telegram / Gemini AI / Google -> SG
OKX / Binance / exchanges -> SG
Other all traffic -> SG
```

This is only acceptable if the report proves US/global ordinary candidates failed and SG passed for those exact targets. Otherwise it is over-merged and should be rejected before deployment.

## 3. Emergency Recovery Mode

Use this mode when Codex, the browser, or a critical app is offline and the user says they need to recover first.

Recovery goal:

- Get the critical app back online through a verified local listener.
- Avoid changing routing databases, full configs, TUN, LaunchAgents, or scheduled tasks during the emergency step.
- Record the temporary endpoint and later verify whether it should be removed, replaced, or promoted.

Procedure:

1. Read the exact failure:
   - "Connection refused" usually means the app is targeting a dead local port.
   - `stream disconnected before completion` can be upstream, app, or proxy path. Do not decide until proxy reachability is tested.
   - A Cloudflare challenge/403 or OpenAI `401 Unauthorized` means the request reached the service; classify it as reachability success unless the task needs authenticated success.
2. List live local listeners:
   - macOS: `lsof -nP -iTCP -sTCP:LISTEN`
3. Compare intended entrypoint with live ports:
   - If the smart-split entrypoint such as `18080` is absent, do not keep pointing apps at it.
   - If another mixed v2rayN port is live, test whether it supports HTTP CONNECT before using it for `HTTP_PROXY`/`HTTPS_PROXY`.
4. Prove upstream reachability through the fallback:
   - `curl -I --proxy http://127.0.0.1:<port> https://api.openai.com/v1/models` returning `401 Unauthorized` proves OpenAI network reachability without an API key.
   - `curl -I --proxy http://127.0.0.1:<port> https://chatgpt.com/backend-api/codex/responses` returning `405` for HEAD proves the Codex backend is reachable.
   - Use the actual live port from this machine; the examples are patterns, not constants.
5. Point only the necessary surface at the fallback:
   - macOS system proxy: update the active network service only when needed, then read back with `scutil --proxy`.
   - Terminal: update current shell variables and persistent shell profile only if the terminal is the failing surface.
   - GUI/Electron app: use system proxy or app-level proxy, then restart the app.
6. Once recovered, return to the intended smart-split entrypoint:
   - Restore system proxy, terminal env, and GUI/session env to the final local entrypoint.
   - Retest domestic, ordinary overseas, Codex/OpenAI, high-risk, and exchange URLs.
   - If the final entrypoint still fails, repair that stack instead of leaving the emergency port as the silent final answer.

macOS-specific cautions:

- `scutil --proxy` covers system proxy. Terminal shells may still use `HTTP_PROXY`, `HTTPS_PROXY`, and `ALL_PROXY`.
- `launchctl getenv` covers GUI launch-session variables, but already-running apps may need restart.
- Old Terminal windows can keep stale variables. Test a fresh interactive shell with `zsh -lic 'env | sort | rg -i "proxy"'`.

## 4. Rule Order

Order matters. Earlier rules win.

Recommended order:

1. Block QUIC/UDP 443 when the stack cannot route it reliably.
2. Private/LAN direct.
3. User overrides, such as a service that must use US.
4. China direct: `.cn`, `geosite-cn`, `geoip-cn`.
5. High-risk residential rules.
6. Ordinary overseas special groups: OpenAI, YouTube, Google/Gemini.
7. Exchange group.
8. GitHub/Telegram and known generic overseas rules -> `ordinary_global`.
9. Final -> `ordinary_global`, not the exchange group unless evidence justifies that choice.

Do not put a broad Google or global proxy rule before YouTube or OpenAI-specific rules if those need different groups.

## 5. External Rule Sources

blackmatrix7 `ios_rule_script` is useful for generating domain lists:

- Repository: `https://github.com/blackmatrix7/ios_rule_script`
- Common source path: `rule/Loon/<Name>/<Name>.list`
- Convert `DOMAIN`, `DOMAIN-SUFFIX`, `DOMAIN-KEYWORD`, `IP-CIDR`, and `IP-CIDR6` into the target core's native rule fields.

Do not point sing-box at a Loon/Shadowrocket `.list` URL directly unless you have verified that sing-box supports that exact format. Safer pattern:

1. Fetch rule files at generation time.
2. Convert them into native sing-box JSON rules or `.srs` rule sets.
3. Save a local generated config.
4. Run `sing-box check`.
5. Run live probes.

If fetching blackmatrix7 fails, use a small verified fallback domain list and clearly report that the rule source was stale or unavailable.

## 6. Verification Matrix

Use HEAD requests when possible. A challenge response can still prove reachability.

Domestic direct:

- `https://www.baidu.com` -> `200`
- another domestic site the user cares about

Ordinary overseas:

- `https://chatgpt.com/backend-api/codex/responses` -> `405 Allow: POST` for HEAD
- `https://api.openai.com/v1/models` -> `401 Unauthorized` without an API key
- `https://www.youtube.com/generate_204` -> `204`
- `https://github.com` -> `200` or redirect

High-risk:

- `https://claude.ai` -> Cloudflare challenge/403 is reachable, not a failure
- `https://www.tiktok.com` -> `200` or service page
- `https://www.paypal.com` -> redirect is reachable

Exchange:

- `https://www.okx.com` -> redirect or regional page
- `https://www.binance.com` -> WAF/challenge is reachable

Environment:

- macOS terminal: `zsh -lic 'echo $HTTP_PROXY; echo $HTTPS_PROXY; echo $ALL_PROXY'`
- macOS GUI env: `launchctl getenv HTTP_PROXY`, `launchctl getenv HTTPS_PROXY`, `launchctl getenv ALL_PROXY`
- macOS system proxy: `scutil --proxy`
- macOS listener: `lsof -nP -iTCP:<port> -sTCP:LISTEN`
- Windows terminal env: PowerShell `Get-ChildItem Env:*proxy*`
- Windows session proxy: verify the proxy visible to the user's login session or v2rayN GUI.
- Windows listener: `netstat -ano | findstr :<port>`
- Windows proxy: PowerShell or Windows Settings proxy view
- App refresh: restart the failing GUI/Electron app after proxy changes and retest the exact failing operation when possible.

Deployment gate:

- Do not deploy until the generated config passes the core verifier.
- Do not deploy until the intended local port is proven free or intentionally replacing a known service.
- Do not deploy until the candidate high-risk, ordinary overseas, exchange, and direct buckets have at least one successful live probe.
- Do not deploy if AI/SaaS, generic global, and exchange traffic all point to the same region/node without explicit evidence.
- Do not deploy until backups exist for every target that will be written.
- Do not deploy if the user requested "stable" and any required chain is still an assumption.
- Do not mark emergency recovery complete until the temporary endpoint has either been cleaned up or explicitly recorded as the current intended entrypoint.

Backup gate:

- Back up `guiNConfig.json` before changing v2rayN settings.
- Back up `guiNDB.db` before changing routing/profile/full-template database rows.
- Back up shell startup files before changing terminal proxy variables.
- Back up LaunchAgent, service, scheduled-task, or generated full config files before replacing them.
- Include timestamped backup paths in the final answer.
- If a backup command fails, stop immediately and do not write new config.

## 7. Failure Handling

If a site says "Service Unavailable in Your Region":

- Test the same domain through direct, ordinary US, ordinary HK/SG, and residential exits.
- Assign it to the least risky working bucket.
- If ordinary US returns `200` and direct returns region unavailable, add a user override to US.

If a generated config sends AI/SaaS, GitHub/Telegram, exchanges, and final fallback all to SG:

- Treat it as a policy failure unless the evidence log proves US/global alternatives failed.
- Split it into `ordinary_ai`, `ordinary_exchange`, and `ordinary_global`.
- Retest OpenAI/Codex and GitHub through non-SG ordinary candidates before accepting SG as fallback.

If TLS connects then times out:

- Recheck the upstream protocol. A Shadowsocks node mis-modeled as SOCKS often behaves like this.
- Inspect `ProtoExtra` for method fields.
- Generate the correct sing-box outbound type and retest.

If the proxy works in curl but not in an app:

- Check whether the app uses system proxy, its own proxy settings, or TUN-only traffic.
- Restart the app after system proxy changes.
- If the app has proxy settings, set it to the unified local entrypoint.
- Use TUN only after explicit approval.

If Codex or another app reports local connection refused:

- Extract the port from the error if present.
- Check whether that port is actually listening.
- If it is not listening, treat the symptom as a local endpoint mismatch.
- Use a proven live listener for emergency recovery, then repair or restore the intended smart-split listener.

If 10809 is configured but not listening:

- Do not assume HTTP proxy is available.
- Test whether the live mixed port supports HTTP CONNECT.
- If it does, HTTP_PROXY/HTTPS_PROXY can point to that mixed port.

If macOS shell and GUI disagree:

- Shell variables come from startup files.
- GUI variables come from `launchctl setenv` and already-running apps may need restart.
- System proxy comes from network services and may not appear in environment variables.

## 8. Final Report Shape

Final answer or handoff must include:

- Unified local entrypoint.
- Temporary recovery entrypoint if one was used, plus whether it remains active.
- Whether system proxy, terminal env, GUI env, TUN, or app-level proxy was used.
- Exact bucket table.
- Actual current node chosen for each selector group.
- Commands/checks that passed.
- Backup paths for edited configs.
- App restart/readback status for GUI/Electron apps affected by proxy changes.
- A warning about the one setting the user must keep stable, such as the selected residential node.
