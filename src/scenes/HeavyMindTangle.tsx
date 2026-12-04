import React, { useMemo } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { DrawPath, SketchCanvas, rand } from "../components/Draw";

const HEAD =
  "M 360 940 C 362 860, 345 800, 315 755 C 255 670, 245 565, 290 470 C 345 355, 470 300, 595 322 C 720 345, 790 440, 778 550 C 775 582, 795 604, 808 628 C 815 644, 798 654, 782 658 C 786 684, 778 702, 766 712 C 776 728, 770 748, 750 754 C 740 795, 702 810, 650 805 C 640 838, 640 880, 652 940";

const tangle = (seed: number, n: number, cx: number, cy: number, r: number) => {
  const R = rand(seed);
  let d = `M ${cx} ${cy}`;
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, rr = r * Math.sqrt(R());
    const b = R() * Math.PI * 2, r2 = r * Math.sqrt(R());
    d += ` Q ${(cx + Math.cos(b) * r2).toFixed(1)} ${(cy + Math.sin(b) * r2).toFixed(1)} ${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return d;
};

// A head in profile; a dense scribble knot grows inside, then slowly loosens.
export const HeavyMindTangle: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const knot = useMemo(() => tangle(7, 46, 545, 520, 150), []);
  const knot2 = useMemo(() => tangle(19, 30, 545, 520, 120), []);
  const loosen = interpolate(f, [dur * 0.6, dur], [1, 1.12], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const jitter = Math.sin(f / 3) * (f < dur * 0.6 ? 1.5 : 0);
  return (
    <SketchCanvas>
      <DrawPath d={HEAD} start={0} dur={34} width={5} />
      <g transform={`translate(${545 + jitter} 520) scale(${loosen}) translate(-545 -520)`}>
        <DrawPath d={knot} start={22} dur={Math.max(30, dur * 0.45)} width={3} opacity={0.9} />
        <DrawPath d={knot2} start={34} dur={Math.max(24, dur * 0.4)} width={2} opacity={0.55} />
      </g>
      {/* weight lines above the head */}
      <DrawPath d="M 470 250 L 455 205 M 560 238 L 562 190 M 650 258 L 675 214" start={dur * 0.45} dur={14} width={4} opacity={0.6} />
    </SketchCanvas>
  );
};
