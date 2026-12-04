import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ART_BG, camera } from "../components/AnimatedArtworkScene";
import { rand } from "../components/Draw";
import { FPS } from "../config";
import { sans } from "../fonts";
import { SCENES } from "../scenes";
import { artFor, artSplit, captionChunks, leadFor, voFor } from "../timing";
import type { Motion, Visual } from "../types";
import type { SceneProps } from "./common";

const W = 1080, H = 1920, BAND = 210, PANEL = (H - BAND) / 2; // two 855px panels around a 210px caption band
const RED = "214, 52, 72", CYAN = "127, 231, 255";

// Particles: frantic jitter on the reactive side, slow drift on the calm side
const PanelParticles: React.FC<{ calm: boolean; seed: number }> = ({ calm, seed }) => {
  const f = useCurrentFrame();
  const R = rand(seed);
  const n = calm ? 14 : 26;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      {Array.from({ length: n }).map((_, i) => {
        const x0 = R() * W, y0 = R() * PANEL, s = 1.5 + R() * 3.5, ph = R() * 6.28, sp = 0.3 + R();
        const x = calm ? x0 + Math.sin(f / 50 + ph) * 14 : x0 + Math.sin(f * 0.9 + ph) * 6 + Math.sin(f / 9 + ph) * 18;
        const y = calm ? (((y0 - f * sp * 0.35) % PANEL) + PANEL) % PANEL : (((y0 + Math.cos(f * 0.7 + ph) * 8 - f * sp * 1.4) % PANEL) + PANEL) % PANEL;
        const o = calm ? 0.25 + 0.2 * Math.sin(f / 25 + ph) : 0.2 + 0.35 * Math.abs(Math.sin(f / 4 + ph));
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: s, height: s, borderRadius: "50%", background: calm ? "#ffffff" : "#ffd9de",
          opacity: o, boxShadow: `0 0 ${4 + s * 3}px ${s}px rgba(${calm ? CYAN : RED},0.45)` }} />;
      })}
    </AbsoluteFill>
  );
};

// One half: crops its half of the diptych, moves with its own 2.5D camera, tinted + vignetted
const HalfPanel: React.FC<{ half: "top" | "bottom"; image?: string; split: number; motion: Motion; fallback?: Visual; dur: number; pre: number; seed: number }> = ({
  half, image, split, motion, fallback, dur, pre, seed,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const calm = half === "bottom";
  const cam = camera(motion, frame / (dur + pre + 6), frame / fps + (calm ? 3 : 0));
  const regionStart = half === "top" ? 0 : split * H;
  const regionH = half === "top" ? split * H : (1 - split) * H;
  const top = (PANEL - regionH) / 2 - regionStart;
  const Fallback = SCENES[fallback ?? (calm ? "overthinking-tangle-to-calm" : "heavy-mind-tangle")];
  return (
    <div style={{ position: "absolute", left: 0, width: W, top: half === "top" ? 0 : PANEL + BAND, height: PANEL, overflow: "hidden", background: ART_BG }}>
      {image ? (
        <div style={{ position: "absolute", left: 0, top, width: W, height: H, transformOrigin: `50% ${regionStart + regionH / 2}px`,
          transform: `translate(${cam.x}%, ${cam.y * 0.5}%) scale(${cam.s}) rotate(${cam.r}deg)` }}>
          <Img src={staticFile(`art/${image}`)} style={{ width: W, height: H, objectFit: "cover", filter: "grayscale(1) contrast(1.12) brightness(0.94)" }} />
        </div>
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translate(${cam.x}%, 0) scale(${0.82 * cam.s})` }}>
          <Fallback dur={dur} />
        </AbsoluteFill>
      )}
      {/* side colour: muted red (reactive) vs cool cyan (composed) */}
      <AbsoluteFill style={{ background: calm ? "rgb(205, 238, 255)" : "rgb(255, 206, 210)", mixBlendMode: "multiply" }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 75% at 50% 50%, rgba(10,10,12,0) 50%, ${ART_BG} 100%)` }} />
      <PanelParticles calm={calm} seed={seed} />
    </div>
  );
};

const Tag: React.FC<{ text: string; calm: boolean; top: number }> = ({ text, calm, top }) => {
  const f = useCurrentFrame();
  const glow = calm ? 0.35 : 0.25 + 0.15 * Math.abs(Math.sin(f / 6));
  return (
    <div style={{ position: "absolute", left: 60, top, padding: "10px 22px", borderRadius: 999, fontFamily: sans, fontWeight: 700, fontSize: 26, letterSpacing: 3,
      color: calm ? "#FFFFFF" : "#FFE1E5", background: calm ? `rgba(${CYAN},0.12)` : `rgba(${RED},0.22)`, border: `2px solid rgba(${calm ? CYAN : RED},0.9)`,
      boxShadow: `0 0 22px rgba(${calm ? CYAN : RED},${glow})`, backdropFilter: "blur(6px)" }}>
      {text}
    </div>
  );
};

// Bold synced caption chunk in the centre band
const BandCaption: React.FC<{ text: string; at: number; until: number }> = ({ text, at, until }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at || f >= until) return null;
  const s = spring({ frame: f - at, fps, config: { damping: 14, stiffness: 180 } });
  const out = interpolate(f, [until - 3, until], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, width: W, top: PANEL, height: BAND, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ opacity: Math.min(1, s * 1.4) * out, transform: `scale(${0.88 + 0.12 * s})`, fontFamily: sans, fontWeight: 700, fontSize: 60, color: "#FFFFFF",
        padding: "14px 34px", borderRadius: 999, background: "rgba(10,10,12,0.92)", border: "2px solid rgba(255,255,255,0.85)", letterSpacing: -0.5,
        boxShadow: "0 0 34px rgba(255,255,255,0.18), 0 0 60px 12px rgba(0,0,0,0.6)", textShadow: "0 2px 14px rgba(0,0,0,0.9)", maxWidth: 960, textAlign: "center" }}>
        {text}
      </div>
    </div>
  );
};

export const SplitContrastScene: React.FC<SceneProps & { pre?: number }> = ({ video, scene, index, dur, pre = 0 }) => {
  const f = useCurrentFrame();
  const image = artFor(video, index);
  const split = artSplit(video, index);
  const lead = Math.round(leadFor(video) * FPS);
  const vo = voFor(video, index);
  const end = pre + dur;
  const voiceEnd = vo ? pre + lead + Math.round(vo.duration * FPS) + 10 : end - 2;
  const ch = captionChunks(video, index, dur);
  const lineGlow = 0.65 + 0.35 * Math.sin(f / 10);
  return (
    <AbsoluteFill style={{ backgroundColor: ART_BG }}>
      <HalfPanel half="top" image={image} split={split} motion={scene.top?.motion ?? "slow-push-in"} fallback={scene.top?.visual} dur={dur} pre={pre} seed={index * 11 + 1} />
      <HalfPanel half="bottom" image={image} split={split} motion={scene.bottom?.motion ?? "pull-back-reveal"} fallback={scene.bottom?.visual} dur={dur} pre={pre} seed={index * 11 + 5} />
      {/* centre band + glowing white divider */}
      <div style={{ position: "absolute", left: 0, width: W, top: PANEL, height: BAND, background: `linear-gradient(180deg, ${ART_BG}, rgba(10,10,12,0.96) 50%, ${ART_BG})` }} />
      <div style={{ position: "absolute", left: 0, width: W, top: H / 2 - 1.5, height: 3, background: "#FFFFFF", opacity: lineGlow,
        boxShadow: `0 0 18px 3px rgba(255,255,255,${0.55 * lineGlow}), 0 0 50px 8px rgba(255,255,255,${0.18 * lineGlow})` }} />
      <Tag text={video.top_label ?? "THE REACTION"} calm={false} top={250} />
      <Tag text={video.bottom_label ?? "THE RESPONSE"} calm top={PANEL + BAND + 30} />
      {ch.map((c, k) => (
        <BandCaption key={k} text={c.text} at={pre + c.at} until={k < ch.length - 1 ? pre + ch[k + 1].at : Math.min(end - 2, voiceEnd)} />
      ))}
    </AbsoluteFill>
  );
};
