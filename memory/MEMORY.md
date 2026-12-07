# Memory index — coachflow-studio

Read the relevant note before building anything new. These are study notes; building needs the user's clear go-ahead
(create / make it / start).

| Note | What it holds |
|---|---|
| [day100-split-stickman-format.md](day100-split-stickman-format.md) | The "Overthinker vs Doer" DAY 1 → DAY 100 split-screen stickman format (no-voice and voiceover versions), originality rule, original metaphors, build plan — **built 2026-12-01** as the 4 viral archetypes |
| [channel-compliance-and-safe-zones.md](channel-compliance-and-safe-zones.md) | 11 metaphors, anti-repetition rotation, YouTube compliance gate, +20 % captions and the 9:16 safe window — **built 2026-12-01** |
| [viral-shorts-research.md](viral-shorts-research.md) | Viral Dark Psychology / stickman Shorts data: silent comparisons (4–13M views, 10–26 s) vs narrated Dark Psychology (1–2M views, higher like rates, 29–58 s); story > list; suggested silent-vs-voice A/B test |

## Stickman Finance (user, 2026-12-04) — read first
- This repo = the race studio re-themed to personal finance: finance cast + props, $ / YEAR counters, finance callouts,
  "WHICH ONE ARE YOU?" / "SPEND, SAVE, OR INVEST?" endings, finance SEO tags, fresh history. Details: CLAUDE.md "Stickman Finance".
  The mindset trait / KG / DAY / #motivation lines below are the template's and are superseded.

## Current format (user, 2026-12-03) — read first
- **Zero-voice multi-competitor race & elimination Shorts**, one every **4 hours** (6 a day, cron `0 */4 * * *`, slot key
  `YYYYMMDD-HH`). 5 layouts: barbell-elimination, pullup-bar-endurance, rope-climb-race, mountain-climb-race, escape-chase
  (`src/templates/race/`, `scripts/race_studio.py`). Never the same layout twice in a row; a cast never repeats; the winner
  trait doesn't headline again within 7 videos (the barbell's ??? is exempt).
- Frame 0 mid-action (all racers + live counters + the bet header), a close-up zoom + 2–3 word callout + crash SFX on every
  fail, pan to the next survivor, back out for the winner, a debate prompt on the last frame — **no brand end card**.
- Sound: a synthwave track per video at the exact video length (no end fade since 2026-12-04) + ticks / crashes / clanks / thunder / bass
  drops. No ElevenLabs for race videos; `voice-licence.txt` says `<id> commercial:no-voice` so the Drive delivery takes them.
- SEO: a bet / curiosity title under 65 characters with #shorts, a 2-line description (hook, then "Who did you pick?" + the
  hashtags), tags exactly shorts / motivation / discipline / mindset / stickman, a pinned question asking who they picked.
- Race variety never runs dry (user, 2026-12-04): cast × variant (barbell KG ladder / pull-up weather arc / escape hazard
  fire·flood·sludge·sandstorm) = 119,544 unique videos (≈ 13 years before the first layout runs out); then casts unused
  for 720 videos, then any passing cast (`VARIETY_MODES`). Race videos never use the static topic pool. Details: CLAUDE.md.
- Race retention rules + benchmark links: CLAUDE.md "Retention & creative study rules" (twist every ≤ 6 s, fake-out, 1-line prompt). Survival-chase ("Who Escapes?") = built as `escape-chase` (2026-12-04).
- Race Creative Director upgrade (user, 2026-12-04, new videos only): head pills on moving races / Zone A scoreboard on
  stationary ones (no floor tags) · camera follow + 1.32× fail push-ins on moving races · crown / headband / red aura props
  · underdog twist (finance taunts "EASY MONEY" / "PAYDAY!" / "CASH FLOW!"; was "TOO SLOW") · 0.00 s synth hit · 0.3 s music drop + slam on time jumps · ≤ 1.0 s prompt, 18–26 s
  tight loop (no end fade). CLAUDE.md "Creative Director upgrade".
- Race micro-drama (strain, Impact, HOW?! payoffs, rain → snow/embers → GoldenSpot, ≤ 5 px shake, 122–131 BPM): CLAUDE.md. Never re-render delivered / uploaded videos.
- Race 9:16 eye-tracking layout (user, 2026-12-03): Zone A y 200–380 HUD (live line + 2–4 word bet, 20 px apart) · Zone B
  y 420–1280 the subject, ≤ 40 % empty at frame 0 (`scripts/audit-race-frame0.py`) · Zone C y 1300–1520 callouts / DAYS
  LATER cards · everything in x 120–920 · ≥ 20 px between labels · a pattern reset every ≤ 4 s incl. ~40 % / ~80 % (opening
  ×1.35 tease at 1.6 s on the fake-out lead + `resets`) · 2–4 word cards, word gap 0.28 em, stroke + shadow. CLAUDE.md.
- Race visual mastery (user, 2026-12-03): **60 fps** (H.264, bt709, yuv420p; beats still in 1/30 s ticks), off-white
  #F4F4F6 secondary text, neon gold / cyan / crimson only on the one focal racer per beat (`focusAt`), 3.5 % film grain,
  rim glow, spring() pops on counter milestones + callouts. The request's "organs" don't exist in race videos.
- Race layout mix (user, 2026-12-04, 48 h Studio data: rope 57.8 % / mountain 56.6 % stayed vs barbell 44.3 %, 0 feed):
  ~75 % motion races (rope / mountain / escape), barbell ≤ 1 in 6 with a moving frame-0 bar-drop, runtime 18–23 s.
- Race music (user, 2026-12-04): cached ElevenLabs tracks public/audio/race-track-1..4.mp3, rotated LRU (never back-to-back),
  0.5 s fade, 0.3 s gap before time jumps; generated ON DEMAND only (Actions → "ElevenLabs music tracks", or
  `scripts/generate-elevenlabs-music.py --refresh` when the user says "generate new ElevenLabs music tracks"); scheduled
  runs never call ElevenLabs; procedural synth fallback when a file is missing. CLAUDE.md "ElevenLabs music tracks".
- GitHub's cron never fires here: the delivery Apps Script starts each 4-hour slot's render (token Actions: Read and write).
- The owner's channel uploader runs every 4 hours (since 2026-12-03 11:24 PKT ≈ 2 h 24 min after each render slot). The
  Drive delivery checks GitHub every 15 minutes and a :41 backup run covers late / dropped :00 runs, so each slot's video
  is in Drive well before the uploader. Never re-run the delivery `setup()` to change the trigger (it marks pending
  videos as handled) — use `useFastDelivery()` or edit the trigger.
- The rules below describe the voiced format (retired for daily videos on 2026-12-03; `--format voiced` still renders it).

## Standing user rules (short)
- "Learn / study / check" = study only; create only on a clear "create / make it / start". Act, then report.
- No handle, no @-mention, no watermark, no Part 1 / Part 2. Every video ends with a 2-line payoff that loops back into the
  hook + a 0.9 s "COACHFLOW" brand sting (user, 2026-12-02; replaced the 1.5 s "FOLLOW / FOR MORE" card).
- Music bed: no hard cut — `cinematic-rise.mp3` peaks on the payoff, plays to the last frame (videos up to 25 s) and
  fades out smoothly over the final 0.5 s of the COACHFLOW sting (user, 2026-12-02).
- Narration must sound like a real person on a studio mic: ElevenLabs **Declan Sage** (kqVT88a5QfII1HNAEPTJ, user's
  pick 2026-12-02) on **eleven_v4** {stability .32, similarity .78}; automatic fallback to eleven_multilingual_v2 with
  + style .42 + speaker boost; studio-mic finish (80 Hz HPF, +2 dB @ 180 Hz, light comp, edges trimmed only past 150 ms).
- **Licensed narration only** (user, 2026-12-02: "use only licensed"): paid ElevenLabs plan verified every run, no
  fallback voice; edge-tts removed from code + repo; unlicensed clips are re-voiced. All edge-tts videos were removed
  from Drive on 2026-12-02 (14 MP4s, incl. the 4 starters the Apps Script had already posted to YouTube).
- Scripts: creator-to-camera lines — contractions, "..." beat pauses, situation first then the term; never "Term: …".
- Daily videos use the 4 viral archetypes × 11 metaphors (see CLAUDE.md), topics ONLY from the 4 proven pillars
  (config/topic-pillars.json: overthinking vs action, consistency vs perfectionism, covert manipulation defense, social
  power & focus). Retention format (2026-12-02): hook ≤ 7 words on screen at frame 0, 35–50 words in 15–22 s, loop ending.
- Shorts / TikTok SEO sidecar (user, 2026-12-02, modelled on 10M+ stickman Shorts): title = a contrast ("Excuses vs Daily
  Habits: 100 Days") or a Why / How question with an everyday keyword — never jargon ("Present Bias") or "Problem? /
  Explained / Signs" framing; description = SEO sentence / Try this / #discipline #motivation #mindset #stickman #shorts
  (#darkpsychology for manipulation videos); tags = discipline, motivation, mindset, stickman / dark psychology, <keyword>;
  pinned_comment.
- Every script teaches one named psychology principle with an actionable takeaway and passes the compliance gate.
- All text and characters stay inside the 9:16 safe window (y 190–1560, text x 140–940).
- Timeline rows count up inside the DAY 1 → DAY 100 counter and finish on DAY 100 (user, 2026-12-02, after a "DAY 365"
  row under "DAY 100" that I had written on 2026-12-01). To fix a video already made today: daily workflow → **remake**
  (same topic, colours, camera move and file name); the owner deletes the old pair from Drive first.
- Never use Google Flow. Don't copy another creator's exact concepts or text — use the format with original ideas.
- ElevenLabs credits are OK to use where needed. The account is on the paid **Starter** plan (annual, since
  2026-12-02): commercial licence, ~37.8k credits/month (a daily video ≈ 350), Voice Library narrators usable via API.
- The GitHub repo must be private before pushing.
- Delivery = each MP4 + a matching `<video-id>.json` (title / 3-line description / 5 tags / pinned_comment — see the SEO
  rule above) to Google Drive `Video Studio/coachflow-studio`; the owner's Google Apps Script
  uploads to YouTube from there (2026-12-02). No YouTube upload from GitHub. The upload to Drive is automatic and independent: the owner's Apps Script "CoachFlow Drive delivery"
  (apps-script/coachflow-drive-delivery.gs, hourly) pulls each new daily artifact from GitHub with a read-only token —
  no chat or Claude task involved (user, 2026-12-02: "don't leave any dependency"). The YouTube uploader Apps Script
  (owner's, unchanged) posts one video a day at 7 PM and moves posted pairs into "Uploaded".
- YouTube upload is switched off **for now** (user, 2026-12-02). To bring it back, restore `scripts/upload-youtube.py`,
  the workflow upload step and `docs/youtube-setup.md` from commit `975533a`. The Drive folder is shared (Editor) with the
  owner's YouTube channel account.
