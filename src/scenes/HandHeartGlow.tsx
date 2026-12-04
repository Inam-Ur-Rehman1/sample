import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { DrawPath, SketchCanvas } from "../components/Draw";

const L = [
  "M 300 960 C 290 870, 262 780, 282 700 C 292 660, 322 640, 352 648", // outer edge of the hand
  "M 352 648 Q 372 622, 394 650 Q 414 626, 436 656 Q 454 634, 474 666 Q 490 652, 500 682", // fingertips along the rim
  "M 500 682 C 472 770, 432 840, 418 960", // inner palm edge down to the wrist
  "M 312 790 C 344 754, 392 744, 430 760", // thumb
];
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${1000 - Number(x)} ${y}`);
const R = L.map(mirror);
const HEART = "M 500 600 C 420 548, 392 492, 420 450 C 448 410, 494 424, 500 466 C 506 424, 552 410, 580 450 C 608 492, 580 548, 500 600 Z";

// Two minimalist line-art hands cup a softly pulsing, glowing heart.
export const HandHeartGlow: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const heartStart = Math.round(dur * 0.3);
  const glow = interpolate(f, [heartStart + 20, heartStart + 36], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pulse = 1 + glow * 0.05 * Math.sin((f - heartStart) / 6);
  return (
    <SketchCanvas>
      <defs>
        <radialGradient id="warm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={COLORS.ink} stopOpacity={0.22} />
          <stop offset="100%" stopColor={COLORS.ink} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={500} cy={520} r={260 * pulse} fill="url(#warm)" opacity={glow} />
      {L.map((d, i) => <DrawPath key={`l${i}`} d={d} start={i * 8} dur={22} width={5} />)}
      {R.map((d, i) => <DrawPath key={`r${i}`} d={d} start={4 + i * 8} dur={22} width={5} />)}
      <g transform={`translate(500 512) scale(${pulse}) translate(-500 -512)`} filter={glow > 0.05 ? "url(#glow)" : undefined}>
        <DrawPath d={HEART} start={heartStart} dur={26} width={6} fill={`rgba(244,244,240,${0.14 * glow})`} />
      </g>
      {Array.from({ length: 6 }).map((_, i) => {
        const a = -Math.PI / 2 + (i - 2.5) * 0.42;
        return (
          <DrawPath key={i} d={`M ${500 + Math.cos(a) * 200} ${512 + Math.sin(a) * 200} L ${500 + Math.cos(a) * 240} ${512 + Math.sin(a) * 240}`} start={heartStart + 30 + i * 2} dur={10} width={3.5} opacity={0.55 * glow} />
        );
      })}
    </SketchCanvas>
  );
};
