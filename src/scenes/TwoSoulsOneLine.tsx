import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { DrawPath, SketchCanvas, smoothPath } from "../components/Draw";

// Left profile (facing right): baseline → back of neck → around the head → down the face → baseline
const LEFT: number[][] = [
  [80, 880], [190, 878], [282, 872], [290, 790], [282, 718], [238, 640], [230, 552], [254, 462], [324, 402], [398, 394],
  [438, 420], [452, 474], [446, 524], [454, 546], [482, 590], [458, 604], [464, 620], [452, 630], [462, 644],
  [446, 662], [454, 686], [430, 708], [404, 722], [398, 800], [404, 872], [470, 878],
];
const RIGHT = [...LEFT].reverse().map(([x, y]) => [1000 - x, y]).slice(1);
const ONE_LINE = smoothPath([...LEFT, ...RIGHT], 0.85);
const HEART = "M 500 650 C 480 636, 474 620, 484 610 C 492 602, 500 608, 500 616 C 500 608, 508 602, 516 610 C 526 620, 520 636, 500 650 Z";

// Two side-profile faces drawn from one continuous white stroke; a small heart glows between them.
export const TwoSoulsOneLine: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const lineDur = Math.max(40, Math.round(dur * 0.62));
  const glow = interpolate(f, [lineDur + 6, lineDur + 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pulse = 1 + glow * 0.06 * Math.sin((f - lineDur) / 5);
  return (
    <SketchCanvas>
      <DrawPath d={ONE_LINE} start={0} dur={lineDur} width={5} />
      <g transform={`translate(500 628) scale(${pulse * (0.6 + glow * 0.4)}) translate(-500 -628)`} opacity={glow} filter="url(#glow)">
        <path d={HEART} fill={`rgba(244,244,240,0.25)`} stroke={COLORS.ink} strokeWidth={3.5} strokeLinejoin="round" />
      </g>
    </SketchCanvas>
  );
};
