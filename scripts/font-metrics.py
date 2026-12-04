#!/usr/bin/env python3
"""Write the advance widths (in em) of the caption font to src/templates/viral/inter-metrics.json.

The renderer (BigText) and the topic linter (auto-generate-daily.py) both read this table, so a caption that the
linter accepts is guaranteed to wrap to at most two balanced lines on screen. Re-run after changing the caption font.
"""
import json
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "public/fonts/inter-latin-800-normal.woff2"
OUT = ROOT / "src/templates/viral/inter-metrics.json"
CHARS = [chr(c) for c in range(32, 127)] + list("’‘“”—–…•→✓éèáàíóúñüöäç×")

font = TTFont(str(FONT))
upm = font["head"].unitsPerEm
cmap = font.getBestCmap()
hmtx = font["hmtx"]
widths = {}
for ch in CHARS:
    g = cmap.get(ord(ch))
    if g:
        widths[ch] = round(hmtx[g][0] / upm, 4)
OUT.write_text(json.dumps({"font": FONT.name, "weight": 800, "fallback": 0.62, "widths": widths}, ensure_ascii=False, indent=0) + "\n")
print(f"{len(widths)} glyph widths -> {OUT.relative_to(ROOT)}")
