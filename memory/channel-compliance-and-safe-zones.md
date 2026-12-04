# Channel compliance, anti-repetition & 9:16 safe zones — BUILT 2026-12-01

Asked by the user (2026-12-01) to remove template / repetition risk under YouTube's Inauthentic Content policy, keep every
video advertiser-friendly, and keep text + characters clear of TikTok / Shorts / Reels overlays.

## What was built
- **11 metaphors** across the 4 archetypes (table in CLAUDE.md): stone-wheel, brick-staircase, mountain-tunnel, bridge-gap,
  maze-breakthrough · block-stack, balance-scale · rolling-timeline, seed-growth · tension-line, puppet-strings.
- **Rotation:** archetype ≠ previous, metaphor not in the last 7, palette (5 spotlight accents) not in the last 2, opening
  camera move (5) ≠ previous, hook style ≠ previous. A 33-day simulation from the current history has zero violations.
- **Compliance gate** in `scripts/auto-generate-daily.py`: inauthentic content, educational value (named principle +
  actionable insight), advertiser-friendly filter, honest metadata (3–5 hashtags), caption fit, runtime. Tests in
  `tests/test_compliance_gate.py`. The YouTube uploader was removed on 2026-12-02 (user: "no need for youtube upload";
  deliver only the MP4 videos to Drive, no captions / titles).
- **Captions +20 %** (60 / 53 px Inter ExtraBold), ≤ 2 balanced lines, measured with real font metrics.
- **Safe window** y 190–1560, text x 140–940 (≤ 800 px), characters ≤ x 940, end card centred at y ≈ 875.
  `scripts/audit-safe-zones.py` checks it automatically (debug boxes: red = characters, green = text).

## Retention, pillars, SEO, COACHFLOW sting — BUILT 2026-12-02
User asked to maximize Shorts / TikTok SEO, early views and retention with proven formats only, then for a COACHFLOW sting.
- Frame 0: hook caption instant (no spring), timeline row 0 visible, spotlights snap on + swing, action from frame 0
  (motion test showed both timeline scenes opened on an empty frame and every caption missed frame 0 — fixed).
- Pool rewritten: 36 topics in 4 pillars (8 / 13 / 10 / 5), 8 academic topics dropped, new silent-treatment,
  strategic-silence and scarcity-of-focus topics; hooks ≤ 7 words; 36–39 words; est. 20–22 s. First new-format run
  (42 words) came out 23.3 s, so the runtime model was refitted on 6 real Declan clips (≈ 2.3 words/s) and 13 topics trimmed.
- Gate rules added: topic_pillar, seamless_loop (payoff shares a hook word, no sign-off, no intro); SEO checks on title /
  seo_line / pinned_comment; 5-tag sidecar. 30-day simulation: 0 hard-rule violations.
- End card: 27-frame COACHFLOW sting (spec in CLAUDE.md). Dim 68 % + 13 px blur so split-layout bar text recedes.

## Voice licence — BUILT 2026-12-02
User: "use only licensed, remove from drive which are not licensed", then "eleven lab is now paid" (Starter, annual).
- `generate-voice.py` verifies a paid plan via `/v1/user/subscription` before voicing; free plan / inactive subscription /
  unreadable plan / missing key stop the run. Per-clip `licence: commercial:<plan>`; unlicensed cached clips re-voiced.
- edge-tts removed (code, workflows, the 15 starter clips); the 6 free-plan connector clips of the retired Part-1
  examples were deleted too. `output/voice-licence.txt` travels in the artifact; the Drive delivery checks it.
- Read-only check: `.github/workflows/voice-licence-check.yml` (`generate-voice.py --check-licence`, no credits).
- Drive: all 14 edge-tts MP4s trashed (10 in the folder, 4 already-posted ones in "Uploaded"). The 4 posted starters
  (starter-01..04 safe-zone v2) are still on YouTube with the unlicensed voice — the owner removes them in YouTube Studio.

## Topic pool
35 topics (2 per day-1-to-100 metaphor, 4–5 per other metaphor) → ~33 days of runway. Add more when the generator warns
(< 8 unused). Keep principles accurate (no invented numbers; cite only well-known findings, softened).
