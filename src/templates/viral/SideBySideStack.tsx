import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { rand } from "../../components/Draw";
import { sans } from "../../fonts";
import { Ground, Label, Spotlight, usePalette } from "./stage";
import { ease, lerp } from "./parts";
import { RigDefs, Stickman, joints, standY, type Pose } from "./rig";
import { progressAt, viralBeats } from "./beats";
import { HEAD, metaphorFor } from "./layout";
import type { VideoSpec } from "../../types";

export const SBS_GROUND = HEAD.ground, SBS_BLOCKS = 14, BLOCK_H = 50;
const STACK_X = 700, DOER_X = 876, GOAL_Y = SBS_GROUND - SBS_BLOCKS * BLOCK_H; // goal line y 816
const LABEL_Y = 506, LAMP_Y = 532;
const R = rand(31);
const BLOCKS = Array.from({ length: SBS_BLOCKS }).map(() => ({ w: 116 + R() * 46, dx: (R() - 0.5) * 24, rot: (R() - 0.5) * 9, shade: 0.8 + R() * 0.2 }));
const SCALE_BLOCKS = 12;

// frames at which a block lands (thud SFX): one per block, evenly up to the payoff
const landFrames = (video: VideoSpec, n: number) => {
  const b = viralBeats(video);
  return Array.from({ length: n }).map((_, i) => Math.round(((i + 1) / n) * b.payoffStart));
};
export const blockLandFrames = (video: VideoSpec) => landFrames(video, SBS_BLOCKS);
export const stackWorkFrames = (video: VideoSpec, m = metaphorFor(video)): number[] => landFrames(video, m === "balance-scale" ? SCALE_BLOCKS : SBS_BLOCKS);

const Block: React.FC<{ x: number; y: number; w: number; h: number; rot: number; shade: number; polish?: number }> = ({ x, y, w, h, rot, shade, polish = 0 }) => (
  <g transform={`rotate(${rot} ${x} ${y + h / 2})`}>
    <rect x={x - w / 2} y={y} width={w} height={h} rx={4} fill={`rgb(${Math.round(215 * shade)},${Math.round(205 * shade)},${Math.round(188 * shade)})`} stroke="#2e2a25" strokeWidth={2} />
    <rect x={x - w / 2 + 4} y={y + 4} width={w - 8} height={7} rx={3} fill="#fff" opacity={0.25 + polish * 0.5} />
  </g>
);

const Frame: React.FC<{ video: VideoSpec; after: boolean; children: React.ReactNode; divider?: boolean }> = ({ video, after, children, divider = true }) => (
  <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
    <RigDefs />
    <Spotlight cx={320} top={LAMP_Y} ground={SBS_GROUND} id="l" spread={220} power={after ? 0.55 : 0.95} cord={10} poolRy={26} />
    <Spotlight cx={740} top={LAMP_Y} ground={SBS_GROUND} id="r" spread={240} power={after ? 1.3 : 1} cord={10} poolRy={26} />
    {divider && <line x1={540} y1={476} x2={540} y2={1540} stroke="#fff" strokeWidth={3} opacity={0.85} />}
    <Label text={video.left_label ?? "PERFECTIONISM"} x={335} y={LABEL_Y} size={28} tracking={0.24} maxWidth={320} />
    <Label text={video.right_label ?? "CONSISTENCY"} x={745} y={LABEL_Y} size={28} tracking={0.24} maxWidth={320} />
    <Ground y={SBS_GROUND} x1={60} x2={520} id="l" />
    <Ground y={SBS_GROUND} x1={560} x2={1020} id="r" />
    {children}
  </svg>
);

// ── block-stack: polish one block and restart vs. throw imperfect blocks onto a growing tower ────────────────────────
const BlockStack: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const f = useCurrentFrame();
  const b = viralBeats(video);
  const after = f >= b.payoffStart, ta = f - b.payoffStart;
  const lands = blockLandFrames(video);
  const placed = after ? SBS_BLOCKS : lands.filter((t) => t <= f).length;
  const stack = BLOCKS.slice(0, placed).map((bk, i) => <Block key={i} x={STACK_X + bk.dx} y={SBS_GROUND - (i + 1) * BLOCK_H} w={bk.w} h={BLOCK_H - 2} rot={bk.rot} shade={bk.shade} />);
  const next = placed < SBS_BLOCKS && !after ? placed : -1;
  const period = b.payoffStart / SBS_BLOCKS;
  const tIn = next >= 0 ? (f - (next ? lands[next - 1] : 0)) / period : 0; // 0..1 inside the current throw
  const throwT = Math.min(1, Math.max(0, (tIn - 0.55) / 0.45));
  const sc = 0.62;
  const climb = after ? Math.min(1, ta / 16) : 0;
  const rPose: Pose = after
    ? { x: lerp(DOER_X, STACK_X, ease(climb)), y: lerp(standY(SBS_GROUND, sc), standY(GOAL_Y, sc), ease(climb)) - Math.sin(climb * Math.PI) * 40, scale: sc, facing: -1,
        torso: -4, armF: [lerp(40, 150, climb), 6], armB: [lerp(-20, -150, climb), -6] }
    : { x: DOER_X, y: standY(SBS_GROUND, sc), scale: sc, facing: -1, torso: tIn < 0.55 ? lerp(0, -14, tIn / 0.55) : lerp(-14, 18, Math.min(1, throwT * 3)),
        armF: tIn < 0.55 ? [lerp(20, -60, tIn / 0.55), 40] : [lerp(-60, 150, Math.min(1, throwT * 3)), 10], armB: [10, 20], legF: [10, 6], legB: [-10, 6] };
  const rj = joints(rPose);
  let flying: React.ReactNode = null;
  if (next >= 0 && tIn < 0.55) flying = <Block x={rj.aF.h[0]} y={rj.aF.h[1] - 22} w={BLOCKS[next].w * 0.7} h={38} rot={0} shade={BLOCKS[next].shade} />;
  if (next >= 0 && throwT > 0) {
    const sx = rj.aF.h[0], sy = rj.aF.h[1] - 22, ex = STACK_X + BLOCKS[next].dx, ey = SBS_GROUND - (next + 1) * BLOCK_H;
    flying = <Block x={lerp(sx, ex, throwT)} y={lerp(sy, ey, throwT) - Math.sin(throwT * Math.PI) * 120} w={BLOCKS[next].w} h={BLOCK_H - 2}
      rot={BLOCKS[next].rot * throwT + throwT * 30 * (1 - throwT)} shade={BLOCKS[next].shade} />;
  }
  // left: perfectionism polishes, judges, knocks down, restarts
  const C = 150, t = after ? 60 : f % C;
  const count = t < 30 ? 1 : 2;
  const knocked = !after && t >= 112 ? Math.min(1, (t - 112) / 22) : 0;
  const polishing = after || (t > 36 && t < 100);
  const osc = Math.sin(f / 2.2);
  const LX = 170, BX = 330;
  const lPose: Pose = after
    ? { x: LX, y: standY(SBS_GROUND, sc) + 46, scale: sc, torso: 38, head: 20, armF: [30, 90], armB: [20, 100], legF: [70, 110], legB: [60, 100] }
    : { x: LX, y: standY(SBS_GROUND, sc), scale: sc, torso: polishing ? 22 : t > 100 && t < 112 ? -6 : 8, head: t > 100 && t < 112 ? Math.sin(f / 1.5) * 12 : 6,
        armF: polishing ? [78 + osc * 10, 20 + osc * 8] : t > 112 ? [lerp(40, 95, knocked), 0] : [20, 20], armB: [polishing ? 60 : -6, 30] };
  return (
    <Frame video={video} after={after}>
      <line x1={150} y1={GOAL_Y} x2={930} y2={GOAL_Y} stroke="#fff" strokeWidth={3} strokeDasharray="16 14" opacity={0.45} />
      <g opacity={1 - knocked}>
        {Array.from({ length: count }).map((_, i) => (
          <g key={i} transform={`translate(${knocked * 70 * (i + 1)} ${knocked * 30 * i}) rotate(${knocked * 50 * (i + 1)} ${BX} ${SBS_GROUND - (i + 0.5) * BLOCK_H})`}>
            <Block x={BX} y={SBS_GROUND - (i + 1) * BLOCK_H} w={130} h={BLOCK_H - 2} rot={0} shade={1} polish={polishing && i === count - 1 ? 0.5 + 0.5 * Math.sin(f / 4) : 0} />
          </g>
        ))}
      </g>
      {polishing && !after && [0, 1, 2].map((i) => {
        const tw = (Math.sin(f / 5 + i * 2) + 1) / 2;
        return <path key={i} d="M 0 -10 L 3 -3 L 10 0 L 3 3 L 0 10 L -3 3 L -10 0 L -3 -3 Z" fill="#fff" opacity={tw}
          transform={`translate(${290 + i * 40} ${SBS_GROUND - count * BLOCK_H + 10 + i * 12}) scale(${0.6 + tw * 0.6})`} />;
      })}
      <Stickman pose={lPose} groundY={SBS_GROUND} />
      {stack}
      {flying}
      <Stickman pose={rPose} groundY={after ? GOAL_Y : SBS_GROUND} />
      {after && (
        <g opacity={Math.min(1, ta / 12)}>
          <line x1={STACK_X + 66} y1={GOAL_Y} x2={STACK_X + 66} y2={GOAL_Y - 150} stroke="#ddd" strokeWidth={5} />
          <path d={`M ${STACK_X + 68} ${GOAL_Y - 150} q 40 ${10 + 8 * Math.sin(f / 4)} 80 0 l 0 50 q -40 ${-10 + 8 * Math.sin(f / 4 + 1)} -80 0 Z`} fill="#F4C46A" />
        </g>
      )}
    </Frame>
  );
};

// ── balance-scale: a pile of excuses outweighs habits at first; one habit block a day tips the scale for good ──────────
const EXCUSES = ["LATER", "MONDAY", "NOT YET", "NO TIME", "TOO TIRED", "SOMEDAY", "TOMORROW", "BUSY"];
const NOTE_POS = [[-62, -20, -8], [6, -22, 6], [66, -18, -4], [-30, -50, 10], [36, -52, -10], [2, -80, 4], [-58, -82, -14], [52, -84, 12]];
const HABIT_POS = Array.from({ length: SCALE_BLOCKS }).map((_, i) => {
  const rows = [4, 4, 3, 1]; let r = 0, k = i;
  while (k >= rows[r]) { k -= rows[r]; r++; }
  return [(k - (rows[r] - 1) / 2) * 44, -(r + 1) * 24];
});
const PIVOT = [540, 1000] as const, HALF = 290, HANG = 330;

const Pan: React.FC<{ cx: number; rim: number; end: number[] }> = ({ cx, rim, end }) => (
  <g>
    {[-96, 0, 96].map((dx) => <line key={dx} x1={end[0]} y1={end[1]} x2={cx + dx} y2={rim} stroke="#c8c3b8" strokeWidth={2} opacity={0.8} />)}
    <path d={`M ${cx - 108} ${rim} Q ${cx} ${rim + 54} ${cx + 108} ${rim} Z`} fill="#8d8a84" stroke="#2c2a27" strokeWidth={3} />
    <ellipse cx={cx} cy={rim} rx={108} ry={9} fill="#b4afa6" stroke="#2c2a27" strokeWidth={2} />
  </g>
);

const BalanceScale: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const glowC = usePalette();
  const b = viralBeats(video);
  const p = progressAt(video, f);
  const after = f >= b.payoffStart, ta = f - b.payoffStart;
  const lands = stackWorkFrames(video, "balance-scale");
  const placed = after ? SCALE_BLOCKS : lands.filter((t) => t <= f).length;
  // tilt (deg, + = habit side down): excuses outweigh early, level ~70 %, habits win; the payoff slams it down
  const pre = p < 0.7 ? lerp(-12, 0, ease(p / 0.7)) : lerp(0, 7, (p - 0.7) / 0.3);
  const th = after ? lerp(7, 16, spring({ frame: ta, fps, config: { damping: 8, stiffness: 140 } })) : pre;
  const rad = (th * Math.PI) / 180;
  const endL = [PIVOT[0] - HALF * Math.cos(rad), PIVOT[1] - HALF * Math.sin(rad)];
  const endR = [PIVOT[0] + HALF * Math.cos(rad), PIVOT[1] + HALF * Math.sin(rad)];
  const rimL = endL[1] + HANG, rimR = endR[1] + HANG;
  const sc = 0.6;
  // right: the habit builder picks a block from the pile and drops it in the pan
  const period = b.payoffStart / SCALE_BLOCKS;
  const next = placed < SCALE_BLOCKS && !after ? placed : -1;
  const tIn = next >= 0 ? (f - (next ? lands[next - 1] : 0)) / period : 0;
  const bend = tIn < 0.35 ? ease(tIn / 0.35) : tIn < 0.55 ? 1 - ease((tIn - 0.35) / 0.2) : 0;
  const reach = tIn > 0.55 ? ease((tIn - 0.55) / 0.3) : 0;
  const v = after ? Math.min(1, ta / 12) : 0;
  const hb: Pose = after
    ? { x: 650, y: standY(SBS_GROUND, sc), scale: sc, facing: 1, torso: lerp(4, -4, v), armF: [lerp(40, 150, v), 8], armB: [lerp(-10, -150, v), -8] }
    : { x: 650, y: standY(SBS_GROUND, sc) + bend * 14, scale: sc, facing: 1, torso: 6 + bend * 44, armF: [lerp(20, 112, reach) + bend * 50, 10], armB: [-8 + bend * 30, 20], legF: [8, bend * 30], legB: [-8, bend * 30] };
  const hj = joints(hb);
  // left: the excuse-maker lounges and flicks another note onto the pile now and then
  const flickT = (f % 130) / 130, flick = !after && flickT > 0.8 ? Math.sin(((flickT - 0.8) / 0.2) * Math.PI) : 0;
  const ex: Pose = after
    ? { x: 430, y: standY(SBS_GROUND, sc), scale: sc, facing: -1, torso: 2, head: 10, armF: [60, 60], armB: [-60, 60] }
    : { x: 430, y: standY(SBS_GROUND, sc) + 4, scale: sc, facing: -1, torso: -10, head: 12, armF: [30 + flick * 80, 100 - flick * 80], armB: [-30, 110], legF: [16, 4], legB: [-6, 2] };
  const notesShown = Math.min(EXCUSES.length, 6 + (p > 0.3 ? 1 : 0) + (p > 0.55 ? 1 : 0));
  const blow = after ? Math.min(1, ta / 26) : 0;
  return (
    <Frame video={video} after={after} divider={false}>
      {/* stand */}
      <polygon points={`${PIVOT[0] - 80},${SBS_GROUND} ${PIVOT[0] + 80},${SBS_GROUND} ${PIVOT[0] + 14},${SBS_GROUND - 40} ${PIVOT[0] - 14},${SBS_GROUND - 40}`} fill="#4c4945" stroke="#222" strokeWidth={2} />
      <rect x={PIVOT[0] - 9} y={PIVOT[1]} width={18} height={SBS_GROUND - PIVOT[1] - 30} fill="#77736c" stroke="#2a2826" strokeWidth={2} />
      <line x1={endL[0]} y1={endL[1]} x2={endR[0]} y2={endR[1]} stroke="#b9b4aa" strokeWidth={12} strokeLinecap="round" />
      <circle cx={PIVOT[0]} cy={PIVOT[1]} r={16} fill="#d9d4c9" stroke="#2a2826" strokeWidth={3} />
      {/* excuses pan */}
      <Pan cx={endL[0]} rim={rimL} end={endL} />
      {EXCUSES.slice(0, notesShown).map((w, i) => {
        const [nx, ny, nr] = NOTE_POS[i];
        const fly = blow * (0.6 + (i % 3) * 0.25);
        const x = endL[0] + nx - fly * (80 + i * 26), y = rimL + ny - fly * (220 + i * 30);
        return (
          <g key={w} transform={`rotate(${nr + fly * (i % 2 ? 120 : -120)} ${x} ${y})`} opacity={1 - blow * 0.95}>
            <rect x={x - 38} y={y - 16} width={76} height={32} rx={3} fill={i % 2 ? "#F3E6A0" : "#EEEDEA"} stroke="#3a3833" strokeWidth={1.5} />
            <text x={x} y={y + 6} textAnchor="middle" fontFamily={sans} fontWeight={700} fontSize={w.length > 7 ? 12 : 14} fill="#2a2826">{w}</text>
          </g>
        );
      })}
      {/* habits pan */}
      <Pan cx={endR[0]} rim={rimR} end={endR} />
      {HABIT_POS.slice(0, placed).map(([hx, hy], i) => (
        <g key={i} style={{ filter: after ? `drop-shadow(0 0 10px rgba(${glowC},0.8))` : undefined }}>
          <Block x={endR[0] + hx} y={rimR + hy} w={40} h={22} rot={0} shade={0.85 + (i % 3) * 0.05} />
        </g>
      ))}
      {next >= 0 && tIn > 0.35 && (
        <Block x={tIn < 0.85 ? hj.aF.h[0] : lerp(hj.aF.h[0], endR[0] + HABIT_POS[next][0], (tIn - 0.85) / 0.15)}
          y={tIn < 0.85 ? hj.aF.h[1] - 18 : lerp(hj.aF.h[1] - 18, rimR + HABIT_POS[next][1], (tIn - 0.85) / 0.15)} w={40} h={22} rot={0} shade={0.9} />
      )}
      {[0, 1, 2].map((i) => <Block key={i} x={604 + (i % 2) * 22} y={SBS_GROUND - 22 * (1 + Math.floor(i / 2))} w={40} h={20} rot={0} shade={0.9} />)}
      <Stickman pose={ex} groundY={SBS_GROUND} />
      <Stickman pose={hb} groundY={SBS_GROUND} />
      {after && <text x={430} y={standY(SBS_GROUND, sc) - 228 * sc - 6 * Math.sin(f / 6)} textAnchor="middle" fontFamily={sans} fontWeight={700} fontSize={56} fill="#fff" opacity={Math.min(1, ta / 12)}>??</text>}
    </Frame>
  );
};

export const SideBySideStackScene: React.FC<{ video: VideoSpec }> = ({ video }) =>
  metaphorFor(video) === "balance-scale" ? <BalanceScale video={video} /> : <BlockStack video={video} />;
