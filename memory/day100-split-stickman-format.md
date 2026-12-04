# Day 1 → Day 100 Split-Screen Stickman Contrast ("Overthinker vs Doer") — study notes

**Status: BUILT (2026-12-01)** as the `day-1-to-100` template (plus `side-by-side-stack`, `timeline-evolution`,
`dark-psych-breakdown`) with a deep male voiceover on every video — see CLAUDE.md "Creative direction". Starter batch of 5
rendered; daily rotation in `scripts/auto-generate-daily.py`.

**Sources:** two specs the user pasted (written by another AI) describing STICK TO IT's YouTube Shorts
"Overthinker vs Doer: Same Stone" (verified: 13.5M views, 25 s, 2160×3840, 60 fps) and its follow-up "Same Tunnel"
(~80K views). Everything below about visuals and sound comes from that AI's description — **not verified by us**
(YouTube blocked downloads from the cloud session). Verify frame by frame (user's rule 7) before claiming accuracy.

## The format (as described)
| Element | Description |
|---|---|
| Canvas | 1080×1920, 30 fps, ~25 s (750 frames), **standalone** — no Part 1 / Part 2, no handle |
| Background | pure black `#000000`, warm overhead volumetric spotlight cones on a top stage and a bottom stage |
| Top stage | **DOER** (winning mindset), label in tracked uppercase |
| Bottom stage | **OVERTHINKER** (losing mindset), label in tracked uppercase |
| Centre bar | two crisp white horizontal lines framing the shared challenge title ("SAME ___") above a big ticking counter **DAY 1 → DAY 100** (reaches 100 at ≈ frame 580 / 19.3 s) |
| Character | shaded white/silver articulated stickman (head, torso, arms, legs), grounded shadow, animates every frame |
| Top action | a progressive metaphor that physically evolves from Day 1 to Day 100 (the doer works on it) |
| Bottom action | whiteboard easel with endless flowcharts, arrows and "??"; scratches head; glances at the untouched object |
| Day 100 payoff | freeze / slow motion + heavy bass drop + bold 2-line punchline in the pattern "X DON'T VERB. / Y DOES." |
| End card | final 0.9 s COACHFLOW brand sting over the dimmed + blurred scene (2026-12-02; was 1.5 s "FOLLOW / FOR MORE") |
| Sound (no-voice version) | rising tense cinematic beat building to Day 100, physical work SFX (chipping, scribbling), bass drop at Day 100 — works in any language |

## Voiceover version (user's latest preference: voice on every video)
- Three beats synced to the counter:
  1. **Day 1–20** — punchy ≈ 2 s hook naming the contrast.
  2. **Day 20–95** — contrast narration: what the Doer does vs what the Overthinker does.
  3. **Day 100** — short payoff line, the same words as the on-screen punchline.
- Mix: voice 100 %, `cinematic-rise.mp3` 18 %, `day100-drop.mp3` at Day 100.
- The counter must follow the voice: Day 100 lands exactly when beat 3 starts (counter speed = voice-driven, not fixed).
- Voice: deep male. In our setup that is ElevenLabs **Brian** (`nPczCjzI2devNBz1zQrb`) via the connector — the premade
  "Adam" is now described as a bright, brash tenor. (The free edge-tts fallback was removed on 2026-12-02 — not
  licensed for monetised videos; daily narrator is now Declan Sage on eleven_v4, paid plan, see CLAUDE.md.)
- Cost estimate via the connector: 3 lines × 2 takes ≈ 150–300 credits per video (free tier: 10,000 / month).

## Originality rule (important)
Use the **format** (split screen, day counter, spotlights, stickmen, bass drop) — it is a genre. Do **not** copy
STICK TO IT's own concepts or text: "Same Stone" (stone carved into a wheel), "Same Tunnel", or the line
"IDEAS DON'T ROLL. MOTION DOES." Close clones of a specific creator's videos are plagiarism and repeated content can be
flagged by TikTok/YouTube. Original metaphors drafted (not built):
| Metaphor | Top (Doer) | Bottom (Overthinker) | Punchline |
|---|---|---|---|
| Same Staircase | lays bricks, climbs one level every 10 days | redraws blueprints at ground level beside an untouched brick pile | BLUEPRINTS DON'T CLIMB. / STEPS DO. |
| Same Seed | waters a sprout into a fruit tree | studies plant charts beside bare soil and an unopened seed packet | THINKING DOESN'T GROW. / WATERING DOES. |
| Same Bridge | lays planks across a gap, crosses at Day 100 | sketches bridge plans beside an untouched plank pile | PLANS DON'T CROSS. / PLANKS DO. |
Other label pairs for variety: BUILDER/PLANNER, DISCIPLINE/MOTIVATION, ACTION/PERFECTIONISM, HABITS/WISHES, ACTION/WAITING.

## How it would map onto coachflow-studio (when the user says build)
- New template `day-contrast` next to the existing ones (the pasted spec also asks to remove all Part 1 / Part 2 logic —
  confirm with the user before deleting working features; they can simply stop using it).
- Components: articulated SVG stickman rig (gradients for 3D shading, ground shadow), spotlight cones + floor pools,
  centre bar (title + counter with a pulse on each tick), 3 metaphor scenes, the overthinker's easel loop
  (scribbles accumulate, wipe, repeat; head-scratch + glance every few seconds), Day 100 payoff, blurred end card.
- Layout draft: top label y≈90, top ground y≈800 · centre bar 850–1050 · bottom label y≈1105, bottom ground y≈1650
  (keep everything important above the TikTok/Reels bottom UI, roughly the lowest 15 %).
- Audio to synthesize (no copyright): `cinematic-rise.mp3` (30 s, rising pulse that peaks at Day 100 and then carries on — no hard cut — to the last
  frame, with a smooth 0.5 s fade-out over the end of the COACHFLOW sting; user, 2026-12-02),
  `day100-drop.mp3`, small work SFX (brick tap / scribble / water).
- Daily generator: no LLM needed — a pool of contrasts in a config file (metaphor + labels + punchline + caption +
  hashtags) and `history/used-topics.json`; a daily cron workflow picks the next unused topic, renders, uploads the MP4
  artifact and commits only the history file (not scripts.json — that would trigger a second render). For voice in the
  cloud it needs an `ELEVENLABS_API_KEY` secret (the connector only works inside Claude sessions) or uses the free
  Christopher voice.

## Open decisions for the user
1. Voiceover on every video (latest message) or the language-free no-voice version (first message)? — data in
   `viral-shorts-research.md` favours silent for reach and voice for engagement; suggested: A/B test both from one pipeline.
2. Which metaphors — the originals above or others?
3. Remove Part 1 / Part 2 logic, or keep it as an optional template?
4. ~~Daily voice in GitHub Actions~~ — decided 2026-12-02: paid ElevenLabs plan (Starter), licensed narration only.
5. ~~Repo visibility~~ — the repo is private (checked 2026-12-02).
