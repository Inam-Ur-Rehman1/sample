"""Status Trap long-format fixtures (owner, 2026-12-08: Stickman Finance switches to 1 min+ narrated videos).

Built from the Codex hand-off in the "Stickman Finance Daily Brief" (Section 5, "Item #1 — 66-second Status Trap pack"):
the reference's *mechanism* only — a visible status reward leads early, then the recurring burden reverses the race. All
shots, poses, lines and props are original; the races are fictional comparisons, not advice. Car is built first; Phone and
Status Trap stay queued until the Car fixture passes QA.

Nothing here touches history/used-topics.json, the 4-hour runs, Google Drive or YouTube. The video is a test fixture:
  python3 scripts/status_trap.py plan car       → scripts.json with the 66.0 s Car video (+ output/status-trap/plan.json)
  python3 scripts/status_trap.py voice --mock   → placeholder voice clips for every cue (no API call, no credits)
  python3 scripts/generate-audio-assets.py --race && node scripts/render-all.mjs && python3 scripts/write-upload-meta.py
  python3 scripts/status_trap.py verify output/status-trap-car.mp4   → size / fps / colour / 66.0 s / -14 LUFS / voice cues + stills

The mock voice is a speech-shaped placeholder (a voiced buzz through moving formants, one syllable train per word) that
fills each cue window, so cue timing, ducking and the final loudness can be proven without spending ElevenLabs credits.
Its licence line is "mock:placeholder" — never "commercial:" — so the Drive delivery can never take a mock-voiced file.
Voicing the real lines (voice "eleven") needs the owner's go-ahead for credits: `voice --eleven` runs only when
STATUS_TRAP_VOICE_APPROVED names the scenario (set by the owner-approved review workflow, status-trap-review.yml), checks the
paid plan, voices the densest cue first (so a read that can't fit its window is caught after one take), reuses every take
whose text / voice / model / settings are unchanged, never speeds a read up, and stops before rendering if a take overruns.
"""
import argparse
import importlib.util
import json
import re
import subprocess
import sys
import wave
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import race_studio as rs  # noqa: E402
import upload_meta  # noqa: E402

OUT = ROOT / "output" / "status-trap"
SECONDS, FINISH, PROMPT_AT = 66.0, 60.0, 65.1
LUFS, LUFS_TOL, PEAK_MAX = -14.0, 1.0, -1.0

# ── CAR — build first (status-trap-car): barbell, NEW CAR / USED CAR / LEASE / ONE PERCENT, winner USED CAR ─────────────
# Beat map (Codex, owner-confirmed 66.0 s): LEASE racks at 15.0 (FEE STACKS), ONE PERCENT at 31.0 (PAYMENT PILES UP),
# NEW CAR at 47.0 (PAYMENT TOO HEAVY); the winner burst on USED CAR at 60.0; WHICH ONE ARE YOU? 65.1–66.0, then frame 0.
# Inserts = the new consequences between the fails (a bill plate lands on a bar; USED CAR's clean rep), each with its own
# push-in, so a plot beat lands at least every 8 s and the framing changes every 2–4 s.
CAR = {
    "id": "status-trap-car",
    "racers": [  # lane order, left → right
        {"name": "NEW CAR", "role": "surge", "out": 47.0, "callout": "PAYMENT TOO HEAVY"},
        {"name": "USED CAR", "role": "steady", "winner": True},
        {"name": "LEASE", "role": "loser", "out": 15.0, "callout": "FEE STACKS"},
        {"name": "ONE PERCENT", "role": "loser", "out": 31.0, "callout": "PAYMENT PILES UP"},
    ],
    "inserts": [
        {"at": 5.2, "racer": 0, "kind": "plate"},   # "…why does its lane keep getting heavier?"
        {"at": 11.0, "racer": 2, "kind": "plate"},  # top-down: the fee plate lands in LEASE's tray
        {"at": 19.0, "racer": 0, "kind": "plate"},  # NEW CAR still out front, carrying more
        {"at": 23.0, "racer": 3, "kind": "plate"},  # ONE PERCENT stacks a second invoice
        {"at": 27.0, "racer": 3, "kind": "stall"},  # ONE PERCENT's bar sinks to shoulder height and stays stuck (Codex QA)
        {"at": 39.0, "racer": 0, "kind": "plate"},  # NEW CAR turns over a second statement
        {"at": 43.0, "racer": 0, "kind": "short"},  # "The new car's reps get shorter." — three partial reps, each shallower …
        {"at": 43.6, "racer": 1, "kind": "rep"},    # … while USED CAR does one steady full rep beside it
        {"at": 44.0, "racer": 0, "kind": "plate"},  # "Another bill lands, and the bar goes down."
        {"at": 44.95, "racer": 0, "kind": "short"},  # starts after the 44.0 s bill has landed
        {"at": 45.80, "racer": 0, "kind": "short"},  # last lockout before the 47 s fail push-in (Codex QA)
        {"at": 53.5, "racer": 1, "kind": "rep"},    # USED CAR: "Nothing flashy. Just another rep."
    ],
    "counter": {"from": 5000, "to": 30000, "unit": "$"},
    "header": "WHO CARRIES BILLS?",
    "end_prompt": "WHICH ONE ARE YOU?",
    "palette": "warm-amber",
    # timed voiceover (Codex, original lines): (start, end, line) — the first word at 0.25 s, the last by 64.9 s
    "narration": [
        (0.25, 6.75, "The newest car takes the lead. So why does its lane keep getting heavier?"),
        (7.15, 13.75, "They started with the same stack. Then the little extras start landing, one plate at a time."),
        (14.70, 20.60, "Lease racks the bar first. The payment on the sign wasn't the whole stack."),
        (21.30, 27.60, "One Percent adds another plate. From the outside, that still looks like winning."),
        (28.50, 34.70, "Then the next bill lands. Looking ahead and staying ahead are different things."),
        (35.20, 41.10, "Now it's the new car and the used car. Watch their hands, not the keys."),
        (42.00, 47.90, "The new car's reps get shorter. Another bill lands, and the bar goes down."),
        (48.60, 54.70, "The used car is still lifting the stack it started with. Nothing flashy. Just another rep."),
        (55.10, 59.70, "That's the turn. The smallest show in the room is still moving."),
        (60.30, 64.90, "Used Car finishes. Which lane would you pick?"),
    ],
    "meta": {  # Codex sidecar copy; the title names every rendered racer
        "seo_title": "New Car vs Used Car vs Lease vs One Percent",
        "hook": "A fictional car payment challenge pits four choices against the same pile of bills.",
        "cta": "Which lane would you pick?",
        "tags": ["shorts", "finance", "stickman", "carpayments", "carbudget"],
        "pinned_comment": "Would you pick a newer car or a smaller payment?",
    },
}
# ── the daily long-format queue (owner, 2026-12-08: 1 min+ narrated videos every 4 hours; Codex writes every script) ─────
# One JSON file per script in config/long-scripts/ (same fields as CAR, plus "layout"), taken in file-name order. Its ten
# takes are voiced once in the PR (long-scripts-review.yml, label "long-voice") and committed under
# public/voiceovers/long/<id>/, so a 4-hour run never calls ElevenLabs: it renders the next *ready* script (every take
# licensed and inside its cue window), or the usual short race when none is ready.
QUEUE_DIR = ROOT / "config" / "long-scripts"
QUEUE_Z = 1.15  # insert / reset push-ins on the daily scripts: the camera window (1080 / 1.15 = 939 px) keeps all four lanes
LONG_LAYOUTS = ("barbell-elimination",)  # phase 1; rope / mountain / escape / pull-up follow in later PRs
QUEUE_KEYS = {"id", "layout", "racers", "inserts", "counter", "header", "end_prompt", "palette", "narration", "meta"}


def load_queue(folder=None):
    """{script id: scenario} for every queued script, in file-name order (a malformed file is an error, not a skip)."""
    out = {}
    for f in sorted((folder or QUEUE_DIR).glob("*.json")):
        sc = json.loads(f.read_text(encoding="utf-8"))
        missing = QUEUE_KEYS - set(sc)
        if missing:
            raise ValueError(f"{f.name}: missing {sorted(missing)}")
        if sc["layout"] not in LONG_LAYOUTS:
            raise ValueError(f"{f.name}: layout {sc['layout']} has no long format yet (supported: {', '.join(LONG_LAYOUTS)})")
        if sc["id"] in out or sc["id"] == CAR["id"]:
            raise ValueError(f"{f.name}: duplicate script id {sc['id']}")
        sc["narration"] = [tuple(x) for x in sc["narration"]]
        sc["queued"] = True
        out[sc["id"]] = sc
    return out


SCENARIOS = {"car": CAR, **load_queue()}  # Phone (rope) and Status Trap (mountain) stay on hold


def _gen():
    spec = importlib.util.spec_from_file_location("gen", Path(__file__).resolve().parent / "auto-generate-daily.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    return gen


def voice_dir(video):
    """The folder holding a video's takes + manifest (public/voiceovers/<id>/ or, for queued scripts, …/long/<id>/)."""
    return ROOT / "public" / Path(video["race"]["narration"][0]["file"]).parent


def clip_path(vid, k, queued=False, voice="eleven"):
    if queued and voice == "mock":  # a local QA fixture never writes into the committed takes folder (gitignored instead)
        return f"voiceovers/status-trap-mock-{vid}/{k + 1:02d}.mp3"
    if queued:
        return f"voiceovers/long/{vid}/{k + 1:02d}.mp3"
    return f"voiceovers/{vid}/{k + 1:02d}.mp3"


def build(sc, voice="mock"):
    """The scripts.json video for scenario `sc` (deterministic: same input → same video)."""
    vid = sc["id"]
    racers = [dict(x) for x in sc["racers"]]
    for x, c in zip(racers, rs._distinct_colors([x["name"] for x in racers])):
        x["color"] = c
    lead = next(i for i, x in enumerate(racers) if x.get("role") == "surge")
    race = {"layout": sc.get("layout", "barbell-elimination"), "format": "long", "racers": racers, "counter": dict(sc["counter"]), "finish": sc.get("finish", FINISH),
            "prompt_at": sc.get("prompt_at", PROMPT_AT), "seconds": sc.get("seconds", SECONDS), "header": sc["header"], "end_prompt": sc["end_prompt"],
            "inserts": [dict(d) for d in sc["inserts"]],
            "narration": [{"at": a, "end": b, "text": t, "file": clip_path(vid, k, sc.get("queued", False), voice)} for k, (a, b, t) in enumerate(sc["narration"])],
            "music": {"seed": zlib.crc32(vid.encode())}}
    if sc.get("captions"):
        race["captions"] = [{"at": a, "end": b, "text": t} for a, b, t in sc["captions"]]
    if sc.get("queued"):
        race["quiet_voice"] = True  # the daily scripts: every SFX under a spoken word plays quiet (Codex brief, 2026-12-09)
        race["music_out"] = race["narration"][-1]["end"]  # the bed is silent from the last word to the end (Codex QA of de2d04d)
    # a push-in onto every insert, landing as the plate does; then the planner fills any stretch > 4 s and the 40 / 80 % marks
    z = rs.TEASE_Z
    seed = [{"at": round(d["at"] - rs.KEYS["reset_in"] / rs.TICK, 2), "focus": d["racer"], "z": z} for d in race["inserts"]
            if d["kind"] in ("plate", "rep") and not (sc["id"] == CAR["id"] and 40.0 <= d["at"] <= 46.0)]  # the 42–46 s comparison reads in the wide shot
    # an insert push-in that would touch a fail's camera move or the finale run-in (or doubles another one at the same time,
    # e.g. two lanes' reps on one beat) is dropped; the planner then fills any gap > 4 s with a clear push-in instead
    kept = []
    for s_ in seed:
        if all(abs(s_["at"] - k_["at"]) >= rs.RESET_LEN for k_ in kept) and rs._reset_free(race, s_["at"], kept):
            kept.append(s_)
    rs.plan_resets(race, lead, seed=kept, rounds=40)
    if sc.get("queued"):  # Codex QA of de2d04d: a gentler push-in keeps the comparison lanes in frame (all four at ×1.15)
        for s_ in race["resets"]:
            s_["z"] = QUEUE_Z
    m = sc["meta"]
    video = {"id": vid, "template": "race", "format": "race-long", "voice": voice, "palette": sc["palette"], "audio": f"race/{vid}.mp3",
             "title": race["header"], "race": race, "seo_title": m["seo_title"], "hook": m["hook"], "cta": m["cta"],
             "pinned_comment": m["pinned_comment"], "tags": list(m["tags"]), "scenes": [], "caption": m["hook"]}
    video["hashtags"] = rs.hashtags(video["tags"]).split()
    video["upload_meta"] = upload_meta.build(video)
    video["description"] = video["upload_meta"]["description"]
    return video


def gate(video):
    """The race gate (long format) + the sidecar check: {rule: [failures]}."""
    gen = _gen()
    res = rs.check(video, [], gen.race_safety_failures)
    res["honest_metadata"] += upload_meta.validate_race(video["upload_meta"])
    return res


def plan(name, voice="mock"):
    video = build(SCENARIOS[name], voice)
    res = gate(video)
    bad = {k: v for k, v in res.items() if v}
    if bad:
        print(json.dumps(bad, indent=2, ensure_ascii=False))
        return 1
    (ROOT / "scripts.json").write_text(json.dumps({"videos": [video]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "plan.json").write_text(json.dumps(video, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    lic = ROOT / "output" / "voice-licence.txt"
    lic.write_text("# Test fixture — never delivered. The Drive delivery uploads only lines that say commercial:<…>.\n"
                   f"{video['id']} {'mock:placeholder' if voice == 'mock' else 'pending:eleven'}\n", encoding="utf-8")
    r = video["race"]
    print(f"planned {video['id']} · {r['layout']} (long) · {r['seconds']} s · {[x['name'] for x in r['racers']]} · "
          f"{len(r['narration'])} voice cues · {len(r['inserts'])} inserts · {len(r['resets'])} push-ins · voice {voice}")
    print(f"title: {video['upload_meta']['title']}")
    return 0


# ── mock voice (no API, no credits) ─────────────────────────────────────────────────────────────────────────────────
SR = 24000


def mock_clip(text, seconds, seed):
    """A speech-shaped placeholder exactly `seconds` long: per word a train of 1–3 syllables (a 105–150 Hz voiced buzz through
    two moving formants), short gaps between words, longer at commas / full stops, ~0.12 s of air at the end."""
    import numpy as np
    from scipy import signal
    rng = np.random.default_rng(seed)
    n = int(round(seconds * SR))
    x = np.zeros(n)
    words = text.split()
    syl = [max(1, min(3, len(re.findall(r"[aeiouy]+", w.lower())))) for w in words]
    gaps = [0.16 if w.endswith((".", "?")) else 0.09 if w.endswith(",") else 0.035 for w in words]
    speak = seconds - 0.12 - sum(gaps)
    unit = speak / sum(syl)
    t, f0 = 0.0, rng.uniform(105, 125)
    for w, k, g in zip(words, syl, gaps):
        for s in range(k):
            d = unit * rng.uniform(0.85, 1.15)
            m = int(d * SR)
            tt = np.arange(m) / SR
            pitch = f0 * (1 + 0.06 * np.sin(2 * np.pi * 5 * tt)) * (1.08 if s == 0 else 0.97)
            ph = 2 * np.pi * np.cumsum(pitch) / SR
            buzz = signal.sawtooth(ph) + 0.15 * rng.standard_normal(m)
            out = np.zeros(m)
            for lo, hi in ((rng.uniform(300, 700), None), (rng.uniform(1100, 2200), None)):
                b, a = signal.butter(2, [lo / (SR / 2), min(lo * 1.6, SR / 2 - 100) / (SR / 2)], "band")
                out += signal.lfilter(b, a, buzz)
            env = np.sin(np.pi * np.clip(tt / d, 0, 1)) ** 0.7
            i0 = int(t * SR)
            seg = (out * env)[: max(0, n - i0)]
            x[i0:i0 + len(seg)] += seg
            t += d
        t += g
    x /= np.abs(x).max() + 1e-9
    return (x * 0.5 * 32767).astype("<i2")


def voice_mock(video):
    """Writes public/<cue.file> for every cue (WAV → MP3 via ffmpeg) + a manifest marking each clip mock:placeholder."""
    r, manifest = video["race"], []
    for k, c in enumerate(r["narration"]):
        dur = round(c["end"] - c["at"], 3)
        pcm = mock_clip(c["text"], dur, zlib.crc32(f"{video['id']}:{k}".encode()))
        mp3 = ROOT / "public" / c["file"]
        mp3.parent.mkdir(parents=True, exist_ok=True)
        wav = mp3.with_suffix(".wav")
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ar", "48000", "-b:a", "128k", str(mp3)], check=True)
        wav.unlink()
        manifest.append({"cue": k + 1, "file": c["file"], "at": c["at"], "end": c["end"], "seconds": dur, "text": c["text"], "licence": "mock:placeholder"})
    (voice_dir(video) / "manifest.json").write_text(json.dumps({"video": video["id"], "clips": manifest}, indent=2) + "\n", encoding="utf-8")
    print(f"mock voice: {len(manifest)} clips → public/{Path(r['narration'][0]['file']).parent}/ (placeholder, licence mock:placeholder)")
    return 0


# ── the real voice (owner-approved review cut only) ─────────────────────────────────────────────────────────────────
VOICE_PAD_IN = 0.02  # lead-in kept before the first word: cue 1 at 0.25 s → the first word lands at ≈ 0.27 s (gate: 0.20–0.30 s)
APPROVAL_ENV = "STATUS_TRAP_VOICE_APPROVED"


def _voice_mod():
    spec = importlib.util.spec_from_file_location("gv", ROOT / "scripts" / "generate-voice.py")
    gv = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gv)
    return gv


def approved(name, env=None):
    """True only when the review workflow's approval names this scenario (e.g. "car"), or says "queue" for a queued script
    (the owner approved voicing every Codex-written daily script, 2026-12-08)."""
    env = __import__("os").environ if env is None else env
    ok = [x.strip().lower() for x in str(env.get(APPROVAL_ENV, "")).split(",") if x.strip()]
    return name.lower() in ok or ("queue" in ok and SCENARIOS.get(name, {}).get("queued", False))


def ready(video):
    """(True, "") when every cue has a commercially licensed take of exactly its text that fits its window; else the reason."""
    man = voice_dir(video) / "manifest.json"
    if not man.exists():
        return False, "not voiced yet"
    clips = {c["cue"]: c for c in json.loads(man.read_text(encoding="utf-8")).get("clips", [])}
    for k, c in enumerate(video["race"]["narration"]):
        got = clips.get(k + 1)
        if not got or got.get("text") != c["text"]:
            return False, f"cue {k + 1}: no take of the current line"
        if not str(got.get("licence", "")).startswith("commercial:"):
            return False, f"cue {k + 1}: take not commercially licensed"
        if not (ROOT / "public" / c["file"]).exists():
            return False, f"cue {k + 1}: {c['file']} missing"
        if got["seconds"] > c["end"] - c["at"] + 0.02:
            return False, f"cue {k + 1}: take runs {got['seconds']:.2f} s, longer than its window"
    return True, ""


def licence_of(video):
    """The narration licence recorded with the takes (e.g. commercial:starter)."""
    man = json.loads((voice_dir(video) / "manifest.json").read_text(encoding="utf-8"))
    return sorted({c["licence"] for c in man["clips"]})[0]


def voice_queue():
    """Voices every queued script that isn't ready yet (credits only for new or changed lines; ready ones are skipped)."""
    done = 0
    for sid, sc in SCENARIOS.items():
        if not sc.get("queued"):
            continue
        video = build(sc, "eleven")
        ok, why = ready(video)
        if ok:
            print(f"{sid}: ready (all takes reused)")
            continue
        bad = {k: v for k, v in gate(video).items() if v}
        if bad:
            sys.exit(f"{sid}: fails the long-format gate before any voicing: {json.dumps(bad, ensure_ascii=False)}")
        print(f"{sid}: {why} → voicing")
        voice_eleven(video, sid)
        done += 1
    print(f"voice-queue: {done} script(s) voiced")
    return 0


def review_queue(used=(), mock=False):
    """scripts.json with every queued script not used by a daily run yet, for the render + verify: the real takes (each
    ready), or with mock=True the local QA fixture — placeholder voice, no API call, no credits (owner, 2026-12-09: Codex QAs
    the local build before the final MP4 is made)."""
    vids = []
    for sid, sc in SCENARIOS.items():
        if not sc.get("queued") or f"long:{sid}" in used:
            continue
        video = build(sc, "mock" if mock else "eleven")
        if mock:
            bad = {k: v for k, v in gate(video).items() if v}
            if bad:
                sys.exit(f"{sid}: fails the long-format gate: {json.dumps(bad, ensure_ascii=False)}")
            voice_mock(video)
        else:
            ok, why = ready(video)
            if not ok:
                sys.exit(f"{sid}: {why}")
        vids.append(video)
    if not vids:
        print("review-queue: nothing to review")
        return 0
    (ROOT / "scripts.json").write_text(json.dumps({"videos": vids}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    (ROOT / "output").mkdir(exist_ok=True)
    (ROOT / "output" / "voice-licence.txt").write_text(
        "# Long-script review cuts — QA artifacts, never a daily-video-N delivery.\n"
        + "".join(f"{v['id']} {'mock:placeholder' if mock else licence_of(v)}\n" for v in vids), encoding="utf-8")
    print("review-queue: " + ", ".join(v["id"] for v in vids))
    return 0


def voice_order(narration):
    """Cue indices, densest (words per second of window) first: an overrun shows up after the fewest paid takes."""
    rate = lambda k: len(narration[k]["text"].split()) / (narration[k]["end"] - narration[k]["at"])  # noqa: E731
    return sorted(range(len(narration)), key=lambda k: (-rate(k), k))


def voice_eleven(video, name):
    """Voices every cue with ElevenLabs (paid plan verified first), reusing unchanged takes from the manifest; trims only
    dead air (VOICE_PAD_IN before the first word), applies the studio finish and stops if a take runs past its cue window."""
    import os
    if not approved(name):
        sys.exit(f"voice --eleven spends ElevenLabs credits and needs the owner's go-ahead: it runs only with {APPROVAL_ENV}={name} "
                 "(set by the owner-approved review workflow). Nothing was voiced.")
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not key:
        sys.exit("ELEVENLABS_API_KEY is not set — the review workflow passes it from GitHub Secrets. Nothing was voiced.")
    gv = _voice_mod()
    import voice_align as va
    licence, note = gv.check_licence(key)  # stops on a free plan / inactive subscription / unreadable plan
    sc = SCENARIOS[name]
    voice_id = sc.get("voice_id") or os.environ.get("ELEVENLABS_VOICE_ID", "").strip() or gv.ELEVEN_DEFAULT
    vname, model, mname = gv.describe(voice_id, os.environ.get("ELEVENLABS_MODEL_ID", "").strip() or gv.ELEVEN_MODEL, key)
    settings = gv.eleven_settings(model)
    tag = f"eleven|{voice_id}|{model}|{json.dumps(settings, sort_keys=True)}|{va.STUDIO_VERSION}|pad{VOICE_PAD_IN}"
    print(f"voice: {vname} ({voice_id}) · {mname} · {settings} · {note}")
    folder = voice_dir(video)
    folder.mkdir(parents=True, exist_ok=True)
    mpath = folder / "manifest.json"
    old = {c["cue"]: c for c in json.loads(mpath.read_text(encoding="utf-8")).get("clips", [])} if mpath.exists() else {}
    narr, clips, spent = video["race"]["narration"], dict(old), 0

    def save():
        mpath.write_text(json.dumps({"video": video["id"], "clips": [clips[k] for k in sorted(clips)]}, indent=2) + "\n", encoding="utf-8")

    for k in voice_order(narr):
        c, cue = narr[k], k + 1
        dst, window = ROOT / "public" / c["file"], round(c["end"] - c["at"], 3)
        prev = old.get(cue)
        if prev and prev.get("text") == c["text"] and prev.get("tag") == tag and str(prev.get("licence", "")).startswith("commercial:") and dst.exists():
            print(f"  cue {cue}: reused take ({prev['seconds']:.2f} s / {window:.2f} s)")
            clips[cue] = {**prev, "at": c["at"], "end": c["end"]}
            if prev["seconds"] > window + 0.02:
                sys.exit(f"cue {cue}: the cached take runs {prev['seconds']:.2f} s, longer than its {window:.2f} s window. Nothing was rendered.")
            continue
        raw = folder / f"{cue:02d}.raw.mp3"
        gv.eleven_synth(c["text"], voice_id, model, str(raw), key)
        spent += len(c["text"])
        dur, starts = va.trim_and_time(str(raw), str(dst), c["text"], pad_in=VOICE_PAD_IN)
        raw.unlink()
        clips[cue] = {"cue": cue, "file": c["file"], "at": c["at"], "end": c["end"], "seconds": dur, "text": c["text"],
                      "first_word_s": round(c["at"] + (starts[0] if starts else VOICE_PAD_IN), 3), "voice": vname,
                      "tag": tag, "licence": licence}
        save()
        print(f"  cue {cue}: voiced {dur:.2f} s / {window:.2f} s window ({len(c['text'].split())} words)")
        if dur > window + 0.02:  # the read is never sped up: the line needs fewer words — stop before spending more
            sys.exit(f"cue {cue} runs {dur:.2f} s, longer than its {window:.2f} s window: the line needs fewer words (a script change "
                     f"for Codex) or a quicker narrator, never a faster read. {spent} characters sent this run; voiced takes are "
                     "cached for reuse; nothing was rendered.")
    clips = {k: v for k, v in clips.items() if k <= len(narr)}
    save()
    (ROOT / "output").mkdir(exist_ok=True)
    (ROOT / "output" / "voice-licence.txt").write_text(
        "# Owner-approved review cut (status-trap) — a workflow artifact for QA, never a daily-video-N delivery.\n"
        f"{video['id']} {licence}\n", encoding="utf-8")
    print(f"real voice: {len(narr)} cues ({spent} characters sent to ElevenLabs this run; the rest reused) · {vname} · {licence}")
    return 0


# ── verify the rendered fixture ──────────────────────────────────────────────────────────────────────────────────────
def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def loudness(mp4, start=None, dur=None):
    pick = (["-ss", f"{start:.3f}", "-t", f"{dur:.3f}"] if start is not None else [])
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *pick, "-i", str(mp4), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    summary = err[err.rfind("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", summary).group(1))
    peak = float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary).group(1))
    return i, peak


def still(mp4, t, name):
    path = OUT / name
    path.unlink(missing_ok=True)
    pick = ["-sseof", "-3", "-i", str(mp4)] if t is None else ["-ss", f"{t:.3f}", "-i", str(mp4), "-frames:v", "1"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *pick, "-update", "1", str(path)], check=True)
    return path if path.exists() and path.stat().st_size else None


def stills_plan(r):
    shots = [(0.0, "00-frame0.png"), (0.1, "01-motion.png")]
    shots += [(d["at"] + 0.25, f"{10 + k:02d}-insert-{d['kind']}-{rs.slug(r['racers'][d['racer']]['name'])}.png") for k, d in enumerate(r["inserts"])]
    shots += [(x["out"] + 0.3, f"{30 + k:02d}-fail-{rs.slug(x['name'])}.png") for k, x in enumerate(sorted((x for x in r["racers"] if "out" in x), key=lambda x: x["out"]))]
    shots += [(r["finish"] + 0.5, "40-winner.png"), (r["prompt_at"] + 0.4, "41-prompt.png"), (None, "42-last-frame.png")]
    return shots


def verify(mp4):
    mp4 = Path(mp4)
    OUT.mkdir(parents=True, exist_ok=True)
    listed = json.loads((ROOT / "scripts.json").read_text(encoding="utf-8")).get("videos", []) if (ROOT / "scripts.json").exists() else []
    video = next((v for v in listed if v["id"] == mp4.stem), None) or json.loads((OUT / "plan.json").read_text(encoding="utf-8"))
    r = video["race"]
    info = probe(mp4)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    # the picture's own length (the container runs ~0.1 s longer: AAC priming / padding on the audio stream)
    dur = float(v.get("duration") or info["format"]["duration"])
    num, den = (int(x) for x in v["avg_frame_rate"].split("/"))
    fails = []
    if (v["width"], v["height"]) != (1080, 1920):
        fails.append(f"size {v['width']}x{v['height']} (want 1080x1920)")
    if v.get("codec_name") != "h264" or v.get("pix_fmt") != "yuv420p":
        fails.append(f"codec / pixel format {v.get('codec_name')} / {v.get('pix_fmt')} (want h264 / yuv420p)")
    if v.get("color_primaries") not in ("bt709", None) or v.get("color_space") not in ("bt709", None):
        fails.append(f"colour {v.get('color_primaries')} / {v.get('color_space')} (want bt709)")
    if abs(num / den - 60) > 0.01:
        fails.append(f"{num / den:.2f} fps (want 60)")
    if abs(dur - r["seconds"]) > 0.08:
        fails.append(f"duration {dur:.2f} s (want {r['seconds']} s)")
    lufs = peak = None
    cues = []
    if a is None:
        fails.append("no audio stream")
    else:
        lufs, peak = loudness(mp4)
        if abs(lufs - LUFS) > LUFS_TOL or peak > PEAK_MAX:
            fails.append(f"loudness {lufs:.1f} LUFS / peak {peak:.1f} dBFS (want {LUFS:.0f} ± {LUFS_TOL:.0f} LUFS, peak ≤ {PEAK_MAX:.0f} dBFS)")
        # every clip fits its cue window (the read is trimmed, never sped up) and the end stays clear for the prompt + loop
        for k, c in enumerate(r["narration"]):
            clip = ROOT / "public" / c["file"]
            got = float(probe(clip)["format"]["duration"]) if clip.exists() else None
            cues.append({"cue": k + 1, "at": c["at"], "end": c["end"], "clip_s": got})
            if got is None:
                fails.append(f"cue {k + 1}: clip {c['file']} missing")
            elif got > c["end"] - c["at"] + 0.08:
                fails.append(f"cue {k + 1}: clip runs {got:.2f} s, longer than its {c['end'] - c['at']:.2f} s window")
        if video["voice"] == "eleven":  # the real voice: every take licensed, the first word at 0.20–0.30 s
            man = voice_dir(video) / "manifest.json"
            clips = json.loads(man.read_text(encoding="utf-8")).get("clips", []) if man.exists() else []
            if len(clips) != len(r["narration"]) or not all(str(x.get("licence", "")).startswith("commercial:") for x in clips):
                fails.append("real voice: not every cue has a commercially licensed take")
            fw = clips[0].get("first_word_s") if clips else None
            cues.append({"first_word_s": fw, "narrator": clips[0].get("voice") if clips else None})
            if fw is None or not 0.2 <= fw <= 0.3:
                fails.append(f"first word at {fw} s (want 0.20–0.30 s)")
        tail, _ = loudness(mp4, r["prompt_at"], r["seconds"] - r["prompt_at"] - 0.05)
        cues.append({"prompt_window_lufs": tail})
    got = [(name, still(mp4, t, name)) for t, name in stills_plan(r)]
    fails += [f"no still written for {name}" for name, p in got if p is None]
    report = {"video_id": video["id"], "layout": r["layout"], "format": r.get("format"), "voice": video["voice"],
              "racers": [x["name"] for x in r["racers"]], "title": video["upload_meta"]["title"], "tags": video["upload_meta"]["tags"],
              "duration_s": round(dur, 3), "size": f"{v['width']}x{v['height']}", "fps": round(num / den, 3), "codec": v.get("codec_name"),
              "pix_fmt": v.get("pix_fmt"), "color": [v.get("color_primaries"), v.get("color_transfer"), v.get("color_space")],
              "integrated_lufs": lufs, "true_peak_dbfs": peak, "cues": cues, "stills": [p.name for _, p in got if p], "failures": fails,
              "status": "passed" if not fails else "failed"}
    (OUT / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    summary = __import__("os").environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(f"### Status Trap fixture — {report['status']}\n\n| | |\n|---|---|\n"
                     + "".join(f"| {k} | {report[k]} |\n" for k in ("video_id", "title", "tags", "voice", "racers", "duration_s", "size", "fps",
                                                                    "pix_fmt", "color", "integrated_lufs", "true_peak_dbfs"))
                     + ("\n**Failures:** " + "; ".join(fails) + "\n" if fails else "") + "\n")
    return 1 if fails else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("step", choices=["plan", "voice", "verify", "voice-queue", "review-queue"])
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--mock", action="store_true", help="voice: placeholder clips (no API call, no credits)")
    ap.add_argument("--eleven", action="store_true", help="plan / voice: the real ElevenLabs voice (owner-approved review cut only)")
    a = ap.parse_args()
    if a.step == "voice-queue":
        sys.exit(voice_queue())
    if a.step == "review-queue":
        hist = ROOT / "history" / "used-topics.json"
        used = {h.get("key") for h in json.loads(hist.read_text(encoding="utf-8")).get("used", [])} if hist.exists() else set()
        sys.exit(review_queue(used, mock=a.mock))
    if a.step == "plan":
        sys.exit(plan(a.arg or "car", "eleven" if a.eleven else "mock"))
    if a.step == "voice":
        planned = json.loads((OUT / "plan.json").read_text(encoding="utf-8"))
        if a.eleven:
            sys.exit(voice_eleven(planned, next(k for k, sc in SCENARIOS.items() if sc["id"] == planned["id"])))  # noqa: E501
        if not a.mock:
            sys.exit("Pick --mock (placeholder, no credits) or --eleven (real voice: spends ElevenLabs credits and needs the owner's go-ahead).")
        sys.exit(voice_mock(planned))
    sys.exit(verify(a.arg))
