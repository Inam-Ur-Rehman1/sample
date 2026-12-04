import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { DrawPath, SketchCanvas, rand } from "../components/Draw";

// An hourglass cracks; sand leaks out through the break and drifts away.
export const BrokenHourglass: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const crackAt = Math.round(dur * 0.42);
  const R = rand(3);
  const grains = Array.from({ length: 34 }).map(() => [R(), R(), R()]);
  const tilt = interpolate(f, [crackAt, crackAt + 6, crackAt + 12], [0, -2.5, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <SketchCanvas>
      <g transform={`rotate(${tilt} 500 520)`}>
        <DrawPath d="M 320 210 L 680 210 M 320 830 L 680 830" start={0} dur={18} width={6} />
        <DrawPath d="M 372 222 C 372 380, 482 450, 492 520 C 482 590, 372 660, 372 818" start={8} dur={26} />
        <DrawPath d="M 628 222 C 628 380, 518 450, 508 520 C 518 590, 628 660, 628 818" start={8} dur={26} />
        {/* sand piles */}
        <DrawPath d="M 410 330 C 450 360, 550 360, 590 330" start={30} dur={14} width={3} opacity={0.7} />
        <DrawPath d="M 400 818 C 440 760, 560 760, 600 818" start={34} dur={14} width={3} opacity={0.7} />
        {/* crack */}
        <DrawPath d="M 560 600 L 592 638 L 570 668 L 612 716 L 596 760" start={crackAt} dur={8} width={4} />
        <DrawPath d="M 592 638 L 628 630 M 612 716 L 640 728" start={crackAt + 4} dur={8} width={3} opacity={0.7} />
      </g>
      {/* falling grains through the neck */}
      {f > 36 &&
        Array.from({ length: 10 }).map((_, i) => {
          const y = 525 + ((f * 7 + i * 29) % 230);
          return <circle key={i} cx={500 + Math.sin(i) * 3} cy={y} r={3.2} fill={COLORS.ink} opacity={0.8} />;
        })}
      {/* grains escaping through the crack */}
      {f > crackAt &&
        grains.map(([a, b, c], i) => {
          const t = ((f - crackAt) / 30 + a) % 1.6;
          const x = 600 + t * (120 + b * 220);
          const y = 680 + t * t * (180 + c * 120) - t * 40;
          return <circle key={i} cx={x} cy={y} r={2.5 + c * 2} fill={COLORS.ink} opacity={Math.max(0, 0.85 - t * 0.5)} />;
        })}
    </SketchCanvas>
  );
};
