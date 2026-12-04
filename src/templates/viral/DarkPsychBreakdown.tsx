import React from "react";
import { useCurrentFrame } from "remotion";
import { Ground, Label, Spotlight, usePalette } from "./stage";
import { ease, lerp } from "./parts";
import { RigDefs, Stickman, joints, standY, walk, type Pose } from "./rig";
import { viralBeats } from "./beats";
import { SPLIT, metaphorFor } from "./layout";
import { voFor } from "../../timing";
import type { VideoSpec } from "../../types";

const TOP_G = SPLIT.topGround, BOT_G = SPLIT.botGround, BAR_T = SPLIT.barTop, BAR_B = SPLIT.barBot;
export const tacticFor = (v: VideoSpec) =>
  v.tactic ?? (/silen|ignor|cold/i.test(v.title ?? "") ? "silence" : /urgen|rush|pressure|now|deadline|scarc/i.test(v.title ?? "") ? "pressure" : "loom");
// frame where the calm counter-move starts (55 % into the contrast beat)
export const counterFrame = (video: VideoSpec) => {
  const b = viralBeats(video); const vo = voFor(video, 1);
  return b.starts[1] + Math.round((vo ? vo.duration * 30 : b.fr[1]) * 0.55);
};

const ControlBar: React.FC<{ hand: number[]; angle: number }> = ({ hand, angle }) => (
  <g transform={`rotate(${angle} ${hand[0]} ${hand[1] + 18})`}>
    <rect x={hand[0] - 78} y={hand[1] + 12} width={156} height={12} rx={4} fill="#8b6a45" stroke="#3b2a19" strokeWidth={2} />
    <rect x={hand[0] - 6} y={hand[1] - 22} width={12} height={58} rx={4} fill="#7a5c3b" stroke="#3b2a19" strokeWidth={2} />
  </g>
);

export const DarkPsychScene: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const f = useCurrentFrame();
  const glowC = usePalette();
  const b = viralBeats(video);
  const after = f >= b.payoffStart, ta = f - b.payoffStart;
  const cf = counterFrame(video), calmK = ease((f - cf) / 18);
  const puppet = metaphorFor(video) === "puppet-strings";
  const tactic = tacticFor(video);
  const steps = ["THE TACTIC", "WHY IT WORKS", "THE COUNTER-MOVE"];
  const step = f >= cf ? 2 : f >= b.starts[1] ? 1 : 0;
  const shrink = after ? ease(ta / 20) : 0;
  const osc = Math.sin(f / 3);
  // ── top: the manipulator under crimson light
  let mPose: Pose;
  const rock = puppet ? (after ? 0 : 18 * Math.sin(f / 9)) : 0;
  if (puppet) {
    const s = 0.95 * (1 - shrink * 0.18);
    mPose = { x: 520, y: standY(TOP_G, s), scale: s, facing: 1, torso: 8, head: 10, armF: [after ? 40 : 128 + rock * 0.3, after ? 30 : -20], armB: [after ? 30 : 120 - rock * 0.3, after ? 40 : -14] };
  } else {
    const ts = (tactic === "loom" ? 1.05 : 0.95) * (1 - shrink * 0.22);
    const glanceBack = tactic === "silence" && f % 120 > 96;
    mPose = tactic === "silence"
      ? { x: 560, y: standY(TOP_G, ts), scale: ts, facing: glanceBack ? 1 : -1, torso: 4, head: 16, armF: [34, 128], armB: [30, 132] }
      : tactic === "pressure"
        ? { x: 480, y: standY(TOP_G, ts), scale: ts, facing: 1, torso: 18, head: -6, armF: [lerp(96, 104, (osc + 1) / 2), -4], armB: [40, 110 + osc * 6] }
        : { x: 520, y: standY(TOP_G, ts), scale: ts, facing: 1, torso: 22 + osc * 3, head: -4, armF: [118, -10], armB: [-118, 10] };
  }
  const mj = joints(mPose);
  // ── bottom: the calm response
  const cs = 0.9;
  const chasing = f < cf;
  let cPose: Pose;
  if (puppet) {
    const jerk = Math.sin(f / 9), chop = f >= cf - 8 && f < cf + 6 ? ease((f - (cf - 8)) / 10) : f >= cf + 6 ? 1 : 0;
    cPose = chasing && f < cf - 8
      ? { x: 540, y: standY(BOT_G, cs) - 12 - 6 * Math.abs(jerk), scale: cs, facing: 1, torso: 4 * jerk, head: 14 - 10 * jerk, armF: [110 + 40 * jerk, -10], armB: [110 - 40 * jerk, -10], legF: [18 + 14 * jerk, 30], legB: [-10 - 12 * jerk, 34] }
      : after || chop >= 1
        ? { x: lerp(540, 560, calmK), y: standY(BOT_G, cs), scale: cs, facing: 1, torso: -3, head: -4, armF: [10, 10], armB: [-10, 10] }
        : { x: 540, y: standY(BOT_G, cs) - 12 * (1 - chop), scale: cs, facing: 1, torso: 6 - 10 * chop, head: 4, armF: [lerp(150, 52, chop), 4], armB: [lerp(90, -10, chop), 10] };
  } else {
    const walkPh = (f - cf) / 7;
    cPose = after
      ? { x: lerp(560, 600, shrink), y: standY(BOT_G, cs), scale: cs, facing: 1, torso: -3, head: -4, armF: [10, 10], armB: [-10, 10] }
      : chasing
        ? { x: 540, y: standY(BOT_G, cs), scale: cs, facing: -1, torso: 20 + osc * 2, head: -18, armF: [150 + osc * 6, 10], armB: [30, 30], legF: [18, 6], legB: [-14, 8] }
        : tactic === "pressure"
          ? { x: 560, y: standY(BOT_G, cs), scale: cs, facing: -1, torso: -2, head: -2, armF: [lerp(150, 98, calmK), -12], armB: [-6, 12] }
          : { x: 560, y: standY(BOT_G, cs), scale: cs, facing: 1, torso: 2, head: -2, ...walk(walkPh, 0.7) };
  }
  const cj = joints(cPose);
  const lineSnap = f >= cf ? Math.min(1, (f - cf) / 14) : 0;
  const tension = !after && step < 2 ? 1 : 1 - lineSnap;
  // puppet strings: bar ends + centre → puppet hands + head; they snap at the counter-move
  const rad = (rock * Math.PI) / 180, hx = mj.aF.h[0], hy = mj.aF.h[1] + 18;
  const barPts = [[hx - 76 * Math.cos(rad), hy - 76 * Math.sin(rad)], [hx, hy], [hx + 76 * Math.cos(rad), hy + 76 * Math.sin(rad)]];
  const targets = [cj.aB.h, cj.head, cj.aF.h];
  const CUT = 1110, snapT = f >= cf ? Math.min(1, (f - cf) / 16) : 0;
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <RigDefs />
      <defs>
        <radialGradient id="crim" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="rgb(200,20,50)" stopOpacity="0.28" /><stop offset="1" stopColor="rgb(200,20,50)" stopOpacity="0" /></radialGradient>
        <filter id="strGlow" x="-20%" y="-5%" width="140%" height="110%" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      {/* top: manipulator */}
      <ellipse cx={540} cy={612} rx={430} ry={210} fill="url(#crim)" opacity={after ? 0.4 : 0.9} />
      <Spotlight cx={540} top={SPLIT.topLamp} ground={TOP_G} id="mt" spread={280} power={after ? 0.45 : 0.9} cord={14} />
      <Ground y={TOP_G} id="mt" />
      {!puppet && tactic === "pressure" && (
        <g opacity={after ? 0.35 : 0.85}>
          <circle cx={790} cy={560} r={78} fill="none" stroke="#e8e8e8" strokeWidth={6} />
          {Array.from({ length: 12 }).map((_, i) => { const a = (i / 12) * Math.PI * 2; return <line key={i} x1={790 + Math.cos(a) * 64} y1={560 + Math.sin(a) * 64} x2={790 + Math.cos(a) * 74} y2={560 + Math.sin(a) * 74} stroke="#ddd" strokeWidth={4} />; })}
          {(() => { const a = ((after ? b.payoffStart + ta * 0.15 : f) / 30) * Math.PI * 2 * (after ? 0.2 : 1.6); return <line x1={790} y1={560} x2={790 + Math.sin(a) * 58} y2={560 - Math.cos(a) * 58} stroke="#ff4d6a" strokeWidth={5} strokeLinecap="round" />; })()}
          <circle cx={790} cy={560} r={7} fill="#fff" />
        </g>
      )}
      {!puppet && tactic === "silence" && !after && (
        <g>
          {[0, 1, 2].map((i) => <circle key={i} cx={mj.head[0] - 92 + i * 24} cy={mj.head[1] - 34} r={7} fill="#fff" opacity={0.25 + 0.6 * Math.max(0, Math.sin(f / 8 - i * 0.9))} />)}
          <rect x={470} y={TOP_G - 8} width={46} height={8} rx={2} fill="#3d3f44" />
        </g>
      )}
      {!puppet && tactic === "loom" && <ellipse cx={mj.hip[0] + 40} cy={TOP_G + 4} rx={200 * mPose.scale!} ry={20} fill="#000" opacity={0.6} />}
      <Stickman pose={mPose} groundY={TOP_G} dim={after ? 0.55 : 1} hand={puppet ? () => <ControlBar hand={mj.aF.h} angle={rock} /> : undefined} />
      {/* tension line (tension-line) / glowing strings (puppet-strings) — drawn under the centre-bar text */}
      {!puppet && tension > 0.01 && (
        <path d={`M ${cj.aF.h[0]} ${cj.aF.h[1]} C ${cj.aF.h[0] - 40} ${BAR_B}, ${mj.hip[0] + 30} ${BAR_T}, ${mj.hip[0]} ${mj.hip[1] + 30}`} opacity={0.75 * tension}
          fill="none" stroke="#ff3355" strokeWidth={3} strokeDasharray="10 9" strokeDashoffset={-f * 2} transform={lineSnap > 0 ? `translate(0 ${lineSnap * 60})` : undefined} />
      )}
      {puppet && snapT < 1 && (
        <g filter="url(#strGlow)" stroke="rgb(255,90,120)" strokeWidth={2.2} opacity={after ? 0 : 0.95}>
          {barPts.map((bp, i) => {
            const tg = targets[i];
            if (f < cf) return <line key={i} x1={bp[0]} y1={bp[1]} x2={tg[0]} y2={tg[1]} />;
            // snapped: the upper part springs back up to the bar, the lower part drops and fades
            const u = (CUT - bp[1]) / (tg[1] - bp[1]), cx = lerp(bp[0], tg[0], u);
            return (
              <g key={i}>
                <line x1={bp[0]} y1={bp[1]} x2={lerp(cx, bp[0], snapT)} y2={lerp(CUT, bp[1] + 40, snapT)} opacity={1 - snapT * 0.6} />
                <line x1={cx} y1={CUT + snapT * 90} x2={tg[0]} y2={tg[1] + snapT * 30} opacity={1 - snapT} />
              </g>
            );
          })}
        </g>
      )}
      {puppet && f >= cf && f < cf + 10 && barPts.map((bp, i) => {
        const tg = targets[i], u = (CUT - bp[1]) / (tg[1] - bp[1]), cx = lerp(bp[0], tg[0], u), k = (f - cf) / 10;
        return <g key={i} stroke={`rgb(${glowC})`} strokeWidth={3} opacity={1 - k}>{[0, 1, 2, 3, 4].map((r) => { const a = (r / 5) * Math.PI * 2; return <line key={r} x1={cx + Math.cos(a) * 6} y1={CUT + Math.sin(a) * 6} x2={cx + Math.cos(a) * (12 + 22 * k)} y2={CUT + Math.sin(a) * (12 + 22 * k)} />; })}</g>;
      })}
      {/* centre bar: tactic name + step — on black plates, so the strings / tension line pass behind the words (user,
          2026-12-02: red lines through "THE TACTIC" / "YOUR CHOICE" looked unfinished) */}
      <line x1={110} y1={BAR_T} x2={970} y2={BAR_T} stroke="#fff" strokeWidth={3} opacity={0.9} />
      <line x1={110} y1={BAR_B} x2={970} y2={BAR_B} stroke="#fff" strokeWidth={3} opacity={0.9} />
      <Label text={video.title ?? "THE TACTIC"} x={540} y={SPLIT.title} size={44} plate />
      <Label text={steps[step]} x={540} y={SPLIT.day} size={40} tracking={0.25} opacity={1} fill={step === 2 ? `rgb(${glowC})` : "#ff8095"} plate />
      {/* bottom: calm response */}
      <Label text={video.bottom_label ?? "CALM RESPONSE"} x={540} y={SPLIT.botLabel} size={38} opacity={0.85} plate />
      <Spotlight cx={540} top={SPLIT.botLamp} ground={BOT_G} id="cb" spread={320} power={after ? 1.35 : 0.75 + calmK * 0.3} cord={12} poolRy={26} />
      <Ground y={BOT_G} id="cb" />
      {!puppet && !chasing && tactic !== "pressure" && !after && Array.from({ length: 8 }).map((_, i) => (
        <circle key={i} cx={140 + ((((i * 100 - (f - cf) * 2.2) % 800) + 800) % 800)} cy={BOT_G + 10} r={3} fill="#fff" opacity={0.35} />
      ))}
      <Stickman pose={cPose} groundY={BOT_G} />
    </svg>
  );
};
