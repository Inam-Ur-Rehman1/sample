import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FPS } from "./config";
import { TimeScale, scaleForScene } from "./components/Draw";
import { Grain, Vignette } from "./components/Grain";
import { Dust, ProgressBar, fadeInOut } from "./components/Polish";
import { CTA_SECONDS, HAS_CHIME, hasSfx, leadFor, sceneFrames, voFor, wordStarts } from "./timing";
import { CliffhangerCTA, EpisodeBadge } from "./components/Episode";
import type { SceneProps } from "./templates/common";
import { MetaphorScene } from "./templates/Metaphor";
import { SplitScene } from "./templates/SplitComparison";
import { ThreeSignsScene } from "./templates/ThreeSigns";
import { UnsentScene } from "./templates/UnsentNote";
import { LoopScene } from "./templates/LoopDiagram";
import { ArtworkScene } from "./templates/Artwork";
import { SplitContrastScene } from "./templates/SplitContrast";
import { ViralContrast } from "./templates/viral/ViralContrast";
import { isViral } from "./timing";
import { RaceStudio } from "./templates/race/RaceStudio";
import { isRace } from "./templates/race/spec";
import { ART_BG } from "./components/AnimatedArtworkScene";
import type { Scene, Template, VideoSpec } from "./types";

const TEMPLATE_VIEWS: Partial<Record<Template, React.FC<SceneProps>>> = {
  metaphor: MetaphorScene,
  "split-comparison": SplitScene,
  "three-signs-list": ThreeSignsScene,
  "unsent-note": UnsentScene,
  "seamless-loop-diagram": LoopScene,
  artwork: ArtworkScene,
  "split-contrast": SplitContrastScene,
};
const XFADE = 6; // artwork: frames of overlap on each side of a cut → 0.4 s cross-dissolve

// ===== 4-layer audio stack =====
const VOICE_VOLUME = 1.0; // layer 1: calm narration
const MUSIC_VOLUME = 0.16; // layer 2: dark ambient bed (ducks under the voice)
const MUSIC_DUCKED = 0.6; //          ducked to 60 % of the bed while the voice speaks
const SFX_VOLUME = 0.35; // layer 3: micro-SFX (pop / whoosh)
const HIT_VOLUME = 0.45; // layer 4: deep hit / chime on the realization

// Scene wrapper: fade, spring entrance, slow 1.0→1.06 camera push, idle breathing, soft white glow
const SceneWrap: React.FC<{ dur: number; loop: boolean; children: React.ReactNode }> = ({ dur, loop, children }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (loop) return <AbsoluteFill style={{ filter: "drop-shadow(0 0 8px rgba(255,255,255,0.25))" }}>{children}</AbsoluteFill>;
  const enter = spring({ frame: f, fps, config: { damping: 14, stiffness: 120 } });
  const push = interpolate(f, [0, dur], [1.0, 1.06]);
  const breathe = Math.sin(f / 15);
  return (
    <AbsoluteFill
      style={{
        opacity: fadeInOut(f, dur),
        transform: `translateY(${(1 - enter) * 24 + breathe * 2.5}px) scale(${push * (0.97 + 0.03 * enter) * (1 + breathe * 0.003)})`,
        filter: "drop-shadow(0 0 8px rgba(255,255,255,0.25))",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

// Artwork: overlapping cross-dissolve (no glow/push — the camera preset moves the image)
const DissolveWrap: React.FC<{ len: number; first: boolean; last: boolean; children: React.ReactNode }> = ({ len, first, last, children }) => {
  const f = useCurrentFrame();
  const a = first ? interpolate(f, [0, 8], [0, 1], { extrapolateRight: "clamp" }) : interpolate(f, [0, XFADE * 2], [0, 1], { extrapolateRight: "clamp" });
  const b = last ? interpolate(f, [len - 10, len], [1, 0], { extrapolateLeft: "clamp" }) : 1; // outgoing scene stays opaque underneath
  return <AbsoluteFill style={{ opacity: Math.min(a, b) }}>{children}</AbsoluteFill>;
};

// Frames (inside a scene) where a caption block / bullet springs in → soft pop
const popFrames = (template: Template, scene: Scene, index: number, dur: number, lead: number): number[] => {
  switch (template) {
    case "split-comparison":
      return scene.left && scene.right ? [14, Math.round(dur * 0.42)] : [];
    case "three-signs-list":
      return index > 0 && scene.caption && (scene.icon || scene.visual) ? [18] : [];
    case "unsent-note":
      return [lead];
    case "seamless-loop-diagram":
      return [1];
    case "artwork":
      return scene.caption ? [lead + 3] : []; // fixed caption springs in (synced chunks stay quiet)
    default:
      return [];
  }
};

const Sfx: React.FC<{ name: string; at: number; volume: number }> = ({ name, at, volume }) =>
  hasSfx(name) || (name === "chime" && HAS_CHIME) ? (
    <Sequence from={Math.max(0, at)} layout="none">
      <Audio src={staticFile(`sfx/${name}.mp3`)} volume={volume} />
    </Sequence>
  ) : null;

export const VideoComposition: React.FC<{ video: VideoSpec }> = ({ video }) => {
  if (isRace(video)) return <RaceStudio video={video} />;
  if (isViral(video)) return <ViralContrast video={video} />;
  return <LegacyVideo video={video} />;
};

const LegacyVideo: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const { durationInFrames } = useVideoConfig();
  const template: Template = video.template ?? "metaphor";
  const isLoop = template === "seamless-loop-diagram";
  const View = TEMPLATE_VIEWS[template] ?? MetaphorScene;
  const frames = sceneFrames(video);
  const starts = frames.map((_, i) => frames.slice(0, i).reduce((a, b) => a + b, 0));
  const lead = Math.round(leadFor(video) * FPS);
  const last = video.scenes.length - 1;
  // voice windows (global frames) for ducking the music bed
  const windows = video.scenes
    .map((_, i) => {
      const v = voFor(video, i);
      return v ? [starts[i] + lead, starts[i] + lead + v.duration * FPS] : null;
    })
    .filter(Boolean) as number[][];
  const fadeIn = isLoop ? 4 : FPS; // 1 s fade-in
  const fadeOut = isLoop ? 4 : FPS;
  const musicVolume = (f: number) => {
    const edge = interpolate(f, [0, fadeIn, durationInFrames - fadeOut, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    let duck = 1;
    for (const [a, b] of windows) duck = Math.min(duck, interpolate(f, [a - 8, a, b, b + 12], [1, MUSIC_DUCKED, MUSIC_DUCKED, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    return MUSIC_VOLUME * edge * duck;
  };
  const isArt = template === "artwork" || template === "split-contrast"; // image templates: overlapping cross-dissolves
  const ArtView = template === "split-contrast" ? SplitContrastScene : ArtworkScene;
  return (
    <AbsoluteFill style={{ backgroundColor: isArt ? ART_BG : COLORS.bg }}>
      {!isArt ? <Dust loopFrames={isLoop ? durationInFrames : undefined} /> : null}
      {isArt
        ? video.scenes.map((scene, i) => {
            const vo = voFor(video, i);
            const pre = i > 0 ? XFADE : 0;
            const post = i < last ? XFADE : 0;
            const len = frames[i] + pre + post;
            const props: SceneProps = { video, scene, index: i, dur: frames[i], starts: [], sceneStart: starts[i], frames, totalFrames: durationInFrames };
            return (
              <Sequence key={i} from={starts[i] - pre} durationInFrames={len} premountFor={15}>
                <DissolveWrap len={len} first={i === 0} last={i === last}>
                  <ArtView {...props} pre={pre} />
                </DissolveWrap>
                {vo ? (
                  <Sequence from={pre + lead} layout="none">
                    <Audio src={staticFile(vo.file)} volume={VOICE_VOLUME} />
                  </Sequence>
                ) : null}
              </Sequence>
            );
          })
        : null}
      {!isArt && video.scenes.map((scene, i) => {
        const vo = voFor(video, i);
        const props: SceneProps = { video, scene, index: i, dur: frames[i], starts: wordStarts(video, i, frames[i]), sceneStart: starts[i], frames, totalFrames: durationInFrames };
        return (
          <Sequence key={i} from={starts[i]} durationInFrames={frames[i]} premountFor={15}>
            <TimeScale.Provider value={scaleForScene(frames[i])}>
              <SceneWrap dur={frames[i]} loop={isLoop}>
                <View {...props} />
              </SceneWrap>
            </TimeScale.Provider>
            {vo ? (
              <Sequence from={lead} layout="none">
                <Audio src={staticFile(vo.file)} volume={VOICE_VOLUME} />
              </Sequence>
            ) : null}
          </Sequence>
        );
      })}
      {/* layer 3: whoosh on every scene transition, pops on caption/bullet entrances */}
      {!isLoop && starts.slice(1).map((s, i) => <Sfx key={`w${i}`} name={isArt ? "whoosh" : "air-whoosh"} at={s - (isArt ? XFADE : 4)} volume={SFX_VOLUME} />)}
      {video.scenes.map((scene, i) =>
        popFrames(template, scene, i, frames[i], lead).map((p, k) => <Sfx key={`p${i}-${k}`} name="soft-pop" at={starts[i] + p} volume={SFX_VOLUME} />),
      )}
      {/* layer 4: chime on the key line (if not the last), deep hit on the final payoff line */}
      {video.scenes.map((scene, i) => (scene.key && i !== last ? <Sfx key={`c${i}`} name="chime" at={starts[i] + lead} volume={HIT_VOLUME} /> : null))}
      {video.cliffhanger_cta ? (
        <Sfx name="sub-drop" at={durationInFrames - Math.round(CTA_SECONDS * FPS)} volume={0.6} /> // sharp hit on the end card
      ) : (
        <Sfx name={isArt ? "sub-drop" : "deep-hit"} at={starts[last] + lead} volume={HIT_VOLUME} />
      )}
      <Vignette />
      <Grain />
      {template !== "three-signs-list" && !isLoop ? <ProgressBar /> : null}
      {video.episode_badge ? <EpisodeBadge text={video.episode_badge} /> : null}
      {video.cliffhanger_cta ? (
        <Sequence from={durationInFrames - Math.round(CTA_SECONDS * FPS)} layout="none">
          <CliffhangerCTA text={video.cliffhanger_cta} />
        </Sequence>
      ) : null}
      <Audio src={staticFile(`audio/${video.audio ?? "default-ambient.mp3"}`)} volume={musicVolume} loop />
    </AbsoluteFill>
  );
};
