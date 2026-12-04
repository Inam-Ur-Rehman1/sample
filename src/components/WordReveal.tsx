import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../config";
import { serif, serifItalic } from "../fonts";

// Smooth word-by-word reveal (fade + rise + de-blur)
export const WordReveal: React.FC<{
  text: string;
  starts: number[]; // frame each word appears
  size?: number;
  emphasis?: string[];
  soft?: boolean; // slower, softer reveal (unsent-note)
  padding?: number;
}> = ({ text, starts, size = 74, emphasis = [], soft = false, padding = 90 }) => {
  const frame = useCurrentFrame();
  const words = text.split(/\s+/).filter(Boolean);
  const emph = emphasis.map((e) => e.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ""));
  return (
    <div
      style={{
        fontFamily: serif,
        fontWeight: 500,
        fontSize: size,
        lineHeight: 1.22,
        color: COLORS.ink,
        textAlign: "center",
        padding: `0 ${padding}px`,
        letterSpacing: 0.3,
        textWrap: "balance",
      }}
    >
      {words.map((w, i) => {
        const f = frame - (starts[i] ?? 0);
        const o = interpolate(f, [0, soft ? 16 : 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const y = interpolate(f, [0, 12], [18, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const blur = interpolate(f, [0, soft ? 16 : 10], [soft ? 9 : 6, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const isEm = emph.includes(w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ""));
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: o,
              transform: `translateY(${y}px)`,
              filter: `blur(${blur}px)`,
              marginRight: "0.26em",
              fontFamily: isEm ? serifItalic : serif,
              fontStyle: isEm ? "italic" : "normal",
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};
