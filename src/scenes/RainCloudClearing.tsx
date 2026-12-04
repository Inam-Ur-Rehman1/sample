import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { DrawPath, SketchCanvas, circlePath } from "../components/Draw";

const CLOUD =
  "M 300 420 C 250 420, 232 372, 268 342 C 255 288, 318 258, 360 282 C 382 222, 476 212, 506 266 C 538 236, 610 246, 620 298 C 672 296, 702 348, 672 388 C 694 418, 662 440, 630 436 L 320 438 C 300 438, 290 428, 300 420 Z";

// Rain falls from a heavy cloud; the cloud drifts away, the sun appears, a small sprout grows.
export const RainCloudClearing: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const clear = interpolate(f, [dur * 0.45, dur * 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const rainOpacity = 1 - clear;
  const sunStart = Math.round(dur * 0.5);
  return (
    <SketchCanvas>
      {/* sun (appears behind as cloud leaves) */}
      <g opacity={clear} filter="url(#glow)">
        <DrawPath d={circlePath(560, 330, 80)} start={sunStart} dur={20} width={5} />
        {Array.from({ length: 10 }).map((_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <DrawPath key={i} d={`M ${560 + Math.cos(a) * 110} ${330 + Math.sin(a) * 110} L ${560 + Math.cos(a) * 150} ${330 + Math.sin(a) * 150}`} start={sunStart + 8 + i} dur={10} width={4} />
          );
        })}
      </g>
      {/* cloud drifting away */}
      <g transform={`translate(${-clear * 520} ${-clear * 40})`} opacity={1 - clear * 0.85}>
        <DrawPath d={CLOUD} start={0} dur={30} width={5} />
      </g>
      {/* rain */}
      <g opacity={rainOpacity}>
        {Array.from({ length: 16 }).map((_, i) => {
          const x = 300 + (i * 23) % 360 + (i % 3) * 7;
          const y = 470 + ((f * 9 + i * 53) % 330);
          return f > 20 ? <line key={i} x1={x} y1={y} x2={x - 8} y2={y + 34} stroke={COLORS.ink} strokeWidth={3} strokeLinecap="round" opacity={0.65} /> : null;
        })}
      </g>
      {/* ground + sprout */}
      <DrawPath d="M 160 860 C 380 850, 620 868, 840 856" start={8} dur={22} width={4} opacity={0.7} />
      <DrawPath d="M 500 858 C 498 820, 505 790, 500 760" start={Math.round(dur * 0.62)} dur={16} width={4} />
      <DrawPath d="M 500 795 C 470 770, 445 775, 430 790 C 455 805, 480 805, 500 795" start={Math.round(dur * 0.7)} dur={14} width={4} />
      <DrawPath d="M 501 775 C 530 748, 560 752, 574 768 C 550 785, 522 786, 501 775" start={Math.round(dur * 0.74)} dur={14} width={4} />
    </SketchCanvas>
  );
};
