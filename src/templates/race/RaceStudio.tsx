import React from "react";
import { AbsoluteFill, Audio, Easing, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { VideoSpec } from "../../types";
import { PALETTES } from "../../types";
import { SAFE } from "../viral/layout";
import { CamContext, Callout, Caption, EndPrompt, Grain, Header, JumpCard, Scoreboard, WeatherLayer, popAgeOf, shakeAt } from "./fx";
import { CAPTION_MASK_TOP, NARRATION, PROMPT_LEAD, STAGE_MID, TICK, cameraAt, camStyle, captionMask, clamp, duckAt, fr, hudHide, sfxClear, impactsOf, raceOf, type RaceLayout } from "./spec";
import { ZONE } from "./zones";
import type { LayoutKit } from "./kit";
import { barbell } from "./Barbell";
import { pullup } from "./Pullup";
import { rope } from "./Rope";
import { mountain } from "./Mountain";
import { escape } from "./Escape";

export const KITS: Record<RaceLayout, LayoutKit> = {
  "barbell-elimination": barbell,
  "pullup-bar-endurance": pullup,
  "rope-climb-race": rope,
  "mountain-climb-race": mountain,
  "escape-chase": escape,
};

// Sound: the per-video synth track (scripts/generate-audio-assets.py --race, exactly as long as the video) hits at 0.00 s — a
// synth stab in the track + a deep-hit SFX on frame 0, no fade-in — with SFX on every rep / climb / crash / time jump. Tight
// loop (user, 2026-12-04): the track rises into its last frame and only a 0.05 s de-click at the very end, so the cut back
// to frame 0 lands on the opening hit.
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const CLAMP_X = CLAMP;
export const MUSIC = 0.8, END_FADE_S = 0.05, MUSIC_FADE_IN = 0;
// ElevenLabs music rotation (user, 2026-12-04): a cached studio track (public/audio/race-track-N.mp3, normalized to -10 LUFS ≈ the
// synth's -9.3 LUFS when it was generated) plays from 0.00 s at MUSIC_TRACK, is cut to the video's length and fades out smoothly over the last 0.5 s.
// It has no baked-in time-jump gaps, so the volume drops it for 0.3 s before every DAYS LATER card (JUMP_GAP_S) and it slams
// back on the card's bass drop. The procedural fallback gets the same curve (its gaps are already in the audio).
export const MUSIC_TRACK = 0.75, MUSIC_FADE_S = 0.5, JUMP_GAP_S = 0.3;
export const musicFade = (frame: number, total: number, fps: number) =>
  interpolate(frame, [total - 1 - MUSIC_FADE_S * fps, total - 1], [1, 0], { ...CLAMP_X, easing: Easing.inOut(Easing.sin) });
export const jumpGate = (frame: number, jumps: number[], fps: number) => {
  for (const j of jumps) {
    const at = Math.round((j * fps) / TICK), gap = Math.round(JUMP_GAP_S * fps);
    if (frame >= at - gap && frame < at) return 0;
  }
  return 1;
};
// music_out (long format): faded to zero over MUSIC_OUT_S, reaching silence exactly at music_out, and silent to the end
export const MUSIC_OUT_S = 0.5;
export const musicOut = (r: { music_out?: number }, frame: number, fps: number) =>
  r.music_out === undefined ? 1 : 1 - clamp((frame / fps - (r.music_out - MUSIC_OUT_S)) / MUSIC_OUT_S);
export const musicVolume = (r: { music?: { track?: string }; events?: { at: number }[]; narration?: { at: number; end: number }[]; music_out?: number }, frame: number, total: number, fps: number) =>
  (r.music?.track ? MUSIC_TRACK : MUSIC) * jumpGate(frame, (r.events ?? []).map((e) => fr(e.at)), fps) * musicFade(frame, total, fps) * duckAt(r.narration, frame, fps) * musicOut(r, frame, fps);
export const OPEN_HIT = { name: "deep-hit", at: 0, volume: 0.9 } as const;


const P2 = (v: number) => v.toFixed(3);
// volume over the final 0.5 s, in video frames (60 fps race videos → the last 30 frames)
export const endFade = (frame: number, total: number, fps: number) =>
  interpolate(frame, [total - 1 - END_FADE_S * fps, total - 1], [1, 0], { ...CLAMP, easing: Easing.inOut(Easing.sin) });
export const musicFile = (video: VideoSpec) => video.audio ?? `race/${video.id}.mp3`;

// cached ElevenLabs SFX (only when the generator found them): an impact layered on every shake frame (each fail / landing /
// time jump), a whoosh into every attention push-in and every fail close-up
export const packSfx = (r: { sfx_pack?: { impact?: string; whoosh?: string }; resets?: { at: number }[]; racers: { out?: number }[] }, impacts: number[]) => {
  const p = r.sfx_pack ?? {};
  return [
    ...(p.impact ? impacts.map((at) => ({ name: p.impact!, at, volume: 0.55 })) : []),
    ...(p.whoosh ? [...(r.resets ?? []).map((s) => fr(s.at) - 9), ...r.racers.filter((x) => x.out !== undefined).map((x) => fr(x.out!) - 9)]
      .filter((at) => at > 0).map((at) => ({ name: p.whoosh!, at, volume: 0.4 })) : []),
  ];
};

// an SFX cue authored in race ticks (1/30 s), placed on the video frame it lands on
const Sfx: React.FC<{ name: string; at: number; volume: number; total: number; fps: number }> = ({ name, at, volume, total, fps }) => {
  const from = Math.round((at * fps) / TICK);
  return from >= 0 && from < total ? (
    <Sequence from={from} layout="none" durationInFrames={Math.round(3.4 * fps)}>
      <Audio src={staticFile(`sfx/${name}.mp3`)} volume={(t) => volume * endFade(from + t, total, fps)} />
    </Sequence>
  ) : null;
};

export const RaceStudio: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const f = (frame * TICK) / fps; // the race clock in ticks of 1/30 s: continuous, so 60 fps samples every motion twice as often
  const r = raceOf(video);
  const kit = KITS[r.layout];
  const tint = PALETTES[video.palette ?? "cool-cyan"] ?? PALETTES["cool-cyan"];
  // dynamic camera: zoom + pan onto every fail, the attention resets, back out wide for the winner (see cameraKeys)
  const cam = cameraAt(r, f, (i, t) => kit.pos(r, i, t), (t) => kit.wide(r, t), kit.world?.(r));
  const sh = shakeAt((kit.impacts ?? impactsOf)(r), f);
  const tx = 540 - cam.x * cam.z + sh.x, ty = STAGE_MID - cam.y * cam.z + sh.y;
  const wx = kit.weather?.(r, f);
  const promptAt = fr(r.prompt_at);
  const livePop = kit.milestone ? popAgeOf((t) => kit.milestone!(r, t), f) : undefined;
  const busy = clamp((cam.z - camStyle(r).wideZ) / (camStyle(r).close - camStyle(r).wideZ)); // 0 in the wide shot → 1 in a full close-up
  const board = kit.board?.(r, f);
  const long = r.format === "long", hide = hudHide(long, f, promptAt), mask = captionMask(r, f);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* the race, clipped to the safe window; the camera moves the scene, never the text */}
      <AbsoluteFill style={{ clipPath: `inset(${SAFE.top}px 0px ${1920 - SAFE.bottom}px 0px)` }}>
        <CamContext.Provider value={{ ...cam, sx: sh.x, sy: sh.y }}>
          <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${cam.z})` }}>
            <kit.Scene race={r} />
          </AbsoluteFill>
        </CamContext.Provider>
        {wx && <WeatherLayer kind={wx.kind} k={wx.k} />}
        {/* the video's palette as a soft ambient light on the stage (rotated per video) */}
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 62% 30% at 48% 44%, rgba(${tint},0.11) 0%, rgba(${tint},0) 100%)`, mixBlendMode: "screen" }} />
        {/* Zone A / Zone C read on a darker band so the HUD stays high-contrast over any scene; in a close-up the magnified
            scene (bars, the finish beam) fills the frame, so the band deepens with the zoom and nothing fights the header */}
        {mask > 0 && <div style={{ position: "absolute", left: 0, width: 1080, top: CAPTION_MASK_TOP - 40, height: SAFE.bottom - CAPTION_MASK_TOP + 40, opacity: P2(mask),
          background: `linear-gradient(to bottom, rgba(8,9,12,0) 0px, rgba(8,9,12,0.97) 40px, rgba(8,9,12,0.97) 100%)` }} />}
        <AbsoluteFill style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${P2(0.6 + 0.28 * busy)}) ${SAFE.top}px, rgba(0,0,0,${P2(0.15 + 0.65 * busy)}) ${ZONE.A.bottom - 8}px, rgba(0,0,0,0) ${ZONE.B.top + 10}px, rgba(0,0,0,0) ${ZONE.B.bottom}px, rgba(0,0,0,${P2(0.5 + 0.2 * busy)}) ${SAFE.bottom}px)` }} />
      </AbsoluteFill>
      {/* HUD — Zone A: the live counter + bet, on screen at frame 0, giving way to the debate prompt at the end (no brand card) */}
      {board ? <Scoreboard bet={r.header} hub={board.hub} cells={board.cells} hide={hide} />
        : <Header live={kit.live?.(r, f)} bet={r.header} hide={hide} livePop={livePop} />}
      {/* Zone C: the fail callouts and the DAYS LATER cards */}
      {r.racers.map((x, i) => (x.out !== undefined && x.callout ? <Callout key={i} text={x.callout} at={fr(x.out) + 2} /> : null))}
      {(r.events ?? []).map((e, i) => <JumpCard key={i} text={e.card} at={fr(e.at)} />)}
      {(r.captions ?? []).map((c, i) => <Caption key={`cap${i}`} text={c.text} at={fr(c.at)} end={fr(c.end)} hide={Math.max(mask, hide)} />)}
      <EndPrompt text={r.end_prompt} at={long ? promptAt - PROMPT_LEAD : promptAt} />
      <Grain />
      <Audio src={staticFile(`audio/${musicFile(video)}`)} volume={(t) => (MUSIC_FADE_IN > 0 ? interpolate(t, [0, MUSIC_FADE_IN], [0, 1], CLAMP) : 1) * musicVolume(r, t, durationInFrames, fps)} />
      {/* long format: the voiceover, one clip per cue (the music ducks under each, see duckAt) */}
      {(r.narration ?? []).map((c, i) => {
        const from = Math.round(c.at * fps);
        return from < durationInFrames ? (
          <Sequence key={`vo${i}`} from={from} layout="none" durationInFrames={Math.min(durationInFrames - from, Math.round((c.end - c.at + 0.6) * fps))}>
            <Audio src={staticFile(c.file)} volume={NARRATION} />
          </Sequence>
        ) : null;
      })}
      {[OPEN_HIT, ...kit.sfx(r), ...packSfx(r, (kit.impacts ?? impactsOf)(r))].map((s, i) => <Sfx key={i} name={s.name} at={s.at} volume={s.volume * sfxClear(r, s.at) * (r.music_out !== undefined && s.at / TICK >= r.music_out - 0.05 ? 0 : 1)} total={durationInFrames} fps={fps} />)}
    </AbsoluteFill>
  );
};
