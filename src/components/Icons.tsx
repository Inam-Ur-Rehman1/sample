import React from "react";
import { DrawPath, circlePath } from "./Draw";

// Small hand-drawn icons (200×200 grid). Each is a list of strokes drawn in order.
const c = circlePath;
export const ICON_PATHS: Record<string, string[]> = {
  phone: ["M 72 28 H 128 Q 140 28 140 40 V 160 Q 140 172 128 172 H 72 Q 60 172 60 160 V 40 Q 60 28 72 28 Z", "M 62 48 H 138 M 62 140 H 138", "M 92 156 H 108"],
  "battery-low": ["M 36 70 H 152 V 130 H 36 Z", "M 152 88 H 164 V 112 H 152", "M 48 82 V 118 M 58 82 V 118"],
  "smile-mask": [c(100, 100, 62), "M 74 86 Q 82 76 90 86 M 110 86 Q 118 76 126 86", "M 70 116 Q 100 146 130 116", "M 84 96 Q 77 110 84 116 Q 91 110 84 96"],
  bed: ["M 26 140 H 174 M 26 140 V 78 M 174 140 V 110 H 26", "M 36 108 Q 52 92 72 108", "M 78 110 Q 125 88 170 110", "M 26 140 V 156 M 174 140 V 156"],
  "closed-door": ["M 62 36 H 138 V 170 H 62 Z", c(124, 106, 4), "M 36 170 H 164", "M 72 48 H 128 V 100 H 72 Z"],
  "message-bubble": ["M 44 48 H 156 Q 168 48 168 60 V 116 Q 168 128 156 128 H 88 L 62 150 V 128 H 44 Q 32 128 32 116 V 60 Q 32 48 44 48 Z", "M 56 76 H 144 M 56 98 H 116"],
  eye: ["M 26 100 Q 100 32 174 100 Q 100 168 26 100 Z", c(100, 100, 20), c(100, 100, 6)],
  "cloud-rain": ["M 60 110 Q 34 110 40 88 Q 42 66 68 70 Q 78 44 108 50 Q 134 54 136 78 Q 162 76 162 98 Q 162 112 146 112 Z", "M 70 128 L 64 148 M 100 128 L 94 148 M 130 128 L 124 148"],
  "cracked-heart": ["M 100 160 Q 44 122 40 86 Q 38 56 66 52 Q 88 50 100 74 Q 112 50 134 52 Q 162 56 160 86 Q 156 122 100 160 Z", "M 100 74 L 92 96 L 106 112 L 94 132 L 100 160"],
  moon: ["M 122 40 A 62 62 0 1 0 162 140 A 50 50 0 1 1 122 40 Z", "M 60 54 L 62 62 M 50 120 L 52 126"],
  shield: ["M 100 34 Q 128 48 160 46 Q 162 110 100 166 Q 38 110 40 46 Q 72 48 100 34 Z", "M 100 70 Q 82 54 72 72 Q 66 90 100 116 Q 134 90 128 72 Q 118 54 100 70 Z"],
  "two-people-apart": [c(52, 66, 13), "M 52 79 V 124 M 52 124 L 42 150 M 52 124 L 62 150 M 52 94 L 38 114 M 52 94 L 66 114", c(148, 66, 13), "M 148 79 V 124 M 148 124 L 138 150 M 148 124 L 158 150 M 148 94 L 134 114 M 148 94 L 162 114", "M 76 106 H 86 M 96 106 H 106 M 116 106 H 126"],
  clock: [c(100, 100, 64), "M 100 100 V 60 M 100 100 L 128 116", "M 100 44 V 50 M 156 100 H 150 M 100 156 V 150 M 44 100 H 50"],
};

export const DrawIcon: React.FC<{ name: string; x: number; y: number; size: number; start?: number; opacity?: number; width?: number }> = ({
  name, x, y, size, start = 0, opacity = 1, width = 6,
}) => {
  const strokes = ICON_PATHS[name] ?? ICON_PATHS["eye"];
  const s = size / 200;
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} opacity={opacity}>
      {strokes.map((d, i) => (
        <DrawPath key={i} d={d} start={start + i * 9} dur={20} width={width / s} />
      ))}
    </g>
  );
};
