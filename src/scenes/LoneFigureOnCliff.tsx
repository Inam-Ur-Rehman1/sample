import React from "react";
import { useCurrentFrame } from "remotion";
import { DrawPath, SketchCanvas, circlePath } from "../components/Draw";

// A small figure at a cliff edge, a big moon, a slow sea, birds passing.
export const LoneFigureOnCliff: React.FC<{ dur: number }> = () => {
  const f = useCurrentFrame();
  const wave = (y: number, ph: number) => {
    let d = `M 520 ${y}`;
    for (let x = 520; x <= 980; x += 40) d += ` Q ${x + 20} ${y + Math.sin((x + f * 2 + ph) / 40) * 8 - 6} ${x + 40} ${y}`;
    return d;
  };
  const birdX = (f * 2.2) % 1200 - 150;
  const coat = Math.sin(f / 8) * 4;
  return (
    <SketchCanvas>
      <DrawPath d={circlePath(740, 300, 95)} start={0} dur={28} width={4} opacity={0.75} />
      <DrawPath d="M 690 230 C 660 280, 668 350, 712 385" start={18} dur={16} width={3} opacity={0.4} />
      <DrawPath d="M 40 640 C 200 628, 380 618, 520 640 C 545 700, 530 770, 560 830 C 585 890, 562 950, 585 1000" start={6} dur={32} width={5} />
      <DrawPath d="M 80 700 C 200 700, 300 690, 420 705 M 120 780 C 230 772, 330 780, 470 790" start={24} dur={20} width={3} opacity={0.4} />
      {f > 26 && <path d={wave(860, 0)} fill="none" stroke="#F4F4F0" strokeWidth={3} opacity={0.55} strokeLinecap="round" />}
      {f > 30 && <path d={wave(905, 60)} fill="none" stroke="#F4F4F0" strokeWidth={3} opacity={0.3} strokeLinecap="round" />}
      {/* figure at the edge */}
      <DrawPath d={circlePath(470, 548, 15)} start={34} dur={12} width={4} />
      <DrawPath d={`M 470 563 L 470 610 M 470 610 L 461 638 M 470 610 L 479 638 M 470 576 L ${452 + coat} 598 M 470 576 L ${488 + coat} 598`} start={38} dur={16} width={4} />
      <DrawPath d={`M 470 568 C ${480 + coat} 580, ${492 + coat * 1.5} 596, ${500 + coat * 2} 612`} start={46} dur={12} width={3} opacity={0.6} />
      {/* birds */}
      {[0, 60, 110].map((o, i) => (
        <path
          key={i}
          d={`M ${birdX + o} ${200 + i * 26} q 12 -12 24 0 q 12 -12 24 0`}
          fill="none"
          stroke="#F4F4F0"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={0.55}
          transform={`translate(0 ${Math.sin((f + o) / 9) * 6})`}
        />
      ))}
    </SketchCanvas>
  );
};
