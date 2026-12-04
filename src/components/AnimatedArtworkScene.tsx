import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { rand } from "./Draw";
import type { Motion } from "../types";

export const ART_BG = "#0A0A0C";
const ease = Easing.bezier(0.33, 0, 0.15, 1); // smooth, non-linear camera

// Camera transform for each preset (u = 0→1 through the scene, t = seconds for organic drift)
export const camera = (motion: Motion, u: number, t: number) => {
  const e = ease(Math.min(1, Math.max(0, u)));
  switch (motion) {
    case "slow-push-in":
      return { s: interpolate(e, [0, 1], [1.0, 1.14]), x: 0, y: interpolate(e, [0, 1], [0, -1.2]), r: 0 };
    case "pull-back-reveal":
      return { s: interpolate(e, [0, 1], [1.15, 1.0]), x: 0, y: interpolate(e, [0, 1], [-1.5, 0]), r: 0 };
    case "pan-left":
    case "dramatic-pan-left":
      return { s: 1.16, x: interpolate(e, [0, 1], [6, -6]), y: 0, r: interpolate(e, [0, 1], [0.4, -0.4]) };
    case "pan-right":
    case "dramatic-pan-right":
      return { s: 1.16, x: interpolate(e, [0, 1], [-6, 6]), y: 0, r: interpolate(e, [0, 1], [-0.4, 0.4]) };
    case "subtle-float":
    default:
      return { s: 1.07 + Math.sin(t * 0.6) * 0.012, x: Math.sin(t * 0.45) * 1.4, y: Math.cos(t * 0.38) * 1.0, r: Math.sin(t * 0.3) * 0.35 };
  }
};

// Glowing dust / embers in FRONT of the artwork (parallax: drift opposite to the camera pan)
const Embers: React.FC<{ seed: number; parallaxX: number }> = ({ seed, parallaxX }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const R = rand(seed);
  const parts = Array.from({ length: 30 }).map(() => ({ x: R() * width, y: R() * height, s: 1.5 + R() * 4.5, o: 0.15 + R() * 0.45, sp: 0.4 + R() * 1.2, ph: R() * 6.28, z: 0.5 + R() * 1.5 }));
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      {parts.map((p, i) => {
        const y = (((p.y - f * p.sp * p.z) % height) + height) % height;
        const x = p.x + Math.sin(f / 40 + p.ph) * 18 - parallaxX * p.z * 9;
        const tw = 0.55 + 0.45 * Math.sin(f / 13 + p.ph);
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: p.s * p.z, height: p.s * p.z, borderRadius: "50%", background: "#fff",
            opacity: p.o * tw, boxShadow: `0 0 ${6 + p.s * 3}px ${1 + p.s}px rgba(255,255,255,0.55)` }} />
        );
      })}
    </AbsoluteFill>
  );
};

// Slow diagonal light-ray sweep across the frame
const LightSweep: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const x = interpolate(f, [0, dur], [-70, 130]);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: "-30%", left: `${x}%`, width: "38%", height: "160%", transform: "rotate(18deg)",
        background: "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.07) 45%, rgba(255,255,255,0.11) 50%, rgba(255,255,255,0.07) 55%, rgba(255,255,255,0) 100%)", filter: "blur(18px)" }} />
    </AbsoluteFill>
  );
};

// 2.5D Ken Burns + parallax artwork. `fallback` renders instead of the image when it doesn't exist.
export const AnimatedArtworkScene: React.FC<{ image?: string; motion?: Motion; dur: number; pre?: number; seed?: number; fallback?: React.ReactNode }> = ({
  image, motion = "slow-push-in", dur, pre = 0, seed = 1, fallback,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - pre; // camera keeps moving through the cross-dissolve
  const cam = camera(motion, (f + pre) / (dur + pre + 6), frame / fps);
  return (
    <AbsoluteFill style={{ backgroundColor: ART_BG, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${cam.x}%, ${cam.y}%) scale(${cam.s}) rotate(${cam.r}deg)` }}>
        {image ? (
          <Img src={staticFile(`art/${image}`)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) contrast(1.12) brightness(0.92)" }} />
        ) : (
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -200 }}>{fallback}</AbsoluteFill>
        )}
      </AbsoluteFill>
      {/* blend edges into pure black + keep the caption zone dark */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 75% 60% at 50% 42%, rgba(10,10,12,0) 45%, ${ART_BG} 100%)` }} />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${ART_BG} 0%, rgba(10,10,12,0) 14%, rgba(10,10,12,0) 58%, rgba(10,10,12,0.85) 82%, ${ART_BG} 100%)` }} />
      <LightSweep dur={dur + pre + 6} />
      <Embers seed={seed} parallaxX={cam.x} />
    </AbsoluteFill>
  );
};
