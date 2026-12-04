import React, { useMemo } from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { DrawPath, SketchCanvas, rand, smoothPath } from "../components/Draw";

const HEAD = "M 380 980 C 385 900, 420 860, 455 845 C 410 815, 392 760, 395 700 C 398 610, 445 560, 500 560 C 555 560, 602 610, 605 700 C 608 760, 590 815, 545 845 C 580 860, 615 900, 620 980";
const SHOULDERS = "M 180 1000 C 230 930, 330 905, 455 890 M 545 890 C 670 905, 770 930, 820 1000";

// A chaotic scribble above a minimalist head slowly unwinds into one calm straight line.
export const OverthinkingTangleToCalm: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const N = 90;
  const tangle = useMemo(() => {
    const R = rand(23); const pts: number[][] = []; let a = 0;
    for (let i = 0; i < N; i++) {
      a += 0.9 + R() * 1.6;
      const rr = 60 + R() * 150, ry = rr * (0.55 + R() * 0.25);
      pts.push([500 + Math.cos(a) * rr * 1.25, 300 + Math.sin(a) * ry]);
    }
    return pts;
  }, []);
  const drawEnd = Math.round(dur * 0.4);
  const u0 = Math.round(dur * 0.48), u1 = Math.round(dur * 0.9);
  const calmY = 300;
  const pts = tangle.map(([x, y], i) => {
    // unwind starts at the left end of the scribble and travels along it
    const delay = (i / N) * (u1 - u0) * 0.45;
    const t = interpolate(f, [u0 + delay, u0 + delay + (u1 - u0) * 0.55], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
    const tx = 230 + (i / (N - 1)) * 540;
    const jitter = f < u0 ? Math.sin((f + i * 7) / 3) * 3 : 0;
    return [x + (tx - x) * t + jitter, y + (calmY - y) * t];
  });
  const calm = interpolate(f, [u1 - 6, u1 + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const d = smoothPath(pts, 0.9);
  return (
    <SketchCanvas>
      <DrawPath d={HEAD} start={0} dur={30} width={5} />
      <DrawPath d={SHOULDERS} start={14} dur={24} width={5} />
      {f < drawEnd ? (
        <DrawPath d={d} start={16} dur={Math.max(20, drawEnd - 16)} width={3} opacity={0.9} />
      ) : (
        <g filter={calm > 0.05 ? "url(#glow)" : undefined}>
          <path d={d} fill="none" stroke={COLORS.ink} strokeWidth={3 + calm * 2} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
        </g>
      )}
      {/* a thin thread from the head to the thought */}
      <DrawPath d="M 500 555 C 498 520, 502 490, 500 460" start={drawEnd} dur={12} width={2.5} opacity={0.35 * (1 - calm)} />
    </SketchCanvas>
  );
};
