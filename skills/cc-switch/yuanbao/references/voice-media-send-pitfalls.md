# Yuanbao voice/media send pitfalls

Session-derived notes for debugging Yuanbao outbound media, especially audio/voice.

## False success on TIMSoundElem

A Yuanbao WebSocket send can return a transport-level ACK that looks successful while the inner biz protobuf reports an application error. Observed raw response for native `TIMSoundElem` voice send:

```python
{
  "head": {
    "cmd_type": 1,
    "cmd": "send_group_message",
    "seq_no": 2,
    "msg_id": "grp_1",
    "module": "yuanbao_openclaw_proxy",
    "need_ack": False,
    "status": 0,
  },
  "data": b"\x08\x92N\x12\x1b...",
}
```

Decoding the inner `data` protobuf yielded:

- field 1 code: `10002`
- field 2 message: `龙虾发送消息体为空`

So do not treat `head.status == 0` as sufficient success for send APIs. Decode/check inner `data` when present, and surface/fallback on application-level errors.

## Current behavior/workaround

For Yuanbao native voice sends:

1. Try native `send_voice()` / `TIMSoundElem` first.
2. If the inner error contains `消息体为空`, fall back to `send_document()` / `TIMFileElem` so the user receives the audio file rather than a silent drop.
3. Be transparent in user-facing status: if fallback happened, say the user received an audio file, not a native voice bubble.
4. Do not assume changing only the container fixes native voice. In the observed session, both OGG/Opus and MP3 produced the same inner `龙虾发送消息体为空` rejection for `TIMSoundElem`, suggesting the proxy rejects the message body shape rather than the audio file format alone.

## TTS/audio content verification pitfall

When the user asks for a spoken introduction or other content-specific voice message, verify the generated audio before sending or claiming success. Observed failure: Edge TTS returned `success=True` for a Chinese rose introduction, but local ASR transcribed the audio as essentially repeated “rose”, not the requested script. The user correctly reported that the voice did not match the described introduction.

Recommended quick verification:

```bash
file /path/to/audio.ogg
ffprobe -v error -show_entries format=duration,size -of default=noprint_wrappers=1 /path/to/audio.ogg
/Users/Dario/.hermes/hermes-agent/.venv/bin/python - <<'PY'
from faster_whisper import WhisperModel
p='/path/to/audio.ogg'
model=WhisperModel('tiny', device='cpu', compute_type='int8')
segments, info = model.transcribe(p, language='zh')
print('duration', info.duration)
print('transcript:', ''.join(seg.text for seg in segments))
PY
```

If TTS output is wrong, regenerate with another voice/provider. On Dario's macOS host, a reliable Mandarin fallback is:

```bash
say -v Tingting -f /tmp/script.txt -o /tmp/out.aiff
ffmpeg -y -i /tmp/out.aiff -vn -codec:a libmp3lame -b:a 128k /path/to/out.mp3
```

Then transcribe the converted file before sending.

## Testing pattern

Generic `send_message(target="yuanbao:...")` from CLI can fail with `Yuanbao adapter is not running` because it cannot access the gateway process's live Yuanbao adapter singleton. For platform adapter smoke tests:

1. Stop gateway to release the Yuanbao app-key/platform lock.
2. Run a short script that loads `load_gateway_config()`, instantiates `YuanbaoAdapter`, calls `connect()`, calls `send_voice(chat_id, audio_path)`, then `disconnect()`.
3. Restart gateway and verify logs show `✓ yuanbao connected` and `Gateway running with ... platform(s)`.

## Implementation checklist

- Add tests that simulate the inner error payload and assert it is treated as a failure.
- Add tests that verify `send_voice()` falls back to `send_document()` when native voice is rejected.
- Keep logs redacted; do not expose app keys, sign tokens, access keys, tickets, or cookies.
