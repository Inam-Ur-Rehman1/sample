#!/usr/bin/env python3
"""Daily video generator: anti-repetition scheduler + YouTube monetization & AI compliance gate.

Writes ONE standalone viral-archetype video into scripts.json, logs it in history/used-topics.json and writes
output/compliance.json (shown on the GitHub Actions run page). Delivery is the MP4 only (Google Drive); nothing is
uploaded to YouTube.

Scheduling (hard rules are never relaxed):
  hard  archetype ≠ the previous video's archetype            (least-recently-used archetype first)
  hard  metaphor not used in the last 7 videos                 (least-recently-used metaphor first)
  hard  topic / hook / payoff never repeated from history
  soft  palette not in the last 2 videos · opening camera move ≠ previous (always satisfiable by rotation)
  soft  hook style ≠ previous · hook opening (first 3 words) not in the last 10 · principle not in the last 14
Compliance gate — every candidate is validated BEFORE scripts.json is written; a failing candidate is skipped and the
next one is tried. If nothing passes, the run exits 1 and nothing is rendered or uploaded:
  1 inauthentic / repetitious content   2 original educational value   3 advertiser-friendly & safety
  4 honest metadata                     5 safe-zone text fit (captions ≤ 2 lines in the 800 px column) + runtime
  6 natural speech (short conversational sentences that talk to the viewer — no "Term: definition" lines)

Usage:
  python3 scripts/auto-generate-daily.py                 pick, validate and write today's video
  python3 scripts/auto-generate-daily.py --dry-run       show the pick + compliance report, write nothing
  python3 scripts/auto-generate-daily.py --check         lint every topic in the pool (exit 1 on problems)
  python3 scripts/auto-generate-daily.py --simulate 30   schedule 30 days ahead on a copy of the history
  python3 scripts/auto-generate-daily.py --remake-today  re-write today's video after a fix: same topic, palette, camera
                                                         move and file name, re-checked by the gate, no new history entry
  options: --date YYYY-MM-DD  --archetype NAME  --metaphor NAME
"""
import argparse
import datetime as dt
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = ROOT / "config" / "viral-topics.json"
PILLARS_CFG = ROOT / "config" / "topic-pillars.json"
HIST = ROOT / "history" / "used-topics.json"
REPORT = ROOT / "output" / "compliance.json"
sys.path.insert(0, str(ROOT / "scripts"))
import upload_meta  # noqa: E402  — output/<video-id>.json sidecar for the owner's Apps Script uploader
import race_studio  # noqa: E402  — zero-voice race / elimination videos (the default format since 2026-12-03)
import random  # noqa: E402
import zlib  # noqa: E402
METRICS = ROOT / "src" / "templates" / "viral" / "inter-metrics.json"

# ── library (keep in sync with src/types.ts) ──────────────────────────────────────────────────────────────────────────
ARCHETYPES = ["day-1-to-100", "side-by-side-stack", "timeline-evolution", "dark-psych-breakdown"]
METAPHORS = {
    "day-1-to-100": ["stone-wheel", "brick-staircase", "mountain-tunnel", "bridge-gap", "maze-breakthrough"],
    "side-by-side-stack": ["block-stack", "balance-scale"],
    "timeline-evolution": ["rolling-timeline", "seed-growth"],
    "dark-psych-breakdown": ["tension-line", "puppet-strings"],
}
PALETTES = ["warm-amber", "cool-cyan", "crimson", "emerald", "silver-blue"]
INTROS = ["push-in", "pull-back", "rise", "drift-left", "drift-right"]
HOOK_STYLES = ["question", "named-effect", "myth-bust", "you-statement", "scenario", "contrast", "observation", "warning", "instruction"]
SPLIT = {"day-1-to-100", "dark-psych-breakdown"}
LABELS = {"day-1-to-100": ["top_label", "bottom_label"], "dark-psych-breakdown": ["top_label", "bottom_label"],
          "side-by-side-stack": ["left_label", "right_label"], "timeline-evolution": []}
DAYS = [(1, 22), (23, 95), (96, 100)]
METAPHOR_WINDOW, PALETTE_WINDOW, HOOK_OPENING_WINDOW, PRINCIPLE_WINDOW = 7, 2, 10, 14
# retention + pacing (user, 2026-12-02): zero-delay hook, 35–50 spoken words, 15–22 s, short brand sting so the video loops
HOOK_MAX_WORDS, TOTAL_WORDS, RUNTIME = 7, (35, 50), (15.0, 22.0)
BREATH, PAYOFF_HOLD, END_CARD_SECONDS, BRAND = 0.35, 0.4, 0.9, "COACHFLOW"
# Declan Sage / eleven_v4, fitted on 6 real clips (2026-12-02): clip ≈ 0.51 s + 0.439 s × words (≈ 2.28 words/s, ±0.9 s on
# long lines). The estimate is set slightly slower so a script that passes really ends ≤ 22 s → in practice 35–39 words.
SEC_PER_WORD, CLIP_FIXED, BEAT_PAUSE = 0.45, 0.55, 0.2
PILLARS = json.loads(PILLARS_CFG.read_text(encoding="utf-8"))
PILLAR = {p["id"]: p for p in PILLARS["pillars"]}

# Named principles the channel teaches: name → words that must appear in the voiceover or title to show it is explained
PRINCIPLES = {
    "analysis paralysis": ["analysis paralysis"], "behavioral activation": ["behavioral activation"],
    "progress principle": ["progress principle"], "implementation intentions": ["implementation intentions", "if-then"],
    "planning fallacy": ["planning fallacy"], "zeigarnik effect": ["zeigarnik"], "loss aversion": ["loss aversion"],
    "goal gradient effect": ["goal gradient"], "choice overload": ["choice overload"], "learned helplessness": ["learned helplessness"],
    "all-or-nothing thinking": ["all-or-nothing"], "self-perception theory": ["self-perception"], "spotlight effect": ["spotlight effect"],
    "fresh start effect": ["fresh start effect"], "present bias": ["present bias"], "social comparison": ["social comparison"],
    "temptation bundling": ["temptation bundling"], "status quo bias": ["status quo bias"], "power law of practice": ["power law of practice"],
    "growth mindset": ["growth mindset"], "mere-exposure effect": ["mere-exposure"], "endowed progress effect": ["endowed progress"],
    "habit automaticity": ["automatic"], "spacing effect": ["spacing effect"], "self-efficacy": ["self-efficacy"],
    "deliberate practice": ["deliberate practice"], "gaslighting": ["gaslighting"], "foot-in-the-door technique": ["foot-in-the-door"],
    "scarcity principle": ["scarcity"], "darvo": ["darvo"], "intermittent reinforcement": ["intermittent reinforcement"],
    "reciprocity principle": ["reciprocity"], "fog (fear, obligation, guilt)": ["fog", "fear, obligation"],
    "love bombing": ["love bombing"], "moving the goalposts": ["moving the goalposts"],
    "silent treatment": ["silent treatment", "ostracism", "stonewalling"], "strategic silence": ["strategic silence"],
}

# ── rule vocabularies ─────────────────────────────────────────────────────────────────────────────────────────────────
def _rx(words):
    return re.compile(r"\b(" + "|".join(words) + r")\b", re.I)

FILLER = _rx([r"believe in yourself", r"never give up", r"just do it", r"stay positive", r"good vibes", r"trust the process",
              r"everything happens for a reason", r"hustle", r"grind", r"no excuses", r"rise and grind", r"you got this", r"level up",
              r"game[- ]changer", r"life[- ]changing", r"unlock your (?:full )?potential", r"manifest\w*", r"the universe", r"high[- ]value",
              r"alpha", r"sigma", r"mindset is everything", r"dream big", r"be unstoppable", r"winners never quit"])
SHOCK_BAIT = _rx([r"you won'?t believe", r"shocking", r"insane", r"crazy", r"gone wrong", r"nobody talks about", r"they don'?t want you to know",
                  r"secret trick", r"blow your mind", r"mind[- ]blowing", r"100 ?%", r"guaranteed", r"instantly", r"overnight", r"exposed",
                  r"must watch", r"watch till the end", r"wait for it(?:\.\.\.|…)"])
UNSAFE = {
    "profanity": _rx([r"f+u+c+k\w*", r"sh[i1]t\w*", r"b[i1]tch\w*", r"bastard\w*", r"assholes?", r"damn\w*", r"crap\w*", r"dicks?", r"piss\w*",
                      r"sluts?", r"whores?", r"wtf", r"stfu", r"hell no"]),
    "self-harm": _rx([r"suicid\w*", r"self[- ]harm\w*", r"kill (?:your|my)self", r"kms", r"cutting (?:your|my)self", r"overdos\w*",
                      r"end it all", r"want(?:s|ed)? to die"]),
    "violence": _rx([r"kill\w*", r"murder\w*", r"blood\w*", r"guns?", r"shoot\w*", r"stab\w*", r"weapons?", r"beat (?:you|him|her|them) up",
                     r"assault\w*", r"die", r"dies", r"dying", r"dead", r"death", r"abus\w*", r"victims?", r"trauma\w*", r"violen\w*"]),
    "harassment": _rx([r"idiots?", r"stupid", r"losers?", r"morons?", r"dumb", r"ugly", r"pathetic", r"worthless", r"hate you",
                       r"(?:women|men|girls|guys) are"]),
    "medical-claim": _rx([r"cur(?:e|es|ed|ing)", r"heal(?:s|ed|ing)?", r"treat(?:s|ed|ing)? (?:anxiety|depression|adhd|ptsd|trauma)", r"diagnos\w*",
                          r"disorders?", r"clinical(?:ly)?", r"medicat\w*", r"depression", r"adhd", r"ptsd", r"bipolar", r"ocd", r"narcissis\w*",
                          r"psychopath\w*", r"sociopath\w*", r"therap(?:y|ist|ists)", r"mental illness"]),
    "financial-promise": _rx([r"get rich", r"rich quick", r"millionaire", r"passive income", r"make money", r"earn \$?\d", r"\$\d", r"\d+k ?(?:a|per|/) ?month",
                              r"guaranteed income", r"financial freedom", r"quit your job", r"crypto\w*", r"forex", r"double your (?:money|income)"]),
    "adult/drugs": _rx([r"sex\w*", r"nude\w*", r"porn\w*", r"onlyfans", r"drunk", r"weed", r"cocaine", r"drugs?"]),
}
ALLOWED_TAGS = {"#psychology", "#mindset", "#selfimprovement", "#motivation", "#discipline", "#habits", "#productivity", "#overthinking",
                "#procrastination", "#learning", "#studytips", "#goals", "#confidence", "#resilience", "#perfectionism", "#identity", "#change",
                "#decisionmaking", "#growthmindset", "#boundaries", "#persuasion", "#relationships", "#communication", "#redflags",
                "#marketing", "#negotiation", "#gaslighting", "#lossaversion", "#planningfallacy", "#stickman", "#darkpsychology", "#shorts"}
# Titles of the top 10M+ stickman Shorts: a CONTRAST ("Excuses vs Daily Habits: 100 Days") or a CURIOSITY QUESTION
# ("Why Your Brain Picks Excuses Over Discipline") — never a clinical "X Problem? / X Explained / X Signs" label and never
# academic jargon ("Present Bias", "Planning Fallacy", "Spotlight Effect", "DARVO").
TITLE_SHAPE = re.compile(r"\bvs\.?(?=\s)|\bversus\b|^(?:why|how|what|when|who|is|are|do|does|can)\b", re.I)
TITLE_JARGON = re.compile(r"\b(present bias|planning fallacy|zeigarnik|loss aversion|status quo bias|choice overload|learned helplessness|"
                          r"behavio(?:u)?ral activation|implementation intentions?|self-efficacy|self-perception|fresh start effect|"
                          r"goal gradient|power law of practice|automaticity|intermittent reinforcement|reciprocity|foot-in-the-door|"
                          r"scarcity principle|spotlight effect|social comparison|progress principle|all-or-nothing thinking|darvo|fog|"
                          r"mere-exposure|endowed progress|temptation bundling|spacing effect|deliberate practice|"
                          r"effect|bias|principle|fallacy|theory|syndrome|phenomenon|paradox|hypothesis)\b", re.I)
TITLE_CLINICAL = re.compile(r"\b(problems?|explained|disorders?|symptoms?|signs?|diagnos\w*|treatment for)\b", re.I)
# a payoff that ends the video instead of handing back to the hook
LOOP_BREAKERS = _rx([r"follow", r"subscribe", r"like and", r"comment", r"share this", r"the end", r"that'?s it", r"part \d", r"see you"])
DEAD_INTRO = re.compile(r"^\s*(?:hey|hi|so,?|okay|today(?: we| i)?|in this video|let'?s talk|welcome|did you know)\b", re.I)
LOOP_STOP = {"your", "you're", "that", "this", "with", "they", "them", "their", "then", "than", "what", "when", "isn't", "don't",
             "doesn't", "won't", "it's", "just", "only", "more", "less", "keep", "every", "some", "here", "there", "have", "been"}
ACTION_START = _rx([r"pick", r"write", r"set", r"add", r"limit", r"keep", r"make", r"save", r"change", r"track", r"spend", r"review", r"practice",
                    r"begin", r"start", r"end", r"define", r"choose", r"break", r"do", r"post", r"share", r"look", r"ask", r"when", r"before",
                    r"pause", r"name", r"agree", r"schedule", r"shrink", r"separate", r"notice", r"thank", r"wait", r"plan", r"commit",
                    r"block", r"count", r"protect", r"restart"])
EXPLAINS = _rx([r"because", r"so", r"which", r"means", r"makes?", r"tends?", r"often", r"can", r"most people", r"research", r"study", r"studies",
                r"suggests", r"feels?", r"until", r"each", r"every"])
OLD_TEMPLATE = re.compile(r"^\s*same \w+\.\s+(?:one hundred|100) days", re.I)
NEGATION_FLIP = re.compile(r"\b(?:DON'T|DOESN'T|ISN'T|AREN'T|NEVER|CAN'T)\b.*\b(?:DO|DOES|IS|ARE|CAN)\.\s*$")
# natural narration: a person talking to the viewer, not a textbook definition
YOU = re.compile(r"\byou(?:'re|'ll|'ve|'d|r|rs|rself)?\b", re.I)
STIFF = _rx([r"theory", r"is defined as", r"refers to", r"according to", r"in other words", r"it is important to", r"individuals",
             r"one must", r"furthermore", r"moreover", r"thus", r"hence"])
MAX_SENTENCE_WORDS = 16
CONTRACTION = re.compile(r"\b\w+(?:n't|'re|'s|'ll|'ve|'d|'m)\b", re.I)
BEAT = re.compile(r"\.\.\.|…")
TERM_SENTENCE = re.compile(r"^(?:the\s+)?(?:[\w-]+\s+){0,3}(?:theory|effect|principle|bias|fallacy|technique)\s+"
                           r"(?:says|states|means|shows|suggests|is|describes|explains)\b", re.I)

# ── text fit (mirror of src/templates/viral/textfit.ts) ───────────────────────────────────────────────────────────────
_M = json.loads(METRICS.read_text(encoding="utf-8"))
_W, _FB = _M["widths"], _M["fallback"]
TEXT_W, TRACK = 800, 1
_ENDS = re.compile(r"[.,!?;:—–]$")


def text_width(s, size, tracking=TRACK):
    return sum(_W.get(c, _FB) for c in s) * size + tracking * max(0, len(s) - 1)


def two_lines(text, size, maxw=TEXT_W - 16):
    t = text.strip()
    if text_width(t, size) <= maxw:
        return [t]
    words, best, best_score = t.split(), None, math.inf
    for i in range(1, len(words)):
        a, b = " ".join(words[:i]), " ".join(words[i:])
        wa, wb = text_width(a, size), text_width(b, size)
        if wa > maxw or wb > maxw:
            continue
        score = abs(wa - wb) + (0 if _ENDS.search(words[i - 1]) else 0.35 * maxw)
        if score < best_score:
            best, best_score = [a, b], score
    return best


def fit_lines(lines, size):
    s = size
    while s > 12 and max(text_width(l, s) for l in lines) > TEXT_W - 24:
        s -= 1
    return s


def fit_label(text, size, tracking_em, maxw):
    s, t = size, tracking_em
    while text_width(text, s, s * t) > maxw and t > 0.12:
        t = max(0.12, t - 0.02)
    while text_width(text, s, s * t) > maxw and s > 12:
        s -= 1
    return s


# ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def norm(s):
    return re.sub(r"[^a-z0-9' ]+", " ", (s or "").lower().replace("’", "'")).split()


def opening(s, n=3):
    return " ".join(norm(s)[:n])


def jaccard(a, b):
    A, B = set(norm(a)), set(norm(b))
    return len(A & B) / max(1, len(A | B))


def words(s):
    return len(norm(s))


def total_words(t):
    return sum(words(b[0]) for b in t["beats"])


def est_runtime(t):
    """Runtime estimate calibrated on the narrator: speech + "..." pauses + clip edges + breaths + payoff hold + brand sting."""
    w = total_words(t)
    beats = sum(len(BEAT.findall(b[0])) for b in t["beats"])
    return w * SEC_PER_WORD + BEAT_PAUSE * beats + CLIP_FIXED * 3 + BREATH * 3 + PAYOFF_HOLD + END_CARD_SECONDS


def all_text(t):
    parts = [t.get("title", ""), t.get("caption", ""), t.get("youtube_title", ""), t.get("insight", ""), " ".join(t.get("punchline", [])),
             " ".join(t.get("rows", []) or [])]
    parts += [t.get(k, "") for k in ("top_label", "bottom_label", "left_label", "right_label")]
    for b in t.get("beats", []):
        parts += list(b)
    return "\n".join(p for p in parts if p)


def description(t):
    return f"{t['caption']}\n\nPrinciple: {t['principle_display']}\nTry this: {t['insight']}"


# ── compliance rules (each returns a list of human-readable failures) ─────────────────────────────────────────────────
# Timeline rows sit under the header's DAY 1 → DAY 100 counter, so they count in the same days and finish on DAY 100
# (user, 2026-12-02: a "DAY 365" row under "DAY 100" read as a mistake). "Nth TRY" counts one try a day.
DEFAULT_ROWS = ["DAY 1", "DAY 7", "DAY 30", "DAY 100"]  # same as DEFAULT_ROWS in src/templates/viral/TimelineEvolution.tsx
ORDINALS = {"first": 1, "second": 2, "third": 3, "fifth": 5, "tenth": 10, "twentieth": 20, "fiftieth": 50, "hundredth": 100}


def row_day(label):
    """The counter day a timeline row stands for: 'DAY 66' → 66, '50TH TRY' / 'TENTH TRY' → 50 / 10; None for any other
    unit (WEEK / MONTH / YEAR / IN A YEAR), which the DAY counter can't show."""
    s = " ".join(str(label).upper().split())
    m = re.fullmatch(r"DAY (\d{1,3})", s) or re.fullmatch(r"(\d{1,3})(?:ST|ND|RD|TH) TRY", s)
    if m:
        return int(m.group(1))
    m = re.fullmatch(r"([A-Z]+) TRY", s)
    return ORDINALS.get(m.group(1).lower()) if m else None


def rule_rows(rows):
    if len(rows) != 4:
        return [f"timeline needs exactly 4 rows (got {len(rows)})"]
    days = [row_day(r) for r in rows]
    bad = [f"“{r}”" for r, d in zip(rows, days) if d is None or not 1 <= d <= 100]
    if bad:
        return [f"row {', '.join(bad)} goes outside the DAY 1 → DAY 100 counter — use “DAY n” (1–100) or “Nth TRY”, "
                "never WEEK / MONTH / YEAR"]
    f = []
    if days[0] != 1 or days[-1] != 100:
        f.append(f"rows must start on DAY 1 and finish on DAY 100 like the counter (got “{rows[0]}” … “{rows[-1]}”)")
    if any(b <= a for a, b in zip(days, days[1:])):
        f.append(f"rows must count up: {', '.join(rows)}")
    return f


def rule_structure(t):
    f = []
    for k in ("key", "pillar", "keyword", "archetype", "metaphor", "principle", "hook_style", "insight", "title", "beats", "punchline",
              "caption", "seo_line", "pinned_comment", "youtube_title"):
        if not t.get(k):
            f.append(f"missing field '{k}'")
    if f:
        return f
    if t["archetype"] not in ARCHETYPES:
        f.append(f"unknown archetype {t['archetype']}")
    elif t["metaphor"] not in METAPHORS[t["archetype"]]:
        f.append(f"metaphor {t['metaphor']} is not one of {METAPHORS[t['archetype']]}")
    for k in LABELS.get(t["archetype"], []):
        if not t.get(k):
            f.append(f"missing {k}")
    if t["archetype"] == "dark-psych-breakdown" and t["metaphor"] == "tension-line" and t.get("tactic") not in ("silence", "pressure", "loom"):
        f.append("tension-line needs tactic silence / pressure / loom")
    if t["hook_style"] not in HOOK_STYLES:
        f.append(f"hook_style must be one of {HOOK_STYLES}")
    if len(t["beats"]) != 3 or any(len(b) != 2 for b in t["beats"]):
        f.append("exactly 3 beats of [voice line, on-screen caption]")
    if len(t["punchline"]) != 2:
        f.append("punchline must be exactly 2 lines")
    if "@" in all_text(t) or re.search(r"\bpart\s*[12]\b|\bep(?:isode)?\.?\s*\d", all_text(t), re.I):
        f.append("no handles, @-mentions or Part / episode labels")
    if t["archetype"] == "timeline-evolution" and t.get("rows") is not None:
        f += rule_rows(t["rows"])
    return f


def rule_inauthentic(t, hist, plan=None, pool=None):
    """Anti-repetitious / inauthentic content: never repeat a topic, hook or payoff; vary archetype, metaphor and structure."""
    f = []
    used = hist["used"]
    hook, payoff = t["beats"][0][0], " ".join(t["punchline"])
    if any(h.get("key") == t["key"] for h in used):
        f.append(f"topic '{t['key']}' was already used")
    for h in used:
        if h.get("hook") and norm(h["hook"]) == norm(hook):
            f.append(f"hook duplicates {h['video_id']}")
        if h.get("punchline") and (norm(h["punchline"]) == norm(payoff) or jaccard(h["punchline"], payoff) >= 0.7):
            f.append(f"payoff phrasing repeats {h['video_id']} (“{h['punchline']}”)")
    recent_open = [opening(h.get("hook", "")) for h in used[-HOOK_OPENING_WINDOW:]]
    if opening(hook) in recent_open:
        f.append(f"hook opening “{opening(hook)}” was used in the last {HOOK_OPENING_WINDOW} videos")
    if OLD_TEMPLATE.search(hook):
        f.append("hook uses the retired 'Same X. One hundred days.' template")
    if plan is not None:
        prev = used[-1] if used else {}
        if prev.get("archetype") == t["archetype"]:
            f.append(f"archetype {t['archetype']} repeats the previous video")
        recent_m = [h.get("metaphor") for h in used[-METAPHOR_WINDOW:]]
        if t["metaphor"] in recent_m:
            f.append(f"metaphor {t['metaphor']} was used in the last {METAPHOR_WINDOW} videos")
        if prev.get("punch_shape") == "negation-flip" and NEGATION_FLIP.search(payoff.upper()):
            f.append("payoff repeats yesterday's “X don't… Y do.” sentence shape")
    if pool is not None:
        for o in pool:
            if o.get("key") == t.get("key"):
                continue
            if opening(o["beats"][0][0]) == opening(hook):
                f.append(f"hook opening also used by pool topic {o['key']}")
            if norm(" ".join(o["punchline"])) == norm(payoff):
                f.append(f"payoff identical to pool topic {o['key']}")
    return f


def rule_educational(t):
    """Original educational value: a named, real principle, explained in the voiceover, with a concrete takeaway."""
    f = []
    p = t["principle"].lower()
    if p not in PRINCIPLES:
        f.append(f"principle “{t['principle']}” is not in the curated list (add it to PRINCIPLES with care)")
    vo = " ".join(b[0] for b in t["beats"])
    if p in PRINCIPLES and not any(k in (vo + " " + t["title"]).lower() for k in PRINCIPLES[p]):
        f.append(f"the voiceover / title never names or explains {t['principle']}")
    contrast = t["beats"][1][0]
    if words(contrast) < 16:
        f.append("contrast beat is too thin to explain the mechanism (< 16 words)")
    if not EXPLAINS.search(contrast):
        f.append("contrast beat states no mechanism (because / so / tends / research …)")
    if words(t["insight"]) < 8 or not ACTION_START.search(t["insight"].split()[0]):
        f.append("insight must be a concrete action (≥ 8 words, starts with a verb like Pick / Write / Set)")
    for field, txt in (("voiceover", vo), ("captions", " ".join(b[1] for b in t["beats"])), ("punchline", " ".join(t["punchline"]))):
        if FILLER.search(txt):
            f.append(f"vague filler in {field}: “{FILLER.search(txt).group(0)}”")
        if SHOCK_BAIT.search(txt):
            f.append(f"empty shock bait in {field}: “{SHOCK_BAIT.search(txt).group(0)}”")
    starts = {norm(b[0])[0] for b in t["beats"] if norm(b[0])}
    if len(starts) == 1:
        f.append("all three beats start with the same word (template feel)")
    if norm(t["beats"][0][0]) == norm(t["title"]):
        f.append("hook only repeats the title")
    return f


def rule_safety(t):
    """Advertiser-friendly & safety filter across every text field."""
    f = []
    txt = all_text(t)
    for cat, rx in UNSAFE.items():
        m = rx.search(txt)
        if m:
            f.append(f"{cat}: “{m.group(0)}”")
    return f


TITLE_STOP = {"why", "your", "you're", "what", "when", "that", "this", "with", "from", "than", "more", "less", "really", "keep",
              "keeps", "make", "makes", "about", "into", "just", "here", "here's", "there", "they", "them", "their", "have", "does",
              "doesn't", "isn't", "after", "before", "every", "never", "always", "feel", "feels", "know", "need", "think", "comes"}


def title_is_on_topic(t):
    """The punchy title must still be about this video: one of its content words echoes the narration or the principle."""
    names = [t["principle"], *PRINCIPLES.get(t["principle"].lower(), [])]
    said = " ".join([*(b[0] for b in t["beats"]), *names, " ".join(t["punchline"]), t.get("caption", "")]).lower()
    said_words = set(re.findall(r"[a-z][a-z'-]{3,}", said))
    words = [w for w in re.findall(r"[a-z][a-z'-]{3,}", t["youtube_title"].lower()) if w not in TITLE_STOP]
    return any(any(w[:4] == s[:4] and (w.startswith(s[:5]) or s.startswith(w[:5]) or w == s) for s in said_words) for w in words)


def topic_upload_meta(t):
    return upload_meta.build({"id": t["key"], "youtube_title": t["youtube_title"], "caption": t["caption"], "seo_line": t.get("seo_line"),
                              "insight": t["insight"], "pillar": t.get("pillar"), "template": t.get("archetype"), "principle": t["principle"],
                              "keyword": t.get("keyword"), "pinned_comment": t.get("pinned_comment")})


def stems(text):
    """Content-word stems (≥ 4 letters) for keyword / loop matching: 'silence' ~ 'silent', 'thinking' ~ 'think'."""
    out = set()
    for w in re.findall(r"[a-z][a-z'-]+", text.lower().replace("’", "'")):
        w = w.strip("'-")
        if len(w) >= 4 and w not in LOOP_STOP:
            out.add(w[:5] if len(w) >= 5 else w)
    return out


def shares_stem(a, b):
    sa, sb = stems(a), stems(b)
    return any(x == y or (len(x) == 4 and y.startswith(x)) or (len(y) == 4 and x.startswith(y)) for x in sa for y in sb)


def rule_pillar(t):
    """Proven topics only: one of the 4 pillars, one of its principles and search keywords."""
    f = []
    pil = PILLAR.get(t.get("pillar"))
    if not pil:
        return [f"pillar must be one of {sorted(PILLAR)} (config/topic-pillars.json)"]
    p = t["principle"].lower()
    if p in PILLARS.get("excluded_principles", []):
        f.append(f"“{t['principle']}” is a dry academic topic — excluded from the daily pool")
    elif p not in pil["principles"]:
        f.append(f"principle “{t['principle']}” is not part of the {pil['name']} pillar")
    if t["keyword"].lower() not in pil["keywords"]:
        f.append(f"keyword “{t['keyword']}” is not one of the {pil['name']} search keywords {pil['keywords']}")
    return f


def rule_loop(t):
    """Seamless loop: the payoff hands back to the hook on replay (shares a key word with it), never signs off,
    and the hook starts on the point — no intro that wastes the first 1.5 s."""
    f = []
    hook, payoff = t["beats"][0][0], t["beats"][2][0]
    if not shares_stem(hook, payoff):
        f.append(f"payoff “{payoff}” doesn't call back to the hook “{hook}” — reuse one of its key words so the replay flows")
    m = LOOP_BREAKERS.search(payoff + " " + " ".join(t["punchline"]))
    if m:
        f.append(f"payoff signs off (“{m.group(0)}”) — it must loop straight back into the hook")
    if DEAD_INTRO.search(hook):
        f.append(f"hook opens with an intro (“{DEAD_INTRO.search(hook).group(0).strip()}”) — start on the point at frame 0")
    return f


def rule_metadata(t):
    """Honest Shorts / TikTok SEO, modelled on the top 10M+ stickman Shorts: the title is a contrast ("A vs B: …") or a
    curiosity question ("Why / How …") that carries the search keyword (≤ 61 chars + ' #shorts'; no academic jargon, no
    clinical "Problem? / Explained / Signs" framing, no ALL-CAPS, no clickbait); description line 1 is ONE natural sentence
    with the exact keyword and the takeaway, line 2 'Try this: …', line 3 #discipline #motivation #mindset #stickman
    (#darkpsychology for manipulation videos) #shorts; tags = discipline, motivation, mindset, stickman / dark psychology +
    the keyword; a one-line pinned-comment question."""
    f = []
    title = t["youtube_title"]
    kw = t["keyword"].lower()
    if len(title) > upload_meta.TITLE_TEXT_MAX:
        f.append(f"youtube_title is {len(title)} chars — keep it ≤ {upload_meta.TITLE_TEXT_MAX} so it stays under 70 with ' #shorts'")
    p = t["principle"].lower()
    keys = PRINCIPLES.get(p, [p]) + [p]
    if not title_is_on_topic(t):
        f.append("youtube_title must be about this video (echo a word from the narration or the principle)")
    if not shares_stem(title, kw) and kw not in title.lower():
        f.append(f"youtube_title must contain the search keyword “{t['keyword']}”")
    if not TITLE_SHAPE.search(title):
        f.append("youtube_title must be a contrast (“Excuses vs Daily Habits: 100 Days”) or a curiosity question "
                 "(“Why Your Brain Picks Excuses Over Discipline”), not a dry / clinical label")
    m = TITLE_JARGON.search(title)
    if m:
        f.append(f"academic jargon “{m.group(0)}” in the title — say it in everyday words (the principle is named in the video)")
    m = TITLE_CLINICAL.search(title)
    if m:
        f.append(f"clinical / label framing “{m.group(0)}” in the title — use a contrast or a Why / How question")
    if len(title.split()) < 4:
        f.append("youtube_title is a dry label (≥ 4 words)")
    if kw in upload_meta.CORE_TAGS + [s[1] for s in upload_meta.STYLES.values()]:
        f.append(f"keyword “{t['keyword']}” repeats one of the fixed tags — pick a more specific search term")
    seo = t["seo_line"].strip()
    if kw not in seo.lower():
        f.append(f"description line 1 must contain the exact keyword “{t['keyword']}”")
    if len(re.findall(r"[.!?](?=\s+\S)", seo)) or not re.search(r"[.?]$", seo):
        f.append("description line 1 must be ONE natural sentence ending with . or ?")
    if not 8 <= words(seo) <= 30 or len(seo) > 170:
        f.append(f"description line 1 is {words(seo)} words / {len(seo)} chars — keep it 8–30 words, ≤ 170 chars")
    pin = t["pinned_comment"].strip()
    if not pin.endswith("?") or "\n" in pin or not 4 <= words(pin) <= 16 or re.search(r"@|https?://|subscribe|like and", pin, re.I):
        f.append("pinned_comment must be one short debate / reflection question (4–16 words, ends with ?, no links / @ / CTA)")
    f += [f"upload sidecar: {x}" for x in upload_meta.validate(topic_upload_meta(t), keyword=t["keyword"])]
    caps = [w for w in re.findall(r"[A-Za-z']+", title) if len(w) > 4 and w.isupper() and w.lower() not in " ".join(keys)]  # acronyms that ARE the principle (DARVO) are fine
    if caps:
        f.append(f"ALL-CAPS clickbait words in the title: {caps}")
    if re.search(r"[!?]{2,}|!", title):
        f.append("no exclamation marks / stacked punctuation in the title")
    if SHOCK_BAIT.search(title) or SHOCK_BAIT.search(t["caption"]):
        f.append("clickbait phrase in title / description")
    if len(re.findall(r"[\U0001F300-\U0001FAFF]", title)) > 0:
        f.append("no emoji in the title")
    if "#" in t["caption"] or "#" in t["seo_line"]:
        f.append("hashtags belong in the hashtag list, not in the description sentence")
    if len(t["caption"]) > 160 or re.search(r"link in bio|sub4sub|follow4follow|like and subscribe", t["caption"], re.I):
        f.append("description must be one honest sentence (≤ 160 chars, no spam CTA)")
    return f


def rule_fit(t):
    """Safe-zone text fit + runtime: captions ≤ 2 lines in the 800 px column, punchline / labels readable, 15–26 s."""
    f = []
    split = t["archetype"] in SPLIT
    cap_size, pay_size, pay_min = (60, 72, 60) if split else (53, 66, 56)
    for i, (_, cap) in enumerate(t["beats"][:2]):
        if not two_lines(cap, cap_size):
            f.append(f"caption {i + 1} “{cap}” needs > 2 lines at {cap_size}px in the 800 px safe column — shorten it")
    s = fit_lines(t["punchline"], pay_size)
    if s < pay_min:
        f.append(f"punchline lines too long: shrink to {s}px (min {pay_min}px) — keep each line ≤ ~17 characters")
    title_min = fit_label(t["title"], 42, 0.32, 740) if split else fit_label(t["title"], 54, 0.3, 800)
    if title_min < (30 if split else 40):
        f.append(f"title “{t['title']}” too long for the bar ({title_min}px)")
    for k in LABELS.get(t["archetype"], []):
        size, tr, w, mn = (38, 0.32, 740, 30) if split else (28, 0.24, 320, 22)
        if fit_label(t[k], size, tr, w) < mn:
            f.append(f"{k} “{t[k]}” too long ({fit_label(t[k], size, tr, w)}px)")
    for r in t.get("rows") or []:
        if fit_label(r, 26, 0.28, 330) < 22:
            f.append(f"row label “{r}” too long")
    hw, cw, pw = words(t["beats"][0][0]), words(t["beats"][1][0]), words(t["beats"][2][0])
    if hw > HOOK_MAX_WORDS:
        f.append(f"hook has {hw} words — the frame-0 hook must be ≤ {HOOK_MAX_WORDS} words")
    tw = total_words(t)
    if not TOTAL_WORDS[0] <= tw <= TOTAL_WORDS[1]:
        f.append(f"script has {tw} spoken words — keep it {TOTAL_WORDS[0]}–{TOTAL_WORDS[1]}")
    if cw > 34:
        f.append(f"contrast has {cw} words (≤ 34)")
    if pw > 8:
        f.append(f"payoff line has {pw} words (≤ 8)")
    if norm(t["beats"][2][0]) != norm(" ".join(t["punchline"])):
        f.append("payoff voice line must say exactly the words of the 2-line punchline")
    rt = est_runtime(t)
    if not RUNTIME[0] <= rt <= RUNTIME[1]:
        f.append(f"estimated runtime {rt:.1f}s outside {RUNTIME[0]:.0f}–{RUNTIME[1]:.0f} s at the narrator's pace "
                 f"(≈ {1 / SEC_PER_WORD:.1f} words/s) — trim the contrast line")
    return f


def rule_speech(t):
    """Creator-to-camera narration: short spoken sentences (one breath each), contractions, at least one "..." beat
    pause, talks to the viewer — and never a textbook opening ("Social comparison theory: …", "Reciprocity: …",
    "Scarcity makes …", "Gaslighting means …"): lead with the situation, then name it ("That's …", "It's called …")."""
    f = []
    lines = [b[0] for b in t["beats"]]
    terms = {k for name, aliases in PRINCIPLES.items() for k in [name, *aliases]} | {t["principle"].lower()}
    for i, line in enumerate(lines, 1):
        if re.search(r"[:;]", line):
            f.append(f"beat {i}: no colons / semicolons in spoken lines — say it as two short sentences (“{line[:45]}…”)")
        for sent in re.split(r"(?<=[.!?…])\s+", line.strip()):
            n = words(sent)
            if n > MAX_SENTENCE_WORDS:
                f.append(f"beat {i}: “{sent[:45]}…” is {n} words — keep spoken sentences ≤ {MAX_SENTENCE_WORDS} words")
            low = re.sub(r"^the\s+", "", sent.strip().lower().replace("’", "'"))
            if any(low.startswith(k) for k in terms if len(k) > 2) or TERM_SENTENCE.search(sent.strip()):
                f.append(f"beat {i}: textbook opening “{sent[:40]}…” — start with the situation, then name it (“That's …”)")
        m = STIFF.search(line)
        if m:
            f.append(f"beat {i}: textbook phrasing “{m.group(0)}” — say it the way you'd explain it to a friend")
    spoken = lines[0] + " " + lines[1]
    if not YOU.search(spoken):
        f.append("talk to the viewer: use “you / your” in the hook or the contrast line")
    if not CONTRACTION.search(spoken.replace("’", "'")):
        f.append("sounds read, not spoken: use contractions (you're, don't, isn't, that's)")
    if not BEAT.search(spoken):
        f.append("add a natural “...” beat pause in the hook or the contrast line")
    return f


RULES = [("inauthentic_content", None), ("topic_pillar", rule_pillar), ("educational_value", rule_educational),
         ("advertiser_friendly", rule_safety), ("honest_metadata", rule_metadata), ("safe_zone_text_fit", rule_fit),
         ("natural_speech", rule_speech), ("seamless_loop", rule_loop)]


def validate(t, hist, plan=None, pool=None):
    out = {"structure": rule_structure(t)}
    if out["structure"]:
        return out
    t = {**t, "principle_display": t["principle"]}
    out["inauthentic_content"] = rule_inauthentic(t, hist, plan, pool)
    for name, fn in RULES[1:]:
        out[name] = fn(t)
    return out


def passed(res):
    return all(not v for v in res.values())


# ── scheduler ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def last_index(used, key, value):
    for i in range(len(used) - 1, -1, -1):
        if used[i].get(key) == value:
            return i
    return -1


def lru(options, used, key, exclude=()):
    cands = [o for o in options if o not in exclude] or list(options)
    return sorted(cands, key=lambda o: (last_index(used, key, o), options.index(o)))


def soft_ok(t, used):
    prev = used[-1] if used else {}
    issues = []
    if prev.get("hook_style") == t["hook_style"]:
        issues.append("hook style repeats the previous video")
    if t["principle"].lower() in [str(h.get("principle", "")).lower() for h in used[-PRINCIPLE_WINDOW:]]:
        issues.append(f"principle used in the last {PRINCIPLE_WINDOW} videos")
    return issues


def plan_day(cfg, hist, force_arch=None, force_meta=None):
    used = hist["used"]
    prev_arch = used[-1]["archetype"] if used else None
    arch_order = [force_arch] if force_arch else lru(ARCHETYPES, used, "archetype", exclude=(prev_arch,))
    skipped = []
    for strict_soft in (True, False):
        for arch in arch_order:
            if arch == prev_arch and not force_arch:
                continue
            recent = [h.get("metaphor") for h in used[-METAPHOR_WINDOW:]]
            metas = [force_meta] if force_meta else [m for m in lru(METAPHORS[arch], used, "metaphor") if m not in recent]
            for meta in metas:
                for t in cfg["topics"]:
                    if t.get("archetype") != arch or t.get("metaphor") != meta or any(h.get("key") == t.get("key") for h in used):
                        continue
                    res = validate(t, hist, plan=True)
                    if not passed(res):
                        skipped.append({"key": t["key"], "reasons": [f"{k}: {x}" for k, v in res.items() for x in v]})
                        continue
                    soft = soft_ok(t, used)
                    if strict_soft and soft:
                        skipped.append({"key": t["key"], "reasons": [f"soft: {s}" for s in soft]})
                        continue
                    palette = lru(PALETTES, used, "spotlight_palette", exclude=[h.get("spotlight_palette") for h in used[-PALETTE_WINDOW:]])[0]
                    intro = lru(INTROS, used, "intro", exclude=[used[-1].get("intro")] if used else [])[0]
                    return t, palette, intro, res, skipped, ([] if strict_soft else soft)
    return None, None, None, None, skipped, []


def build_video(t, date, palette, intro):
    v = {"id": f"{t['key']}-{date.replace('-', '')}", "title": t["title"], "template": t["archetype"], "metaphor": t["metaphor"],
         "palette": palette, "intro": intro, "audio": "cinematic-rise.mp3", "voice": "eleven"}
    for k in ("top_label", "bottom_label", "left_label", "right_label", "tactic", "rows"):
        if t.get(k):
            v[k] = t[k]
    v["punchline"] = t["punchline"]
    v["end_card"] = BRAND  # 0.9 s COACHFLOW brand sting, then the video loops
    v["scenes"] = [{"text": txt, "caption": cap, "day_start": DAYS[i][0], "day_end": DAYS[i][1]} for i, (txt, cap) in enumerate(t["beats"])]
    v["scenes"][-1]["hold"] = PAYOFF_HOLD
    v["caption"] = t["caption"]
    v["pillar"], v["keyword"] = t["pillar"], t["keyword"]
    v["seo_line"], v["pinned_comment"] = t["seo_line"], t["pinned_comment"]
    v["hashtags"] = upload_meta.hashtags_for(v)
    v["youtube_title"] = t["youtube_title"]
    v["principle"] = t["principle"]
    v["insight"] = t["insight"]
    v["upload_meta"] = upload_meta.build(v)  # written to output/<id>.json next to output/<id>.mp4
    v["description"] = v["upload_meta"]["description"]
    return v


def display_principle(p):
    special = {"darvo": "DARVO", "fog (fear, obligation, guilt)": "FOG (fear, obligation, guilt)", "zeigarnik effect": "the Zeigarnik effect", "moving the goalposts": "moving the goalposts"}
    return special.get(p.lower(), p if p.endswith(("thinking", "bias", "aversion", "overload", "paralysis", "helplessness", "mindset", "practice", "self-efficacy", "gaslighting", "bombing", "bundling", "comparison", "intentions", "activation", "reinforcement", "automaticity")) else "the " + p)


def made_today(hist, date):
    """Daily videos already made on this date (manual runs included) — the workflow makes ONE video a day."""
    return [h for h in hist["used"] if h.get("date") == date and h.get("source", "daily") == "daily"]


def cmd_made_today(hist, date):
    """Workflow gate: go=false when today's video exists (unless FORCE=true), so no credits or minutes are spent."""
    done = made_today(hist, date)
    force = os.getenv("FORCE", "").strip().lower() == "true"
    go = force or not done
    if done and not force:
        msg = (f"Today's video is already made ({done[-1].get('video_id', done[-1]['key'])}) — nothing to do, no credits used. "
               "Run the workflow manually with 'force' ticked to make another one, or 'remake' to re-render today's after a fix.")
    elif done:
        msg = f"Today's video exists ({done[-1].get('video_id', done[-1]['key'])}), but 'force' is on — making another one."
    else:
        msg = f"No video for {date} yet — making today's video."
    print(msg)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:
            fh.write(f"go={'true' if go else 'false'}\n")
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(f"**Daily video:** {msg}\n\n")
    return 0


def history_entry(t, v, date, source="daily"):
    return {"key": t["key"], "pillar": t["pillar"], "keyword": t["keyword"], "archetype": t["archetype"], "metaphor": t["metaphor"],
            "spotlight_palette": v["palette"], "intro": v["intro"],
            "principle": t["principle"], "hook_style": t["hook_style"], "hook": t["beats"][0][0], "punchline": " ".join(t["punchline"]),
            "punch_shape": "negation-flip" if NEGATION_FLIP.search(" ".join(t["punchline"]).upper()) else "other",
            "video_id": v["id"], "date": date, "source": source}


def compliance_report(t, v, res, skipped, soft_relaxed, date):
    checks = {k: ("passed" if not res.get(k) else "failed") for k in ("structure",) + tuple(n for n, _ in RULES)}
    return {"date": date, "video_id": v["id"], "status": "passed" if all(c == "passed" for c in checks.values()) else "failed",
            "archetype": t["archetype"], "metaphor": t["metaphor"], "spotlight_palette": v["palette"], "intro": v["intro"],
            "principle": t["principle"], "hook_style": t["hook_style"], "youtube_title": v["youtube_title"], "hashtags": v["hashtags"],
            "checks": checks, "soft_rules_relaxed": soft_relaxed, "skipped_candidates": skipped[:20],
            "made_for_kids": False, "contains_synthetic_media": os.getenv("YOUTUBE_SYNTHETIC_MEDIA", "false").lower() in ("1", "true", "yes")}


def write_step_summary(rep):
    path = os.getenv("GITHUB_STEP_SUMMARY")
    if not path:
        return
    rows = "\n".join(f"| {k.replace('_', ' ')} | {'✅' if v == 'passed' else '❌'} {v} |" for k, v in rep["checks"].items())
    with open(path, "a", encoding="utf-8") as fh:
        if rep.get("remake_of"):
            fh.write(f"**Remake of today's video** {rep['remake_of']} — same topic, palette, camera move and file name.\n\n")
        fh.write(f"## YouTube compliance gate: {'✅ PASSED' if rep['status'] == 'passed' else '❌ FAILED'}\n\n"
                 f"**{rep['video_id']}** · {rep['archetype']} / {rep['metaphor']} · palette {rep['spotlight_palette']} · intro {rep['intro']}  \n"
                 f"Principle: **{rep['principle']}** · hook style: {rep['hook_style']}  \nTitle: {rep['youtube_title']}  \n\n"
                 f"| check | result |\n|---|---|\n{rows}\n\n")


def checks_line(rep):
    return "compliance: " + " · ".join(f"{k} {'✓' if v == 'passed' else '✗'}" for k, v in rep["checks"].items()) + f"  → {rep['status'].upper()}"


def write_video(video, rep):
    """Writes the gate report (+ run-page summary) and — only when it passed — scripts.json and output/<id>.json."""
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    write_step_summary(rep)
    if rep["status"] != "passed":
        sys.exit("✗ COMPLIANCE GATE FAILED — scripts.json not written")
    (ROOT / "scripts.json").write_text(json.dumps({"videos": [video]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sidecar = upload_meta.write(video, ROOT / "output")
    print(f"upload metadata → {sidecar.relative_to(ROOT)} (pairs with output/{video['id']}.mp4)")


# ── commands ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def cmd_remake(cfg, hist, date, dry=False):
    """Re-write today's video after a fix (user, 2026-12-02: the DAY 365 row): the same topic, palette, camera move and
    file name, re-checked by the gate against the history that came before it. No new history entry, so the schedule and
    tomorrow's pick don't change. The Drive delivery skips a file name that is already in Drive — delete the old pair first."""
    done = made_today(hist, date)
    if not done:
        print(f"✗ nothing to remake — no daily video was made on {date}")
        return 1
    entry = done[-1]
    t = next((x for x in cfg["topics"] if x.get("key") == entry["key"]), None)
    if t is None:
        print(f"✗ topic {entry['key']} is no longer in config/viral-topics.json")
        return 1
    before = {"used": hist["used"][:hist["used"].index(entry)]}
    res = validate(t, before, plan=True)
    video = build_video(t, date, entry["spotlight_palette"], entry["intro"])
    rep = compliance_report(t, video, res, [], [], date)
    rep["remake_of"] = entry.get("video_id", video["id"])
    print(f"remake: {video['id']}  [{t['archetype']} / {t['metaphor']} · {video['palette']} · {video['intro']}]  principle: "
          f"{t['principle']}  “{' / '.join(t['punchline'])}”  (same file name — no new history entry)")
    print(checks_line(rep))
    if dry:
        print("upload sidecar:", json.dumps(video["upload_meta"], ensure_ascii=False))
        return 0 if rep["status"] == "passed" else 1
    write_video(video, rep)
    return 0


def cmd_check(cfg, hist):
    bad = 0
    keys = [t.get("key") for t in cfg["topics"]]
    for k in {k for k in keys if keys.count(k) > 1}:
        print(f"✗ duplicate key {k}")
        bad += 1
    for t in cfg["topics"]:
        res = validate(t, {"used": [h for h in hist["used"] if h.get("key") != t.get("key")]}, pool=cfg["topics"])
        probs = [f"{k}: {x}" for k, v in res.items() for x in v]
        if probs:
            bad += 1
            print(f"✗ {t.get('key')}\n    " + "\n    ".join(probs))
    unused = [t for t in cfg["topics"] if not any(h.get("key") == t.get("key") for h in hist["used"])]
    per = {f"{a}/{m}": sum(1 for t in unused if t.get("archetype") == a and t.get("metaphor") == m) for a in ARCHETYPES for m in METAPHORS[a]}
    print(f"\n{len(cfg['topics']) - bad}/{len(cfg['topics'])} topics pass · unused per metaphor: " + ", ".join(f"{k.split('/')[1]} {n}" for k, n in per.items()))
    print("unused per pillar: " + ", ".join(f"{p['name']} {sum(1 for t in unused if t.get('pillar') == p['id'])}" for p in PILLARS["pillars"]))
    low = [k for k, n in per.items() if n < 2]
    if low:
        print("⚠ fewer than 2 unused topics for: " + ", ".join(low) + " — add topics soon")
    return 1 if bad else 0


def cmd_simulate(cfg, hist, days, start):
    sim = {"used": list(hist["used"])}
    date = dt.date.fromisoformat(start)
    print(f"{'day':<11} {'archetype':<21} {'metaphor':<18} {'palette':<12} {'intro':<12} {'hook':<13} principle")
    for d in range(days):
        day = (date + dt.timedelta(days=d + 1)).isoformat()
        t, pal, intro, res, skipped, relaxed = plan_day(cfg, sim)
        if not t:
            print(f"{day}  ✗ no compliant topic left (pool exhausted for the allowed archetypes / metaphors)")
            return 1
        v = build_video(t, day, pal, intro)
        sim["used"].append(history_entry(t, v, day, "simulation"))
        flag = "  (soft rule relaxed: " + "; ".join(relaxed) + ")" if relaxed else ""
        print(f"{day:<11} {t['archetype']:<21} {t['metaphor']:<18} {pal:<12} {intro:<12} {t['hook_style']:<13} {t['principle']}{flag}")
    seq = sim["used"][len(hist["used"]):]
    full = sim["used"]
    errs = []
    for i in range(len(hist["used"]), len(full)):
        cur, prev = full[i], full[i - 1]
        if cur["archetype"] == prev.get("archetype"):
            errs.append(f"{cur['date']}: archetype repeats")
        if cur["metaphor"] in [h.get("metaphor") for h in full[max(0, i - METAPHOR_WINDOW):i]]:
            errs.append(f"{cur['date']}: metaphor within {METAPHOR_WINDOW}")
        if cur["spotlight_palette"] in [h.get("spotlight_palette") for h in full[max(0, i - PALETTE_WINDOW):i]]:
            errs.append(f"{cur['date']}: palette within {PALETTE_WINDOW}")
        if cur["intro"] == prev.get("intro"):
            errs.append(f"{cur['date']}: intro repeats")
    print(f"\n{len(seq)} days scheduled · hard-rule violations: {len(errs)}" + ("" if not errs else "\n  " + "\n  ".join(errs)))
    return 1 if errs or len(seq) < days else 0


# ── race studio (the default format since 2026-12-03) ─────────────────────────────────────────────────────────────────
# One zero-voice race / elimination video per 4-hour slot (YYYYMMDD-HH); see scripts/race_studio.py for the casting,
# beats, checks and rotation (layout never twice in a row · cast never repeated · 7-video winner cooldown).
RACE_RULES = ("structure", "inauthentic_content", "advertiser_friendly", "safe_zone_text_fit", "honest_metadata")
LICENCE = ROOT / "output" / "voice-licence.txt"


def safety_failures(text):
    return [f"{cat}: “{m.group(0)}”" for cat, rx in UNSAFE.items() for m in [rx.search(text)] if m]


# Stickman Finance race videos (user, 2026-12-04) show plain dollar amounts — live counters ("$1,000 → $1,000,000"), "$1,000
# Test" titles — so a bare "$<digit>" is allowed there. Every promise / scheme pattern stays banned (get rich quick, passive
# income, make money, earn $N, $Nk a month, guaranteed income, financial freedom, quit your job, crypto, forex, double your money,
# millionaire), plus a few finance-specific ones (guaranteed / risk-free returns, "you will be rich").
RACE_FINANCE_PROMISE = _rx([r"get rich", r"rich quick", r"millionaire", r"passive income", r"make money", r"earn \$?\d[\d,.]*", r"\d+k ?(?:a|per|/) ?month",
                            r"guaranteed (?:income|returns?|profits?)", r"risk[- ]free", r"financial freedom", r"quit your job", r"crypto\w*",
                            r"forex", r"double your (?:money|income)", r"you(?:'ll| will) (?:be|get) rich", r"buy this stock", r"stock tips?"])
RACE_UNSAFE = {**UNSAFE, "financial-promise": RACE_FINANCE_PROMISE}


def race_safety_failures(text):
    return [f"{cat}: “{m.group(0)}”" for cat, rx in RACE_UNSAFE.items() for m in [rx.search(text)] if m]


def current_slot():
    return race_studio.slot_key(dt.datetime.now(dt.timezone.utc))


def race_video(hist_used, slot, layout_order=None, extra=0, tracks=None, sfx_pack=None):
    """Plan the race video for `slot` from the history before it: (video, checks, history entry) or None.
    Music: the least-recently-used cached ElevenLabs track (no API call), else the procedural per-video synth.
    Never runs dry (user, 2026-12-04): a never-used cast + variant first (every layout, in the mix order); only when none is
    left, a cast not used in the last REPEAT_WINDOW videos; as a last resort any cast that passes every other check."""
    races = [h for h in hist_used if h.get("format") == "race"]
    tracks = race_studio.cached_tracks() if tracks is None else tracks
    sfx_pack = race_studio.cached_sfx() if sfx_pack is None else sfx_pack
    track = race_studio.pick_track(races, tracks)
    prev = races[-1]["layout"] if races else None
    order = layout_order or race_studio.layout_order(races)
    palette = lru(PALETTES, hist_used, "spotlight_palette", exclude=[h.get("spotlight_palette") for h in hist_used[-PALETTE_WINDOW:]])[0]
    for mode, layout, seed in _race_attempts(slot, order, extra):
        rnd = random.Random(seed)
        recent = [] if mode == "reuse" else [h.get("winner") for h in races[-race_studio.WINNER_WINDOW:]]
        got = race_studio.build_race(layout, rnd, recent, race_studio.variety_casts(races, mode), race_studio.recent_variants(races, layout))
        if not got:
            continue
        spec, names, key, winner = got
        spec["music"] = {"seed": seed, **({"track": track} if track else {})}
        if sfx_pack:
            spec["sfx_pack"] = dict(sfx_pack)
        title, hook, cta, pin = race_studio.seo(layout, names, rnd)
        cast = [x["name"] for x in spec["racers"] if x["name"] != "???"][:3]
        vid = f"{race_studio.SHORT[layout]}-{race_studio.slug('-'.join(cast))}-{slot}"
        video = {"id": vid, "template": "race", "format": "race", "voice": "none", "palette": palette, "audio": track or f"race/{vid}.mp3", "slot": slot,
                 "title": spec["header"], "race": spec, "seo_title": title, "hook": hook, "cta": cta, "pinned_comment": pin,
                 "scenes": [], "caption": hook}
        video["tags"] = race_studio.scenario_tags(spec)  # 3 core + 2 scenario tags (audit, 2026-12-08)
        video["hashtags"] = race_studio.hashtags(video["tags"]).split()
        video["upload_meta"] = upload_meta.build(video)
        video["description"] = video["upload_meta"]["description"]
        res = race_studio.check(video, hist_used, race_safety_failures, mode)
        res["honest_metadata"] += upload_meta.validate_race(video["upload_meta"])
        entry = {"key": key, "format": "race", "layout": layout, "racers": [x["name"] for x in spec["racers"]], "winner": winner,
                 "spotlight_palette": palette, "music": track or "procedural", "extra": extra, "variety": mode, "video_id": vid, "date": race_studio.slot_date(slot), "slot": slot, "source": "daily"}
        if passed(res):
            return video, res, entry
    return None


def _race_attempts(slot, order, extra):
    """(variety mode, layout, seed) in the order race_video tries them. The fresh pass keeps the original seeds, so a slot's
    video is the same as before; the fallback passes add 4 seeds per layout (each build_race call already tries 200 casts)."""
    for mode in race_studio.VARIETY_MODES:
        for layout in order:
            for k in range(1 if mode == "fresh" else 4):
                tag = f"{slot}:{layout}:{extra}" + ("" if mode == "fresh" else f":{mode}:{k}")
                yield mode, layout, zlib.crc32(tag.encode())


def race_report(video, res, entry):
    checks = {k: ("passed" if not res.get(k) else "failed") for k in RACE_RULES}
    return {"date": entry["date"], "slot": entry["slot"], "video_id": video["id"], "format": "race", "layout": entry["layout"], "racers": entry["racers"],
            "winner": entry["winner"], "palette": video["palette"], "title": video["upload_meta"]["title"], "seconds": video["race"]["seconds"],
            "status": "passed" if all(c == "passed" for c in checks.values()) else "failed", "checks": checks,
            "failures": {k: v for k, v in res.items() if v}, "made_for_kids": False, "contains_synthetic_media": False}


def write_race(video, rep):
    """compliance report + run summary, scripts.json, output/<id>.json, the licence line (no voice) and voiced=false."""
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        rows = "\n".join(f"| {k.replace('_', ' ')} | {'✅' if v == 'passed' else '❌'} {v} |" for k, v in rep["checks"].items())
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(f"## Race video {rep['slot']}: {'✅ PASSED' if rep['status'] == 'passed' else '❌ FAILED'}\n\n**{rep['video_id']}** · {rep['layout']} · "
                     f"{' / '.join(rep['racers'])} · winner {rep['winner']} · {rep['seconds']} s · palette {rep['palette']}  \nTitle: {rep['title']}  \n\n"
                     f"| check | result |\n|---|---|\n{rows}\n\n")
    if rep["status"] != "passed":
        sys.exit("✗ RACE CHECKS FAILED — scripts.json not written")
    (ROOT / "scripts.json").write_text(json.dumps({"videos": [video]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sidecar = upload_meta.write(video, ROOT / "output")
    LICENCE.parent.mkdir(parents=True, exist_ok=True)
    music = video["race"].get("music", {}).get("track")
    LICENCE.write_text("# Race videos have no voiceover. Music: " + (f"{music}, an ElevenLabs Music track generated on a paid plan "
                       "(public/audio/race-tracks.json; online commercial use, no attribution)" if music else
                       "synthesized in this repo (scripts/generate-audio-assets.py)") + "; SFX synthesized here or ElevenLabs paid-plan SFX.\n"
                       "# The Drive delivery uploads only lines that say commercial:<…>.\n"
                       f"{video['id']} commercial:no-voice\n", encoding="utf-8")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:
            fh.write("voiced=false\n")
    print(f"upload metadata → {sidecar.relative_to(ROOT)} · licence line → output/voice-licence.txt (commercial:no-voice)")


def print_race(video, rep, entry, tag="slot"):
    r = video["race"]
    print(f"{tag} {entry['slot']}: {video['id']}  [{entry['layout']} · {video['palette']} · {r['seconds']} s]  "
          f"{' / '.join(entry['racers'])} → winner {entry['winner']}")
    print("checks: " + " · ".join(f"{k} {'✓' if v == 'passed' else '✗'}" for k, v in rep["checks"].items()) + f"  → {rep['status'].upper()}")
    print("upload sidecar:", json.dumps(video["upload_meta"], ensure_ascii=False))


def cmd_race(hist, slot, dry=False, layout=None):
    got = race_video(hist["used"], slot, [layout] if layout else None)
    if not got:
        print(f"✗ no race video passes every rule for slot {slot}")
        return 1
    video, res, entry = got
    rep = race_report(video, res, entry)
    print_race(video, rep, entry)
    if dry:
        return 0
    write_race(video, rep)
    hist["used"].append(entry)
    HIST.parent.mkdir(parents=True, exist_ok=True)
    HIST.write_text(json.dumps(hist, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


def cmd_race_remake(hist, slot, dry=False):
    """Re-render this slot's race video after a fix: same layout, cast, palette, beats and file name; no new history entry."""
    done = [h for h in hist["used"] if h.get("format") == "race" and h.get("slot") == slot and h.get("source", "daily") == "daily"]
    if not done:
        print(f"✗ nothing to remake — no race video was made in slot {slot}")
        return 1
    entry = done[-1]
    before = hist["used"][: hist["used"].index(entry)]
    same = entry.get("music")  # a remake keeps the slot's music (or falls back to the synth if that track is gone)
    got = race_video(before, slot, [entry["layout"]], entry.get("extra", 0),
                     tracks=[same] if same in race_studio.cached_tracks() else [])
    if not got or got[0]["id"] != entry["video_id"]:
        print(f"✗ could not rebuild {entry['video_id']} — the casting library changed since it was made")
        return 1
    video, res, _ = got
    rep = race_report(video, res, entry)
    rep["remake_of"] = entry["video_id"]
    print_race(video, rep, entry, "remake")
    if not dry:
        write_race(video, rep)
    return 0


# ── 1 min+ narrated videos (owner, 2026-12-08: "1 min plus videos are the plan from now on", same 4-hour schedule) ─────
# Codex writes every script (config/long-scripts/*.json); its takes are voiced once in the PR and committed, so this run
# never calls ElevenLabs. Each slot takes the first queued script that is ready (every take licensed, its exact text, inside
# its cue window) and passes the long-format gate; history key long:<id>. An empty queue → the usual short race, so the
# 4-hour runs never stop.
def _status_trap():
    import importlib.util
    spec = importlib.util.spec_from_file_location("status_trap", Path(__file__).resolve().parent / "status_trap.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def long_pick(hist_used, st=None, only=None):
    """(video, checks, script id) for the first ready, unused queued script — or None (log says why each was skipped)."""
    st = st or _status_trap()
    used = {h.get("key") for h in hist_used}
    for sid, sc in st.SCENARIOS.items():
        if not sc.get("queued") or (only is None and f"long:{sid}" in used) or (only is not None and sid != only):
            continue
        video = st.build(sc, "eleven")
        ok, why = st.ready(video)
        if not ok:
            print(f"long queue: {sid} skipped — {why}")
            continue
        res = st.gate(video)
        if any(res.values()):
            print(f"long queue: {sid} skipped — fails the gate: " + json.dumps({k: v for k, v in res.items() if v}, ensure_ascii=False))
            continue
        return video, res, sid
    return None


def long_entry(video, sid, slot):
    r = video["race"]
    return {"key": f"long:{sid}", "format": "race-long", "layout": r["layout"], "racers": [x["name"] for x in r["racers"]],
            "winner": next(x["name"] for x in r["racers"] if x.get("winner")), "palette": video["palette"], "music": "procedural",
            "date": f"{slot[:4]}-{slot[4:6]}-{slot[6:8]}", "slot": slot, "video_id": video["id"], "source": "daily"}


def write_long(video, res, entry, st, remake_of=None):
    """Like write_race, for a narrated video: scripts.json, the sidecar, the narration licence line, voiced=false + long=true."""
    video["slot"] = entry["slot"]
    checks = {k: ("passed" if not v else "failed") for k, v in res.items()}
    rep = {"date": entry["date"], "slot": entry["slot"], "video_id": video["id"], "format": "race-long", "layout": entry["layout"],
           "racers": entry["racers"], "winner": entry["winner"], "palette": video["palette"], "title": video["upload_meta"]["title"],
           "seconds": video["race"]["seconds"], "status": "passed", "checks": checks, "failures": {},
           "made_for_kids": False, "contains_synthetic_media": False, **({"remake_of": remake_of} if remake_of else {})}
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    lic = st.licence_of(video)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(f"## Long video {rep['slot']}: ✅ PASSED\n\n**{rep['video_id']}** · {rep['layout']} (1 min+, narrated, {lic}) · "
                     f"{' / '.join(rep['racers'])} · winner {rep['winner']} · {rep['seconds']} s  \nTitle: {rep['title']}\n\n")
    (ROOT / "scripts.json").write_text(json.dumps({"videos": [video]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sidecar = upload_meta.write(video, ROOT / "output")
    LICENCE.parent.mkdir(parents=True, exist_ok=True)
    LICENCE.write_text("# Narrated long video: every line voiced by ElevenLabs on a paid plan (licence recorded per take in the "
                       "manifest); music + SFX synthesized here.\n# The Drive delivery uploads only lines that say commercial:<…>.\n"
                       f"{video['id']} {lic}\n", encoding="utf-8")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:
            fh.write("voiced=false\nlong=true\n")
    print(f"{'remake' if remake_of else 'slot'} {entry['slot']}: {video['id']}  [{entry['layout']} · long · {rep['seconds']} s · {lic}]  "
          f"{' / '.join(entry['racers'])} → winner {entry['winner']}")
    print(f"upload metadata → {sidecar.relative_to(ROOT)} · licence line → output/voice-licence.txt ({lic})")


def cmd_long(hist, slot, dry=False):
    """This slot's 1 min+ video, or None when the queue has nothing ready (the caller then makes the short race)."""
    st = _status_trap()
    got = long_pick(hist["used"], st)
    left = sum(1 for sid, sc in st.SCENARIOS.items() if sc.get("queued") and not any(h.get("key") == f"long:{sid}" for h in hist["used"]))
    if not got:
        print(f"long queue: nothing ready ({left} unused script(s)) — making the short race for slot {slot}")
        return None
    video, res, sid = got
    entry = long_entry(video, sid, slot)
    if left - 1 < 6:
        print(f"⚠ long queue: {left - 1} unused script(s) left after this one (< 1 day) — ask Codex for more")
    if dry:
        print(f"slot {slot}: {video['id']} (long, dry run)")
        return 0
    write_long(video, res, entry, st)
    hist["used"].append(entry)
    HIST.parent.mkdir(parents=True, exist_ok=True)
    HIST.write_text(json.dumps(hist, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


def cmd_long_remake(hist, slot, dry=False):
    done = [h for h in hist["used"] if h.get("format") == "race-long" and h.get("slot") == slot and h.get("source", "daily") == "daily"]
    if not done:
        return None
    entry = done[-1]
    st = _status_trap()
    got = long_pick(hist["used"], st, only=entry["key"].split(":", 1)[1])
    if not got:
        print(f"✗ could not rebuild {entry['video_id']} — its script or takes changed since it was made")
        return 1
    if not dry:
        write_long(got[0], got[1], entry, st, remake_of=entry["video_id"])
    return 0


def cmd_made_slot(hist, slot):
    """Workflow gate: go=false when this 4-hour slot already has its video (unless FORCE=true) — 6 videos a day."""
    done = [h for h in hist["used"] if h.get("slot") == slot and h.get("source", "daily") == "daily"]
    force = os.getenv("FORCE", "").strip().lower() == "true"
    go = force or not done
    msg = (f"Slot {slot} already has its video ({done[-1]['video_id']}) — nothing to do." if done and not force
           else f"Slot {slot} has a video, but 'force' is on — making another one." if done else f"No video for slot {slot} yet — making it.")
    print(msg)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as fh:
            fh.write(f"go={'true' if go else 'false'}\n")
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(f"**Race video slot:** {msg}\n\n")
    return 0


def cmd_check_race(samples=40):
    """Lint the casting library: every layout builds `samples` fresh casts that must pass every race rule."""
    bad = 0
    for layout in race_studio.LAYOUTS:
        for k in range(samples):
            got = race_video([], f"20990101-{k % 6 * 4:02d}", [layout], extra=k)
            if not got:
                bad += 1
                print(f"✗ {layout} sample {k}: no cast passes")
    for name in race_studio.COLORS:
        if len(name) > 13:
            bad += 1
            print(f"✗ trait name {name} is too long for a tag")
    print(f"race library: {len(race_studio.LAYOUTS) * samples - bad}/{len(race_studio.LAYOUTS) * samples} sample videos pass · "
          f"{len(race_studio.COLORS)} traits · {sum(len(v) for v in race_studio.TRAITS.values())} role slots")
    return 1 if bad else 0


def cmd_simulate_race(hist, n, slot):
    """Plan the next n slots on top of history (nothing is written). Over 60 slots only the summary + fallback slots print."""
    sim = list(hist["used"])
    t = dt.datetime.strptime(slot, "%Y%m%d-%H").replace(tzinfo=dt.timezone.utc)
    errs, modes, lays = [], {}, {}
    quiet = n > 60
    if not quiet:
        print(f"{'slot':<13} {'layout':<22} {'palette':<12} {'winner':<12} cast")
    for k in range(n):
        s = race_studio.slot_key(t + dt.timedelta(hours=race_studio.SLOT_HOURS * (k + 1)))
        got = race_video(sim, s)
        if not got:
            print(f"{s}  ✗ no race video passes")
            return 1
        video, res, entry = got
        races = [h for h in sim if h.get("format") == "race"]
        mode = entry["variety"]
        if races and races[-1]["layout"] == entry["layout"]:
            errs.append(f"{s}: layout repeats")
        if race_studio.cast_used(entry["key"], race_studio.variety_casts(races, mode)):
            errs.append(f"{s}: cast repeats ({mode})")
        if mode != "reuse" and entry["winner"] != "???" and entry["winner"] in [h.get("winner") for h in races[-race_studio.WINNER_WINDOW:]]:
            errs.append(f"{s}: winner within {race_studio.WINNER_WINDOW}")
        sim.append(entry)
        modes[mode] = modes.get(mode, 0) + 1
        lays[entry["layout"]] = lays.get(entry["layout"], 0) + 1
        if not quiet or mode != "fresh":
            print(f"{s:<13} {entry['layout']:<22} {video['palette']:<12} {entry['winner']:<12} {' / '.join(entry['racers'])}"
                  + (f"  [{entry['key'].split('|')[1]}]" if "|" in entry["key"] else "") + ("" if mode == "fresh" else f"  ({mode})"))
    print("layouts: " + " · ".join(f"{l} {c}" for l, c in sorted(lays.items(), key=lambda kv: -kv[1]))
          + "  |  casts: " + " · ".join(f"{m} {modes.get(m, 0)}" for m in race_studio.VARIETY_MODES))
    print(f"\n{n} slots ({n / 6:.1f} days at 6 a day) · hard-rule violations: {len(errs)}" + ("" if not errs else "\n  " + "\n  ".join(errs[:40])))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", default=dt.date.today().isoformat())
    ap.add_argument("--archetype", choices=ARCHETYPES)
    ap.add_argument("--metaphor")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--simulate", type=int)
    ap.add_argument("--made-today-check", action="store_true", help="workflow gate: is today's video already made?")
    ap.add_argument("--remake-today", action="store_true",
                    help="re-write the current video after a fix (race: this slot's; voiced: today's) — same look and file name, no new history entry")
    ap.add_argument("--format", choices=("race", "voiced"), default="race", help="race (default, every 4 hours) or the retired voiced archetypes")
    ap.add_argument("--slot", help="4-hour slot YYYYMMDD-HH (default: the current UTC slot)")
    ap.add_argument("--made-slot-check", action="store_true", help="workflow gate: does this 4-hour slot already have its video?")
    ap.add_argument("--short", action="store_true", help="race: make the short race even when a 1 min+ script is ready")
    ap.add_argument("--layout", choices=race_studio.LAYOUTS, help="race: make this layout (it must not repeat the previous video's layout)")
    a = ap.parse_args()
    cfg = json.loads(CFG.read_text(encoding="utf-8"))
    hist = json.loads(HIST.read_text(encoding="utf-8")) if HIST.exists() else {"used": []}
    slot = a.slot or current_slot()
    if a.made_slot_check:
        sys.exit(cmd_made_slot(hist, slot))
    if a.made_today_check:
        sys.exit(cmd_made_today(hist, a.date))
    if a.format == "race":
        if a.remake_today:
            got = cmd_long_remake(hist, slot, a.dry_run)
            sys.exit(got if got is not None else cmd_race_remake(hist, slot, a.dry_run))
        if a.check:
            sys.exit(cmd_check_race() | cmd_check(cfg, hist))
        if a.simulate:
            sys.exit(cmd_simulate_race(hist, a.simulate, slot))
        if not a.layout and not a.short:
            got = cmd_long(hist, slot, a.dry_run)
            if got is not None:
                sys.exit(got)
        sys.exit(cmd_race(hist, slot, a.dry_run, a.layout))
    if a.remake_today:
        sys.exit(cmd_remake(cfg, hist, a.date, a.dry_run))
    if a.check:
        sys.exit(cmd_check(cfg, hist))
    if a.simulate:
        sys.exit(cmd_simulate(cfg, hist, a.simulate, a.date))
    t, palette, intro, res, skipped, relaxed = plan_day(cfg, hist, a.archetype, a.metaphor)
    if not t:
        print("✗ COMPLIANCE GATE: no topic passes every rule for today's allowed archetypes / metaphors. Nothing will be rendered.")
        for s in skipped[:12]:
            print(f"  - {s['key']}: " + "; ".join(s["reasons"][:3]))
        print("Add new topics to config/viral-topics.json (see CLAUDE.md → topic pool) and re-run.")
        REPORT.parent.mkdir(parents=True, exist_ok=True)
        REPORT.write_text(json.dumps({"date": a.date, "status": "failed", "reason": "no compliant topic", "skipped_candidates": skipped[:20]}, indent=2))
        sys.exit(1)
    video = build_video(t, a.date, palette, intro)
    rep = compliance_report(t, video, res, skipped, relaxed, a.date)
    unused = sum(1 for x in cfg["topics"] if not any(h.get("key") == x.get("key") for h in hist["used"])) - 1
    print(f"today: {video['id']}  [{t['archetype']} / {t['metaphor']} · {palette} · {intro}]  principle: {t['principle']}  "
          f"“{' / '.join(t['punchline'])}”  ({unused} unused topics left)")
    print(checks_line(rep))
    if relaxed:
        print("note: soft rule relaxed (no stricter candidate left): " + "; ".join(relaxed))
    if unused < 8:
        print(f"⚠ only {unused} unused topics left — add new topics to config/viral-topics.json")
    if a.dry_run:
        print("upload sidecar:", json.dumps(video["upload_meta"], ensure_ascii=False))
        return
    write_video(video, rep)
    hist["used"].append(history_entry(t, video, a.date))
    HIST.parent.mkdir(parents=True, exist_ok=True)
    HIST.write_text(json.dumps(hist, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
