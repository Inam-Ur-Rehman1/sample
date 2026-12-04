import React from "react";
import { AbsoluteFill } from "remotion";
import { WordReveal } from "../components/WordReveal";
import type { Scene, VideoSpec } from "../types";
import { sans } from "../fonts";
import { COLORS } from "../config";

export type SceneProps = {
  video: VideoSpec;
  scene: Scene;
  index: number;
  dur: number; // frames of this scene
  starts: number[]; // frame each word is spoken
  sceneStart: number; // global frame where this scene starts
  frames: number[]; // all scene lengths
  totalFrames: number;
};

export const Caption: React.FC<{ scene: Scene; starts: number[]; top: number; size: number; soft?: boolean; padding?: number }> = ({ scene, starts, top, size, soft, padding }) => (
  <AbsoluteFill style={{ top, height: 1920 - top, justifyContent: "flex-start" }}>
    <WordReveal text={scene.text} starts={starts} size={size} emphasis={scene.emphasis} soft={soft} padding={padding} />
  </AbsoluteFill>
);

// Full-frame SVG canvas (1080×1920) with the same line-boil filter as the scenes
export const FrameSvg: React.FC<{ children: React.ReactNode; boilSeed: number }> = ({ children, boilSeed }) => (
  <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <filter id={`fboil-${boilSeed}`} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="2" seed={boilSeed} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={3} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="fglow" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1480" height="2320">
        <feGaussianBlur stdDeviation="12" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
    <g filter={`url(#fboil-${boilSeed})`}>{children}</g>
  </svg>
);

export const MicroLabel: React.FC<{ children: React.ReactNode; x: number; y: number; w?: number; opacity?: number; size?: number; upper?: boolean }> = ({ children, x, y, w = 440, opacity = 1, size = 30, upper = true }) => (
  <div style={{ position: "absolute", left: x - w / 2, top: y, width: w, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: size, letterSpacing: upper ? 4 : 0.5, textTransform: upper ? "uppercase" : "none", color: COLORS.ink, opacity, lineHeight: 1.3 }}>
    {children}
  </div>
);
