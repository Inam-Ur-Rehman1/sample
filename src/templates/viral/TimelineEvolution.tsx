import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Ground, Label, Spotlight, usePalette } from "./stage";
import { RigDefs, Stickman, joints, standY, walk, type Pose } from "./rig";
import { viralBeats } from "./beats";
import { HEAD, metaphorFor } from "./layout";
import { voFor } from "../../timing";
import type { VideoSpec } from "../../types";

// Four stacked rows inside the safe window: y 472 → 1516 (the camera tracks each walker, so nobody crosses x 900)
export const ROW_TOP = HEAD.sceneTop, ROW_H = (HEAD.ground - HEAD.sceneTop) / 4, ROW_GROUND = 222;
const SIZE = 108, SPEED = [0.2, 0.9, 2.3, 5.4], ROUND = [0.0, 0.2, 0.38, 0.5];
// Row labels count up inside the header's DAY 1 → DAY 100 counter and finish on DAY 100 (the gate enforces the same for
// topic rows: DAY n or "Nth TRY", never WEEK / MONTH / YEAR).
export const DEFAULT_ROWS = ["DAY 1", "DAY 7", "DAY 30", "DAY 100"];
// frame each row appears: row 0 from the start, rows 1–3 spread over the contrast beat
export const rowRevealFrames = (video: VideoSpec) => {
  const b = viralBeats(video);
  const vo = voFor(video, 1);
  const L = vo ? vo.duration * 30 : b.fr[1];
  return [0, b.starts[1], b.starts[1] + Math.round(L * 0.33), b.starts[1] + Math.round(L * 0.62)];
};

const Shape: React.FC<{ cx: number; cy: number; k: number; rot: number; glow: boolean }> = ({ cx, cy, k, rot, glow }) => {
  const glowC = usePalette();
  const r = ROUND[k] * SIZE;
  return (
    <g transform={`rotate(${rot} ${cx} ${cy})`} style={{ filter: glow ? `drop-shadow(0 0 16px rgba(${glowC},0.9))` : undefined }}>
      <defs>
        <radialGradient id={`tsh${k}`} cx="0.35" cy="0.3" r="0.85"><stop offset="0" stopColor="#E3DDD1" /><stop offset="0.6" stopColor="#A49D91" /><stop offset="1" stopColor="#57524b" /></radialGradient>
      </defs>
      <rect x={cx - SIZE / 2} y={cy - SIZE / 2} width={SIZE} height={SIZE} rx={r} fill={`url(#tsh${k})`} stroke="#2b2925" strokeWidth={2} />
      {k === 3 && (
        <g stroke="#3a3732" strokeWidth={4} strokeLinecap="round">
          {Array.from({ length: 6 }).map((_, i) => { const a = (i / 6) * Math.PI * 2; return <line key={i} x1={cx + Math.cos(a) * 10} y1={cy + Math.sin(a) * 10} x2={cx + Math.cos(a) * 44} y2={cy + Math.sin(a) * 44} />; })}
          <circle cx={cx} cy={cy} r={10} fill="#2f2c28" />
        </g>
      )}
    </g>
  );
};

// rolling-timeline: the same push, rounder and faster every row
const RollingRow: React.FC<{ k: number; t: number; ground: number; glow: boolean }> = ({ k, t, ground, glow }) => {
  const dist = t * SPEED[k];
  const sx = k === 0 ? 512 + 10 * Math.sin(t / 11) + Math.min(50, t * SPEED[0]) : 540;
  const cy = ground - SIZE / 2;
  const rot = k >= 2 ? (dist / (SIZE / 2)) * (180 / Math.PI) : k === 1 ? Math.sin(t / 9) * 4 : 0;
  const scale = 0.5, strain = k === 0 ? Math.abs(Math.sin(t / 11)) : 0;
  const pose: Pose = {
    x: sx - SIZE / 2 - 50, y: standY(ground, scale) + 8 + strain * 5, scale, torso: 34 + strain * 10, head: -12, armF: [82, 8], armB: [76, 14],
    ...(k === 0 ? { legF: [26, 10], legB: [-30, 20] } : walk(dist / 22, Math.min(1.1, 0.5 + SPEED[k] / 6))),
  };
  if (k > 0) { pose.armF = [82, 8]; pose.armB = [76, 14]; }
  return (
    <g>
      {k > 0 && Array.from({ length: 10 }).map((_, i) => {
        const x = 140 + ((((i * 84 - dist) % 840) + 840) % 840);
        return <line key={i} x1={x} y1={ground + 12} x2={x + 26} y2={ground + 12} stroke="#fff" strokeWidth={3} opacity={0.22} strokeLinecap="round" />;
      })}
      {k >= 2 && [0, 1, 2, 3].map((i) => (
        <line key={i} x1={pose.x - 40 - i * 26} y1={cy - 34 + i * 20} x2={pose.x - 40 - i * 26 - 18 * k} y2={cy - 34 + i * 20} stroke="#fff" strokeWidth={4} opacity={0.32} strokeLinecap="round" />
      ))}
      <Shape cx={sx} cy={cy} k={k} rot={rot} glow={glow} />
      <Stickman pose={pose} groundY={ground} />
    </g>
  );
};

// seed-growth: the same small daily watering, seed → sprout → sapling → fruit tree
const Plant: React.FC<{ k: number; x: number; ground: number; t: number; glow: number }> = ({ k, x, ground, t, glow }) => {
  const glowC = usePalette();
  const sway = Math.sin(t / 22) * (k + 1) * 0.8;
  const leaf = (lx: number, ly: number, a: number, s = 1) => (
    <path d={`M ${lx} ${ly} q ${12 * s} ${-14 * s} ${26 * s} 0 q ${-12 * s} ${10 * s} ${-26 * s} 0 Z`} fill="#7fbf7a" stroke="#2f5a2c" strokeWidth={1.5} transform={`rotate(${a} ${lx} ${ly})`} />
  );
  return (
    <g transform={`rotate(${sway} ${x} ${ground})`}>
      <ellipse cx={x} cy={ground} rx={58} ry={10} fill="#3a2d22" />
      {k === 0 && <ellipse cx={x} cy={ground - 9} rx={9} ry={6} fill="#c9a46b" stroke="#5a4325" strokeWidth={1.5} />}
      {k === 1 && (
        <g>
          <path d={`M ${x} ${ground} q -5 -26 0 -54`} fill="none" stroke="#5f9b58" strokeWidth={5} />
          {leaf(x, ground - 48, -150, 1.35)}{leaf(x, ground - 48, -30, 1.35)}{leaf(x, ground - 26, -20, 1.0)}
        </g>
      )}
      {k === 2 && (
        <g>
          <path d={`M ${x} ${ground} q -10 -64 0 -128`} fill="none" stroke="#6b4f33" strokeWidth={8} />
          {[[-34, -150], [-58, -30], [-82, -160], [-100, -20], [-116, -140], [-124, -40]].map(([dy, a], i) => <g key={i}>{leaf(x, ground + dy, a, 1.4)}</g>)}
        </g>
      )}
      {k === 3 && (
        <g>
          <path d={`M ${x - 9} ${ground} L ${x - 6} ${ground - 92} L ${x + 6} ${ground - 92} L ${x + 9} ${ground} Z`} fill="#6b4f33" stroke="#2c1f12" strokeWidth={2} />
          {[[-46, -128, 50], [44, -126, 50], [0, -158, 58], [0, -112, 54]].map(([dx, dy, r], i) => <circle key={i} cx={x + dx} cy={ground + dy} r={r} fill={i % 2 ? "#5c9a56" : "#6aab63"} stroke="#2f5a2c" strokeWidth={2} />)}
          {[[-50, -110], [30, -150], [52, -104], [-16, -170], [-4, -96]].map(([dx, dy], i) => (
            <circle key={i} cx={x + dx} cy={ground + dy} r={9 + glow * 4} fill="#E8774B" stroke="#7a2f16" strokeWidth={1.5}
              style={{ filter: glow ? `drop-shadow(0 0 ${10 * glow}px rgba(${glowC},0.95))` : undefined }} />
          ))}
        </g>
      )}
    </g>
  );
};
const WateringCan: React.FC<{ hand: number[]; tilt: number }> = ({ hand, tilt }) => (
  <g transform={`rotate(${tilt} ${hand[0]} ${hand[1]})`}>
    <rect x={hand[0] + 2} y={hand[1] - 10} width={38} height={26} rx={5} fill="#8fa1ad" stroke="#33414a" strokeWidth={2} />
    <line x1={hand[0] + 38} y1={hand[1] - 2} x2={hand[0] + 62} y2={hand[1] - 16} stroke="#8fa1ad" strokeWidth={5} strokeLinecap="round" />
  </g>
);
const SeedRow: React.FC<{ k: number; t: number; ground: number; glow: number; after: boolean }> = ({ k, t, ground, glow, after }) => {
  const scale = 0.5, PX = 600, HX = 440;
  const c = (t % 72) / 72, pour = c > 0.3 && c < 0.8 ? Math.sin(((c - 0.3) / 0.5) * Math.PI) : 0;
  const tree = k === 3;
  const v = after && tree ? Math.min(1, glow * 1.4) : 0;
  const pose: Pose = tree
    ? { x: HX, y: standY(ground, scale), scale, torso: -4, head: -18, armF: [lerp(60, 150, v), 10], armB: [lerp(-10, -150, v), -8] }
    : { x: HX, y: standY(ground, scale), scale, torso: 6 + pour * 6, head: 10, armF: [70 + pour * 16, -6], armB: [-6, 18] };
  const j = joints(pose);
  const spout = [j.aF.h[0] + 62, j.aF.h[1] - 16 + pour * 30];
  return (
    <g>
      <Plant k={k} x={PX} ground={ground} t={t} glow={glow} />
      <Stickman pose={pose} groundY={ground} hand={tree ? undefined : () => <WateringCan hand={j.aF.h} tilt={pour * 34} />} />
      {!tree && pour > 0.2 && [0, 1, 2, 3].map((i) => {
        const d = ((t * 3 + i * 14) % 56) / 56;
        return <circle key={i} cx={spout[0] + 6 + d * 20} cy={spout[1] + d * (ground - spout[1] - 8)} r={3} fill="#9fd3ff" opacity={0.85 * (1 - d * 0.5)} />;
      })}
    </g>
  );
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const TimelineEvolutionScene: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const f = useCurrentFrame();
  const b = viralBeats(video);
  const after = f >= b.payoffStart;
  const seed = metaphorFor(video) === "seed-growth";
  const reveals = rowRevealFrames(video);
  const labels = video.rows ?? DEFAULT_ROWS;
  const glow = after ? Math.min(1, (f - b.payoffStart) / 14) : 0;
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <RigDefs />
      {labels.slice(0, 4).map((lab, k) => {
        const top = ROW_TOP + k * ROW_H, ground = top + ROW_GROUND;
        const tr = f - reveals[k];
        if (tr < 0) return <line key={k} x1={110} y1={top} x2={970} y2={top} stroke="#fff" strokeWidth={2} opacity={0.25} />;
        const inK = k === 0 ? 1 : interpolate(tr, [0, 10], [0, 1], { extrapolateRight: "clamp" }); // row 0: visible on frame 0
        return (
          <g key={k} opacity={inK} transform={`translate(${(1 - inK) * 120} 0)`}>
            <line x1={110} y1={top} x2={970} y2={top} stroke="#fff" strokeWidth={2} opacity={0.6} />
            <Spotlight cx={560} top={top + 16} ground={ground} id={`r${k}`} spread={360} power={0.55 + k * 0.12 + (after && k === 3 ? 0.5 : 0)} cord={0} poolRy={20} />
            <Ground y={ground} id={`r${k}`} x1={110} x2={970} />
            <Label text={lab} x={170} y={top + 38} size={26} anchor="start" tracking={0.28} maxWidth={330} />
            {seed ? <SeedRow k={k} t={tr} ground={ground} glow={k === 3 ? glow : 0} after={after} /> : <RollingRow k={k} t={tr} ground={ground} glow={after && k === 3} />}
          </g>
        );
      })}
      <line x1={110} y1={ROW_TOP + 4 * ROW_H} x2={970} y2={ROW_TOP + 4 * ROW_H} stroke="#fff" strokeWidth={2} opacity={0.6} />
    </svg>
  );
};
