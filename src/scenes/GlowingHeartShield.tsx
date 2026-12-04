import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { DrawPath, SketchCanvas } from "../components/Draw";

const SHIELD = "M 500 190 C 600 240, 700 252, 785 242 C 795 520, 705 725, 500 850 C 295 725, 205 520, 215 242 C 300 252, 400 240, 500 190 Z";
const HEART = "M 500 650 C 380 570, 335 488, 378 424 C 420 362, 492 382, 500 446 C 508 382, 580 362, 622 424 C 665 488, 620 570, 500 650 Z";

// A shield draws around a heart; the heart starts to glow and pulse; small sparks radiate.
export const GlowingHeartShield: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const glowStart = Math.round(dur * 0.45);
  const g = interpolate(f, [glowStart, glowStart + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pulse = 1 + g * 0.04 * Math.sin((f - glowStart) / 5);
  return (
    <SketchCanvas>
      <DrawPath d={SHIELD} start={0} dur={34} width={6} />
      <DrawPath d="M 500 236 C 585 278, 670 290, 742 284 C 748 515, 668 700, 500 805" start={16} dur={26} width={3} opacity={0.45} />
      <g transform={`translate(500 520) scale(${pulse}) translate(-500 -520)`} filter={g > 0 ? "url(#glow)" : undefined}>
        <DrawPath d={HEART} start={20} dur={28} width={6} fill={`rgba(244,244,240,${0.16 * g})`} />
      </g>
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const r0 = 400, r1 = 450;
        return (
          <DrawPath
            key={i}
            d={`M ${500 + Math.cos(a) * r0} ${520 + Math.sin(a) * r0} L ${500 + Math.cos(a) * r1} ${520 + Math.sin(a) * r1}`}
            start={glowStart + 6 + i * 2}
            dur={10}
            width={4}
            opacity={0.6 * g}
          />
        );
      })}
    </SketchCanvas>
  );
};
