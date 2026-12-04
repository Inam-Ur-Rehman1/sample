"""Race & elimination studio (user, 2026-12-03): zero-voice multi-competitor stickman race videos — casting, beat schedule,
checks, rotation, 4-hour slots and the SEO sidecar fields.

The daily workflow runs every 4 hours (cron "0 */4 * * *") and makes ONE video per slot (slot key YYYYMMDD-HH, HH = the
4-hour block in UTC). Each video: one of 4 layouts (never the same layout twice in a row, least-recently-used first), a
cast drawn from the trait libraries below (a cast is never repeated; the winner trait doesn't come back within the last
7 videos — the barbell's mystery ??? is exempt), jittered beats, a rotated palette and its own synth track.
"""
import json
import random
import re
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LAYOUTS = ["pullup-bar-endurance", "rope-climb-race", "barbell-elimination", "mountain-climb-race", "escape-chase"]
SHORT = {"pullup-bar-endurance": "pullup", "rope-climb-race": "rope", "barbell-elimination": "barbell", "mountain-climb-race": "mountain",
         "escape-chase": "escape"}
# Creative Director (user, 2026-12-04): moving races (labels above the heads, the camera follows, ×1.30–1.35 fail push-ins)
# vs stationary challenges (the Zone A scoreboard); 18–26 s; the final prompt holds ≤ 1.0 s and cuts straight back to frame 0
MOVING = ("rope-climb-race", "mountain-climb-race", "escape-chase")
# Retention data (user, 2026-12-04, 48 h YouTube Studio): rope 57.8 % / mountain 56.6 % stayed-to-watch vs barbell 44.3 % with
# 0 feed reach → ~75 % of slots are motion races ("who gets to the flag / summit / exit?"): a stationary challenge only when
# none of the last STATIONARY_GAP races was one (3 motion races, then 1 stationary = 75 %), and the barbell at most once in
# any 6 consecutive videos (not in the last BARBELL_GAP). Runtime 18–23 s (Avg. % viewed was ~76 % at 28–30 s).
STATIONARY_GAP = 3
BARBELL_GAP = 5
SECONDS = (18.0, 23.0)
PROMPT_HOLD = 0.9  # seconds the end prompt is on screen (≤ 1.0)
UNDERDOG = ("pullup-bar-endurance", "rope-climb-race", "mountain-climb-race", "escape-chase")  # the winner starts last
TAUNT = "TOO SLOW"
# ElevenLabs music rotation (user, 2026-12-04): public/audio/race-track-1..4.mp3 are generated ON DEMAND only
# (scripts/generate-elevenlabs-music.py / Actions → "ElevenLabs music tracks") and committed; the 4-hour runs just rotate
# across the committed files (0 credits) and fall back to the per-video procedural synth when none is there.
MUSIC_TRACKS = [f"race-track-{i}.mp3" for i in range(1, 5)]
MUSIC_MANIFEST = ROOT / "public" / "audio" / "race-tracks.json"
SFX_PACK = {"impact": "eleven-impact", "whoosh": "eleven-whoosh"}


def cached_tracks(root=ROOT):
    """The ElevenLabs tracks that exist AND carry a commercial licence in the manifest, in rotation order."""
    try:
        known = {x["file"]: x for x in json.loads((root / "public" / "audio" / "race-tracks.json").read_text(encoding="utf-8")).get("tracks", [])}
    except (OSError, ValueError):
        return []
    return [t for t in MUSIC_TRACKS if (root / "public" / "audio" / t).exists() and str(known.get(t, {}).get("licence", "")).startswith("commercial:")]


def cached_sfx(root=ROOT):
    """{"impact": "eleven-impact", …} for the ElevenLabs SFX that exist with a commercial licence."""
    try:
        known = {x["file"]: x for x in json.loads((root / "public" / "audio" / "race-tracks.json").read_text(encoding="utf-8")).get("sfx", [])}
    except (OSError, ValueError):
        return {}
    return {k: v for k, v in SFX_PACK.items() if (root / "public" / "sfx" / f"{v}.mp3").exists() and str(known.get(f"{v}.mp3", {}).get("licence", "")).startswith("commercial:")}


def layout_order(races):
    """Layouts to try for the next slot, best first: never the previous layout; motion races least-recently-used first;
    a stationary challenge (pull-up / barbell) only after STATIONARY_GAP motion races, the barbell at most 1 in 6. Layouts
    that break the quota come last, only as a fallback if no allowed layout can be cast."""
    prev = races[-1]["layout"] if races else None
    last = lambda l: max((i for i, h in enumerate(races) if h.get("layout") == l), default=-1)
    recent = [h.get("layout") for h in races[-STATIONARY_GAP:]]
    stationary_ok = not any(l not in MOVING for l in recent)
    def allowed(l):
        if l in MOVING:
            return True
        if not stationary_ok:
            return False
        return l != "barbell-elimination" or "barbell-elimination" not in [h.get("layout") for h in races[-BARBELL_GAP:]]
    cands = [l for l in LAYOUTS if l != prev]
    # a due stationary slot goes to the stationary layout (LRU); otherwise motion races, least-recently-used first
    key = lambda l: (not allowed(l), (l in MOVING) if stationary_ok else 0, last(l), LAYOUTS.index(l))
    return sorted(cands, key=key)


def pick_track(races, available):
    """Least-recently-used cached track, never the previous race's track (when there is a choice); None → procedural."""
    if not available:
        return None
    last = lambda t: max((i for i, h in enumerate(races) if h.get("music") == t), default=-1)
    prev = races[-1].get("music") if races else None
    cands = [t for t in available if t != prev] or list(available)
    return sorted(cands, key=lambda t: (last(t), available.index(t)))[0]


WINNER_WINDOW = 7  # the "7-video cooldown": a winner trait doesn't headline again within the last 7 videos
TWIST_GAP = 6.0  # seconds: the longest stretch without a plot twist
# 9:16 eye-tracking rules (user, 2026-12-03): a pattern reset (camera push-in / pan, impact, time jump, weather shift) at least
# every 4 s, with one around 40 % and around 80 % of the runtime. Camera keys in ticks of 1/30 s — mirrors KEY in spec.ts.
TICK = 30
KEYS = {"pre": 34, "close": 8, "hold": 24, "pan": 44, "wide": 66, "fin_pre": 26, "fin_close": 4, "fin_hold": 34,
        "reset_in": 18, "reset_hold": 24, "reset_out": 18}
RESET_GAP = 4.0
MARKS = (0.4, 0.8)
MARK_TOL = 0.75
TEASE_AT, TEASE_Z = 1.0, 1.35  # the opening push-in on the fake-out lead (the ??? on the barbell)
TEASE_Z_MOVING = 1.22  # moving races: a gentler tease under the ×1.32 fail push-ins
RESET_LEN = (KEYS["reset_in"] + KEYS["reset_hold"] + KEYS["reset_out"]) / TICK
WORD_GAP = 0.28  # em between words on every HUD card (flex gap) — zones.ts
CARD_W = 784  # the 800 px column minus a little air
SLOT_HOURS = 4
PALETTES = ["warm-amber", "cool-cyan", "crimson", "emerald", "silver-blue"]
RACE_TAGS = ["shorts", "motivation", "discipline", "mindset", "stickman"]
RACE_HASHTAGS = "#shorts #motivation #discipline #mindset #stickman"

COLORS = {  # glowing, colour-coded — every trait has its own hue
    "FEAR": "168, 120, 255", "EGO": "255, 196, 70", "ANGER": "255, 72, 86", "DOUBT": "150, 172, 205", "EXCUSES": "255, 150, 90",
    "LAZINESS": "120, 200, 190", "PRIDE": "255, 100, 200", "ENVY": "120, 230, 120", "PANIC": "255, 232, 92", "COMFORT": "255, 172, 196",
    "DISTRACTION": "90, 222, 255", "OVERTHINKING": "140, 140, 255", "STRESS": "205, 118, 255", "NERVES": "182, 206, 255",
    "REGRET": "176, 152, 140", "IMPATIENCE": "255, 118, 58", "JEALOUSY": "100, 212, 150", "GREED": "212, 222, 80",
    "HYPE": "255, 90, 170", "SHORTCUT": "160, 255, 90", "TALENT": "255, 214, 120", "LUCK": "120, 255, 200", "SPEED": "255, 240, 140",
    "RUSH": "255, 124, 124", "QUICK FIX": "176, 255, 130", "FLEX": "255, 176, 92",
    "HUSTLE": "255, 186, 60", "FRENZY": "255, 92, 150", "OVERWORK": "236, 120, 80",
    "OBSESSION": "255, 140, 50", "INTENSITY": "255, 104, 68", "ADRENALINE": "255, 80, 124", "PERFECTION": "232, 202, 255", "OVERDRIVE": "255, 164, 36",
    "MOTIVATION": "255, 110, 199", "INSPIRATION": "255, 150, 232", "EXCITEMENT": "255, 202, 104", "MOOD": "192, 162, 255", "WILLPOWER": "255, 222, 146",
    "DISCIPLINE": "90, 170, 255", "CONSISTENCY": "80, 222, 255", "PATIENCE": "130, 240, 200", "FOCUS": "202, 236, 255", "GRIT": "172, 192, 212",
    "HABIT": "110, 200, 255", "ROUTINE": "142, 212, 255", "PERSISTENCE": "100, 190, 240", "RESILIENCE": "120, 232, 255",
    "DAY 1": "236, 236, 236", "BEGINNER": "236, 236, 236", "NEW YOU": "236, 236, 236", "???": "205, 212, 255",
}
ALTS = ["255, 72, 86", "90, 170, 255", "160, 255, 90", "255, 196, 70", "168, 120, 255", "255, 110, 199", "80, 222, 255", "255, 140, 50"]
TRAITS = {
    "loser": ["FEAR", "EGO", "ANGER", "DOUBT", "EXCUSES", "LAZINESS", "PRIDE", "ENVY", "PANIC", "COMFORT", "DISTRACTION", "OVERTHINKING",
              "STRESS", "NERVES", "REGRET", "IMPATIENCE", "JEALOUSY", "GREED"],
    "surge": ["EGO", "SHORTCUT", "HYPE", "TALENT", "LUCK", "SPEED", "RUSH", "QUICK FIX", "FLEX", "GREED"],
    "burnout": ["OBSESSION", "INTENSITY", "ADRENALINE", "PERFECTION", "OVERDRIVE", "HUSTLE", "FRENZY", "OVERWORK"],
    # the pull-up quitter: the fleeting feelings, plus the everyday excuses that also let go early (2026-12-04)
    "quitter": ["MOTIVATION", "INSPIRATION", "EXCITEMENT", "MOOD", "HYPE", "WILLPOWER", "EXCUSES", "LAZINESS", "COMFORT", "DISTRACTION",
                "DOUBT", "FEAR"],
    "winner": ["DISCIPLINE", "CONSISTENCY", "PATIENCE", "FOCUS", "GRIT", "HABIT", "ROUTINE", "PERSISTENCE", "RESILIENCE"],
    "rookie": ["DAY 1", "BEGINNER", "NEW YOU"],
}
CALLOUTS = {
    "barbell": ["{N} FOLDS", "{N} CRACKS", "{N} DROPS IT", "{N} GIVES IN", "{N} BREAKS"],
    "quitter": ["{N} LETS GO", "{N} FADES", "{N} QUITS"],
    "burnout": ["BURNED OUT", "{N} BURNS OUT", "OUT OF FUEL"],
    "surge": ["{N} SLIPS", "{N} SNAPS", "{N} FALLS"],
    "falsepeak": ["FALSE PEAK"],
    "storm": ["STORM HITS", "{N} TURNS BACK"],
    "stall": ["OUT OF GAS", "{N} STALLS"],
    "caught": ["{N} IS CAUGHT", "{N} FREEZES", "{N} LOOKS BACK"],
    "trip": ["{N} TRIPS", "{N} WIPES OUT", "{N} GOES DOWN"],
}
BUBBLES = {
    "quit_early": ["I'll start tomorrow", "Maybe Monday", "Too tired today", "Not today"],
    "quit_late": ["He was lucky", "Must be genetics", "Easy for him", "Just lucky"],
    "surge": ["Watch this", "Easy way up", "Too slow", "Catch me"],
    "falsepeak": ["Made it!", "Too easy", "Top already?"],
    "rookie": ["We made it", "Thanks, coach", "Never quitting"],
    "react": ["NO WAY", "WHO IS THAT?", "IMPOSSIBLE", "WAIT, WHAT?"],  # the beaten racers react to the winner ("HOW?!" first)
}
HEADERS = {  # the bet, 2–4 words on one line under the live counter (Zone A)
    "barbell-elimination": ["LAST ONE HOLDING WINS", "WHO HOLDS IT LONGEST?", "LAST ONE STANDING WINS"],
    "pullup-bar-endurance": ["WHO LETS GO FIRST?", "LAST ONE HANGING WINS", "WHO'S STILL HANGING ON?"],
    "rope-climb-race": ["WHO REACHES THE TOP?", "RACE TO THE TOP", "WHO CLIMBS FASTEST?"],
    "mountain-climb-race": ["WHO REACHES THE SUMMIT?", "RACE TO THE SUMMIT", "WHO SUMMITS FIRST?"],
    "escape-chase": ["WHO SURVIVES?", "WHO ESCAPES?", "WHO MAKES IT OUT?"],
}
PROMPTS = {
    # one clean line of 2–4 words each (≥ 60 px inside the 800 px column), so the last frame reads instantly and loops
    "barbell-elimination": ["WHO IS ??? COMMENT.", "NAME THE ???", "GUESS WHO ??? IS."],
    "other": ["WHICH ONE ARE YOU?", "WHO DID YOU PICK?", "COMMENT YOUR PICK.", "PICK YOUR RACER."],
}
TITLES = {  # curiosity / bet titles (Title Case names), under 65 characters with " #shorts"
    "barbell-elimination": ["{A} vs {B} vs {C} vs ???", "Who Holds {TO} KG the Longest?", "{A}, {B} or {C}: Who Drops It First?"],
    "pullup-bar-endurance": ["{Q} vs {B} vs {W}: Who Lets Go First?", "{Q} vs {W}: Day 1 to Day 365", "Who Is Still Hanging on Day 365?"],
    "rope-climb-race": ["{S1} vs {S2} vs {W}: Who Reaches the Top?", "{S1} vs {W}: Who Climbs Fastest?", "Who Reaches the Top First?"],
    "mountain-climb-race": ["{F} vs {W}: Who Makes the Summit?", "{F} vs {T} vs {W}: The Summit Race", "Who Reaches the Summit First?"],
    "escape-chase": ["{S} vs {B} vs {W}: Who Escapes?", "{S} vs {W}: Who Makes It Out?", "Who Outruns the {HAZ}?"],
}
HOOKS = {
    "barbell-elimination": "{A}, {B} and {C} hold {FROM} KG overhead while the weight climbs to {TO}.",
    "pullup-bar-endurance": "{Q}, {B} and {W} hang on the same bar from Day 1 to Day 365.",
    "rope-climb-race": "{S1} and {S2} race up the ropes first, but the fastest start isn't the winner.",
    "mountain-climb-race": "{F} hits a false peak while the storm picks off the climbers one by one.",
    "escape-chase": "{S} sprints ahead while the {haz} swallows the slow ones, but the runner in last place isn't done yet.",
}
CTAS = ["Who did you pick?", "Who did you bet on?", "Which one are you?", "Did you guess the winner?"]
PINS = ["Who did you pick before the end?", "Which one did you bet on?", "Who did you think would win?",
        "Which one are you right now?", "Did you guess right? Who did you pick?"]
# ── endless variety (user, 2026-12-04: "never stop at 6 videos a day") ───────────────────────────────────────────────
# Besides the cast, three layouts carry a visible variant that is part of the uniqueness key (cast_key):
# barbell = the weight ladder, pull-up = the weather arc across the 3 time jumps, escape = the hazard chasing the runners.
COUNTERS = [(frm, to) for frm in (40, 50, 60, 70, 80) for to in range(200, 310, 10)]  # 55 KG ladders, all in 10 KG pops
# atmosphere across the time jumps (user, 2026-12-03): a dark spotlight (Day 1) → one weather per DAYS LATER card → a warm
# golden spotlight on the winner (GoldenSpot at the finish). The first arc is the original; each arc escalates.
WEATHER = [("clear", "rain", "snow"), ("clear", "storm", "snow"), ("rain", "storm", "snow"), ("clear", "rain", "storm"),
           ("rain", "snow", "storm"), ("clear", "snow", "storm"), ("rain", "snow", "dawn"), ("storm", "snow", "dawn")]
# escape-chase: what chases the runners (Escape.tsx HAZARDS — fire, flood, toxic sludge, sandstorm) and its word in the copy
HAZARDS = {"fire": "FIRE", "flood": "FLOOD", "toxic": "SLUDGE", "sand": "SANDSTORM"}
HAZARD_HEADERS = ["WHO OUTRUNS THE {H}?", "ESCAPE THE {H}"]
REPEAT_WINDOW = 720  # race videos (= 120 days at 6 a day): once every fresh cast is used, a cast may come back after this
VARIETY_MODES = ("fresh", "rotate", "reuse")  # race_video tries them in order, so the generator can never run dry


def variant_of(r):
    """The visible variant of a race spec beyond its cast ("" for rope / mountain)."""
    lay = r.get("layout")
    if lay == "barbell-elimination" and r.get("counter"):
        return f"{r['counter']['from']}-{r['counter']['to']}kg"
    if lay == "pullup-bar-endurance" and r.get("events"):
        return "-".join(e.get("weather", "clear") for e in r["events"])
    if lay == "escape-chase":
        return r.get("hazard", "fire")
    return ""


def cast_key(layout, names, variant=""):
    return f"{layout}:{'+'.join(sorted(names))}" + (f"|{variant}" if variant else "")


def cast_used(key, keys):
    """A cast is used when its exact key is, or — for history written before variants existed — its bare cast is."""
    return key in keys or key.split("|")[0] in keys


def recent_variants(races, layout, n=2):
    """The variants (weight ladder / weather arc / hazard) of the last n videos of `layout` — the next one picks another."""
    return [h["key"].split("|")[1] for h in [h for h in races if h.get("layout") == layout and "|" in h.get("key", "")][-n:]]


def variety_casts(races, mode):
    """The cast keys a new video must avoid: all of history (fresh), the last REPEAT_WINDOW races (rotate), none (reuse)."""
    if mode == "reuse":
        return set()
    return {h.get("key") for h in (races if mode == "fresh" else races[-REPEAT_WINDOW:])}

# ── text measuring (same Inter metrics as the Remotion text fit) ─────────────────────────────────────────────────────
_M = json.loads((ROOT / "src" / "templates" / "viral" / "inter-metrics.json").read_text(encoding="utf-8"))


def text_width(s, size, tracking=1):
    return sum(_M["widths"].get(c, _M["fallback"]) for c in s) * size + tracking * max(0, len(s) - 1)


def fits_lines(text, size, maxw=784, lines=2):
    words, rows, cur = text.split(), [], ""
    for w in words:
        nxt = (cur + " " + w).strip()
        if text_width(nxt, size) <= maxw:
            cur = nxt
        else:
            if not cur or text_width(w, size) > maxw:
                return False
            rows.append(cur)
            cur = w
    rows.append(cur)
    return len(rows) <= lines


def card_lines(text, size, maxw=CARD_W, lines=2):
    """The HUD's card split (zones.ts cardLines): words joined by the 0.28 em gap, the most balanced ≤ `lines` split, or None."""
    words = text.split()
    width = lambda ws: sum(text_width(w, size) for w in ws) + WORD_GAP * size * max(0, len(ws) - 1)
    if width(words) <= maxw:
        return [" ".join(words)]
    if lines < 2:
        return None
    best = None
    for i in range(1, len(words)):
        a, b = words[:i], words[i:]
        if width(a) <= maxw and width(b) <= maxw and (best is None or abs(width(a) - width(b)) < best[0]):
            best = (abs(width(a) - width(b)), [" ".join(a), " ".join(b)])
    return best[1] if best else None


def title_case(name):
    return "???" if name == "???" else " ".join(w if w.isdigit() else w.capitalize() for w in name.split())


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# ── slots ────────────────────────────────────────────────────────────────────────────────────────────────────────────
def slot_key(now):
    """YYYYMMDD-HH of the 4-hour block (UTC) that `now` falls in: 00, 04, 08, 12, 16 or 20."""
    return f"{now:%Y%m%d}-{now.hour // SLOT_HOURS * SLOT_HOURS:02d}"


def slot_date(slot):
    return f"{slot[:4]}-{slot[4:6]}-{slot[6:8]}"


# ── casting + beats ──────────────────────────────────────────────────────────────────────────────────────────────────
def _distinct_colors(names):
    out = []
    for n in names:
        c = COLORS.get(n, ALTS[len(out) % len(ALTS)])
        rgb = [int(x) for x in c.split(",")]
        if any(sum((a - b) ** 2 for a, b in zip(rgb, [int(x) for x in o.split(",")])) ** 0.5 < 70 for o in out) and n != "???":
            c = next(a for a in ALTS if all(sum((p - q) ** 2 for p, q in zip([int(x) for x in a.split(",")], [int(x) for x in o.split(",")])) ** 0.5 >= 70 for o in out))
        out.append(c)
    return out


def _callout(rnd, kind, name, avoid=()):
    opts = [c.replace("{N}", name) for c in CALLOUTS[kind]]
    ok = [c for c in opts if len(c.split()) <= 3]
    fresh = [c for c in ok if c.replace(name, "{N}") not in avoid]
    return rnd.choice(fresh or ok or ["FALLS"])


def _j(rnd, x, a=0.3):
    return round(x + rnd.uniform(-a, a), 1)


def _taunts(racers, rnd, who):
    """Underdog twist: the racers in `who` (in order) flash "TOO SLOW" at the last-placed winner — 0.4 s, then 2.3 s."""
    for k, x in enumerate(who[:2]):
        x.setdefault("bubbles", []).insert(0, {"at": [0.4, 2.3][k], "text": TAUNT})


AFTER = {"barbell-elimination": 1.6, "pullup-bar-endurance": 2.0, "rope-climb-race": 2.4, "mountain-climb-race": 1.8, "escape-chase": 1.8}


def build_race(layout, rnd, recent_winners, used_casts, recent_variants=()):
    """One cast + beat schedule for `layout`; returns (spec, names dict for titles) or None if no fresh cast was found.
    Creative Director beats (user, 2026-12-04): 18–26 s — the first fail at ≈ 4.4 s (after the 1.0 s opening tease), fails
    ≈ 4.4 s apart, the finish ≈ 3.4 s after the last fail, the prompt AFTER[layout] s later, held PROMPT_HOLD s."""
    pick_winner = lambda: rnd.choice([n for n in TRAITS["winner"] if n not in recent_winners] or TRAITS["winner"])
    fresh = lambda opts, tag: rnd.choice([o for o in opts if tag(o) not in recent_variants] or opts)  # not the last 2 variants
    for _ in range(200):
        if layout == "barbell-elimination":
            losers = rnd.sample(TRAITS["loser"], 3)
            racers = [{"name": n, "role": "loser"} for n in losers] + [{"name": "???", "role": "steady", "winner": True, "mystery": True}]
            rnd.shuffle(racers)
            outs = [_j(rnd, 4.4, 0.2), _j(rnd, 8.8, 0.2), _j(rnd, 13.2, 0.2)]
            order = rnd.sample(losers, 3)
            used_calls = []
            for n in order:  # in fail order, each with its own callout
                x = next(r for r in racers if r["name"] == n)
                x["out"] = outs[order.index(n)]
                x["callout"] = _callout(rnd, "barbell", n, used_calls)
                used_calls.append(x["callout"].replace(n, "{N}"))
            fin = _j(rnd, 16.8, 0.1)
            wi = next(i for i, x in enumerate(racers) if x.get("winner"))  # the two lifters beside ??? react to it
            for k, i in enumerate(sorted((i for i in range(4) if i != wi), key=lambda i: (abs(i - wi), i))[:2]):
                racers[i]["bubbles"] = [{"at": round(fin + 0.3 + 0.7 * k, 1), "text": "HOW?!" if k == 0 else rnd.choice(BUBBLES["react"])}]
            frm, to = fresh(COUNTERS, lambda c: f"{c[0]}-{c[1]}kg")
            spec = {"counter": {"from": frm, "to": to, "unit": "KG"}, "finish": fin}
            names = {"A": order[0], "B": order[1], "C": order[2], "W": "???", "FROM": frm, "TO": to}
        elif layout == "pullup-bar-endurance":
            q = rnd.choice(TRAITS["quitter"]); b = rnd.choice(TRAITS["burnout"]); w = pick_winner()
            c30, c100, c365 = _j(rnd, 3.6, 0.1), _j(rnd, 9.0, 0.1), _j(rnd, 14.2, 0.1)
            fin = round(c365 + 2.6, 1)
            wx = fresh(WEATHER, "-".join)
            Q = {"name": q, "role": "quitter", "out": _j(rnd, c30 + 2.4, 0.15), "callout": _callout(rnd, "quitter", q)}
            B = {"name": b, "role": "burnout", "out": _j(rnd, c100 + 2.6, 0.15), "callout": _callout(rnd, "burnout", b)}
            W = {"name": w, "role": "steady", "winner": True}
            B["bubbles"] = [{"at": round(fin + 0.3, 1), "text": "HOW?!"}]  # the burnout watches the steady one win
            Q["bubbles"] = [{"at": round(Q["out"] + 1.4, 1), "text": rnd.choice(BUBBLES["quit_early"])},
                            {"at": round(fin + 1.0, 1), "text": rnd.choice(BUBBLES["quit_late"])}]
            _taunts([Q, B, W], rnd, [B, Q])
            racers = [Q, B, W]
            rnd.shuffle(racers)
            spec = {"events": [{"at": c30, "card": "30 DAYS LATER", "day": 30, "weather": wx[0]}, {"at": c100, "card": "100 DAYS LATER", "day": 100, "weather": wx[1]},
                               {"at": c365, "card": "365 DAYS LATER", "day": 365, "weather": wx[2]}], "finish": fin}
            names = {"Q": q, "B": b, "W": w}
        elif layout == "rope-climb-race":
            s1, s2 = rnd.sample(TRAITS["surge"], 2); b = rnd.choice(TRAITS["burnout"]); k = rnd.choice(TRAITS["rookie"])
            w = pick_winner()
            fin = _j(rnd, 16.8, 0.1)
            S1 = {"name": s1, "role": "surge", "out": _j(rnd, 4.4, 0.2), "callout": _callout(rnd, "surge", s1)}
            S2 = {"name": s2, "role": "surge", "out": _j(rnd, 8.8, 0.2), "callout": _callout(rnd, "surge", s2, [S1["callout"].replace(s1, "{N}")])}
            B = {"name": b, "role": "burnout", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "burnout", b)}
            W = {"name": w, "role": "steady", "winner": True}
            K = {"name": k, "role": "rookie", "bubbles": [{"at": round(fin + 2.0, 1), "text": rnd.choice(BUBBLES["rookie"])}]}
            _taunts([S1, S2, B], rnd, [S1, B])
            rest = [S1, S2, B]
            rnd.shuffle(rest)
            racers = [rest[0], rest[1], W, K, rest[2]] if rnd.random() < 0.5 else [rest[0], K, W, rest[1], rest[2]]
            spec = {"finish": fin}
            names = {"S1": s1, "S2": s2, "W": w, "K": k}
        elif layout == "mountain-climb-race":
            f, t = rnd.sample(TRAITS["surge"], 2); st = rnd.choice([n for n in TRAITS["loser"] if n not in (f, t)])
            w = pick_winner()
            fp = _j(rnd, 3.0, 0.1)
            F = {"name": f, "role": "falsepeak", "out": round(fp + 1.4, 1), "callout": "FALSE PEAK", "bubbles": [{"at": round(fp + 0.1, 1), "text": rnd.choice(BUBBLES["falsepeak"])}]}
            ST = {"name": st, "role": "storm", "out": _j(rnd, 8.8, 0.2), "callout": _callout(rnd, "storm", st)}
            T = {"name": t, "role": "surge", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "stall", t)}
            fin = _j(rnd, 16.8, 0.1)
            T["bubbles"] = [{"at": round(fin + 0.2, 1), "text": "HOW?!"}]  # the stalled climber sees the comeback
            W = {"name": w, "role": "comeback", "winner": True}
            _taunts([F, T], rnd, [F, T])
            three = [ST, T, W]
            rnd.shuffle(three)
            racers = three + [F]  # the false-peak climber takes the right-hand route over the false peak
            spec = {"false_peak": fp, "finish": fin, "weather": "storm"}
            names = {"F": f, "T": t, "W": w, "S": st}
        else:  # escape-chase: the panicking runner is caught, the overdriven one burns out, the fake-out leader trips
            c = rnd.choice(TRAITS["loser"]); b = rnd.choice(TRAITS["burnout"]); sg = rnd.choice([n for n in TRAITS["surge"] if n != c])
            w = pick_winner()
            C = {"name": c, "role": "caught", "out": _j(rnd, 4.4, 0.2), "callout": _callout(rnd, "caught", c)}
            B = {"name": b, "role": "burnout", "out": _j(rnd, 8.8, 0.2), "callout": _callout(rnd, "burnout", b)}
            S = {"name": sg, "role": "surge", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "trip", sg)}
            W = {"name": w, "role": "comeback", "winner": True}
            _taunts([S, B], rnd, [S, B])
            racers = [W, C, B, S]  # back to front at frame 0: the underdog last, right ahead of the wave
            fin = _j(rnd, 16.8, 0.1)
            hz = fresh(list(HAZARDS), str)
            spec = {"finish": fin, "hazard": hz}
            names = {"S": sg, "B": b, "C": c, "W": w, "HAZ": HAZARDS[hz]}
        names_all = [x["name"] for x in racers]
        if len(set(names_all)) != len(names_all):
            continue
        if layout not in MOVING and not all(board_fits(n, len(racers)) for n in names_all):
            continue  # a scoreboard cell must hold the name at ≥ 16 px
        spec["layout"] = layout
        key = cast_key(layout, names_all, variant_of(spec))
        winner = next(x["name"] for x in racers if x.get("winner"))
        if cast_used(key, used_casts) or (winner != "???" and winner in recent_winners):
            continue
        for x, c in zip(racers, _distinct_colors(names_all)):
            x["color"] = c
        headers = HEADERS[layout] + ([h.replace("{H}", HAZARDS[spec["hazard"]]) for h in HAZARD_HEADERS] if spec.get("hazard") else [])
        spec.update({"layout": layout, "racers": racers, "header": rnd.choice(headers),
                     "end_prompt": rnd.choice(PROMPTS["barbell-elimination" if layout == "barbell-elimination" else "other"])})
        if layout in UNDERDOG:
            spec["twist"] = "underdog"
        spec["prompt_at"] = round(spec["finish"] + AFTER[layout], 1)
        spec["seconds"] = round(spec["prompt_at"] + PROMPT_HOLD, 1)
        lead_role = {"barbell-elimination": None, "pullup-bar-endurance": "burnout", "rope-climb-race": "surge", "mountain-climb-race": "falsepeak",
                     "escape-chase": "surge"}[layout]
        leads = [i for i, x in enumerate(racers) if (x.get("mystery") if lead_role is None else x.get("role") == lead_role)]
        lead = min(leads, key=lambda i: racers[i].get("out", 99))  # rope: the first surger (ahead at frame 0)
        plan_resets(spec, lead)
        return spec, names, key, winner
    return None


# Zone A scoreboard (zones.ts boardLayout): the 800 px column minus 2 × 8 px inset, a 120 px live hub and 12 px gaps
BOARD_W, BOARD_HUB, BOARD_GAP, BOARD_MIN, BOARD_TRACK = 800 - 16, 120, 12, 16, 0.06


def board_fits(name, n):
    cell = (BOARD_W - BOARD_HUB - n * BOARD_GAP) / n
    return text_width(name, BOARD_MIN, BOARD_MIN * BOARD_TRACK) <= cell - 16


# ── attention resets (user, 2026-12-03) ─────────────────────────────────────────────────────────────────────────────
def attention_moments(r):
    """Seconds at which the picture resets attention: every camera move the studio makes (push-in before a fail, the impact,
    the pan, the pull-back), every time jump / weather shift, the false peak, the finale push-in, the finish, the prompt and
    each attention-reset push-in + pull-back (spec.ts cameraKeys)."""
    k = lambda n: KEYS[n] / TICK
    m = []
    for x in r["racers"]:
        if x.get("out") is not None:
            t = x["out"]
            m += [t - k("pre"), t, t + k("hold"), t + k("pan")]
    m += [e["at"] for e in r.get("events", [])]
    if r.get("false_peak") is not None:
        m.append(r["false_peak"])
    fin = r["finish"]
    m += [fin - k("fin_pre"), fin, fin + k("fin_hold"), r["prompt_at"]]
    for s in r.get("resets", []):
        m += [s["at"], s["at"] + k("reset_in") + k("reset_hold")]
    return sorted(round(t, 3) for t in m if 0 <= t <= r["seconds"])


def attention_gap(r):
    pts = [0.0] + attention_moments(r) + [r["seconds"]]
    return max(b - a for a, b in zip(pts, pts[1:]))


def _reset_free(r, at, resets):
    """Can a reset (push-in, hold, pull-back: RESET_LEN s) start at `at` without touching a fail's camera move or the finale?"""
    k = lambda n: KEYS[n] / TICK
    if at < 0.5 or at + RESET_LEN > r["finish"] - k("fin_pre"):
        return False
    for x in r["racers"]:
        t = x.get("out")
        if t is not None and not (at + RESET_LEN <= t - k("pre") or at >= t + k("wide")):
            return False
    return all(at >= s["at"] + RESET_LEN or at + RESET_LEN <= s["at"] for s in resets)


def plan_resets(r, lead):
    """The opening tease on the fake-out lead, then a push-in wherever the 40 % / 80 % marks or a > 4 s stretch has no reset
    (deterministic: no random draws, so a slot's cast and titles stay what the seed gave them)."""
    z = TEASE_Z_MOVING if r.get("layout") in MOVING else TEASE_Z
    resets = [{"at": TEASE_AT, "focus": lead, "z": z}]
    def focus_after(at):  # the racer the next beat is about: the next to fail, else the winner
        nxt = sorted((x["out"], i) for i, x in enumerate(r["racers"]) if x.get("out") is not None and x["out"] > at)
        return nxt[0][1] if nxt else next(i for i, x in enumerate(r["racers"]) if x.get("winner"))
    def add_near(target, starts):
        for d in (0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1.0, 1.0):
            for st in starts:
                at = round(st + d, 2)
                if _reset_free(r, at, resets):
                    resets.append({"at": at, "focus": focus_after(at), "z": z})
                    resets.sort(key=lambda s: s["at"])
                    return True
        return False
    hold = (KEYS["reset_in"] + KEYS["reset_hold"]) / TICK
    for mark in MARKS:
        t = mark * r["seconds"]
        r["resets"] = resets
        if not any(abs(a - t) <= MARK_TOL for a in attention_moments(r)):
            add_near(t, (t, t - hold))
    for _ in range(4):  # fill any stretch longer than RESET_GAP
        r["resets"] = resets
        pts = [0.0] + attention_moments(r) + [r["seconds"]]
        gaps = [(b - a, a, b) for a, b in zip(pts, pts[1:]) if b - a > RESET_GAP]
        if not gaps or not add_near((gaps[0][1] + gaps[0][2]) / 2, ((gaps[0][1] + gaps[0][2]) / 2 - 0.7,)):
            break
    r["resets"] = resets
    return resets


def seo(layout, names, rnd):
    fmt = {k: (title_case(v) if isinstance(v, str) else v) for k, v in names.items()}
    fmt["haz"] = str(names.get("HAZ", "wave")).lower()
    titles = [t.format(**fmt) for t in TITLES[layout]]
    fitting = [t for t in titles if len(t) + len(" #shorts") < 65]
    title = rnd.choice(fitting[:2] or fitting or [titles[-1]])
    hook = HOOKS[layout].format(**fmt)
    return title, hook, rnd.choice(CTAS), rnd.choice(PINS)


# ── checks (the race part of the compliance gate) ────────────────────────────────────────────────────────────────────
def check(video, used, safety, mode="fresh"):
    """Returns {rule: [failures]} for a race video. `used` = history entries before this video; `safety(text)` → list.
    `mode` (VARIETY_MODES): fresh = a cast + variant never used before; rotate = not used in the last REPEAT_WINDOW videos
    (only once the fresh ones run out); reuse = any cast that passes every other rule (the last resort, never a dead stop)."""
    r, f = video["race"], {k: [] for k in ("structure", "inauthentic_content", "advertiser_friendly", "safe_zone_text_fit", "honest_metadata")}
    lay = r.get("layout")
    if lay not in LAYOUTS:
        f["structure"].append(f"unknown layout {lay}")
        return f
    need = {"barbell-elimination": (4, 4), "pullup-bar-endurance": (3, 3), "rope-climb-race": (4, 5), "mountain-climb-race": (3, 4), "escape-chase": (4, 4)}[lay]
    racers = r.get("racers", [])
    if not need[0] <= len(racers) <= need[1]:
        f["structure"].append(f"{lay} needs {need[0]}–{need[1]} racers (got {len(racers)})")
    if sum(1 for x in racers if x.get("winner")) != 1:
        f["structure"].append("exactly one winner")
    outs = sorted(x["out"] for x in racers if x.get("out") is not None)
    if any(b - a < 4.0 for a, b in zip(outs, outs[1:])):
        f["structure"].append(f"eliminations must be ≥ 4 s apart so each close-up lands cleanly ({outs})")
    if outs and (outs[0] < 2.0 or outs[-1] + 3.1 > r["finish"]):
        f["structure"].append("first fail after 2 s, last fail ≥ 3.1 s before the finish (camera: fail → pan → wide → winner)")
    if not (r["finish"] < r["prompt_at"] < r["seconds"]):
        f["structure"].append("finish < debate prompt < end")
    if not SECONDS[0] <= r["seconds"] <= SECONDS[1]:
        f["structure"].append(f"runtime {r['seconds']} s outside {SECONDS[0]:.0f}–{SECONDS[1]:.0f} s")
    if r["seconds"] - r["prompt_at"] > 1.0 + 1e-9:  # tight loop: the prompt lands, then the video cuts back to frame 0
        f["structure"].append(f"the end prompt holds {r['seconds'] - r['prompt_at']:.1f} s (max 1.0 s)")
    # underdog twist: the winner starts last while the others flash "TOO SLOW" in the first seconds
    if lay in UNDERDOG and (r.get("twist") != "underdog" or not any(b["text"] == TAUNT and b["at"] <= 2.5 for x in racers if not x.get("winner") for b in x.get("bubbles", []))):
        f["structure"].append("no underdog twist (the winner starts last while the others flash TOO SLOW)")
    if video.get("voice") != "none":
        f["structure"].append("race videos have no voiceover (voice: none)")
    # plot-twist pacing (user, 2026-12-03): a twist (fail, time jump, false peak, finish, prompt) at least every 6 s
    twists = sorted([x["out"] for x in racers if "out" in x] + [e["at"] for e in r.get("events", [])] + [r["finish"], r["prompt_at"]]
                    + ([r["false_peak"]] if r.get("false_peak") else []))
    gap = max(b - a for a, b in zip([0.0] + twists, twists))
    if gap > TWIST_GAP + 1e-9:
        f["structure"].append(f"{gap:.1f} s without a twist (max {TWIST_GAP:.0f} s)")
    # pattern resets (user, 2026-12-03): one at least every 4 s, one around 40 % and one around 80 % of the runtime
    agap = attention_gap(r)
    if agap > RESET_GAP + 1e-9:
        f["structure"].append(f"{agap:.1f} s without an attention reset (max {RESET_GAP:.0f} s)")
    moments = attention_moments(r)
    for mark in MARKS:
        if not any(abs(a - mark * r["seconds"]) <= MARK_TOL for a in moments):
            f["structure"].append(f"no attention reset around {mark:.0%} of the runtime")
    resets = r.get("resets", [])
    if not resets or resets[0]["at"] > 2.0:
        f["structure"].append("no opening push-in on the fake-out lead in the first 2 s")
    for k, st in enumerate(resets):
        if not 0 <= st.get("focus", -1) < len(racers) or not _reset_free(r, st["at"], resets[:k] + resets[k + 1:]):
            f["structure"].append(f"reset at {st['at']} s collides with a fail / the finale or has no racer")
    # fake-out: never a smooth leader-wins race — someone surges / burns out / false-peaks early, or the mystery ??? wins
    if not any(x.get("role") in ("surge", "burnout", "falsepeak") for x in racers) and not any(x.get("mystery") and x.get("winner") for x in racers):
        f["structure"].append("no fake-out (an early leader who surges then crashes, or a ??? winner)")
    # variety (inauthentic / repetitious content)
    races = [h for h in used if h.get("format") == "race"]
    key = cast_key(lay, [x["name"] for x in racers], variant_of(r))
    if mode not in VARIETY_MODES:
        f["inauthentic_content"].append(f"unknown variety mode {mode}")
    elif cast_used(key, variety_casts(races, mode)):
        f["inauthentic_content"].append(f"cast {key} was already used" + (f" in the last {REPEAT_WINDOW} videos" if mode == "rotate" else ""))
    if races and races[-1].get("layout") == lay:
        f["inauthentic_content"].append(f"layout {lay} repeats the previous video")
    w = next((x["name"] for x in racers if x.get("winner")), None)
    if mode != "reuse" and w and w != "???" and w in [h.get("winner") for h in races[-WINNER_WINDOW:]]:
        f["inauthentic_content"].append(f"winner {w} headlined within the last {WINNER_WINDOW} videos")
    # advertiser-friendly
    txt = " ".join([r["header"], r["end_prompt"], video.get("seo_title", ""), video.get("hook", ""), video.get("pinned_comment", "")]
                   + [x["name"] for x in racers] + [x.get("callout", "") for x in racers] + [b["text"] for x in racers for b in x.get("bubbles", [])])
    f["advertiser_friendly"] += safety(txt)
    # mobile readability (user, 2026-12-03): every HUD card is 2–4 words in ≤ 2 lines, set with the 0.28 em word gap inside the
    # 800 px column at the HUD's sizes (zones.ts): Zone A = the live line (one line ≥ 56 px) over the bet (one line ≥ 36 px),
    # later the prompt (one line ≥ 60 px); Zone C = the callouts (2–3 words, ≤ 2 lines ≥ 60 px) and the DAYS LATER cards
    words = lambda t: len(t.split())
    if not 2 <= words(r["header"]) <= 4 or not card_lines(r["header"], 36, lines=1):
        f["safe_zone_text_fit"].append(f"bet header “{r['header']}” must be 2–4 words on one line")
    if not 2 <= words(r["end_prompt"]) <= 4 or not card_lines(r["end_prompt"], 60, lines=1):
        f["safe_zone_text_fit"].append(f"end prompt “{r['end_prompt']}” must be 2–4 words on one line at 60 px")
    if lay in MOVING:  # the live leader line: "EGO LEADS" → "DISCIPLINE WINS" / "GRIT ESCAPES"
        done = "ESCAPES" if lay == "escape-chase" else "WINS"
        for x in racers:
            for line in ([f"{x['name']} LEADS"] if x.get("role") != "rookie" else []) + ([f"{x['name']} {done}"] if x.get("winner") else []):
                if not card_lines(line, 56, lines=1):
                    f["safe_zone_text_fit"].append(f"live line “{line}” is not one line at 56 px")
    for e in r.get("events", []):
        if not 2 <= words(e["card"]) <= 4 or not card_lines(e["card"], 56, lines=1):
            f["safe_zone_text_fit"].append(f"time-jump card “{e['card']}” must be 2–4 words on one line")
    shown = sorted([(x["out"] + 2 / TICK, x["out"] + 42 / TICK) for x in racers if x.get("callout") and x.get("out") is not None]
                   + [(e["at"], e["at"] + 38 / TICK) for e in r.get("events", [])])
    if any(b0 < a1 for (a0, a1), (b0, b1) in zip(shown, shown[1:])):
        f["safe_zone_text_fit"].append("Zone C: a callout and a DAYS LATER card would overlap")
    if lay not in MOVING:  # stationary: the Zone A scoreboard — the bet as its title (one line ≥ 30 px), names in the cells ≥ 16 px
        if not card_lines(r["header"], 30, CARD_W - 24, 1):
            f["safe_zone_text_fit"].append(f"scoreboard title “{r['header']}” is not one line")
        for x in racers:
            if not board_fits(x["name"], len(racers)):
                f["safe_zone_text_fit"].append(f"name {x['name']} does not fit its scoreboard cell at {BOARD_MIN} px")
    for x in racers:
        if len(x["name"]) > 13:
            f["safe_zone_text_fit"].append(f"name {x['name']} too long for its tag (≤ 13)")
        if x.get("callout") and (not 2 <= words(x["callout"]) <= 3 or not card_lines(x["callout"], 60)):
            f["safe_zone_text_fit"].append(f"callout “{x['callout']}” must be 2–3 words that fit")
        for b in x.get("bubbles", []):
            if len(b["text"].split()) > 3 or text_width(b["text"], 30, 0.5) > 360:
                f["safe_zone_text_fit"].append(f"bubble “{b['text']}” must be ≤ 3 short words")
    return f
