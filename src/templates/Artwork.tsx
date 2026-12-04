import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedArtworkScene } from "../components/AnimatedArtworkScene";
import { FPS } from "../config";
import { sans } from "../fonts";
import { SCENES } from "../scenes";
import { artFor, captionChunks, leadFor, voFor } from "../timing";
import type { SceneProps } from "./common";

// Bold white caption in a dark glowing pill, safe zone bottom 340px. Springs in at `at`, out at `until`.
const Pill: React.FC<{ text: string; at: number; until: number }> = ({ text, at, until }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at || f >= until) return null;
  const s = spring({ frame: f - at, fps, config: { damping: 14, stiffness: 180 } });
  const out = interpolate(f, [until - 3, until], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 340, pointerEvents: "none" }}>
      <div style={{ opacity: Math.min(1, s * 1.4) * out, transform: `translateY(${(1 - s) * 18}px) scale(${0.88 + 0.12 * s})`, fontFamily: sans, fontWeight: 700,
        fontSize: 60, lineHeight: 1.15, color: "#FFFFFF", textAlign: "center", maxWidth: 920, padding: "16px 36px", borderRadius: 999,
        background: "rgba(6,6,8,0.62)", boxShadow: "0 0 50px 10px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06)",
        textShadow: "0 2px 18px rgba(0,0,0,0.9), 0 0 24px rgba(255,255,255,0.18)", letterSpacing: -0.5 }}>
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const ArtworkScene: React.FC<SceneProps & { pre?: number }> = ({ video, scene, index, dur, pre = 0 }) => {
  const Fallback = SCENES[scene.visual ?? "heavy-mind-tangle"];
  const lead = Math.round(leadFor(video) * FPS);
  const end = pre + dur;
  let pills: { text: string; at: number; until: number }[];
  if (scene.caption) {
    pills = [{ text: scene.caption, at: pre + lead + 3, until: end }]; // fixed punchy caption
  } else {
    const ch = captionChunks(video, index, dur); // synced 2–3 word chunks
    const vo = voFor(video, index);
    const voiceEnd = vo ? pre + lead + Math.round(vo.duration * FPS) + 10 : end - 2;
    pills = ch.map((c, k) => ({ text: c.text, at: pre + c.at, until: k < ch.length - 1 ? pre + ch[k + 1].at : Math.min(end - 2, voiceEnd) }));
  }
  return (
    <AbsoluteFill>
      <AnimatedArtworkScene image={artFor(video, index)} motion={scene.motion} dur={dur} pre={pre} seed={index * 7 + 3} fallback={<Fallback dur={dur} />} />
      {pills.map((p, k) => <Pill key={k} {...p} />)}
    </AbsoluteFill>
  );
};
