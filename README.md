# CoachFlow Studio

**Current direction (2026-12-03):** zero-voice multi-competitor stickman race & elimination Shorts — `barbell-elimination`, `pullup-bar-endurance`, `rope-climb-race`, `mountain-climb-race` — with live counters, a close-up zoom on every fail, a synthwave track per video and a debate prompt on the last frame (no brand end card). One new video renders every 4 hours (`.github/workflows/daily-forever-render.yml`, 6 a day) and is delivered automatically to Google Drive with a matching `.json` for the owner's YouTube uploader. The earlier voiced archetypes still render with `--format voiced`. See CLAUDE.md.

Dark hand-drawn line-art psychology / healing videos (1080×1920, 30 fps) built with [Remotion](https://remotion.dev),
with a licensed ElevenLabs narrator (paid plan only — free voices were removed), rendered in the cloud by GitHub Actions.

**6 templates:** `artwork` (editorial illustrations + 2.5D camera — Dark Psychology) · `metaphor` · `split-comparison` · `three-signs-list` · `unsent-note` · `seamless-loop-diagram`

## Optional paid upgrades (GitHub → Settings → Secrets and variables → Actions)
| Secret | What it upgrades | Without it |
|---|---|---|
| `OPENAI_API_KEY` | gpt-image-1 editorial ink illustrations (1024×1536, high), cached by hash in `public/art/` | hand-drawn SVG line art inside the 2.5D camera |
| `ELEVENLABS_API_KEY` | **required** — key from the paid ElevenLabs account (commercial licence); the narrator Declan Sage on eleven_v4 (fallback eleven_multilingual_v2) | the voice step stops (no free fallback) |
| `ELEVENLABS_VOICE_ID` | use a different ElevenLabs voice | Declan Sage `kqVT88a5QfII1HNAEPTJ` |
| `POLLINATIONS_TOKEN` | Pollinations images without watermark (alternative to OpenAI) | not used |

## Daily workflow (5 minutes, works from your phone)
1. Open **claude.ai/code** with this repo and type:
   > Generate 5 new videos about silent heartbreak, avoidant attachment and outgrowing old friends.
2. Claude updates `scripts.json` and opens a pull request → **Merge** it.
3. Start the batch: Actions → **Render videos** → **Run workflow** (manual only — it re-voices the batch with paid
   ElevenLabs credits, so it never starts by itself).
4. Download the **rendered-videos** artifact (each `.mp4` with its matching `.json`) and post.

The daily video needs nothing from you: one video a day renders at 13:37 UTC, the "CoachFlow Drive delivery" Apps Script
(`apps-script/coachflow-drive-delivery.gs`) copies it into Google Drive within the hour, and the YouTube uploader posts it.

## What's inside
| Path | What it is |
|---|---|
| `scripts.json` | The videos to render (3–4 scenes each, 11–15 s) — see `examples/template-examples.json` |
| `scripts/generate-voice.py` | Licensed ElevenLabs voiceover (paid plan verified; `--check-licence` = read-only check), studio-mic finish, exact durations + word timings → `public/voiceovers/manifest.json` + `output/voice-licence.txt` |
| `scripts/generate-art.py` | Editorial artwork for `artwork` scenes (OpenAI gpt-image-1 / tokened Pollinations), hash-cached → `public/art/manifest.json` |
| `src/components/AnimatedArtworkScene.tsx` | 2.5D Ken Burns camera presets, dark blend, embers, light sweep |
| `src/templates/` | The 5 video templates |
| `scripts/generate-audio-assets.py` | Synthesizes `public/sfx/` (soft-pop, air-whoosh, deep-hit, chime) + `public/audio/default-ambient.mp3` — royalty-free |
| `public/sfx/` | 4-layer sound: whoosh on cuts, pops on captions, deep hit on the payoff, chime on the key line |
| `src/scenes/` | 9 hand-drawn metaphors: two paths, mind tangle, tangle→calm, two souls one line, hand heart, rain cloud, broken hourglass, cliff, heart shield |
| `src/components/` | Self-drawing strokes, line "boil", film grain, dust, progress bars, icons, word-by-word text, episode badge + end card |
| `src/config.ts` | Brand colours and video format (videos carry no handle or watermark) |
| `public/audio/` | 5 original copyright-free ambient tracks (`scripts/make-ambient.py` regenerates them) |
| `public/fonts/` | Cormorant Garamond + Inter (SIL Open Font License) |
| `scripts/render-all.mjs` | Renders all videos + writes `output/captions.md` |
| `scripts/render-stills.mjs` | Renders preview PNGs: `node scripts/render-stills.mjs <id> 1 6 11` |
| `.github/workflows/render-videos.yml` | Batch render of `scripts.json` — manual only (Actions → Render videos → Run workflow) |
| `.github/workflows/daily-forever-render.yml` | One video a day (13:37 UTC). Manual run: tick **force** for an extra video, or **remake** to re-render today's after a fix (same topic and file name) |
| `CLAUDE.md` | The niche instructions Claude follows when writing new videos |

## Local commands (optional)
```bash
npm ci
pip install mutagen numpy scipy pillow
python3 scripts/generate-audio-assets.py && python3 scripts/generate-art.py && python3 scripts/generate-voice.py
npm run studio      # live preview, incl. the "scene-library" composition
npm run render      # render everything to output/
```
