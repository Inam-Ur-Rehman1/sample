"""One paid, instrumental score per video. Validation is local and never calls ElevenLabs."""
import hashlib
import json
import re
import subprocess
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NAME = re.compile(r"score-([a-z0-9][a-z0-9-]{0,95})\.mp3")


def failures(row, folder):
    name = row.get("file", "")
    if not NAME.fullmatch(name):
        return ["Invalid score filename"]
    path = folder / name
    tier = row.get("licence")
    ms = row.get("music_length_ms")
    if (not isinstance(tier, str) or not re.fullmatch(r"commercial:(?!free)[a-z0-9_-]+", tier)
            or row.get("source") != "elevenlabs:music" or row.get("model") != "music_v2"
            or row.get("instrumental") is not True or row.get("attribution_required") is not False
            or type(ms) is not int or not 3000 <= ms <= 600000 or row.get("seconds") != ms / 1000
            or not path.is_file() or path.is_symlink()
            or hashlib.sha256(path.read_bytes()).hexdigest() != row.get("sha256")):
        return [f"{name}: invalid paid music record, duration or file digest"]
    return []


def check(root=ROOT, name=None, video=None):
    folder = root / "public/audio"
    manifest = json.loads((folder / "race-tracks.json").read_text(encoding="utf8"))
    rows = [r for r in manifest["tracks"] if r["file"].startswith("score-")]
    names = [r["file"] for r in rows]
    if len(set(names)) != len(names) or set(names) != {p.name for p in folder.glob("score-*.mp3")}:
        return ["Duplicate, missing or unregistered reference score"]
    if name is None:
        return [error for r in rows for error in failures(r, folder)]
    if name not in names or name != f"score-{video.get('id')}.mp3":
        return [f"{name}: missing score or wrong video"]
    row = rows[names.index(name)]
    seconds = video["race"].get("seconds")
    if type(seconds) not in (float, int) or abs(seconds * 1000 - row["music_length_ms"]) > 0.5:
        return [f"{name}: score must match video duration"]
    return failures(row, folder)


def generate(key, episode, ms, prompt, api, normalize, root=ROOT):
    folder = root / "public/audio"
    manifest = folder / "race-tracks.json"
    data = json.loads(manifest.read_text(encoding="utf8"))
    name = f"score-{episode}.mp3"
    if not NAME.fullmatch(name) or not 3000 <= ms <= 600000 or not 10 <= len(prompt.strip()) <= 3900:
        raise ValueError("Check video ID, duration in ms and reference music prompt")
    path = folder / name
    if path.exists() or any(t["file"] == name for t in data["tracks"]) or check(root):
        raise ValueError("Existing score or inconsistent manifest. No generation attempted.")
    licence, _ = api.check_licence(key)
    body = dict(prompt="Original instrumental only, no vocals. " + prompt.strip(),
                model_id="music_v2", force_instrumental=True, music_length_ms=ms)
    code, raw = api._request("/music?output_format=mp3_44100_128", key, body,
                             method="POST", timeout=600, raw=True)
    if code != 200 or not isinstance(raw, bytes):
        if isinstance(raw,dict) and isinstance(raw.get("detail"),dict):
            status=raw["detail"].get("status","")
            if re.fullmatch("[a-z_]{2,50}",status): print("Music status",status)
        raise RuntimeError(f"Music request failed ({code}). Check billing before retrying.")
    # Preserve the paid response for manual recovery even if local processing fails.
    recovery = root / "music-output"
    recovery.mkdir(exist_ok=True)
    (recovery / "original.mp3").write_bytes(raw)
    audio, ok = normalize(raw)
    if not ok:
        raise ValueError("Cannot normalize score")
    pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-i", "pipe:0",
                                   "-ac", "1", "-ar", "44100", "-f", "s16le", "-"], input=audio)
    if abs(len(pcm) / 88.2 - ms) > 100:
        raise ValueError("Response duration differs from request by over 100 ms")
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", "pipe:0", "-af",
                    f"apad,atrim=duration={ms / 1000}", "-b:a", "192k", "-n", str(path)],
                   input=audio, check=True)
    row = dict(file=name, source="elevenlabs:music", model="music_v2", seconds=ms / 1000,
               music_length_ms=ms, instrumental=True, prompt=body["prompt"], licence=licence,
               attribution_required=False, generated=date.today().isoformat(),
               sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    errors = failures(row, folder)
    if errors:
        raise ValueError(errors)
    data["tracks"].append(row)
    manifest.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf8")


if __name__ == "__main__":
    import os
    import runpy
    legacy = runpy.run_path(str(ROOT / "scripts/generate-elevenlabs-music.py"))
    generate(os.environ["ELEVENLABS_API_KEY"], os.environ["EPISODE"], int(os.environ["MS"]),
             os.environ["PROMPT"], legacy["load_voice_module"](), legacy["normalize"])
