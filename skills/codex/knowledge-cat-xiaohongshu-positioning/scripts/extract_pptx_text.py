#!/usr/bin/env python3
"""Extract text from a PPTX without third-party dependencies."""

from __future__ import annotations

import argparse
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path


NS = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}


def slide_number(name: str) -> int:
    match = re.search(r"slide(\d+)\.xml$", name)
    return int(match.group(1)) if match else 0


def extract_text(pptx: Path) -> str:
    lines = [f"# {pptx.name} PPT text", ""]
    with zipfile.ZipFile(pptx) as archive:
        slide_names = [
            name
            for name in archive.namelist()
            if re.match(r"ppt/slides/slide\d+\.xml$", name)
        ]
        slide_names.sort(key=slide_number)

        for name in slide_names:
            root = ET.fromstring(archive.read(name))
            texts = [
                node.text.strip()
                for node in root.findall(".//a:t", NS)
                if node.text and node.text.strip()
            ]
            lines.append(f"## Slide {slide_number(name)}")
            if texts:
                lines.extend(f"- {text}" for text in texts)
            else:
                lines.append("- [No extractable text]")
            lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("pptx", type=Path)
    parser.add_argument("-o", "--output", type=Path, required=True)
    args = parser.parse_args()

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(extract_text(args.pptx), encoding="utf-8")


if __name__ == "__main__":
    main()
