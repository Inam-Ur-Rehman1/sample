import React, { createContext, useContext } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath } from "@remotion/paths";
import { COLORS } from "../config";

const ease = Easing.bezier(0.45, 0, 0.2, 1);

// Time scale so stroke drawing follows the spoken pacing (1 = designed for ~3.7 s scenes)
export const TimeScale = createContext(1);
export const scaleForScene = (frames: number) => Math.max(0.75, Math.min(1.6, frames / 110));

export const progress = (frame: number, start: number, dur: number) =>
  interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

// A single hand-drawn stroke that "draws itself" via stroke-dashoffset
export const DrawPath: React.FC<{
  d: string;
  start?: number; // frame the stroke starts drawing
  dur?: number; // frames to finish drawing
  width?: number;
  opacity?: number;
  color?: string;
  fill?: string;
}> = ({ d, start = 0, dur = 30, width = 5, opacity = 1, color = COLORS.ink, fill = "none" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = useContext(TimeScale);
  // spring-driven stroke (damping 14, stiffness 120), stretched to finish within the scene's pacing
  const p = Math.min(1, Math.max(0, spring({ frame: frame - start * k, fps, config: { damping: 14, stiffness: 120 }, durationInFrames: Math.max(6, Math.round(dur * k)) })));
  if (p <= 0) return null;
  const { strokeDasharray, strokeDashoffset } = evolvePath(p, d);
  return (
    <path
      d={d}
      fill={fill}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={strokeDasharray}
      strokeDashoffset={strokeDashoffset}
      opacity={opacity}
    />
  );
};

// Circle as a path (so it can be drawn)
export const circlePath = (cx: number, cy: number, r: number) =>
  `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`;

// SVG canvas with a "line boil" filter that makes strokes wobble like hand-drawn animation
export const SketchCanvas: React.FC<{ children: React.ReactNode; boil?: number }> = ({ children, boil = 3.2 }) => {
  const frame = useCurrentFrame();
  const seed = Math.floor(frame / 4) % 6;
  const id = `boil-${seed}`;
  return (
    <svg viewBox="0 0 1000 1000" width={960} height={960} style={{ overflow: "visible" }}>
      <defs>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed={seed} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={boil} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="glow" filterUnits="userSpaceOnUse" x="-500" y="-500" width="2000" height="2000">
          <feGaussianBlur stdDeviation="14" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{children}</g>
    </svg>
  );
};

// Seeded random for deterministic renders
export const rand = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

// Smooth path through points (Catmull-Rom → cubic Bézier), for organic one-line drawings
export const smoothPath = (pts: number[][], tension = 1): string => {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
};
