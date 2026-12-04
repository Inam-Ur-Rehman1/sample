#!/usr/bin/env python3
"""9:16 safe-zone audit for every viral metaphor (and every dark-psych tactic).

Renders each variant in debug mode (characters draw a pure-red body box, captions / labels / titles a pure-green text box,
the scene clip is switched off so overflow is visible) at the riskiest frames: the opening camera move, the first caption,
mid-contrast, the payoff punch and the end card. Fails if any box leaves the platform safe window:
  text        x 140–940, y 190–1560 (≤ 800 px wide, centred)
  characters  x ≤ 940,   y 190–1560
Also flags bright scene pixels above y 190 / below y 1560. Contact sheets with the guides: output/safe-audit/.

Usage: python3 scripts/audit-safe-zones.py [variant-id ...]
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "output/safe-audit"
SAFE = {"top": 190, "bottom": 1560, "left": 140, "right": 940}
SECS = ["0", "0.1", "3", "11", "16.8", "17.6", "21.6"]  # payoff at 16.5 s, COACHFLOW sting 20.8–21.7 s


def scenes(c1, c2, c3):
    return [
        {"text": "a", "caption": c1, "day_start": 1, "day_end": 22, "duration": 7.0},
        {"text": "b", "caption": c2, "day_start": 23, "day_end": 95, "duration": 9.5},
        {"text": "c", "caption": c3, "day_start": 96, "day_end": 100, "duration": 3.5, "hold": 0.8},
    ]


def v(id, template, intro, palette, punch, caps, **kw):
    return {"id": f"audit-{id}", "template": template, "intro": intro, "palette": palette, "punchline": punch, "voice": "none",
            "debug_safe": True, "audio": "cinematic-rise.mp3", "end_card": "COACHFLOW", "scenes": scenes(*caps), **kw}


SPLIT_CAPS = ("Your brain underestimates every road.", "One swing a day outlasts a perfect map.", "x")
VARIANTS = [
    v("stone-wheel", "day-1-to-100", "push-in", "cool-cyan", ["PLANS DON'T DIG.", "REPS DO."], SPLIT_CAPS, metaphor="stone-wheel",
      title="ANALYSIS PARALYSIS", top_label="DOER", bottom_label="OVERTHINKER"),
    v("brick-staircase", "day-1-to-100", "pull-back", "crimson", ["PACING ISN'T", "CLIMBING."], SPLIT_CAPS, metaphor="brick-staircase",
      title="THE PROGRESS PRINCIPLE", top_label="BUILDER", bottom_label="WAITER"),
    v("mountain-tunnel", "day-1-to-100", "rise", "emerald", ["MAPS DON'T DIG.", "SWINGS DO."], SPLIT_CAPS, metaphor="mountain-tunnel",
      title="THE PLANNING FALLACY", top_label="ACTION", bottom_label="OVER-PLANNING"),
    v("bridge-gap", "day-1-to-100", "drift-left", "silver-blue", ["THE GAP STAYS.", "PLANKS CROSS IT."], SPLIT_CAPS, metaphor="bridge-gap",
      title="LOSS AVERSION", top_label="BUILDER", bottom_label="HESITATOR"),
    v("maze-breakthrough", "day-1-to-100", "drift-right", "warm-amber", ["CIRCLES FEEL SAFE.", "WALLS FALL."], SPLIT_CAPS, metaphor="maze-breakthrough",
      title="CHOICE OVERLOAD", top_label="DECIDER", bottom_label="ANALYZER"),
    v("block-stack", "side-by-side-stack", "push-in", "emerald", ["MESSY STILL", "STACKS UP."],
      ("One bad day isn't a ruined week.", "Messy blocks still reach the line.", "x"), metaphor="block-stack",
      title="ALL-OR-NOTHING THINKING", left_label="ALL OR NOTHING", right_label="SOMETHING DAILY"),
    v("balance-scale", "side-by-side-stack", "rise", "warm-amber", ["EXCUSES WEIGH A LOT.", "HABITS WEIGH MORE."],
      ("Excuses feel light. They pile up.", "One habit a day tips the scale.", "x"), metaphor="balance-scale",
      title="PRESENT BIAS", left_label="EXCUSES", right_label="DAILY HABITS"),
    v("rolling-timeline", "timeline-evolution", "push-in", "silver-blue", ["SLOW AT FIRST.", "UNSTOPPABLE LATER."],
      ("Day 1 always feels heavy.", "Weeks soften it. Months roll it.", "x"), metaphor="rolling-timeline", title="THE COMPOUND EFFECT"),
    v("seed-growth", "timeline-evolution", "drift-left", "emerald", ["WATER IT DAILY.", "HARVEST LATER."],
      ("Nothing shows for weeks.", "Roots grow before anything you can see.", "x"), metaphor="seed-growth", title="HABIT AUTOMATICITY",
      rows=["DAY 1", "DAY 21", "DAY 66", "DAY 100"]),
    v("tension-silence", "dark-psych-breakdown", "drift-right", "crimson", ["SILENCE ISN'T PEACE.", "IT'S LEVERAGE."],
      ("Silence used as a weapon.", "Name it calmly, then stop chasing.", "x"), metaphor="tension-line", tactic="silence",
      title="STONEWALLING", top_label="THE SILENCE", bottom_label="YOUR MOVE"),
    v("tension-pressure", "dark-psych-breakdown", "push-in", "cool-cyan", ["URGENCY IS A TOOL.", "TIME IS YOURS."],
      ("Why they rush your answer.", "Slow the room down. Ask for a day.", "x"), metaphor="tension-line", tactic="pressure",
      title="FALSE URGENCY", top_label="THE RUSH", bottom_label="YOUR PACE"),
    v("tension-loom", "dark-psych-breakdown", "rise", "silver-blue", ["DOUBT IS THE GOAL.", "NOTES ARE PROOF."],
      ("They rewrite what you saw.", "Write it down. Trust the record.", "x"), metaphor="tension-line", tactic="loom",
      title="GASLIGHTING", top_label="THE REWRITE", bottom_label="YOUR RECORD"),
    v("puppet-strings", "dark-psych-breakdown", "pull-back", "crimson", ["A GIFT WITH STRINGS", "IS A LEASH."],
      ("The favor you never asked for.", "Thank them. Owe them nothing.", "x"), metaphor="puppet-strings", tactic="loom",
      title="RECIPROCITY PRESSURE", top_label="THE FAVOR", bottom_label="YOUR CHOICE"),
]


def mask_violations(im, pred, allowed):
    px = im.load()
    w, h = im.size
    bad = []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b = px[x, y][:3]
            if pred(r, g, b) and not allowed(x, y):
                bad.append((x, y))
    return bad


def main():
    only = set(sys.argv[1:])
    variants = [x for x in VARIANTS if not only or x["id"] in only or x["id"].removeprefix("audit-") in only]
    OUT.mkdir(parents=True, exist_ok=True)
    spec = OUT / "variants.json"
    spec.write_text(json.dumps({"videos": variants}, indent=1))
    jobs = [f"{x['id']}={','.join(SECS)}" for x in variants]
    subprocess.run(["node", "scripts/render-stills.mjs", "--json", str(spec), *jobs], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    is_red = lambda r, g, b: r > 200 and g < 70 and b < 70
    is_green = lambda r, g, b: g > 200 and r < 90 and b < 90
    char_ok = lambda x, y: 30 <= x <= SAFE["right"] + 2 and SAFE["top"] - 2 <= y <= SAFE["bottom"] + 2
    text_ok = lambda x, y: SAFE["left"] - 3 <= x <= SAFE["right"] + 3 and SAFE["top"] - 3 <= y <= SAFE["bottom"] + 3
    report, failed = [], 0
    for x in variants:
        frames = []
        for s in SECS:
            path = ROOT / f"output/stills/{x['id']}-{s}s.png"
            im = Image.open(path).convert("RGB")
            chars = mask_violations(im, is_red, char_ok)
            texts = mask_violations(im, is_green, text_ok)
            band = [im.getpixel((xx, yy)) for yy in list(range(0, SAFE["top"] - 6, 3)) + list(range(SAFE["bottom"] + 6, 1920, 3)) for xx in range(0, 1080, 3)]
            bright = sum(1 for p in band if max(p) > 140 and not is_red(*p) and not is_green(*p))
            ok = not chars and not texts and bright == 0
            failed += 0 if ok else 1
            frames.append({"sec": s, "ok": ok, "character_px_outside": len(chars), "text_px_outside": len(texts), "bright_band_px": bright,
                           "examples": (chars[:3] + texts[:3])})
            # guide overlay for the contact sheet
            d = ImageDraw.Draw(im)
            for yy in (SAFE["top"], SAFE["bottom"]):
                d.line([(0, yy), (1080, yy)], fill=(0, 200, 255), width=4)
            for xx in (SAFE["left"], SAFE["right"]):
                d.line([(xx, 0), (xx, 1920)], fill=(0, 200, 255), width=4)
            im.thumbnail((270, 480))
            frames[-1]["thumb"] = im
        sheet = Image.new("RGB", (len(frames) * 276, 480), (40, 40, 40))
        for i, fr in enumerate(frames):
            sheet.paste(fr.pop("thumb"), (i * 276, 0))
        sheet.save(OUT / f"{x['id']}.png")
        status = "PASS" if all(fr["ok"] for fr in frames) else "FAIL"
        print(f"{status}  {x['id']:<28} " + "  ".join(f"{fr['sec']}s:{'ok' if fr['ok'] else 'x'}" for fr in frames))
        for fr in frames:
            if not fr["ok"]:
                print(f"      {fr['sec']}s  characters outside: {fr['character_px_outside']}  text outside: {fr['text_px_outside']}  bright band px: {fr['bright_band_px']}  e.g. {fr['examples']}")
        report.append({"id": x["id"], "status": status, "frames": frames})
    (OUT / "report.json").write_text(json.dumps(report, indent=1))
    print(f"\n{len(variants) - sum(1 for r in report if r['status'] == 'FAIL')}/{len(variants)} variants inside the safe window · sheets in {OUT.relative_to(ROOT)}/")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
