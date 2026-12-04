import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { sans } from "../fonts";

const CRIMSON = "200, 22, 52";

// "PART 01" — glass / obsidian pill with a crisp white border, top-left safe zone
export const EpisodeBadge: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 4, fps, config: { damping: 14, stiffness: 120 } });
  const dot = 0.55 + 0.45 * Math.sin(f / 9);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 160, left: 60, display: "flex", alignItems: "center", gap: 14, padding: "12px 26px 12px 20px",
        borderRadius: 999, border: "2px solid rgba(255,255,255,0.92)", background: "linear-gradient(135deg, rgba(28,28,34,0.72), rgba(8,8,10,0.72))",
        backdropFilter: "blur(10px)", boxShadow: "0 6px 30px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.18)",
        opacity: s, transform: `translateX(${(1 - s) * -40}px)` }}>
        <div style={{ width: 13, height: 13, borderRadius: "50%", background: `rgb(${CRIMSON})`, opacity: dot, boxShadow: `0 0 12px 3px rgba(${CRIMSON},${0.6 * dot})` }} />
        <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 30, letterSpacing: 4, color: "#FFFFFF" }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
};

// Final-1.5 s end card: sharp entrance, crimson/white pulse ("->" renders as "→"). No handle is ever shown.
export const CliffhangerCTA: React.FC<{ text: string }> = ({ text }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const label = text.replace(/->/g, "→");
  const s = spring({ frame: f, fps, config: { damping: 12, stiffness: 200 } });
  const pulse = 0.5 + 0.5 * Math.sin(f / 3.2); // alternates crimson ↔ white glow
  const flash = interpolate(f, [0, 3, 12], [0, 1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* darken the caption zone + subtle crimson edge pulse on the hit */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,10,12,0) 55%, rgba(10,10,12,0.88) 78%, rgba(10,10,12,0.95) 100%)", opacity: Math.min(1, s * 1.5) }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 60% at 50% 50%, rgba(${CRIMSON},0) 55%, rgba(${CRIMSON},0.38) 100%)`, opacity: 0.35 * flash + 0.18 * (1 - pulse) * s }} />
      <AbsoluteFill style={{ background: "#FFFFFF", opacity: 0.1 * flash }} />
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 340 }}>
        <div style={{ opacity: Math.min(1, s * 1.3), transform: `scale(${0.82 + 0.18 * s})`, fontFamily: sans, fontWeight: 700, fontSize: 50, color: "#FFFFFF",
          padding: "20px 40px", borderRadius: 999, border: "2px solid #FFFFFF", background: "rgba(10,10,12,0.78)", letterSpacing: -0.3, textAlign: "center", maxWidth: 940,
          boxShadow: `0 0 ${28 + 26 * pulse}px ${4 + 4 * pulse}px rgba(${CRIMSON},${0.25 + 0.35 * (1 - pulse)}), 0 0 ${18 + 22 * pulse}px rgba(255,255,255,${0.12 + 0.2 * pulse})`,
          textShadow: "0 2px 16px rgba(0,0,0,0.9)" }}>
          {label}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
