#!/usr/bin/env python3
"""Frame-0 audit for race videos (CLAUDE.md "9:16 eye-tracking layout", user 2026-12-03).

Makes sample race videos for every layout (future 2099 slots: nothing is written to history, nothing goes to Drive),
renders frame 0, 0.1 s and 0.5 s of each, and checks the pixels of what a viewer sees on the first frame:
  Zone B (y 420–1280)  the subject fills it: at most 40 % of its 40 px cells are empty (featureless: luma range < 0.04
                       inside the cell after a 4 px box blur that removes the film grain, whatever the brightness), and
                       at most 40 % are empty black (featureless + mean luma < 0.08)
  Zone A (y 200–380)   the HUD is already on screen at frame 0 (bright text pixels) and every bright pixel sits in x 120–920
  Zone C (y 1300–1520) nothing bright outside x 120–920
  no fade-in           frame 0 is as bright as 0.5 s (≥ 90 % of its mean luma)
  mid-motion           Zone B already moves between frame 0 and 0.1 s (≥ 0.2 % of its pixels change)
Contact sheet with the zone guides: output/race-audit/frame0.png. Exit code 1 if any sample fails.

Usage: python3 scripts/audit-race-frame0.py [--seeds N]      (default 2 seeds × 4 layouts)
"""
import argparse
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "output" / "race-audit"
ZONE = {"A": (200, 380), "B": (420, 1280), "C": (1300, 1520)}
COL = (120, 920)
CELL, FLAT, BLACK, MAX_EMPTY = 40, 0.04, 0.08, 0.40
BRIGHT = 0.9
SECS = ("0", "0.1", "0.5")

sys.path.insert(0, str(ROOT / "scripts"))
import race_studio as rs  # noqa: E402


def generator():
    spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "auto-generate-daily.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    return gen


def samples(seeds):
    gen = generator()
    vids = []
    for k in range(seeds):
        for n, layout in enumerate(rs.LAYOUTS):
            video, res, _ = gen.race_video([], f"20990102-{(n * 4) % 24:02d}", [layout], extra=k)
            assert gen.passed(res), (layout, k, res)
            vids.append(video)
    return vids


def luma(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32) / 255
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def cells(band):
    # 4×4 box average first: the 3–4 % film grain is per-pixel noise, so it never counts as detail
    band = band[: band.shape[0] // 4 * 4, : band.shape[1] // 4 * 4]
    band = band.reshape(band.shape[0] // 4, 4, band.shape[1] // 4, 4).mean((1, 3))
    n = CELL // 4
    h, w = band.shape[0] // n, band.shape[1] // n
    c = band[: h * n, : w * n].reshape(h, n, w, n).transpose(0, 2, 1, 3).reshape(h, w, -1)
    flat = (c.max(-1) - c.min(-1)) < FLAT
    return flat.mean(), (flat & (c.mean(-1) < BLACK)).mean()


def outside_col(band):
    xs = np.nonzero(band > BRIGHT)[1]
    return int(((xs < COL[0]) | (xs > COL[1])).sum()), int(len(xs))


def audit(vid, still):
    L0, L1, L5 = (luma(still(vid, s)) for s in SECS)
    empty, black = cells(L0[ZONE["B"][0]:ZONE["B"][1]])
    a_out, a_n = outside_col(L0[ZONE["A"][0]:ZONE["A"][1]])
    c_out, _ = outside_col(L0[ZONE["C"][0]:ZONE["C"][1]])
    fade = L0.mean() / max(1e-6, L5.mean())
    B0, B1 = L0[ZONE["B"][0]:ZONE["B"][1]], L1[ZONE["B"][0]:ZONE["B"][1]]
    moving = float((np.abs(B0 - B1) > 0.02).mean())
    fails = []
    if empty > MAX_EMPTY:
        fails.append(f"Zone B {empty:.0%} empty (> {MAX_EMPTY:.0%})")
    if black > MAX_EMPTY:
        fails.append(f"Zone B {black:.0%} empty black (> {MAX_EMPTY:.0%})")
    if a_n < 400:
        fails.append("no HUD text in Zone A at frame 0")
    if a_out or c_out:
        fails.append(f"bright pixels outside x {COL[0]}–{COL[1]} (Zone A {a_out}, Zone C {c_out})")
    if fade < 0.9:
        fails.append(f"frame 0 is {fade:.0%} as bright as 0.5 s (fade-in?)")
    if moving < 0.002:
        fails.append(f"Zone B static over the first 0.1 s ({moving:.2%} changed)")
    return {"id": vid["id"], "layout": vid["race"]["layout"], "racers": len(vid["race"]["racers"]), "empty": empty,
            "black": black, "fade": fade, "moving": moving, "fails": fails}


def sheet(rows, still):
    w, h = 270, 480
    img = Image.new("RGB", (w * len(rows), h), "black")
    for i, r in enumerate(rows):
        im = Image.open(still({"id": r["id"]}, "0")).convert("RGB")
        d = ImageDraw.Draw(im)
        for name, (a, b) in ZONE.items():
            col = {"A": (56, 189, 248), "B": (250, 204, 21), "C": (239, 68, 68)}[name]
            d.rectangle([COL[0], a, COL[1], b], outline=col, width=4)
            d.text((COL[0] + 8, a + 6), f"ZONE {name}", fill=col)
        d.text((COL[0] + 8, ZONE["B"][1] - 26), f"empty {r['empty']:.0%}", fill=(250, 204, 21))
        img.paste(im.resize((w, h)), (i * w, 0))
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / "frame0.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=2)
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    vids = samples(args.seeds)
    js = OUT / "samples.json"
    js.write_text(json.dumps({"videos": vids}, indent=1))
    jobs = [f"{v['id']}={','.join(SECS)}" for v in vids]
    subprocess.run(["node", "scripts/render-stills.mjs", "--json", str(js), *jobs], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    still = lambda v, s: ROOT / "output" / "stills" / f"{v['id']}-{s}s.png"  # noqa: E731
    rows = [audit(v, still) for v in vids]
    for r in rows:
        print(f"{'FAIL' if r['fails'] else 'ok  '} {r['layout']:<22} {r['racers']} racers  Zone B empty {r['empty']:4.0%}"
              f" (black {r['black']:3.0%})  frame-0 brightness {r['fade']:4.0%}  moving {r['moving']:5.1%}  {'; '.join(r['fails'])}")
    sheet(rows, still)
    print(f"contact sheet: {OUT / 'frame0.png'}")
    bad = [r for r in rows if r["fails"]]
    print(f"{len(rows) - len(bad)}/{len(rows)} samples pass the frame-0 audit")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
