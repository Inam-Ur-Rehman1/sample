"""Voices a reference fixture's Adam lines (race.voiceover) → public/voiceovers/<file>, then writes each clip's exact length
back into the fixture (`dur`) with its licence. Only lines whose clip is missing (or whose text changed) are voiced, so a
re-run spends no credits. Same ElevenLabs path as generate-voice.py: paid-plan check first (a free / inactive plan stops the
run), eleven_v4 with the eleven_multilingual_v2 fallback, the studio-mic finish (voice_align.py; needs a full ffmpeg).
The key is read from ELEVENLABS_API_KEY and never printed; in this repo it lives only in GitHub Secrets, so this normally
runs in .github/workflows/race-vo.yml.

  python3 scripts/generate-race-vo.py config/fixtures/<fixture>.json [--extra config/fixtures/<fixture>.vo-alt.json]
  python3 scripts/generate-race-vo.py <fixture> --status       (no API call: which lines still need a clip)
"""
import argparse, hashlib, importlib.util, json, os, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
_spec = importlib.util.spec_from_file_location("generate_voice", os.path.join(HERE, "generate-voice.py"))
gv = importlib.util.module_from_spec(_spec)
sys.path.insert(0, HERE)
_spec.loader.exec_module(gv)
from mutagen.mp3 import MP3  # noqa: E402

ADAM = "pNInz6obpgDQGcFmaJgB"
OUT = os.path.join(ROOT, "public", "voiceovers")


def line_hash(text, voice, model):
    return hashlib.sha1(f"race-vo|{voice}|{model}|{text}|{gv.STUDIO_VERSION}".encode()).hexdigest()[:12]


def pending(lines):
    """Lines that need a (new) clip: no file on disk, or text / voice changed since it was voiced."""
    out = []
    for ln in lines:
        path = os.path.join(OUT, ln["file"])
        want = line_hash(ln["text"], ln.get("voice", ADAM), ln.get("model", gv.ELEVEN_MODEL))
        if not os.path.exists(path) or ln.get("hash") != want or not str(ln.get("licence", "")).startswith("commercial:"):
            out.append(ln)
    return out


def voice_line(ln, key, licence, model):
    voice = ln.get("voice", ADAM)
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, "raw.mp3")
        words, _ = gv.eleven_synth(ln["text"], voice, model, raw, key)
        total = MP3(raw).info.length
        t0, t1 = (words[0][1], words[-1][2]) if words else (0.0, total)
        dst = os.path.join(OUT, ln["file"])
        cut = gv.trim(raw, dst, t0, t1)
        ln["words"] = [[w, round(a-cut,3), round(b-cut,3)] for w,a,b in (words or [])]
    ln.update({"dur": round(MP3(dst).info.length, 2), "voice": voice, "voice_name": gv.KNOWN_VOICES.get(voice, voice),
               "model": model, "licence": licence, "hash": line_hash(ln["text"], voice, model)})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("fixtures", nargs="+", help="fixture JSON files whose race.voiceover lines to voice")
    ap.add_argument("--status", action="store_true", help="list the lines that still need a clip; no API call")
    a = ap.parse_args()
    docs = []
    for f in a.fixtures:
        p = f if os.path.isabs(f) else os.path.join(ROOT, f)
        d = json.load(open(p, encoding="utf-8"))
        lines = (d.get("race") or {}).get("voiceover") or d.get("voiceover") or []
        docs.append((p, d, lines))
    todo = [(p, ln) for p, _, lines in docs for ln in pending(lines)]
    for p, ln in todo:
        print(f"needs a clip: {os.path.relpath(p, ROOT)} {ln['file']} \"{ln['text']}\"")
    if a.status or not todo:
        print(f"{len(todo)} line(s) to voice")
        return
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not key:
        gv.fail("ELEVENLABS_API_KEY is not set (it lives in GitHub Secrets: run the 'Race voiceover' workflow)")
    gv.require_studio_filters()
    licence, note = gv.check_licence(key)
    print(f"ElevenLabs plan verified: {note}")
    os.makedirs(OUT, exist_ok=True)
    model = gv.ELEVEN_MODEL
    for p, ln in todo:
        try:
            voice_line(ln, key, licence, model)
        except gv.ModelUnavailable as e:
            gv.warn(f"{e}; voicing on {gv.FALLBACK_MODEL}")
            model = gv.FALLBACK_MODEL
            voice_line(ln, key, licence, model)
        print(f"voiced {ln['file']} ({ln['dur']} s, {ln['model']}) \"{ln['text']}\"")
    for p, d, _ in docs:
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(d, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
    if model != gv.ELEVEN_MODEL:
        gv.warn(f"some lines were voiced on {model}: re-voice the whole fixture on one model before release")


if __name__ == "__main__":
    try:
        main()
    except gv.VoiceError as e:
        gv.fail(str(e))
