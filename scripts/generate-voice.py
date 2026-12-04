"""Voiceover generator → public/voiceovers/<id>-s<n>.mp3 + public/voiceovers/manifest.json (exact durations + word timings).

LICENSED NARRATION ONLY. Every line is voiced by ElevenLabs on a PAID plan (Starter or higher = commercial licence) and
should sound like a real person on a studio mic. Before any new line is voiced the account's plan is read from
/v1/user/subscription; a free plan (non-commercial, attribution required), an inactive subscription, a missing
ELEVENLABS_API_KEY or any ElevenLabs error stops the run with a clear message. There is no fallback voice: the free
Microsoft edge-tts voices were removed on 2026-12-02 because they are not licensed for monetised videos.

  ELEVENLABS_API_KEY    required for every line that has to be (re)voiced; a key from the paid account (needs "User: Read"
                        if the key is restricted, so the plan can be verified)
  ELEVENLABS_VOICE_ID   default Declan Sage kqVT88a5QfII1HNAEPTJ — deep, slightly husky documentary narrator (Voice
                        Library voice, paid plan); any other voice id overrides it
  ELEVENLABS_MODEL_ID   default eleven_v4; falls back to eleven_multilingual_v2 automatically when the API or the voice
                        rejects v4 (the whole video is then re-voiced on the fallback so it never mixes models)
Voice settings per model: eleven_v4 {stability 0.32, similarity_boost 0.78} (v4 has no style / speaker boost — mood
comes from the words, "..." beats and punctuation); eleven_multilingual_v2 fallback adds style 0.42 + use_speaker_boost.
The log prints the voice name + id, the model and the settings actually sent. Studio-mic finish on every clip (scripts/voice_align.py): level-matched, 80 Hz high-pass, +2 dB warmth at
180 Hz, light 2:1 compression, −1 dBFS limiter. Only leading / trailing dead air longer than 150 ms is trimmed; every
breath and "..." beat pause inside a line is kept.

Every clip records "licence": "commercial:<plan>". A cached clip is reused only if it carries that record and its text,
voice, model and settings are unchanged — anything else (old edge-tts clips, free-plan clips) is voiced again.
Per video "voice": "eleven" (every video) or "none" (silent test render). The retired edge-tts keys ("ava", "emma",
"christopher", "andrew") in old batches are voiced by the ElevenLabs narrator instead.
Also writes output/voice-licence.txt (one line per video: "<video-id> commercial:<plan>") — the Google Drive delivery
uploads a video only when its line says commercial.
"""
import argparse, base64, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request

from mutagen.mp3 import MP3

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voice_align import DEAD_AIR, STUDIO_VERSION, require_studio_filters, speech_gain, studio_chain, trim_and_time  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "voiceovers"); MANIFEST = os.path.join(OUT, "manifest.json")
LICENCE_FILE = os.path.join(ROOT, "output", "voice-licence.txt")
API = "https://api.elevenlabs.io/v1"
ELEVEN_DEFAULT = "kqVT88a5QfII1HNAEPTJ"  # Declan Sage — deep, resonant, slightly husky documentary narrator (Voice Library)
ELEVEN_MODEL = "eleven_v4"
FALLBACK_MODEL = "eleven_multilingual_v2"  # used automatically when the API / voice rejects eleven_v4
ELEVEN_SETTINGS = {"stability": 0.32, "similarity_boost": 0.78}  # eleven_v4: only stability + similarity exist
FALLBACK_SETTINGS = {**ELEVEN_SETTINGS, "style": 0.42, "use_speaker_boost": True}  # only on eleven_multilingual_v2
KNOWN_VOICES = {ELEVEN_DEFAULT: "Declan Sage - Wise, Deliberate, Captivating", "JBFqnCBsd6RMkjVDRZzb": "George - Warm, Captivating Storyteller",
                "pqHfZKP75CvOlQylNhV4": "Bill - Wise, Mature, Balanced",
                "KMLpM4tgKxYUlv81Ue0p": "Christian - Warm Documentary Narrator", "nPczCjzI2devNBz1zQrb": "Brian", "pNInz6obpgDQGcFmaJgB": "Adam"}
RETIRED_VOICES = ("ava", "emma", "christopher", "andrew")  # old free edge-tts voices — not licensed for monetised videos
LICENSED_STATUS = ("active", "trialing", "past_due")  # subscription states of a paid plan
BREATH = 0.35; LEAD = {"unsent-note": 0.6}; TARGET = (11.0, 15.0)
END_CARD_SECONDS, VIRAL_TARGET = 0.9, (15.0, 22.0)  # brand sting (27 frames) · daily sweet spot incl. the sting
CTA_TAIL = 1.0  # extra seconds after the last line for the cliffhanger end card (must match src/timing.ts via manifest)
VIRAL = ("day-1-to-100", "side-by-side-stack", "timeline-evolution", "dark-psych-breakdown")
norm = lambda w: re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))
ffmpeg = lambda: ["ffmpeg"] if shutil.which("ffmpeg") else ["npx", "remotion", "ffmpeg"]
GHA = bool(os.environ.get("GITHUB_ACTIONS"))


class VoiceError(RuntimeError):
    pass


class ModelUnavailable(VoiceError):
    """The requested model can't be used with this account / voice — retry the whole video on FALLBACK_MODEL."""


def fail(msg):
    if GHA:
        print(f"::error title=Voiceover::{msg}")
    sys.exit(f"✗ VOICEOVER STOPPED: {msg}")


def warn(msg):
    if GHA:
        print(f"::warning title=Voiceover::{msg}")
    print(f"⚠ {msg}")


def summary(msg):
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(f"**Voiceover:** {msg}\n\n")


def notice(msg):
    if GHA:
        print(f"::notice title=Voiceover::{msg}")
    print(msg)
    summary(msg)


def licensed(clip):
    """True when a manifest clip was voiced on a paid (commercially licensed) plan."""
    return bool(clip) and str(clip.get("licence", "")).startswith("commercial:")


def voice_key(video, override=None):
    """'eleven' or 'none' for one video; the retired edge-tts keys become the ElevenLabs narrator."""
    k = (override or video.get("voice") or "eleven").strip().lower()
    if k == "none":
        return "none"
    if k != "eleven":
        warn(f"{video['id']}: voice '{k}' is retired (free edge-tts voices aren't licensed for monetised videos) — "
             "voiced by the ElevenLabs narrator instead")
    return "eleven"


# ── ElevenLabs ────────────────────────────────────────────────────────────────────────────────────────────────────────
def eleven_settings(model):
    """voice_settings sent with each request: style + speaker boost exist only on eleven_multilingual_v2."""
    return dict(FALLBACK_SETTINGS if model == FALLBACK_MODEL else ELEVEN_SETTINGS)


def settings_tag(ctx):
    """Cache key part: a clip is reused only while voice, model, settings and the studio finish are unchanged."""
    return f"eleven|{ctx['voice']}|{ctx['model']}|{json.dumps(eleven_settings(ctx['model']), sort_keys=True)}|{STUDIO_VERSION}"


def payload(text, model, settings):
    return {"text": text, "model_id": model, "voice_settings": settings}


def _request(path, key, body=None, method="GET", timeout=120, raw=False):
    """Returns (status, parsed json | bytes). Never prints or returns the key."""
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = r.read()
            return r.status, (data if raw else json.loads(data or b"{}"))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}
    except (urllib.error.URLError, TimeoutError) as e:
        return 0, {"detail": {"message": f"network error: {getattr(e, 'reason', e)}"}}


def api_message(d):
    det = d.get("detail") if isinstance(d, dict) else None
    if isinstance(det, dict):
        return str(det.get("message") or det.get("status") or det)[:240]
    if isinstance(det, list):
        return "; ".join(str(x.get("msg", x)) if isinstance(x, dict) else str(x) for x in det)[:240]
    return str(det or d or "no details")[:240]


def check_licence(key):
    """Reads the account's plan. Returns (licence 'commercial:<plan>', readable note); raises VoiceError when the plan
    can't be verified or carries no commercial licence (free plan, inactive subscription)."""
    code, d = _request("/user/subscription", key, timeout=30)
    if code == 200 and isinstance(d, dict):
        tier = str(d.get("tier") or "").strip().lower()
        status = str(d.get("status") or "").strip().lower()
        if not tier or tier == "free" or status.startswith("free"):
            raise VoiceError(f"this ElevenLabs account is on the free plan — free-plan audio has no commercial licence, so it "
                             "can't narrate monetised videos. Use a key from a paid account (Starter or higher).")
        if status not in LICENSED_STATUS:
            raise VoiceError(f"the ElevenLabs {tier} subscription is '{status or 'unknown'}', not active — renew it in "
                             "ElevenLabs → Subscription before voicing new videos")
        if status == "past_due":
            warn(f"the ElevenLabs {tier} subscription payment is past due — fix it before the plan lapses")
        return f"commercial:{tier}", f"{tier.replace('_', ' ').title()} plan ({status}) — commercial licence"
    msg = api_message(d)
    if code in (401, 403) and "permission" in msg.lower():
        raise VoiceError("ELEVENLABS_API_KEY can't read the account's plan, so the commercial licence can't be verified. "
                         "In ElevenLabs → Developers → API keys, give the key the 'User: Read' permission (or use an "
                         "unrestricted key).")
    if code == 401:
        raise VoiceError(f"ElevenLabs rejected ELEVENLABS_API_KEY (HTTP 401: {msg})")
    raise VoiceError(f"could not verify the ElevenLabs plan (HTTP {code}: {msg})")


def describe(voice_id, model, key):
    """Voice name + model name for the log. Fails on a bad key / unknown voice / unavailable model."""
    code, d = _request(f"/voices/{voice_id}", key, timeout=30)
    msg = api_message(d) if code != 200 else ""
    if code == 200:
        name = d.get("name") or voice_id
    elif code in (401, 403) and "permission" in msg.lower():
        name = KNOWN_VOICES.get(voice_id, voice_id)  # key without voices_read — the TTS call still validates the voice
    elif code == 401:
        raise VoiceError(f"ElevenLabs rejected ELEVENLABS_API_KEY (HTTP 401: {msg})")
    elif code in (400, 404):  # Voice Library voices can be usable without readable metadata — the TTS call decides
        name = KNOWN_VOICES.get(voice_id, voice_id)
        warn(f"voice {voice_id} has no readable metadata here (HTTP {code}: {msg}); the first text-to-speech call will "
             "confirm it")
    else:
        raise VoiceError(f"could not reach ElevenLabs (HTTP {code}: {msg})")
    code, d = _request("/models", key, timeout=30)
    if code == 200 and isinstance(d, list):
        m = next((x for x in d if x.get("model_id") == model and x.get("can_do_text_to_speech", True)), None)
        if m is None and model != FALLBACK_MODEL:
            warn(f"{model} is not available to this ElevenLabs account — using {FALLBACK_MODEL}")
            model = FALLBACK_MODEL
            m = next((x for x in d if x.get("model_id") == model), None)
        if m is None:
            raise VoiceError(f"model {model} is not available to this ElevenLabs account")
        return name, model, m.get("name") or model
    return name, model, model


def eleven_synth(text, voice_id, model, path, key):
    """Writes the raw mp3 to path; returns (words with timings | None, settings actually used)."""
    settings = eleven_settings(model)
    endpoint = f"/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128"
    timestamps = True
    for attempt in range(6):
        code, d = _request(endpoint, key, payload(text, model, settings), "POST", raw=not timestamps)
        if code == 200:
            break
        msg = api_message(d if isinstance(d, dict) else {})
        if code in (0, 429, 500, 502, 503, 504) and attempt < 3:
            time.sleep(4 * (attempt + 1))
            continue
        if code in (400, 422) and "stabil" in msg.lower() and settings["stability"] not in (0.0, 0.5, 1.0):
            snapped = min((0.0, 0.5, 1.0), key=lambda s: abs(s - settings["stability"]))
            warn(f"{model} only accepts stability presets ({msg}); using {snapped} instead of {settings['stability']}")
            settings["stability"] = snapped
            continue
        if timestamps and code in (400, 404, 422) and "timestamp" in msg.lower():
            warn(f"{model} has no word timestamps ({msg}); timing the line from the audio instead")
            endpoint, timestamps = f"/text-to-speech/{voice_id}?output_format=mp3_44100_128", False
            continue
        if model != FALLBACK_MODEL and code in (400, 402, 403, 404, 422) and re.search(r"model|v[34]|not (?:supported|available|compatible)|upgrade|plan", msg, re.I):
            raise ModelUnavailable(f"{model} can't be used here (HTTP {code}: {msg})")
        if code in (400, 404) and re.search(r"voice", msg, re.I):
            raise VoiceError(f"voice {voice_id} can't be used by this ElevenLabs account (HTTP {code}: {msg}). In ElevenLabs "
                             "open Voice Library, search the voice and add it to My Voices, or set ELEVENLABS_VOICE_ID.")
        raise VoiceError(f"ElevenLabs text-to-speech failed (HTTP {code}: {msg})")
    else:
        raise VoiceError("ElevenLabs text-to-speech kept failing after retries")
    if not timestamps:
        open(path, "wb").write(d)
        return None, settings
    open(path, "wb").write(base64.b64decode(d["audio_base64"]))
    al = d.get("alignment") or d.get("normalized_alignment") or {}
    chars, st, en = al.get("characters", []), al.get("character_start_times_seconds", []), al.get("character_end_times_seconds", [])
    words, cur, ws, we = [], "", None, None
    for c, a, b in zip(chars, st, en):
        if c.isspace():
            if cur:
                words.append((cur, ws, we)); cur = ""
            continue
        if not cur:
            ws = a
        cur += c; we = b
    if cur:
        words.append((cur, ws, we))
    return words, settings


# ── audio helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────
def align(display, spoken, total):
    starts, j = [], 0
    for w in display:
        n = norm(w)
        if not n:
            starts.append(starts[-1] if starts else 0.0); continue
        hit = None
        for k in range(j, min(j + 4, len(spoken))):
            b = norm(spoken[k][0])
            if b and (b == n or n.startswith(b) or b.startswith(n)):
                hit = k; break
        if hit is None and j < len(spoken):
            hit = j
        if hit is None:
            starts.append(min(total, (starts[-1] if starts else 0) + 0.25)); continue
        starts.append(round(spoken[hit][1], 3)); j = hit + 1
    return starts


def cut_points(first_word, last_word, total, keep=DEAD_AIR):
    """Trim window: only leading / trailing silence longer than `keep` seconds is removed."""
    return max(0.0, first_word - keep), min(total, last_word + keep)


def trim(src, dst, t0, t1):
    """Cuts the clip to [t0 - 150 ms, t1 + 150 ms] and applies the studio-mic finish; returns the seconds removed."""
    require_studio_filters()
    total = MP3(src).info.length
    a, b = cut_points(t0, t1, total)
    subprocess.run(ffmpeg() + ["-loglevel", "error", "-y", "-i", src, "-ss", f"{a:.3f}", "-to", f"{b:.3f}",
                               "-af", studio_chain(speech_gain(src, t0, t1)), "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", dst],
                   check=True, cwd=ROOT)
    return a


# ── main ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
def voice_video(v, ctx, old):
    """Returns the manifest scenes for one video, all commercially licensed (reused or freshly voiced)."""
    tag = settings_tag(ctx)
    scenes = []
    for n, s in enumerate(v["scenes"], 1):
        text = s["text"]; h = hashlib.sha1(f"{tag}|{text}".encode()).hexdigest()[:12]
        fname = f"{v['id']}-s{n}.mp3"; path = os.path.join(OUT, fname)
        prev = (old.get(v["id"], {}).get("scenes") or [])
        prev = prev[n - 1] if len(prev) >= n else None
        if licensed(prev) and prev.get("hash") == h and os.path.exists(path):
            scenes.append(prev); continue
        # licensed clips voiced with the ElevenLabs connector (scripts/import-voice.py) are kept while the text is unchanged
        if (licensed(prev) and str(prev.get("provider", "")).startswith("elevenlabs:connector") and prev.get("text") == text
                and os.path.exists(path)):
            scenes.append(prev); continue
        if not ctx["key"]:
            raise VoiceError(f"{v['id']} line {n} needs a new voiceover but ELEVENLABS_API_KEY is not set")
        if ctx.get("licence_error") or not ctx.get("licence"):
            raise VoiceError(f"{v['id']} line {n} needs a new voiceover, but "
                             f"{ctx.get('licence_error') or 'the ElevenLabs plan was not verified'}")
        with tempfile.TemporaryDirectory() as tmp:
            raw = os.path.join(tmp, "raw.mp3")
            try:
                words, used = eleven_synth(text, ctx["voice"], ctx["model"], raw, ctx["key"])
            except ModelUnavailable as e:  # re-voice the whole video on the fallback model so it never mixes models
                msg = (f"{e} — re-voicing {v['id']} and the rest of this run on {FALLBACK_MODEL} with voice_settings "
                       f"{json.dumps(eleven_settings(FALLBACK_MODEL), sort_keys=True)}")
                warn(msg); summary(msg)
                ctx["model"] = FALLBACK_MODEL
                return voice_video(v, ctx, old)
            if words:
                cut = trim(raw, path, words[0][1], words[-1][2])
                dur = round(MP3(path).info.length, 3)
                starts = align(text.split(), [(w, max(0.0, a - cut)) for w, a, _ in words], dur)
            else:  # no timestamps (e.g. eleven_v3 without them): find speech in the audio, same 150 ms margins + studio finish
                dur, starts = trim_and_time(raw, path, text, pad_in=DEAD_AIR, pad_out=DEAD_AIR)
        provider = f"elevenlabs:{ctx['voice']}:{ctx['model']}"
        scenes.append({"file": f"voiceovers/{fname}", "duration": dur, "words": starts, "hash": h, "text": text, "provider": provider,
                       "voice_name": ctx["voice_name"], "voice_id": ctx["voice"], "model": ctx["model"], "settings": used,
                       "licence": ctx["licence"],
                       "licensed_on": time.strftime("%Y-%m-%d", time.gmtime())})
        print(f"{v['id']} s{n}: {dur:.2f}s [{provider} · {ctx['licence']}] “{text}”")
    return scenes


def write_licence_file(videos, keys, manifest):
    """output/voice-licence.txt — the Drive delivery uploads a video only if its line says commercial:<plan>."""
    lines = ["# Voice licence per video (scripts/generate-voice.py). Delivery uploads only lines that say commercial:<plan>."]
    for v in videos:
        if keys[v["id"]] == "none":
            lines.append(f"{v['id']} no-voice")
            continue
        lic = sorted({str(s.get("licence")) for s in manifest[v["id"]]["scenes"]})
        lines.append(f"{v['id']} {lic[0] if len(lic) == 1 and lic[0].startswith('commercial:') else 'UNLICENSED'}")
    os.makedirs(os.path.dirname(LICENCE_FILE), exist_ok=True)
    with open(LICENCE_FILE, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", choices=("eleven", "none"), default=os.environ.get("VOICE") or None,
                    help="override every video's voice ('none' = silent test render)")
    ap.add_argument("--check-licence", action="store_true",
                    help="only verify the key's paid plan, the narrator voice and the model — no audio, no credits used")
    args = ap.parse_args()
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    ctx = {"key": key, "voice": os.environ.get("ELEVENLABS_VOICE_ID", "").strip() or ELEVEN_DEFAULT,
           "model": os.environ.get("ELEVENLABS_MODEL_ID", "").strip() or ELEVEN_MODEL, "licence": None, "licence_error": None}
    ctx["voice_name"] = KNOWN_VOICES.get(ctx["voice"], ctx["voice"])
    if args.check_licence:
        if not key:
            fail("ELEVENLABS_API_KEY is not set. Add it in GitHub → Settings → Secrets and variables → Actions, with a key "
                 "from the paid ElevenLabs account.")
        try:
            _, plan = check_licence(key)
            name, model, model_name = describe(ctx["voice"], ctx["model"], key)
        except VoiceError as e:
            fail(str(e))
        notice(f"Licence check passed — {plan} · narrator {name} · voice id {ctx['voice']} · model {model} ({model_name}) · "
               f"voice_settings {json.dumps(eleven_settings(model), sort_keys=True)}. Daily videos will be voiced with a commercial licence.")
        return
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(ROOT, "scripts.json"), encoding="utf-8") as fh:
        data = json.load(fh)
    old = {}
    if os.path.exists(MANIFEST):
        with open(MANIFEST, encoding="utf-8") as fh:
            old = json.load(fh)
    keys = {v["id"]: voice_key(v, args.voice) for v in data["videos"]}
    if "eleven" in keys.values() and key:
        try:
            ctx["licence"], plan = check_licence(key)
        except VoiceError as e:  # only fatal when a line actually needs a new voiceover (licensed clips can still be reused)
            ctx["licence_error"] = str(e)
            warn(f"{e} — only clips already voiced on a paid plan can be reused")
        if ctx["licence"]:
            try:
                ctx["voice_name"], ctx["model"], model_name = describe(ctx["voice"], ctx["model"], key)
            except VoiceError as e:
                fail(str(e))
            notice(f"ElevenLabs narrator: {ctx['voice_name']} · voice id {ctx['voice']} · model {ctx['model']} ({model_name}) · "
                   f"voice_settings {json.dumps(eleven_settings(ctx['model']), sort_keys=True)} · licence: {plan} · "
                   "studio-mic finish (80 Hz HPF, +2 dB @ 180 Hz, 2:1 comp, edges trimmed only past 150 ms)")
    elif "eleven" in keys.values():
        print(f"ELEVENLABS_API_KEY not set — reusing licensed ElevenLabs clips only (narrator {ctx['voice_name']}, {ctx['model']})")
    sfx = {k: os.path.exists(os.path.join(ROOT, "public", "sfx", f"{k}.mp3")) for k in ("soft-pop", "air-whoosh", "whoosh", "deep-hit", "sub-drop", "chime", "day100-drop", "tap", "scribble", "tick")}
    manifest = {"_meta": {"breath": BREATH, "lead": LEAD, "chime": sfx["chime"], "sfx": sfx, "ctaTail": CTA_TAIL}}
    for v in data["videos"]:
        if keys[v["id"]] == "none":
            continue
        try:
            scenes = voice_video(v, ctx, old)
        except VoiceError as e:
            if not ctx["key"]:
                fail(f"{e}. Add the ELEVENLABS_API_KEY secret (GitHub → Settings → Secrets and variables → Actions) "
                     "with a key from the paid ElevenLabs account.")
            fail(str(e))
        lead = LEAD.get(v.get("template", "metaphor"), 0.0)
        holds = sum(float(sc.get("hold", 0)) for sc in v["scenes"])
        total = round(sum(lead + s["duration"] + BREATH for s in scenes) + holds + (CTA_TAIL if v.get("cliffhanger_cta") else 0), 2)
        manifest[v["id"]] = {"total": total, "scenes": scenes}
        viral = v.get("template") in VIRAL
        if viral:
            total = round(total + END_CARD_SECONDS, 2)  # + 0.9 s COACHFLOW brand sting
        lo, hi = VIRAL_TARGET if viral else TARGET
        flag = "" if lo <= total <= hi else f"  ⚠ outside {lo:.0f}–{hi:.0f}s target"
        print(f"→ {v['id']}: {total}s total{flag}")
    keep = {s["file"].split("/")[-1] for k, m in manifest.items() if not k.startswith("_") for s in m["scenes"] if s}
    # licensed (paid-plan) clips are never deleted: they move to the manifest's _archive so they can be reused later.
    # Clips without a commercial licence are dropped and their files deleted.
    archive = {k: m for k, m in old.get("_archive", {}).items() if all(licensed(s) for s in m.get("scenes", []) if s)}
    for vid_old, m in old.items():
        if vid_old.startswith("_") or vid_old in manifest:
            continue
        clips = [s for s in (m.get("scenes") or []) if s]
        if clips and all(licensed(s) for s in clips):
            archive[vid_old] = m
    for m in archive.values():
        keep |= {s["file"].split("/")[-1] for s in m.get("scenes", []) if s}
    if archive:
        manifest["_archive"] = archive
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and f not in keep:
            os.remove(os.path.join(OUT, f))
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1, ensure_ascii=False)
    write_licence_file(data["videos"], keys, manifest)
    print("wrote public/voiceovers/manifest.json + output/voice-licence.txt")


if __name__ == "__main__":
    main()
