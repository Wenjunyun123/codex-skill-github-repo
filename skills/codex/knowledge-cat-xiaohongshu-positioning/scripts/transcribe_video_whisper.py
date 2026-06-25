#!/usr/bin/env python3
"""Create Whisper subtitles for course videos.

This script prefers faster-whisper when available. If it is not installed, it
uses whisper.cpp when configured or discoverable, then falls back to the OpenAI
Whisper CLI command named `whisper`.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
from pathlib import Path
from typing import Optional


DEFAULT_WHISPER_CPP = Path(
    "/Users/fengjiao/Desktop/cc/jiuri_whisper/tools/whisper.cpp-v1.5.4/main"
)
DEFAULT_WHISPER_CPP_MODEL = Path(
    "/Users/fengjiao/Desktop/cc/jiuri_whisper/models/ggml-base.bin"
)


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def extract_audio(video: Path, audio: Path) -> None:
    audio.parent.mkdir(parents=True, exist_ok=True)
    run([
        "ffmpeg",
        "-y",
        "-i",
        str(video),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-b:a",
        "64k",
        str(audio),
    ])


def transcribe_fast_whisper(audio: Path, output_vtt: Path, model: str, language: str) -> bool:
    try:
        from faster_whisper import WhisperModel
    except Exception:
        return False

    output_vtt.parent.mkdir(parents=True, exist_ok=True)
    whisper = WhisperModel(model, device="cpu", compute_type="int8")
    segments, _ = whisper.transcribe(str(audio), language=language, vad_filter=True)

    with output_vtt.open("w", encoding="utf-8") as file:
        file.write("WEBVTT\n\n")
        for segment in segments:
            file.write(f"{fmt(segment.start)} --> {fmt(segment.end)}\n")
            file.write(segment.text.strip() + "\n\n")
    return True


def transcribe_cli(audio: Path, output_dir: Path, model: str, language: str) -> Path:
    if not shutil.which("whisper"):
        raise RuntimeError(
            "No Whisper runtime found. Install faster-whisper or OpenAI Whisper CLI first."
        )
    output_dir.mkdir(parents=True, exist_ok=True)
    run([
        "whisper",
        str(audio),
        "--model",
        model,
        "--language",
        language,
        "--output_format",
        "vtt",
        "--output_dir",
        str(output_dir),
    ])
    return output_dir / f"{audio.stem}.vtt"


def transcribe_whisper_cpp(
    audio: Path,
    output_base: Path,
    whisper_cpp: Optional[Path],
    whisper_cpp_model: Optional[Path],
    language: str,
    threads: int,
) -> bool:
    binary = whisper_cpp or (DEFAULT_WHISPER_CPP if DEFAULT_WHISPER_CPP.exists() else None)
    model = whisper_cpp_model or (
        DEFAULT_WHISPER_CPP_MODEL if DEFAULT_WHISPER_CPP_MODEL.exists() else None
    )
    if not binary or not model or not binary.exists() or not model.exists():
        return False

    run([
        str(binary),
        "-m",
        str(model),
        "-f",
        str(audio),
        "-l",
        language,
        "-ovtt",
        "-otxt",
        "-of",
        str(output_base),
        "-t",
        str(threads),
        "-pp",
    ])
    return True


def fmt(seconds: float) -> str:
    millis = int(round(seconds * 1000))
    hours, rem = divmod(millis, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d}.{millis:03d}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path)
    parser.add_argument("-o", "--output-dir", type=Path, default=Path("transcripts"))
    parser.add_argument("--model", default="base")
    parser.add_argument("--language", default="zh")
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--whisper-cpp", type=Path)
    parser.add_argument("--whisper-cpp-model", type=Path)
    args = parser.parse_args()

    args.output_dir.mkdir(parents=True, exist_ok=True)
    audio = args.output_dir / f"{args.video.stem}.wav"
    output_vtt = args.output_dir / f"{args.video.stem}.vtt"
    output_base = args.output_dir / args.video.stem

    extract_audio(args.video, audio)
    if not transcribe_fast_whisper(audio, output_vtt, args.model, args.language):
        if transcribe_whisper_cpp(
            audio,
            output_base,
            args.whisper_cpp,
            args.whisper_cpp_model,
            args.language,
            args.threads,
        ):
            output_vtt = output_base.with_suffix(".vtt")
        else:
            output_vtt = transcribe_cli(audio, args.output_dir, args.model, args.language)

    print(output_vtt)


if __name__ == "__main__":
    main()
