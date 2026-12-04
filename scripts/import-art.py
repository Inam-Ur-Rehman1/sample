"""Import externally generated artwork (e.g. made via the ElevenLabs connector) for one scene.
  python scripts/import-art.py <video-id> <scene-number> <url-or-file> [provider-label]
Saves public/art/art-<prompt-hash>-<provider>.png (the same cache name generate-art.py looks for),
so cloud builds reuse it without regenerating, and updates public/art/manifest.json (with the diptych seam)."""
import json, os, sys, tempfile, urllib.request
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art_prompts import scene_prompt, prompt_hash, find_seam

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "public", "art")
vid, n, src = sys.argv[1], int(sys.argv[2]), sys.argv[3]
label = (sys.argv[4] if len(sys.argv) > 4 else "elevenlabs").replace(":", "-")
data = json.load(open(os.path.join(ROOT, "scripts.json"), encoding="utf-8"))
video = next(v for v in data["videos"] if v["id"] == vid)
prompt = scene_prompt(video, video["scenes"][n - 1])
assert prompt, "this scene has no art prompt"
with tempfile.TemporaryDirectory() as tmp:
    path = os.path.join(tmp, "in")
    if src.startswith("http"): urllib.request.urlretrieve(src, path)
    else: path = src
    img = Image.open(path); img.load()
fname = f"art-{prompt_hash(prompt)}-{label}.png"
img = ImageOps.fit(img.convert("L"), (1080, 1920), Image.LANCZOS)
img = ImageOps.autocontrast(img, cutoff=0.5); img.convert("RGB").save(os.path.join(ART, fname), optimize=True)
mpath = os.path.join(ART, "manifest.json")
man = json.load(open(mpath)) if os.path.exists(mpath) else {}
e = {"file": fname}
if video.get("template") == "split-contrast": e["split"] = find_seam(img)
man[f"{vid}#{n - 1}"] = e
json.dump(man, open(mpath, "w"), indent=1)
print(f"{vid} scene {n}: saved public/art/{fname} {e}")
