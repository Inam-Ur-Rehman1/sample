"""Import an externally generated voiceover clip (e.g. ElevenLabs via the Claude connector) into the pipeline.
  python scripts/import-voice.py <video-id> <scene-number> <url-or-file> [provider-label] --plan <elevenlabs-plan>
Licensed narration only: --plan is the plan of the ElevenLabs account that voiced the clip (the connector's
account_get_usage "tier", e.g. starter). A free plan has no commercial licence and is refused.
Trims dead air, computes word timings, saves public/voiceovers/<id>-s<n>.mp3 and updates manifest.json.
generate-voice.py keeps imported clips as long as the scene text is unchanged and the clip carries the licence."""
import argparse, hashlib, json, os, sys, tempfile, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voice_align import trim_and_time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument("video_id"); ap.add_argument("scene", type=int); ap.add_argument("src")
ap.add_argument("label", nargs="?", default="elevenlabs:connector")
ap.add_argument("--plan", required=True, help="paid ElevenLabs plan that voiced the clip (starter, creator, pro, …)")
a = ap.parse_args()
plan = a.plan.strip().lower()
if not plan or plan.startswith("free"):
    sys.exit("✗ refused: free-plan ElevenLabs audio has no commercial licence — voice the line on the paid account")
vid, n, src, label = a.video_id, a.scene, a.src, a.label
data = json.load(open(os.path.join(ROOT, "scripts.json"), encoding="utf-8"))
video = next(v for v in data["videos"] if v["id"] == vid)
text = video["scenes"][n - 1]["text"]
mpath = os.path.join(ROOT, "public", "voiceovers", "manifest.json")
man = json.load(open(mpath, encoding="utf-8")) if os.path.exists(mpath) else {}
with tempfile.TemporaryDirectory() as tmp:
    raw = os.path.join(tmp, "in.mp3")
    if src.startswith("http"): urllib.request.urlretrieve(src, raw)
    else: raw = src
    fname = f"{vid}-s{n}.mp3"
    dur, starts = trim_and_time(raw, os.path.join(ROOT, "public", "voiceovers", fname), text)
entry = man.setdefault(vid, {"total": 0, "scenes": []})
while len(entry["scenes"]) < len(video["scenes"]): entry["scenes"].append(None)
entry["scenes"][n - 1] = {"file": f"voiceovers/{fname}", "duration": dur, "words": starts, "text": text,
                          "hash": hashlib.sha1(f"{label}|{text}".encode()).hexdigest()[:12], "provider": label,
                          "licence": f"commercial:{plan}", "licensed_on": time.strftime("%Y-%m-%d", time.gmtime())}
json.dump(man, open(mpath, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(f"{vid} s{n}: {dur:.2f}s  words at {starts}  [commercial:{plan}]")
