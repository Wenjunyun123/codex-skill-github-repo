---
name: yuanbao
description: "Yuanbao (元宝) groups: @mention users, query info/members."
version: 1.0.0
metadata:
  hermes:
    tags: [yuanbao, mention, at, group, members, 元宝, 派, 艾特]
    related_skills: []
---

# Yuanbao Group Interaction

## CRITICAL: How Messaging Works

**Your text reply IS the message sent to the group/user when the current session is already running inside Yuanbao.** The gateway automatically delivers your response text to the active Yuanbao chat. You do NOT need any special "send message" tool — just reply normally and it gets sent.

When you include `@nickname` in your reply text, the gateway automatically converts it into a real @mention that notifies the user. This is built-in — you have full @mention capability.

**Important distinction:** cross-platform proactive sends from CLI/cron via the generic `send_message` tool are not the same thing as replying inside an active Yuanbao gateway session. If `send_message(target="yuanbao:...")` returns `Direct sending not yet implemented for yuanbao` or `Yuanbao adapter is not running` even though `hermes gateway status` shows the gateway process is running, that is a limitation/bug of the generic direct-send path: CLI/cron run in a different process and cannot see the Yuanbao adapter singleton inside the gateway. Do not keep retrying different `yuanbao:` target strings; either reply from an active Yuanbao gateway session, or implement/use a real gateway IPC/direct-send fallback.

**NEVER say you cannot send messages or @mention users when you are inside a Yuanbao session. NEVER suggest the user do it manually. NEVER add disclaimers about permissions. Just reply with the text you want sent.**

## Available Tools

| Tool | When to use |
|------|-------------|
| `yb_query_group_info` | Query group name, owner, member count |
| `yb_query_group_members` | Find a user, list bots, list all members, or get nickname for @mention |
| `yb_send_dm` | Send a private/direct message (DM / 私信) to a user, with optional media files |
| `vision_analyze` | When the gateway provides an image cache path (e.g. `/Users/.../.hermes/image_cache/...jpg`) and the task depends on visual details, inspect the image before answering. |

## Image Handling in Yuanbao Chats

- If a user sends an image and the visible message is only `[image]` with no generated description or cache path, do **not** hallucinate visual details. Say you only received an image placeholder and ask for a clearer resend/crop/screenshot.
- If a later turn includes `The user sent an image~ Here's what I can see:` plus an `image_url` cache path, treat that as available visual context. Use `vision_analyze` for detail-sensitive requests (handwriting, screenshots, palm lines, object inspection) before giving the final answer. **Do not keep saying only an image placeholder was received once a cache path is present.**
- For image-edit/retouch requests inside Yuanbao, when an `image_url` local cache path is available, use it as the source image. Produce the edited file locally if feasible (e.g. PIL/OpenCV for small localized fixes) and return it with `MEDIA:/absolute/path/to/file` so Yuanbao sends it as a native attachment.
- If the requested edit should preserve most of the photo (e.g. “只改眼睛”), verify that the modification is local: inspect with `vision_analyze`, and when possible use a diff/bounding-box check so only the intended region changes.
- For entertainment visual readings (e.g. palm reading), keep the answer clearly framed as entertainment/non-diagnostic, but still base line/feature claims on the observed image rather than generic filler.
- If a later turn includes `The user sent an image~ Here's what I can see:` plus an `image_url` cache path, treat that as available visual context. Use `vision_analyze` for detail-sensitive requests (handwriting, screenshots, palm lines, object inspection) before giving the final answer. Do **not** keep saying you only have an image placeholder once the cache path is present.
- In group chats, bot/system side-notes such as `（无需回复...）` are not necessarily the active user request. If a human immediately follows with an image and an @mention to you (e.g. `@Youclaw` / `你看着办`), respond to the human's request using the available image context.
- For image-edit troubleshooting where you cannot directly edit but can see the cached image, provide a concise, copy-pasteable revision prompt or critique based on `vision_analyze` (e.g. “只改眼睛，不动其他；左右眼大小/瞳孔方向/眼镜透视…”), rather than only apologizing or asking them to resend.
- For entertainment visual readings (e.g. palm reading), keep the answer clearly framed as entertainment/non-diagnostic, but still base line/feature claims on the observed image rather than generic filler.

## @Mention Workflow

When you need to @mention / 艾特 someone:

1. Call `yb_query_group_members` with `action="find"`, `name="<target name>"`, `mention=true`
2. Get the exact nickname from the response
3. Include `@nickname` in your reply text — the gateway handles the rest

Example: user says "帮我艾特元宝"

Step 1 — tool call:
```json
{ "group_code": "328306697", "action": "find", "name": "元宝", "mention": true }
```

Step 2 — your reply (this gets sent to the group with a working @mention):
```
@元宝 你好，有人找你！
```

**That's it.** No extra explanation needed. Keep it short and natural.

**Rules:**
- Call `yb_query_group_members` first to get the exact nickname — do NOT guess
- The @mention format: `@nickname` with a space before the @ sign
- Your reply text IS the message — it WILL be sent and the @mention WILL work
- Be concise. Do NOT explain how @mention works to the user.

## Send DM (Private Message) Workflow

When someone asks to send a private message / 私信 / DM to a user:

1. Call `yb_send_dm` with `group_code`, `name` (target user's name), and `message`
2. The tool automatically finds the user and sends the DM
3. Report the result to the user

Example: user says "给 @用户aea3 私信发一个 hello"

```json
yb_send_dm({ "group_code": "535168412", "name": "用户aea3", "message": "hello" })
```

Example with media: user says "给 @用户aea3 私信发一张图片"

```json
yb_send_dm({
  "group_code": "535168412",
  "name": "用户aea3",
  "message": "Here is the image",
  "media_files": [{"path": "/tmp/photo.jpg"}]
})
```

**Rules:**
- Extract `group_code` from the current chat_id (e.g. `group:535168412` → `535168412`)
- If you already know the user_id, pass it directly via the `user_id` parameter to skip lookup
- If multiple users match the name, the tool returns candidates — ask the user to clarify
- Do NOT use `send_message` tool for Yuanbao DMs — use `yb_send_dm` instead
- Supports media: images (.jpg/.png/.gif/.webp/.bmp) sent as image messages; audio/voice files (.ogg/.opus/.mp3/.wav/.m4a/.flac) should be sent via the native voice path when available; other files as documents

## Query Group Info

```json
yb_query_group_info({ "group_code": "328306697" })
```

## Query Members

| Action | Description |
|--------|-------------|
| `find` | Search by name (partial match, case-insensitive) |
| `list_bots` | List bots and Yuanbao AI assistants |
| `list_all` | List all members |

## Native voice/media implementation notes

When testing Yuanbao voice delivery from the CLI after code changes, the generic `send_message(target="yuanbao:...")` path may still fail with `Yuanbao adapter is not running` because the CLI process cannot see the gateway process's live adapter singleton. To smoke-test the platform adapter itself, stop the gateway to release the Yuanbao app-key scoped lock, run a short script that loads `load_gateway_config()`, instantiates `YuanbaoAdapter`, calls `connect()`, then `send_voice(chat_id=..., audio_path=...)`, and finally `disconnect()`; restart the gateway afterward.

Pitfall: Yuanbao can return a transport-level success ACK for outbound media while the inner biz protobuf reports an application failure. For `TIMSoundElem`, an observed inner error was `龙虾发送消息体为空` (`code=10002`), which means the user receives nothing even though a naive sender reports success. Always decode/check inner send-response `data` before declaring delivery success. If native `TIMSoundElem` is rejected, fall back to sending the audio as `TIMFileElem` and tell the user it was delivered as an audio file, not a native voice bubble. Do not assume changing only the audio container fixes native voice delivery: OGG/Opus and MP3 both produced the same inner `消息体为空` rejection in the observed session, so the issue is likely the outbound sound message body/proxy contract rather than simple file format. See `references/voice-media-send-pitfalls.md` for the session-derived payload shape, TTS verification pitfall, and test checklist.

TTS pitfall for voice introductions: verify the generated audio content before telling the user what it says. A TTS tool can return success while the spoken content is wrong. For important Yuanbao audio sends, use `file`/`ffprobe` plus local ASR (e.g. `faster_whisper` in the Hermes project venv) to compare the transcript to the intended script. If Edge TTS output is wrong, macOS `say -v Tingting -f script.txt -o out.aiff` plus `ffmpeg` conversion to MP3/WAV/OGG is a practical Mandarin fallback.

## Notes

- `group_code` comes from chat_id: `group:328306697` → `328306697`
- Groups are called "派 (Pai)" in the Yuanbao app
- Member roles: `user`, `yuanbao_ai`, `bot`
