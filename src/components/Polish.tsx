import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../config";
import { rand } from "./Draw";

// Thin retention progress bar at the very top
export const ProgressBar: React.FC = () => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, background: "rgba(244,244,240,0.12)" }} />
      <div style={{ position: "absolute", top: 0, left: 0, height: 6, width: `${(f / (durationInFrames - 1)) * 100}%`, background: COLORS.ink, opacity: 0.85 }} />
    </AbsoluteFill>
  );
};

// Story-style segmented bar (three-signs-list)
export const SegmentedBar: React.FC<{ segments: number; fills: number[] }> = ({ segments, fills }) => (
  <div style={{ position: "absolute", top: 110, left: 70, right: 70, display: "flex", gap: 14 }}>
    {Array.from({ length: segments }).map((_, i) => (
      <div key={i} style={{ flex: 1, height: 7, borderRadius: 4, background: "rgba(244,244,240,0.16)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${Math.max(0, Math.min(1, fills[i] ?? 0)) * 100}%`, background: COLORS.ink, borderRadius: 4 }} />
      </div>
    ))}
  </div>
);

// Soft ambient dust drifting slowly upward. With loopFrames it repeats perfectly (seamless loops).
export const Dust: React.FC<{ count?: number; loopFrames?: number }> = ({ count = 38, loopFrames }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const R = rand(11);
  const parts = Array.from({ length: count }).map(() => ({ x: R() * width, y: R() * height, s: 2 + R() * 4, o: 0.06 + R() * 0.2, sp: 0.5 + R(), ph: R() * 6.28 }));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg width={width} height={height}>
        {parts.map((p, i) => {
          const cycle = loopFrames ? (f / loopFrames) * Math.PI * 2 : f / 90;
          const travel = loopFrames ? (f / loopFrames) * height * Math.round(p.sp * 0.5 + 0.5) : f * p.sp * 0.6;
          const y = (((p.y - travel) % height) + height) % height;
          const x = p.x + Math.sin(cycle * (loopFrames ? 1 : 1) + p.ph) * 22;
          const tw = 0.6 + 0.4 * Math.sin(cycle * 2 + p.ph);
          return <circle key={i} cx={x} cy={y} r={p.s} fill={COLORS.ink} opacity={p.o * tw} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

export const fadeInOut = (f: number, dur: number, edge = 8) =>
  Math.min(interpolate(f, [0, edge], [0, 1], { extrapolateRight: "clamp" }), interpolate(f, [dur - edge, dur], [1, 0], { extrapolateLeft: "clamp" }));
