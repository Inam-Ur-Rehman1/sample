"""Upload-metadata sidecar for every rendered video: output/<video-id>.json next to output/<video-id>.mp4.

The owner's Google Apps Script uploader pairs each .mp4 in Drive with the .json of exactly the same base name and reads
title / description / tags (pinned_comment is for the owner to pin by hand — extra keys are ignored by the script):
  {"title": "<contrast 'A vs B: …' or 'Why / How …' question with the keyword, ≤ 61 chars> #shorts",
   "description": "<one SEO sentence with the keyword + takeaway>\\nTry this: <insight>\\n#discipline #motivation #mindset #stickman #shorts",
   "tags": ["discipline", "motivation", "mindset", "stickman", "<exact topic keyword>"],
   "pinned_comment": "<one-line debate / reflection question?>"}
Hashtags and tags match the top 10M+ stickman / mindset Shorts so YouTube files ours alongside them; manipulation videos
(pillar covert-manipulation-defense, or a dark-psych-breakdown batch video) swap #stickman / "stickman" for
#darkpsychology / "dark psychology".
"""
import json
import re
from pathlib import Path

SUFFIX = " #shorts"
TITLE_MAX = 69  # whole title incl. " #shorts" — strictly under 70 characters
TITLE_TEXT_MAX = TITLE_MAX - len(SUFFIX)  # 61 — "under 62 characters + ' #shorts'"
CORE_HASHTAGS, CORE_TAGS = ["#discipline", "#motivation", "#mindset"], ["discipline", "motivation", "mindset"]
STYLES = {"stickman": ("#stickman", "stickman"), "dark": ("#darkpsychology", "dark psychology")}
MANIPULATION_PILLARS = {"covert-manipulation-defense"}
KEYS = {"title", "description", "tags", "pinned_comment"}
DEFAULT_PIN = "Which side are you on right now?"
TOPIC_TAG = {"fog (fear, obligation, guilt)": "guilt tripping", "darvo": "darvo"}


def topic_tag(principle):
    p = (principle or "").strip().lower()
    return TOPIC_TAG.get(p, re.sub(r"\s*\(.*?\)", "", p) or "self improvement")


def _title_text(video):
    t = (video.get("youtube_title") or video.get("title") or video["id"]).strip()
    if len(t) > TITLE_TEXT_MAX:  # older batch videos: cut at a word boundary
        t = t[:TITLE_TEXT_MAX].rsplit(" ", 1)[0].rstrip(" :,-–—")
    return t


def style_of(video):
    """'dark' for manipulation-defense videos (or an old dark-psych batch video without a pillar), else 'stickman'."""
    pillar = video.get("pillar")
    dark = pillar in MANIPULATION_PILLARS if pillar else video.get("template") == "dark-psych-breakdown"
    return "dark" if dark else "stickman"


def hashtags_for(video):
    return CORE_HASHTAGS + [STYLES[style_of(video)][0], "#shorts"]


def tags_for(video, keyword):
    return CORE_TAGS + [STYLES[style_of(video)][1], keyword]


# ── race videos: zero-voice "Stickman Finance" race / elimination Shorts (user, 2026-12-04) ────────────────────────────
# title: a finance curiosity / bet hook under 65 characters incl. " #shorts" ("Poor vs Rich vs 1%: $1,000 Test #shorts") ·
# description: 2 lines (hook, then the comment CTA + hashtags) · tags: exactly these 5 · pinned_comment: a money debate.
# tags (audit, 2026-12-08): the 3 core tags + 2 scenario tags (race_studio.scenario_tags / the fixture's own pair), and line 2's
# hashtags are those same five in the same order — no more identical tag sets on every sidecar.
RACE_CORE_TAGS = ["shorts", "finance", "stickman"]
RACE_TITLE_MAX = 64
_TAG = re.compile(r"^[a-z0-9]{3,30}$")


def race_tags(video):
    """The video's 5 tags: its own `tags` field when set (the generator / a fixture), else the core three + 2 scenario tags
    derived from its race spec."""
    if video.get("tags"):
        return list(video["tags"])
    import race_studio  # noqa: PLC0415 — scripts/ is on the path wherever race videos are built
    return race_studio.scenario_tags(video["race"])


def build_race(video):
    tags = race_tags(video)
    return {"title": f"{video['seo_title']}{SUFFIX}", "description": f"{video['hook']}\n{video['cta']} {' '.join('#' + t for t in tags)}",
            "tags": tags, "pinned_comment": video["pinned_comment"]}


def validate_race(meta):
    f = []
    if set(meta) != KEYS:
        return [f"keys must be exactly {sorted(KEYS)}"]
    t = meta["title"]
    if not t.endswith(SUFFIX) or len(t) > RACE_TITLE_MAX:
        f.append(f"title must end with ' #shorts' and stay under 65 characters ({len(t)})")
    text = t[: -len(SUFFIX)] if t.endswith(SUFFIX) else t
    if len(text.split()) < 3 or "!" in text or re.search(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", text) or re.search(r"\b[A-Z]{4,}\b", text):
        f.append("title: ≥ 3 words, no '!', no emoji, no ALL-CAPS words")
    tags = meta["tags"]
    if not isinstance(tags, list) or len(tags) != 5 or len(set(tags)) != 5 or tags[:3] != RACE_CORE_TAGS \
            or not all(isinstance(t, str) and _TAG.match(t) for t in tags[3:]):
        f.append(f"tags must be {RACE_CORE_TAGS} + 2 different lowercase scenario tags (got {tags})")
        tags = None
    lines = meta["description"].split("\n")
    line2 = " ".join("#" + t for t in tags) if tags else "#shorts #finance #stickman …"
    if len(lines) != 2 or not lines[0].strip() or not lines[1].endswith(" " + line2) or tags is None:
        f.append(f"description must be 2 lines: the hook, then the comment CTA + the five tags as hashtags in order ('{line2}')")
    p = meta["pinned_comment"]
    if not p.endswith("?") or not 4 <= len(p.split()) <= 16 or "\n" in p or re.search(r"@|https?://|www\.", p):
        f.append("pinned_comment: one short money-debate question (4–16 words, ends with ?), no links / @")
    return f


def build(video):
    if video.get("template") == "race":
        return build_race(video)
    """Metadata dict for one scripts.json video (daily videos carry keyword / seo_line / insight / pinned_comment;
    older batches fall back to their own fields)."""
    keyword = (video.get("keyword") or topic_tag(video.get("principle"))).strip().lower()
    line1 = (video.get("seo_line") or video.get("caption") or "").strip()
    takeaway = (video.get("insight") or "").strip()
    if not takeaway:  # older batch videos: last spoken line as the takeaway
        takeaway = (video.get("scenes") or [{}])[-1].get("text", "").strip()
    if not takeaway.lower().startswith("try this"):
        takeaway = f"Try this: {takeaway[:1].lower()}{takeaway[1:]}"
    return {
        "title": f"{_title_text(video)}{SUFFIX}",
        "description": f"{line1}\n{takeaway}\n{' '.join(hashtags_for(video))}",
        "tags": tags_for(video, keyword),
        "pinned_comment": (video.get("pinned_comment") or DEFAULT_PIN).strip(),
    }


def _stem_hit(text, keyword):
    """The title carries the keyword or a close form of it ('silent treatment' ~ 'Silence')."""
    low = text.lower()
    if keyword in low:
        return True
    words = re.findall(r"[a-z][a-z'-]+", low)
    return any(len(k) >= 4 and any(w[:5] == k[:5] for w in words) for k in keyword.split())


def validate(meta, keyword=None):
    """Checks the Apps Script uploader and the SEO format rely on. With keyword (daily videos) the keyword must also be in
    the title (or a close form) and in description line 1. Returns a list of problems."""
    f = []
    if set(meta) != KEYS:
        f.append(f"keys must be exactly title / description / tags / pinned_comment (got {sorted(meta)})")
        return f
    title, desc, tags, pin = meta["title"], meta["description"], meta["tags"], meta["pinned_comment"]
    if not title.endswith(SUFFIX):
        f.append("title must end with ' #shorts'")
    if len(title) > TITLE_MAX:
        f.append(f"title is {len(title)} characters (must be under 70 incl. #shorts: ≤ {TITLE_TEXT_MAX} + ' #shorts')")
    if re.search(r"[<>]", title + desc):
        f.append("YouTube rejects < and > in titles / descriptions")
    lines = desc.split("\n")
    if len(lines) != 3 or not all(ln.strip() for ln in lines):
        f.append(f"description needs exactly 3 lines (SEO sentence / Try this / hashtags), got {len(lines)}")
    else:
        if not lines[1].startswith("Try this: "):
            f.append("description line 2 must start with 'Try this: '")
        hashtags = lines[2].split()
        allowed = [CORE_HASHTAGS + [style[0], "#shorts"] for style in STYLES.values()]
        if hashtags not in allowed:
            f.append(f"description line 3 must be {' '.join(allowed[0])} (or #darkpsychology instead of #stickman for "
                     f"manipulation videos), got {hashtags}")
        if keyword and keyword.lower() not in lines[0].lower():
            f.append(f"description line 1 must contain the keyword “{keyword}”")
    if len(desc) > 5000:
        f.append("description over YouTube's 5000-character limit")
    styles = [s[1] for s in STYLES.values()]
    if not isinstance(tags, list) or len(tags) != 5 or tags[:3] != CORE_TAGS or tags[3] not in styles or not tags[4] \
            or tags[4] != tags[4].lower() or tags[4] in CORE_TAGS + styles:
        f.append(f"tags must be {CORE_TAGS} + stickman / dark psychology + one exact topic keyword (got {tags})")
    elif len(lines) == 3 and ("#stickman" in lines[2].split()) != (tags[3] == "stickman"):
        f.append("tag 4 and the hashtag line must agree (stickman ↔ #stickman, dark psychology ↔ #darkpsychology)")
    elif sum(len(t) for t in tags) > 450:
        f.append("tags too long for YouTube")
    if keyword and (tags[4:5] != [keyword.lower()] or not _stem_hit(title, keyword.lower())):
        f.append(f"the keyword “{keyword}” must be tag 5 and appear in the title")
    if not isinstance(pin, str) or not pin.endswith("?") or "\n" in pin or len(pin) > 120 or re.search(r"@|https?://", pin):
        f.append("pinned_comment must be one short question (ends with ?, one line, ≤ 120 chars, no @ / links)")
    return f


def sidecar_path(video, out_dir):
    """<out_dir>/<video-id>.json — same base name as render-all.mjs's <out_dir>/<video-id>.mp4."""
    return Path(out_dir) / f"{video['id']}.json"


def write(video, out_dir):
    meta = video.get("upload_meta") or build(video)
    problems = validate_race(meta) if video.get("template") == "race" else validate(meta, keyword=video.get("keyword"))
    if problems:
        raise ValueError(f"{video['id']}: " + "; ".join(problems))
    path = sidecar_path(video, out_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path
