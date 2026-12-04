"""Stickman Finance test render (user, 2026-12-04): plan ONE sample finance race video and verify the rendered MP4.

Nothing here touches history/used-topics.json or Google Drive: the sample sits on a future 2099 slot, and the workflow
(.github/workflows/finance-test-render.yml) uploads it as the artifact "finance-test-render" — never "daily-video-N", so the
Drive delivery Apps Script never picks it up.

  python3 scripts/finance-test-render.py plan [--layout rope-climb-race]   → scripts.json with that one video (19–20 s)
  python3 scripts/finance-test-render.py verify output/<id>.mp4           → checks the file, writes output/finance-test/
"""
import argparse
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
_spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "auto-generate-daily.py")
gen = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gen)
import race_studio as rs  # noqa: E402

OUT = ROOT / "output" / "finance-test"
SECONDS = rs.TARGET_SECONDS  # the requested 19–20 s
LUFS, LUFS_TOL, PEAK_MAX = -14.0, 1.0, -1.0


def plan(layout):
    for k in range(200):
        got = gen.race_video([], f"20991201-{(k % 6) * 4:02d}", [layout], extra=k)
        if got and SECONDS[0] <= got[0]["race"]["seconds"] <= SECONDS[1]:
            video, res, _ = got
            assert gen.passed(res), res
            (ROOT / "scripts.json").write_text(json.dumps({"videos": [video]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            OUT.mkdir(parents=True, exist_ok=True)
            (OUT / "plan.json").write_text(json.dumps(video, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            r = video["race"]
            print(f"planned {video['id']} · {layout} · {r['seconds']} s · {[x['name'] for x in r['racers']]} · \"{r['header']}\" → \"{r['end_prompt']}\"")
            print(f"title: {video['upload_meta']['title']}")
            return 0
    print(f"no {layout} sample in {SECONDS} s passed the gate")
    return 1


def probe(mp4):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(mp4)], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def loudness(mp4):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(mp4), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    summary = err[err.rfind("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary).group(1))
    peak = float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary).group(1))
    return i, peak


def frame(mp4, t, name):
    """One still at t seconds, or the very last frame when t is None: decode the final 3 s and keep the last picture
    (-update 1 rewrites the PNG on every frame). The first test render (2026-12-04) seeked to duration - 0.1 s, landed past
    the last video frame (the container runs a little longer than the video) and wrote nothing — and ffmpeg still exits 0
    then, so a missing still is reported as a failure. Returns the path, or None when no still was written."""
    path = OUT / name
    path.unlink(missing_ok=True)
    pick = ["-sseof", "-3", "-i", str(mp4)] if t is None else ["-ss", f"{t:.3f}", "-i", str(mp4), "-frames:v", "1"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *pick, "-update", "1", str(path)], check=True)
    return path if path.exists() and path.stat().st_size else None


def verify(mp4):
    mp4 = Path(mp4)
    OUT.mkdir(parents=True, exist_ok=True)
    video = json.loads((OUT / "plan.json").read_text(encoding="utf-8"))
    r = video["race"]
    info = probe(mp4)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    dur = float(info["format"]["duration"])
    num, den = (int(x) for x in v["avg_frame_rate"].split("/"))
    lufs, peak = loudness(mp4) if a else (None, None)
    fails = []
    if (v["width"], v["height"]) != (1080, 1920):
        fails.append(f"size {v['width']}x{v['height']} (want 1080x1920)")
    if v.get("codec_name") != "h264" or v.get("pix_fmt") != "yuv420p":
        fails.append(f"codec / pixel format {v.get('codec_name')} / {v.get('pix_fmt')} (want h264 / yuv420p)")
    if v.get("color_primaries") not in ("bt709", None) or v.get("color_space") not in ("bt709", None):
        fails.append(f"colour {v.get('color_primaries')} / {v.get('color_space')} (want bt709)")
    if abs(num / den - 60) > 0.01:
        fails.append(f"{num / den:.2f} fps (want 60)")
    if not (SECONDS[0] - 0.05 <= dur <= SECONDS[1] + 0.05) or not (rs.SECONDS[0] <= dur <= rs.SECONDS[1]):
        fails.append(f"duration {dur:.2f} s (want 19–20 s, inside the 18–23 s gate)")
    if a is None:
        fails.append("no audio stream")
    elif abs(lufs - LUFS) > LUFS_TOL or peak > PEAK_MAX:
        fails.append(f"loudness {lufs:.1f} LUFS / peak {peak:.1f} dBFS (want {LUFS:.0f} ± {LUFS_TOL:.0f} LUFS, peak ≤ {PEAK_MAX:.0f} dBFS)")
    # stills for the reviewer: frame 0 (mid-action hook: every racer + dollar counter + bet), each fail close-up, the finish
    # and the last frame (the 0.9 s comment-trigger question that loops back into frame 0)
    shots = [(0.0, "00-frame0.png"), (0.1, "01-motion.png")]
    shots += [(x["out"] + 0.3, f"{10 + k:02d}-fail-{rs.slug(x['name'])}.png") for k, x in enumerate(sorted((x for x in r["racers"] if "out" in x), key=lambda x: x["out"]))]
    shots += [(e["at"] + 0.4, f"{20 + k:02d}-{rs.slug(e['card'])}.png") for k, e in enumerate(r.get("events", []))]
    shots += [(r["finish"] + 0.5, "30-finish.png"), (None, "40-last-frame-prompt.png")]
    got = [(name, frame(mp4, t, name)) for t, name in shots]
    stills = [p.name for _, p in got if p]
    fails += [f"no still written for {name}" for name, p in got if p is None]
    report = {"video_id": video["id"], "layout": r["layout"], "racers": [x["name"] for x in r["racers"]], "header": r["header"],
              "end_prompt": r["end_prompt"], "prompt_hold_s": round(r["seconds"] - r["prompt_at"], 2), "title": video["upload_meta"]["title"],
              "duration_s": round(dur, 3), "size": f"{v['width']}x{v['height']}", "fps": round(num / den, 3), "codec": v.get("codec_name"),
              "pix_fmt": v.get("pix_fmt"), "color": [v.get("color_primaries"), v.get("color_transfer"), v.get("color_space")],
              "integrated_lufs": lufs, "true_peak_dbfs": peak, "music": r.get("music"), "stills": stills, "failures": fails,
              "status": "passed" if not fails else "failed"}
    (OUT / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    summary = __import__("os").environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(f"### Stickman Finance test render — {report['status']}\n\n| | |\n|---|---|\n"
                     + "".join(f"| {k} | {report[k]} |\n" for k in ("video_id", "title", "layout", "racers", "header", "end_prompt", "prompt_hold_s",
                                                                       "duration_s", "size", "fps", "pix_fmt", "color", "integrated_lufs", "true_peak_dbfs"))
                     + ("\n**Failures:** " + "; ".join(fails) + "\n" if fails else "") + "\n")
    return 1 if fails else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("step", choices=["plan", "verify"])
    ap.add_argument("mp4", nargs="?")
    ap.add_argument("--layout", default="rope-climb-race", choices=rs.LAYOUTS)
    a = ap.parse_args()
    sys.exit(plan(a.layout) if a.step == "plan" else verify(a.mp4))
