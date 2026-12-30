#!/usr/bin/env python3
"""Rebuild the Noto Sans SC subset from every character used on Chinese pages."""

from __future__ import annotations

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[4]
API = Path(__file__).resolve().parents[1]
CORE = ROOT / "apps/mso-site/core/src/content"
FONT_OUT = API / "src/fonts/noto-sans-sc.woff2"

SOURCES = [
    CORE / "ui/zh.ts",
    CORE / "zh",
    CORE / "confirmation-email.ts",
    CORE / "locales.ts",
    CORE / "drafts.ts",
]


def collect_chars() -> set[str]:
    chars: set[str] = set()
    files: list[Path] = []
    for source in SOURCES:
        if source.is_dir():
            files.extend(sorted(source.rglob("*")))
        elif source.is_file():
            files.append(source)
    for path in files:
        if path.suffix not in {".ts", ".tsx", ".css"}:
            continue
        text = path.read_text(encoding="utf-8")
        chars.update(ch for ch in text if not ch.isspace() or ch == " ")
    # Always keep basic Latin, digits and common punctuation used beside Chinese copy.
    chars.update(chr(code) for code in range(0x20, 0x7F))
    chars.update("—–‘’“”…·•")
    return chars


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: subset-noto-sans-sc.py /path/to/NotoSansSC[wght].ttf", file=sys.stderr)
        return 2
    source = Path(sys.argv[1])
    chars = collect_chars()
    font = TTFont(source)
    if "fvar" in font:
        instantiateVariableFont(font, {"wght": 400}, inplace=True)
    options = Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.notdef_outline = True
    options.recommended_glyphs = True
    subsetter = Subsetter(options=options)
    subsetter.populate(text="".join(sorted(chars)))
    subsetter.subset(font)
    FONT_OUT.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(FONT_OUT)
    cmap = set(TTFont(FONT_OUT).getBestCmap())
    missing = [ch for ch in chars if ord(ch) not in cmap and not ch.isspace()]
    print(f"wrote {FONT_OUT} ({FONT_OUT.stat().st_size} bytes, {len(cmap)} codepoints)")
    if missing:
        print("missing after subset:", "".join(missing), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
