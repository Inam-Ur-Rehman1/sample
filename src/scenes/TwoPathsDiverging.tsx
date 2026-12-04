import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { DrawPath, SketchCanvas, circlePath } from "../components/Draw";
import { COLORS } from "../config";

// A road splits in two. A small figure stands at the fork. One path dims, one glows.
export const TwoPathsDiverging: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const choose = interpolate(f, [dur * 0.55, dur * 0.85], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const sway = Math.sin(f / 14) * 2;
  return (
    <SketchCanvas>
      <DrawPath d="M 60 560 C 300 548, 700 572, 940 556" start={0} dur={22} width={4} opacity={0.7} />
      <DrawPath d={circlePath(500, 330, 70)} start={6} dur={26} width={4} opacity={0.55} />
      {/* trunk */}
      <DrawPath d="M 430 990 C 450 900, 480 840, 492 760" start={10} dur={22} />
      <DrawPath d="M 590 990 C 560 900, 530 840, 512 760" start={12} dur={22} />
      {/* left path (fades) */}
      <g opacity={1 - choose * 0.7}>
        <DrawPath d="M 492 760 C 430 690, 330 630, 200 575" start={30} dur={24} />
        <DrawPath d="M 470 790 C 400 715, 300 650, 160 585" start={32} dur={24} opacity={0.6} />
      </g>
      {/* right path (glows) */}
      <g filter={choose > 0.05 ? "url(#glow)" : undefined} opacity={0.75 + choose * 0.25}>
        <DrawPath d="M 512 760 C 580 690, 680 630, 800 575" start={30} dur={24} width={5 + choose * 2} />
        <DrawPath d="M 535 790 C 610 715, 710 650, 845 585" start={32} dur={24} opacity={0.6} />
      </g>
      {/* figure */}
      <g transform={`translate(${sway} 0)`}>
        <DrawPath d={circlePath(502, 676, 16)} start={44} dur={12} width={4} />
        <DrawPath d="M 502 692 L 502 742 M 502 742 L 490 772 M 502 742 L 514 772 M 502 706 L 486 728 M 502 706 L 518 728" start={48} dur={16} width={4} />
      </g>
      {/* stars */}
      {[[180, 220], [820, 180], [700, 120], [260, 120], [880, 330]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3} fill={COLORS.ink} opacity={0.25 + 0.35 * Math.abs(Math.sin((f + i * 17) / 18))} />
      ))}
    </SketchCanvas>
  );
};
