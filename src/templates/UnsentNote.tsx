import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS, FPS } from "../config";
import { DrawPath } from "../components/Draw";
import { leadFor } from "../timing";
import { Caption, FrameSvg, MicroLabel, type SceneProps } from "./common";

// Dark-mode typing dots → soft rhythmic reveal, with a slow breathing circle
export const UnsentScene: React.FC<SceneProps> = ({ video, scene, starts, sceneStart }) => {
  const f = useCurrentFrame();
  const g = sceneStart + f; // global frame keeps the breathing smooth across scenes
  const breathe = 1 + 0.05 * Math.sin((g / (4 * FPS)) * Math.PI * 2);
  const lead = Math.round(leadFor(video) * FPS);
  const dotsOpacity = interpolate(f, [0, 4, Math.max(5, lead - 4), lead + 4], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const seed = Math.floor(f / 4) % 6;
  return (
    <AbsoluteFill>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <radialGradient id="breath" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={COLORS.ink} stopOpacity={0.07} />
            <stop offset="100%" stopColor={COLORS.ink} stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(540 880) scale(${breathe})`}>
          <circle r={360} fill="url(#breath)" />
          <circle r={330} fill="none" stroke={COLORS.ink} strokeWidth={2} opacity={0.16} />
        </g>
      </svg>
      <FrameSvg boilSeed={seed}>
        <DrawPath d="M 420 330 C 480 326, 600 334, 660 330" start={0} dur={16} width={2.5} opacity={0.45} />
      </FrameSvg>
      <MicroLabel x={540} y={270} opacity={0.5} size={28}>unsent</MicroLabel>
      <div style={{ position: "absolute", top: 840, width: 1080, display: "flex", justifyContent: "center", gap: 22, opacity: dotsOpacity }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ width: 20, height: 20, borderRadius: 10, background: COLORS.ink, opacity: 0.35 + 0.65 * Math.max(0, Math.sin((f / 6) - i * 0.9)), transform: `translateY(${-6 * Math.max(0, Math.sin((f / 6) - i * 0.9))}px)` }} />
        ))}
      </div>
      <Caption scene={scene} starts={starts} top={760} size={78} soft padding={110} />
    </AbsoluteFill>
  );
};
