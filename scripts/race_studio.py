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
# Long format (owner, 2026-12-08: Stickman Finance switches to 1 min+ narrated videos — built first as test fixtures by
# scripts/status_trap.py, never by the 4-hour runs): a race spec with "format": "long" is held to LONG_SECONDS and its own
# pacing / narration rules below; every 18–23 s daily video keeps the gate above, unchanged.
LONG_SECONDS = (60.0, 120.0)
LONG_TWIST_GAP = 8.0  # a fail, an insert (a new consequence), the finish or the prompt at least every 8 s
VOICE_FIRST = (0.2, 0.3)  # the first spoken word lands 0.20–0.30 s in
VOICE_CLEAR = 0.2  # the voice ends this long before the prompt, so the one-line question and the loop stay clear
VOICE_RATE = 3.2  # words per second of a cue window, at most (conversational English is about 2.3–2.8)
PROMPT_HOLD = 0.9  # seconds the end prompt is on screen (≤ 1.0)
PROMPT_MIN = 56  # px: the smallest size the one-line end prompt may set at (zones.ts promptLayout floor)
UNDERDOG = ("pullup-bar-endurance", "rope-climb-race", "mountain-climb-race", "escape-chase")  # the winner starts last
# the early leader's taunt at the last-placed underdog (Stickman Finance, user 2026-12-04 — was the mindset "TOO SLOW").
# Picked from the cast's names (crc32), never drawn from the slot's random stream, so every slot keeps its cast and beats.
TAUNTS = ("EASY MONEY", "PAYDAY!", "CASH FLOW!")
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


WINNER_WINDOW = 4  # a winner tier doesn't headline again within the last 4 videos (6 finance winners)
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
# High-RPM "Stickman Finance" (user, 2026-12-04): the race mechanics are unchanged; the cast, counters, props and SEO are money
# Tags (Stickman Finance audit, 2026-12-08: every sidecar repeated the same 5): the 3 core tags + 2 scenario tags picked from
# the layout / hazard and the cast (crc32 — no draw from the slot's random stream, so a slot's cast and beats are unchanged).
# The description's hashtag line is the same five, in the same order (upload_meta.build_race / validate_race).
CORE_TAGS = ["shorts", "finance", "stickman"]
SCENARIO_TAGS = {
    "barbell-elimination": [("bills", "budgeting"), ("debt", "moneyhabits"), ("bills", "debtfree")],
    "pullup-bar-endurance": [("compoundinterest", "longterm"), ("investing", "compounding"), ("networth", "moneyhabits")],
    "rope-climb-race": [("networth", "compounding"), ("investing", "wealthbuilding"), ("saving", "networth")],
    "mountain-climb-race": [("networth", "investing"), ("compounding", "wealthbuilding"), ("inflation", "networth")],
    "escape-chase": {"fire": [("inflation", "costofliving")], "flood": [("bills", "budgeting")], "toxic": [("debt", "debtfree")],
                     "sand": [("taxes", "budgeting")]},
}
RACE_TAGS = CORE_TAGS  # legacy name: the fixed part of every race video's tags
RACE_HASHTAGS = "#shorts #finance #stickman"  # legacy name: the fixed part of the hashtag line


def scenario_tags(spec):
    """The 5 tags of a race video: CORE_TAGS + 2 scenario tags that fit its layout (escape: its hazard), picked from the cast."""
    opts = SCENARIO_TAGS.get(spec["layout"], [("moneyhabits", "budgeting")])
    if isinstance(opts, dict):
        opts = opts.get(spec.get("hazard", "fire"), opts["fire"])
    h = zlib.crc32("|".join(x["name"] for x in spec["racers"]).encode())
    return CORE_TAGS + list(opts[h % len(opts)])


def hashtags(tags):
    return " ".join(f"#{t}" for t in tags)


# Cast aliases (audit, 2026-12-08: HUSTLER + SIDE HUSTLE were in one 3-way cast): names from the same meaning group never
# share a cast, whatever their roles or the layout. Matching ignores case and spacing; display names stay as they are.
ALIAS_GROUPS = [{"HUSTLER", "SIDE HUSTLE"}, {"BIG SALARY", "PAYCHECK"}, {"RAISE", "PROMOTION"}, {"RICH", "1%"}]
_norm_name = lambda n: " ".join(str(n).upper().split())


def alias_clash(names):
    """The first pair of names in `names` that belong to one meaning group (ALIAS_GROUPS), or None."""
    seen = {}
    for n in names:
        for g, group in enumerate(ALIAS_GROUPS):
            if _norm_name(n) in group:
                if g in seen and seen[g] != _norm_name(n):
                    return seen[g], _norm_name(n)
                seen[g] = _norm_name(n)
    return None

COLORS = {  # glowing, colour-coded — every financial mindset / wealth tier has its own hue
    "SPENDER": "255, 72, 86", "DEBT": "205, 60, 60", "IMPULSE": "255, 150, 90", "POOR": "150, 172, 205", "BROKE": "176, 152, 140",
    "LOANS": "205, 118, 255", "BILLS": "255, 118, 58", "LIFESTYLE": "255, 110, 199", "FOMO": "255, 232, 92", "SHOPPING": "255, 100, 200",
    "CREDIT CARD": "168, 120, 255", "OVERTIME": "236, 120, 80",
    "HUSTLER": "255, 186, 60", "RICH": "255, 196, 70", "FLEX": "255, 176, 92", "LOTTERY": "120, 255, 200", "SIDE HUSTLE": "160, 255, 90",
    "BIG SALARY": "255, 214, 120", "BONUS": "255, 240, 140", "PROMOTION": "255, 160, 120", "WINDFALL": "200, 255, 120", "RAISE": "255, 205, 150",
    "SAVER": "236, 236, 236", "PAYCHECK": "236, 236, 236", "FIRST JOB": "236, 236, 236",
    "INVESTOR": "74, 222, 128", "COMPOUND": "250, 204, 21", "1%": "255, 214, 120", "INDEX FUND": "80, 222, 255", "DIVIDENDS": "130, 240, 200",
    "ASSETS": "110, 200, 255", "REAL ESTATE": "150, 210, 255",
    "???": "205, 212, 255",
    # status-trap long-format cast (scripts/status_trap.py, 2026-12-08) — not in TRAITS, so the 4-hour runs never cast them
    "NEW CAR": "255, 196, 70", "USED CAR": "74, 222, 128", "LEASE": "168, 120, 255", "ONE PERCENT": "255, 118, 58",
}
ALTS = ["255, 72, 86", "90, 170, 255", "160, 255, 90", "255, 196, 70", "168, 120, 255", "255, 110, 199", "80, 222, 255", "255, 140, 50"]
TRAITS = {
    # the money habits that drop the bills / get caught by inflation
    "loser": ["SPENDER", "DEBT", "IMPULSE", "POOR", "BROKE", "LOANS", "BILLS", "LIFESTYLE", "FOMO", "SHOPPING", "CREDIT CARD", "SAVER",
              "OVERTIME", "FLEX", "LOTTERY"],
    # the fake-out leaders: big early numbers that don't last
    "surge": ["HUSTLER", "RICH", "FLEX", "LOTTERY", "SIDE HUSTLE", "BIG SALARY", "BONUS", "IMPULSE", "PROMOTION", "WINDFALL", "RAISE"],
    "burnout": ["SPENDER", "HUSTLER", "OVERTIME", "LIFESTYLE", "SHOPPING", "IMPULSE", "FLEX", "BIG SALARY", "SIDE HUSTLE"],
    "quitter": ["SPENDER", "IMPULSE", "DEBT", "POOR", "BROKE", "FOMO", "BILLS", "SAVER", "LIFESTYLE", "SHOPPING", "LOANS", "CREDIT CARD"],
    # the compounding winners (the top wealth tiers)
    "winner": ["INVESTOR", "COMPOUND", "1%", "INDEX FUND", "DIVIDENDS", "ASSETS", "REAL ESTATE"],
    "rookie": ["SAVER", "PAYCHECK", "FIRST JOB"],  # the one the winner pulls up at the top of the rope
}
CALLOUTS = {  # 2–3 word finance callouts on every fail close-up
    "barbell": ["{N} DROPS IT", "{N} GOES BROKE", "{N} MAXED OUT", "MISSED A PAYMENT", "BROKE AGAIN"],
    "quitter": ["BOUGHT A CAR", "BROKE AGAIN", "{N} CASHES OUT"],
    "burnout": ["LIFESTYLE CREEP", "BROKE AGAIN", "{N} BURNS OUT", "BOUGHT A CAR"],
    "surge": ["BOUGHT A CAR", "{N} SPLURGES", "BIG PURCHASE", "{N} OVERSPENDS"],
    "falsepeak": ["PAPER GAINS"],
    "storm": ["INFLATION HIT", "MARKET DIP", "{N} SELLS OUT"],
    "stall": ["OUT OF CASH", "{N} STALLS"],
    "caught": ["INFLATION HIT", "BILLS CAUGHT UP", "{N} IS CAUGHT"],
    "trip": ["IMPULSE BUY", "{N} TRIPS", "BOUGHT A CAR"],
}
BUBBLES = {
    "quit_early": ["Treat myself", "Next month", "Just this once", "I deserve it"],
    "quit_late": ["He was lucky", "Rich parents", "Just lucky", "Easy for him"],
    "surge": ["Watch this", "New car!", "Cha-ching!", "Catch me"],
    "falsepeak": ["Made it!", "Retire now?", "Too easy"],
    "rookie": ["TEACH ME!", "INVESTING NOW!", "DEBT FREE!"],  # the rope rescue: DAY 1 as the winner pulls it up (3 lines = same draws)
    "react": ["NO WAY", "WHO IS THAT?", "IMPOSSIBLE", "WAIT, WHAT?"],  # the beaten racers react to the winner ("HOW?!" first)
    "winner": ["COMPOUNDING"],  # the winner's tag line on the last time jump
}
HEADERS = {  # the bet, 2–4 words on one line under the live counter (Zone A)
    "barbell-elimination": ["LAST ONE PAYING WINS", "WHO HANDLES THE BILLS?", "WHO CARRIES THE DEBT?"],
    "pullup-bar-endurance": ["YEAR 1 TO 30", "WHO LASTS 30 YEARS?", "THE 30 YEAR TEST"],
    "rope-climb-race": ["THE $1,000 TEST", "RACE TO $1,000,000", "WHO HITS $1M FIRST?"],
    "mountain-climb-race": ["RACE TO A MILLION", "WHO HITS $1M FIRST?", "THE $1,000 TEST"],
    "escape-chase": ["WHO STAYS AHEAD?", "WHO GETS OUT?", "WHO ESCAPES FIRST?"],
}
PROMPTS = {
    # one clean comment-trigger line (2–4 words, ≥ 56 px inside the 800 px column) held 0.9 s, then the loop to frame 0
    "barbell-elimination": ["WHICH ONE ARE YOU?", "SPEND, SAVE, OR INVEST?"],
    "other": ["WHICH ONE ARE YOU?", "SPEND, SAVE, OR INVEST?"],
}
# finance bet titles (Title Case names), under 65 characters with " #shorts". User, 2026-12-04: lead with concrete dollar
# stakes next to the 3-way contrast ("Flex vs Promotion vs Compound: $1,000 vs $1M") — seo() picks one of the first two that
# fit, the shorter ones are fallbacks for long names. Every amount is one the video shows (title_amounts, checked as
# honest_metadata): the $1,000 → $1M climb (rope, mountain, the pull-up's net worth), the bills pile (barbell), the $0 a
# runner's cushion drops to as the wave reaches it (escape). No monthly amounts: no video shows one, and "$X/mo vs $1M"
# reads as a promised return.
TITLES = {
    "barbell-elimination": ["{A} vs {B} vs {C}: ${TOS} in Bills", "{A} vs {B} vs ???: ${TOS} in Bills", "Who Can Carry ${TOS} in Bills?"],
    "pullup-bar-endurance": ["{Q} vs {B} vs {W}: $1,000 vs $1M", "{Q} vs {B} vs {W}: $1M by Year 30?", "{Q} vs {W}: $1,000 vs $1M",
                             "Who Is Richest After 30 Years?"],
    "rope-climb-race": ["{S1} vs {S2} vs {W}: $1,000 vs $1M", "{S1} vs {S2} vs {W}: Race to $1M", "{S1} vs {W}: $1,000 vs $1M",
                        "Who Reaches $1M First?"],
    "mountain-climb-race": ["{F} vs {T} vs {W}: $1,000 vs $1M", "{F} vs {T} vs {W}: Who Hits $1M?", "{F} vs {W}: $1,000 vs $1M",
                            "Who Reaches $1,000,000 First?"],
    "escape-chase": ["{S} vs {B} vs {W}: Who Hits $0 First?", "{S} vs {B} vs {W}: Who Outruns {HAZT}?", "{S} vs {W}: Escape the {HAZT}",
                     "Who Outruns {HAZT}?"],
}
AMOUNT = re.compile(r"\$\d[\d,]*(?:\.\d+)?[KM]?")  # "$1,000", "$1M", "$24,000", "$0"


def title_amounts(race):
    """The dollar amounts a race video shows, so its title may name them (honest metadata)."""
    lay = race.get("layout")
    if lay == "barbell-elimination":
        c = race.get("counter", {})
        return {f"${c.get('from', 0):,}", f"${c.get('to', 0):,}"}
    if lay == "escape-chase":
        return {"$0"}
    return {"$1,000", "$1M", "$1,000,000"}
HOOKS = {
    "barbell-elimination": "{A}, {B} and {C} carry ${FROMS} in bills while the pile climbs to ${TOS}.",
    "pullup-bar-endurance": "{Q}, {B} and {W} start with the same paycheck. Watch year 1 to year 30.",
    "rope-climb-race": "{S1} and {S2} spend their $1,000 fast, but the slow start compounds.",
    "mountain-climb-race": "{F} celebrates paper gains while inflation picks off the climbers one by one.",
    "escape-chase": "{S} sprints ahead while {haz} {haz_verb} the slow ones, but the runner in last place isn't done yet.",
}
# the hazard word agrees with its verb (audit, 2026-12-08: "taxes swallows" → "taxes swallow")
HAZARD_VERB = {"INFLATION": "swallows", "BILLS": "swallow", "DEBT": "swallows", "TAXES": "swallow"}
CTAS = ["Spend, save, or invest?", "Which one are you?", "Which one are you right now?"]
PINS = ["Be honest: spender, saver or investor?", "Which one were you with your first paycheck?", "Spend, save, or invest: which one are you?",
        "Who did you pick to win the $1,000 test?", "Which money habit is the hardest to break?"]
NET_WORTH = ("pullup-bar-endurance", "rope-climb-race", "mountain-climb-race")  # the layouts that show the $1,000 → $1M climb


def pins_for(layout):
    """The pinned comments that fit `layout`: a pin naming an amount ("the $1,000 test") only where the video shows the
    $1,000 → $1M climb — never on the bills pile (barbell) or the escape (honest metadata, 2026-12-04)."""
    return [p for p in PINS if not AMOUNT.search(p) or layout in NET_WORTH]
# ── endless variety (user, 2026-12-04: "never stop at 6 videos a day") ───────────────────────────────────────────────
# Besides the cast, three layouts carry a visible variant that is part of the uniqueness key (cast_key):
# barbell = the bills ladder, pull-up = the weather arc across the 3 time jumps, escape = what chases the runners.
COUNTERS = [(frm * 1000, to * 1000) for frm in (1, 2, 3, 4, 5) for to in range(20, 31)]  # 55 bills ladders ($), $1,000 pops
# atmosphere across the time jumps (user, 2026-12-03): a dark spotlight (Year 1) → one weather per YEARS LATER card → a warm
# golden spotlight on the winner (GoldenSpot at the finish). The first arc is the original; each arc escalates.
WEATHER = [("clear", "rain", "snow"), ("clear", "storm", "snow"), ("rain", "storm", "snow"), ("clear", "rain", "storm"),
           ("rain", "snow", "storm"), ("clear", "snow", "storm"), ("rain", "snow", "dawn"), ("storm", "snow", "dawn")]
YEARS = (5, 10, 30)  # pull-up compounding endurance: YEAR 1 → 5 → 10 → 30
# escape-chase: the wave's look (Escape.tsx HAZARDS — fire, flood, toxic sludge, sandstorm) and the money word written on it
HAZARDS = {"fire": "INFLATION", "flood": "BILLS", "toxic": "DEBT", "sand": "TAXES"}
HAZARD_HEADERS = ["WHO OUTRUNS {H}?", "{H} IS COMING"]
REPEAT_WINDOW = 720  # race videos (= 120 days at 6 a day): once every fresh cast is used, a cast may come back after this
VARIETY_MODES = ("fresh", "rotate", "reuse")  # race_video tries them in order, so the generator can never run dry


def variant_of(r):
    """The visible variant of a race spec beyond its cast ("" for rope / mountain)."""
    lay = r.get("layout")
    if lay == "barbell-elimination" and r.get("counter"):
        return f"{r['counter']['from']}-{r['counter']['to']}usd"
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
    fresh = [c for c in ok if c.replace(name, "{N}") not in avoid and c not in avoid]
    return rnd.choice(fresh or ok or ["FALLS"])


def _j(rnd, x, a=0.3):
    return round(x + rnd.uniform(-a, a), 1)


def _taunts(racers, rnd, who):
    """Underdog twist: the racers in `who` (in order) flash a money taunt (TAUNTS) at the last-placed winner — 0.4 s, then
    2.3 s. Two different taunts, picked from the names: no draw from `rnd`, so the rest of the video stays as it was."""
    h = zlib.crc32("|".join(x["name"] for x in racers).encode())
    for k, x in enumerate(who[:2]):
        x.setdefault("bubbles", []).insert(0, {"at": [0.4, 2.3][k], "text": TAUNTS[(h + k) % len(TAUNTS)]})


# Stickman Finance (2026-12-04): rope 2.4 → 2.2 s so every layout lands in the requested 19–20 s (TARGET_SECONDS)
TARGET_SECONDS = (19.0, 20.0)
AFTER = {"barbell-elimination": 1.6, "pullup-bar-endurance": 2.0, "rope-climb-race": 2.2, "mountain-climb-race": 1.8, "escape-chase": 1.8}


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
            frm, to = fresh(COUNTERS, lambda c: f"{c[0]}-{c[1]}usd")
            spec = {"counter": {"from": frm, "to": to, "unit": "$"}, "finish": fin}
            names = {"A": order[0], "B": order[1], "C": order[2], "W": "???", "FROM": frm, "TO": to, "FROMS": f"{frm:,}", "TOS": f"{to:,}"}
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
            W["bubbles"] = [{"at": round(c365 + 0.7, 1), "text": rnd.choice(BUBBLES["winner"])}]  # compounding pays off
            _taunts([Q, B, W], rnd, [B, Q])
            racers = [Q, B, W]
            rnd.shuffle(racers)
            spec = {"events": [{"at": at, "card": f"{y} YEARS LATER", "year": y, "weather": wx[k]} for k, (at, y) in enumerate(zip((c30, c100, c365), YEARS))],
                    "finish": fin}
            names = {"Q": q, "B": b, "W": w}
        elif layout == "rope-climb-race":
            s1, s2 = rnd.sample(TRAITS["surge"], 2); b = rnd.choice(TRAITS["burnout"]); k = rnd.choice(TRAITS["rookie"])
            w = pick_winner()
            fin = _j(rnd, 16.8, 0.1)
            S1 = {"name": s1, "role": "surge", "out": _j(rnd, 4.4, 0.2), "callout": _callout(rnd, "surge", s1)}
            S2 = {"name": s2, "role": "surge", "out": _j(rnd, 8.8, 0.2), "callout": _callout(rnd, "surge", s2, [S1["callout"].replace(s1, "{N}")])}
            B = {"name": b, "role": "burnout", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "burnout", b, [S1["callout"], S2["callout"]])}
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
            T = {"name": t, "role": "surge", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "stall", t, [ST["callout"]])}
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
            c = rnd.choice(TRAITS["loser"]); b = rnd.choice([n for n in TRAITS["burnout"] if n != c]); sg = rnd.choice([n for n in TRAITS["surge"] if n not in (c, b)])
            w = pick_winner()
            C = {"name": c, "role": "caught", "out": _j(rnd, 4.4, 0.2), "callout": _callout(rnd, "caught", c)}
            B = {"name": b, "role": "burnout", "out": _j(rnd, 8.8, 0.2), "callout": _callout(rnd, "burnout", b, [C["callout"]])}
            S = {"name": sg, "role": "surge", "out": _j(rnd, 13.2, 0.2), "callout": _callout(rnd, "trip", sg, [C["callout"], B["callout"]])}
            W = {"name": w, "role": "comeback", "winner": True}
            _taunts([S, B], rnd, [S, B])
            racers = [W, C, B, S]  # back to front at frame 0: the underdog last, right ahead of the wave
            fin = _j(rnd, 16.8, 0.1)
            hz = fresh(list(HAZARDS), str)
            spec = {"finish": fin, "hazard": hz}
            names = {"S": sg, "B": b, "C": c, "W": w, "HAZ": HAZARDS[hz]}
        names_all = [x["name"] for x in racers]
        if len(set(names_all)) != len(names_all) or alias_clash(names_all):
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
    m += [d["at"] for d in r.get("inserts", [])]  # long format: a new consequence lands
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


def plan_resets(r, lead, seed=(), rounds=4):
    """The opening tease on the fake-out lead, then a push-in wherever the 40 % / 80 % marks or a > 4 s stretch has no reset
    (deterministic: no random draws, so a slot's cast and titles stay what the seed gave them). `seed` = resets planned up
    front (a long video's push-ins onto its inserts), `rounds` = gap-filling passes (a 66 s video needs more than 4)."""
    z = TEASE_Z_MOVING if r.get("layout") in MOVING else TEASE_Z
    resets = sorted([{"at": TEASE_AT, "focus": lead, "z": z}] + [dict(x) for x in seed], key=lambda x: x["at"])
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
    for _ in range(rounds):  # fill any stretch longer than RESET_GAP
        r["resets"] = resets
        pts = [0.0] + attention_moments(r) + [r["seconds"]]
        gaps = [(b - a, a, b) for a, b in zip(pts, pts[1:]) if b - a > RESET_GAP]
        if not gaps or not add_near((gaps[0][1] + gaps[0][2]) / 2, ((gaps[0][1] + gaps[0][2]) / 2 - 0.7,)):
            break
    r["resets"] = resets
    return resets


def seo(layout, names, rnd):
    fmt = {k: (title_case(v) if isinstance(v, str) else v) for k, v in names.items()}
    fmt["haz"] = str(names.get("HAZ", "inflation")).lower()
    fmt["HAZT"] = str(names.get("HAZ", "inflation")).capitalize()
    fmt["haz_verb"] = HAZARD_VERB.get(str(names.get("HAZ", "INFLATION")).upper(), "swallows")
    titles = [t.format(**fmt) for t in TITLES[layout]]
    fitting = [t for t in titles if len(t) + len(" #shorts") < 65]
    title = rnd.choice(fitting[:2] or fitting or [titles[-1]])
    hook = HOOKS[layout].format(**fmt)
    return title, hook, rnd.choice(CTAS), rnd.choice(pins_for(layout))  # the last draw: the cast and beats never depend on it


def is_long(r):
    return r.get("format") == "long"


def narration_failures(video):
    """Long format: a timed voiceover — voice "eleven" (licensed ElevenLabs clips) or "mock" (a placeholder track for pipeline
    tests: its licence line is not commercial:, so the Drive delivery can never take it). Cues are in order, never overlap,
    the first word lands 0.20–0.30 s in, the voice ends at least 0.2 s before the prompt, each read fits its window
    (at most 3.2 words/s) and each cue names its clip."""
    r, f = video["race"], []
    cues = r.get("narration") or []
    if video.get("voice") not in ("eleven", "mock"):
        f.append("a long-format video is narrated: voice eleven (licensed) or mock (test placeholder)")
    if not cues:
        return f + ["a long-format video needs its narration cues"]
    if not VOICE_FIRST[0] <= cues[0]["at"] <= VOICE_FIRST[1]:
        f.append(f"the first spoken word lands at {cues[0]['at']} s (want {VOICE_FIRST[0]}–{VOICE_FIRST[1]} s)")
    for k, c in enumerate(cues):
        if not c.get("text", "").strip() or not str(c.get("file", "")).strip() or c["end"] <= c["at"]:
            f.append(f"cue {k + 1} needs text, a clip and end > at")
            continue
        if k and c["at"] < cues[k - 1]["end"]:
            f.append(f"cue {k + 1} starts before cue {k} ends")
        rate = len(c["text"].split()) / (c["end"] - c["at"])
        if rate > VOICE_RATE + 1e-9:
            f.append(f"cue {k + 1} needs {rate:.1f} words/s (max {VOICE_RATE}): trim the wording, never speed the read")
    if cues[-1]["end"] > r["prompt_at"] - VOICE_CLEAR + 1e-9:
        f.append(f"the voice runs to {cues[-1]['end']} s; it must end by {r['prompt_at'] - VOICE_CLEAR:.1f} s (the prompt and loop stay clear)")
    return f


# ── checks (the race part of the compliance gate) ────────────────────────────────────────────────────────────────────
INSERT_KINDS = ("plate", "rep", "stall", "short", "setdown")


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
    long = is_long(r)
    lo, hi = LONG_SECONDS if long else SECONDS
    if not lo <= r["seconds"] <= hi:
        f["structure"].append(f"runtime {r['seconds']} s outside {lo:.0f}–{hi:.0f} s" + (" (long format)" if long else ""))
    if r["seconds"] - r["prompt_at"] > 1.0 + 1e-9:  # tight loop: the prompt lands, then the video cuts back to frame 0
        f["structure"].append(f"the end prompt holds {r['seconds'] - r['prompt_at']:.1f} s (max 1.0 s)")
    # underdog twist: the winner starts last while the others flash a money taunt (TAUNTS) in the first seconds
    if lay in UNDERDOG and (r.get("twist") != "underdog" or not any(b["text"] in TAUNTS and b["at"] <= 2.5 for x in racers if not x.get("winner") for b in x.get("bubbles", []))):
        f["structure"].append("no underdog twist (the winner starts last while the others flash a money taunt)")
    if long:
        f["structure"] += narration_failures(video)
    elif video.get("voice") != "none" or r.get("narration"):
        f["structure"].append("race videos have no voiceover (voice: none)")
    # plot-twist pacing (user, 2026-12-03): a twist (fail, time jump, false peak, finish, prompt) at least every 6 s
    twists = sorted([x["out"] for x in racers if "out" in x] + [e["at"] for e in r.get("events", [])] + [r["finish"], r["prompt_at"]]
                    + ([r["false_peak"]] if r.get("false_peak") else []) + [d["at"] for d in r.get("inserts", [])])
    gap, cap = max(b - a for a, b in zip([0.0] + twists, twists)), (LONG_TWIST_GAP if long else TWIST_GAP)
    if gap > cap + 1e-9:
        f["structure"].append(f"{gap:.1f} s without a twist (max {cap:.0f} s)")
    if not long and (r.get("inserts") or r.get("captions")):
        f["structure"].append("inserts and story captions are a long-format beat")
    caps = r.get("captions", [])
    for a, b in zip(caps, caps[1:]):
        if b["at"] < a["end"]:
            f["structure"].append(f"captions overlap ({a['text']} / {b['text']})")
    for c in caps:
        if not 0 <= c["at"] < c["end"] <= r["prompt_at"]:
            f["structure"].append(f"caption “{c['text']}” must end by the prompt")
        if not 2 <= len(c["text"].split()) <= 4 or not card_lines(c["text"], 56, lines=1):
            f["safe_zone_text_fit"].append(f"caption “{c['text']}” must be 2–4 words on one line at 56 px")
        bad = safety(c["text"])
        if bad:
            f["advertiser_friendly"] += [f"caption: {x}" for x in bad]
    for d in r.get("inserts", []):
        if d.get("kind") not in INSERT_KINDS or not 0 <= d.get("racer", -1) < len(racers) or not 0 < d["at"] < r["finish"]:
            f["structure"].append(f"insert {d} needs kind {' / '.join(INSERT_KINDS)}, a racer and a time before the finish")
        elif d.get("label") is not None and (d["kind"] != "plate" or not 1 <= len(d["label"].split()) <= 2 or len(d["label"]) > 13):
            f["safe_zone_text_fit"].append(f"insert label “{d['label']}” must sit on a plate and be 1–2 words, ≤ 13 characters")
        elif d["kind"] == "setdown" and racers[d["racer"]].get("out") is not None:
            f["structure"].append(f"setdown at {d['at']} s is the no-fail rack: {racers[d['racer']]['name']} must not also fail")
        elif racers[d["racer"]].get("out") is not None and d["at"] >= racers[d["racer"]]["out"]:
            f["structure"].append(f"insert at {d['at']} s lands on {racers[d['racer']]['name']} after they are out")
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
                   + [c.get("text", "") for c in r.get("narration", [])]
                   + [x["name"] for x in racers] + [x.get("callout", "") for x in racers] + [b["text"] for x in racers for b in x.get("bubbles", [])])
    f["advertiser_friendly"] += safety(txt)
    clash = alias_clash([x["name"] for x in racers])
    if clash:
        f["inauthentic_content"].append(f"cast pairs two names with one meaning: {clash[0]} + {clash[1]}")
    # the title's cast is the rendered cast (audit, 2026-12-08): every "A vs B vs C" name is a racer on screen
    head = video.get("seo_title", "").split(":")[0]
    if " vs " in head:
        on_screen = {title_case(x["name"]) for x in racers} | {"???"}
        for part in head.split(" vs "):
            if part.strip() not in on_screen:
                f["honest_metadata"].append(f"title names “{part.strip()}”, who is not in the rendered cast")
    # honest dollar stakes (user, 2026-12-04): every amount in the title, description and pinned comment is one the video shows
    shown = title_amounts(r)
    for field, text in (("title", video.get("seo_title", "")), ("description", video.get("description", "")),
                        ("pinned comment", video.get("pinned_comment", ""))):
        for amt in AMOUNT.findall(text):
            if amt not in shown:
                f["honest_metadata"].append(f"{field} amount {amt} is not shown in the video (shows {sorted(shown)})")
    # mobile readability (user, 2026-12-03): every HUD card is 2–4 words in ≤ 2 lines, set with the 0.28 em word gap inside the
    # 800 px column at the HUD's sizes (zones.ts): Zone A = the live line (one line ≥ 56 px) over the bet (one line ≥ 36 px),
    # later the prompt (one line ≥ 60 px); Zone C = the callouts (2–3 words, ≤ 2 lines ≥ 60 px) and the DAYS LATER cards
    words = lambda t: len(t.split())
    if not 2 <= words(r["header"]) <= 4 or not card_lines(r["header"], 36, lines=1):
        f["safe_zone_text_fit"].append(f"bet header “{r['header']}” must be 2–4 words on one line")
    # the prompt renders 78 → 56 px (zones.ts promptLayout); "SPEND, SAVE, OR INVEST?" (finance, 2026-12-04) sets at 56 px
    if not 2 <= words(r["end_prompt"]) <= 4 or not card_lines(r["end_prompt"], PROMPT_MIN, lines=1):
        f["safe_zone_text_fit"].append(f"end prompt “{r['end_prompt']}” must be 2–4 words on one line at {PROMPT_MIN} px")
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
