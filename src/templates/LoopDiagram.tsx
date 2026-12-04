import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { Caption, MicroLabel, type SceneProps } from "./common";

// Circular psychology cycle. Diagram never fades; the last frame equals frame 1 → seamless loop.
export const LoopScene: React.FC<SceneProps> = ({ video, scene, index, starts, sceneStart, totalFrames, dur }) => {
  const f = useCurrentFrame();
  const g = sceneStart + f;
  const n = video.scenes.length;
  const cx = 540, cy = 760, r = 300;
  const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const pos = (a: number, rr = r) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  // active node: this scene; in the last 10 frames hand back to node 0 (matches frame 1)
  const handBack = index === n - 1 ? interpolate(f, [dur - 10, dur - 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const level = (k: number) => (k === index ? 1 - handBack : 0) + (k === 0 && index === n - 1 ? handBack : 0);
  const dotA = -Math.PI / 2 + (g / totalFrames) * Math.PI * 2; // one full revolution over the video
  const [dx, dy] = pos(dotA);
  const seed = Math.floor(g / 4) % 6;
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <filter id={`lb-${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="2" seed={seed} result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale={3} xChannelSelector="R" yChannelSelector="G" /></filter>
          <filter id="lglow" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1480" height="2320"><feGaussianBlur stdDeviation="10" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10" fill="none" stroke={COLORS.ink} strokeWidth={1.6} /></marker>
        </defs>
        <g filter={`url(#lb-${seed})`}>
          {Array.from({ length: n }).map((_, k) => {
            const a0 = ang(k) + 0.24, a1 = ang(k + 1) - 0.24;
            const [x0, y0] = pos(a0), [x1, y1] = pos(a1);
            const lit = Math.max(level(k), 0);
            return <path key={k} d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`} fill="none" stroke={COLORS.ink} strokeWidth={4} strokeLinecap="round" opacity={0.28 + lit * 0.6} markerEnd="url(#arrow)" />;
          })}
          {Array.from({ length: n }).map((_, k) => {
            const [x, y] = pos(ang(k));
            const L = level(k);
            return (
              <g key={k} filter={L > 0.3 ? "url(#lglow)" : undefined}>
                <circle cx={x} cy={y} r={20} fill={COLORS.bg} stroke={COLORS.ink} strokeWidth={4} opacity={0.45 + L * 0.55} />
                <circle cx={x} cy={y} r={11 * L} fill={COLORS.ink} />
              </g>
            );
          })}
        </g>
        <circle cx={dx} cy={dy} r={7} fill={COLORS.ink} opacity={0.9} filter="url(#lglow)" />
      </svg>
      {video.scenes.map((s, k) => {
        const a = ang(k);
        const [x0, y] = pos(a, r + 70);
        const x = x0 + Math.cos(a) * 110; // push side labels away from the circle
        return (
          <MicroLabel key={k} x={x} y={y - 18} w={300} size={28} opacity={0.4 + level(k) * 0.6}>
            {s.node ?? `step ${k + 1}`}
          </MicroLabel>
        );
      })}
      <div style={{ position: "absolute", top: 1240, width: 1080, opacity: interpolate(f, [dur - 10, dur - 2], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        <Caption scene={scene} starts={starts} top={0} size={68} />
      </div>
    </AbsoluteFill>
  );
};
