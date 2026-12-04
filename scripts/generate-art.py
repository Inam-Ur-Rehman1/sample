"""Studio artwork generator for the `artwork` and `split-contrast` templates.
  1. OpenAI gpt-image-1 (1024x1536, quality high) — if OPENAI_API_KEY is set (GitHub secret)
  2. Pollinations (flux, 1080x1920, nologo)        — if POLLINATIONS_TOKEN is set
Images are cached in public/art/ by prompt hash (style + series motif + scene), so re-runs never spend credits twice,
and art imported with scripts/import-art.py (e.g. made via the ElevenLabs connector) is reused automatically.
FAILS LOUDLY (exit 1) when a scene needs art that is missing and no provider key is set — instead of silently falling
back to hand-drawn SVG icons. Set ALLOW_SVG_FALLBACK=1 to allow the SVG fallback on purpose.
Writes public/art/manifest.json → { "<video-id>#<scene-index>": {"file": "...png", "split": 0.5} }
"""
import base64, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art_prompts import scene_prompt, prompt_hash, find_seam

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "public", "art")
OUT_W, OUT_H = 1080, 1920

def http(req, timeout=240):
    with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()

def openai_image(prompt):
    body = json.dumps({"model": "gpt-image-1", "prompt": prompt, "size": "1024x1536", "quality": "high", "n": 1}).encode()
    req = urllib.request.Request("https://api.openai.com/v1/images/generations", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}", "Content-Type": "application/json"})
    for attempt in range(4):
        try:
            return Image.open(io.BytesIO(base64.b64decode(json.loads(http(req))["data"][0]["b64_json"])))
        except urllib.error.HTTPError as e:
            print(f"  OpenAI {e.code}: {e.read().decode('utf-8', 'ignore')[:300]}")
            if e.code in (400, 401, 403): return None
            time.sleep(10 + attempt * 15)
        except Exception as e:
            print(f"  OpenAI error: {e}"); time.sleep(10 + attempt * 15)
    return None

def pollinations_image(prompt, seed):
    url = "https://image.pollinations.ai/prompt/" + urllib.parse.quote(prompt) + f"?width={OUT_W}&height={OUT_H}&nologo=true&seed={seed}&model=flux"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {os.environ['POLLINATIONS_TOKEN']}", "User-Agent": "coachflow-studio/1.0"})
    for attempt in range(6):
        try:
            img = Image.open(io.BytesIO(http(req))); img.load(); return img
        except urllib.error.HTTPError as e:
            m = re.search(r"[Rr]etry after (\d+)", e.read().decode("utf-8", "ignore"))
            d = int(m.group(1)) + 3 if m else 15 + attempt * 15; print(f"  Pollinations busy ({e.code}), retry in {d}s"); time.sleep(d)
        except Exception as e:
            print(f"  Pollinations error: {e}"); time.sleep(15)
    return None

def finish(img, path):
    img = ImageOps.fit(img.convert("L"), (OUT_W, OUT_H), Image.LANCZOS, centering=(0.5, 0.5))
    img = ImageOps.autocontrast(img, cutoff=0.5)
    img.convert("RGB").save(path, optimize=True)
    return img

def entry(fname, split_template):
    e = {"file": fname}
    if split_template: e["split"] = find_seam(Image.open(os.path.join(ART, fname)))
    return e

def main():
    os.makedirs(ART, exist_ok=True)
    provider = "openai" if os.environ.get("OPENAI_API_KEY") else "pollinations" if os.environ.get("POLLINATIONS_TOKEN") else None
    data = json.load(open(os.path.join(ROOT, "scripts.json"), encoding="utf-8"))
    out, made, cached, missing = {}, 0, 0, []
    for v in data["videos"]:
        split_t = v.get("template") == "split-contrast"
        for i, s in enumerate(v["scenes"]):
            key = f"{v['id']}#{i}"
            if s.get("image") and os.path.exists(os.path.join(ART, s["image"])):
                out[key] = entry(s["image"], split_t); continue           # uploaded artwork wins
            prompt = scene_prompt(v, s)
            if not prompt: continue
            h = prompt_hash(prompt)
            existing = sorted(f for f in os.listdir(ART) if f.startswith(f"art-{h}"))
            if existing:
                out[key] = entry(existing[0], split_t); cached += 1; continue
            if not provider:
                missing.append(key); continue
            fname = f"art-{h}-{provider}.png"
            print(f"{key}: generating with {provider} …")
            img = openai_image(prompt) if provider == "openai" else pollinations_image(prompt, int(h[:6], 16))
            if img is None:
                missing.append(key); continue
            finish(img, os.path.join(ART, fname)); out[key] = entry(fname, split_t); made += 1
    json.dump(out, open(os.path.join(ART, "manifest.json"), "w"), indent=1)
    print(f"art: {made} generated, {cached} cached, {len(missing)} missing")
    if missing and os.environ.get("ALLOW_SVG_FALLBACK") != "1":
        print("\nERROR: artwork is missing for: " + ", ".join(missing))
        print("Set the OPENAI_API_KEY secret (or POLLINATIONS_TOKEN), or import art with scripts/import-art.py,")
        print("or set ALLOW_SVG_FALLBACK=1 to render the hand-drawn SVG fallback on purpose.")
        sys.exit(1)

if __name__ == "__main__":
    main()
