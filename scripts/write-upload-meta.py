#!/usr/bin/env python3
"""Writes output/<video-id>.json (title / description / tags) next to every output/<video-id>.mp4 in scripts.json.

Runs in both GitHub workflows right after the render, so every MP4 that reaches Google Drive has a sidecar with
character-for-character the same base name for the owner's Google Apps Script uploader.
Usage: python3 scripts/write-upload-meta.py [--scripts scripts.json] [--out output]
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import upload_meta  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scripts", default=str(ROOT / "scripts.json"))
    ap.add_argument("--out", default=str(ROOT / "output"))
    a = ap.parse_args()
    videos = json.loads(Path(a.scripts).read_text(encoding="utf-8"))["videos"]
    bad = 0
    for v in videos:
        try:
            path = upload_meta.write(v, a.out)
        except ValueError as e:
            print(f"✗ {e}")
            bad += 1
            continue
        mp4 = Path(a.out) / f"{v['id']}.mp4"
        note = "" if mp4.exists() else "  (no matching .mp4 rendered yet)"
        print(f"✓ {path.name}  ←→  {mp4.name}{note}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
