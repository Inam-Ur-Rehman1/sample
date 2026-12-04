import React from "react";
import { useCurrentFrame } from "remotion";
import { Debris, Ground, Label, Spotlight, usePalette } from "./stage";
import { Easel, MapEasel, MazeBackdrop, Overthinker, Staircase, StoneShape, Wanderer, ease, lerp, stoneGeometry } from "./parts";
import { RigDefs, Stickman, joints, standY, walk, type Pose } from "./rig";
import { dayAt, progressAt, viralBeats } from "./beats";
import type { VideoSpec } from "../../types";
import { sans } from "../../fonts";
import { SPLIT, metaphorFor } from "./layout";

export const TOP_GROUND = SPLIT.topGround, BAR_TOP = SPLIT.barTop, BAR_BOT = SPLIT.barBot, BOT_GROUND = SPLIT.botGround;
export const HAMMER_CYCLE = 24, HAMMER_STRIKE = 16, BRICK_CYCLE = 28, BRICK_TAP = 20, PLANK_CYCLE = 36, PLANK_HIT = 18;

// work SFX for the winning side: taps on every strike / brick / plank, scribbles from the losing side's easel
export const dayWorkFrames = (video: VideoSpec, m: string, payoff: number) => {
  const out: { name: string; at: number }[] = [];
  const [cyc, hit] = m === "brick-staircase" ? [BRICK_CYCLE, BRICK_TAP] : m === "bridge-gap" ? [PLANK_CYCLE, PLANK_HIT] : [HAMMER_CYCLE, HAMMER_STRIKE];
  for (let k = 0; k * cyc + hit < payoff; k++) out.push({ name: "tap", at: k * cyc + hit });
  if (m === "stone-wheel" || m === "mountain-tunnel") for (let k = 1; k * 54 < payoff; k++) out.push({ name: "scribble", at: k * 54 });
  return out;
};

const Hammer: React.FC<{ hand: number[]; elbow: number[] }> = ({ hand, elbow }) => {
  const dx = hand[0] - elbow[0], dy = hand[1] - elbow[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const ex = hand[0] + ux * 46, ey = hand[1] + uy * 46;
  return (
    <g>
      <line x1={hand[0]} y1={hand[1]} x2={ex} y2={ey} stroke="#8b6a45" strokeWidth={7} strokeLinecap="round" />
      <rect x={ex - 15} y={ey - 9} width={30} height={18} rx={3} fill="#9da3ab" stroke="#3b3f45" strokeWidth={2} transform={`rotate(${(Math.atan2(uy, ux) * 180) / Math.PI} ${ex} ${ey})`} />
    </g>
  );
};
const Pickaxe: React.FC<{ hand: number[]; elbow: number[] }> = ({ hand, elbow }) => {
  const dx = hand[0] - elbow[0], dy = hand[1] - elbow[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const ex = hand[0] + ux * 50, ey = hand[1] + uy * 50, px = -uy, py = ux;
  return (
    <g>
      <line x1={hand[0]} y1={hand[1]} x2={ex} y2={ey} stroke="#8b6a45" strokeWidth={6} strokeLinecap="round" />
      <path d={`M ${ex - px * 28} ${ey - py * 28} Q ${ex + ux * 12} ${ey + uy * 12} ${ex + px * 28} ${ey + py * 28}`} fill="none" stroke="#a7adb5" strokeWidth={7} strokeLinecap="round" />
    </g>
  );
};
const swingAngle = (f: number, lo: number, hi: number, rest: number) => {
  const u = (f % HAMMER_CYCLE) / HAMMER_CYCLE;
  return u < 0.6 ? lerp(lo, hi, ease(u / 0.6)) : u < 0.7 ? lerp(hi, rest, (u - 0.6) / 0.1) : rest;
};
const victoryPose = (x: number, ground: number, scale: number, ta: number, delay: number, walking: boolean): Pose => {
  const v = Math.min(1, Math.max(0, (ta - delay) / 10));
  return { x, y: standY(ground, scale), scale, torso: lerp(6, -4, v), ...(walking ? walk(ta / 5, 0.8) : {}), armF: [lerp(20, 150, v), 8], armB: [lerp(-20, -150, v), -8] };
};

// ── top stage (winning side): the metaphor evolves with the DAY counter ─────────────────────────────────────────────
const DoerStone: React.FC<{ f: number; p: number; payoff: number }> = ({ f, p, payoff }) => {
  const after = f >= payoff, ta = f - payoff;
  const size = 220, cx0 = 640;
  const roll = after ? Math.max(0, ta - 14) : 0;
  const dx = roll > 0 ? (0.9 * roll * roll) / 2 / 10 + roll * 3 : 0; // accelerates away
  const g = stoneGeometry(cx0, TOP_GROUND, size, p, 7);
  const rot = (dx / g.rc) * (180 / Math.PI);
  const u = (f % HAMMER_CYCLE) / HAMMER_CYCLE;
  const raise = swingAngle(f, 70, 168, 62);
  const scale = 0.82, x = cx0 - g.rc - 118;
  const victory = after ? Math.min(1, ta / 10) : 0;
  const pose: Pose = after
    ? { x, y: standY(TOP_GROUND, scale), scale, torso: lerp(14, -4, victory), head: -8 * victory, armF: [lerp(62, 150, victory), 8], armB: [lerp(70, -150, victory), -8], legF: [6, 0], legB: [-6, 0] }
    : { x, y: standY(TOP_GROUND, scale) + (u > 0.6 && u < 0.75 ? 3 : 0), scale, torso: u > 0.6 && u < 0.75 ? 22 : 12, armF: [raise, 14], armB: [70, 38], legF: [14, 4], legB: [-12, 6] };
  const j = joints(pose);
  return (
    <g>
      <StoneShape cx={cx0 + dx} ground={TOP_GROUND} size={size} p={p} seed={7} rot={rot} id="top" wheel={Math.max(0, (p - 0.88) / 0.12)} />
      <Stickman pose={pose} groundY={TOP_GROUND} hand={after ? undefined : () => <Hammer hand={j.aF.h} elbow={j.aF.e} />} />
      {!after && <Debris x={cx0 - g.rc + 6} y={g.cy - 20} t={(f % HAMMER_CYCLE - HAMMER_STRIKE) / 14} seed={Math.floor(f / HAMMER_CYCLE)} />}
    </g>
  );
};

// Brick staircase: one brick per tap, the builder climbs each finished step
const DoerStairs: React.FC<{ f: number; p: number; payoff: number }> = ({ f, p, payoff }) => {
  const x0 = 330, colW = 50, levelH = 20, scale = 0.58;
  const after = f >= payoff, ta = f - payoff;
  const k = Math.min(9, Math.floor(p * 10));
  const standOn = (lvl: number) => ({ x: lvl <= 0 ? x0 - 40 : x0 + (lvl - 1) * colW + colW / 2, gy: TOP_GROUND - lvl * levelH });
  const cur = standOn(after ? 10 : k);
  const u = (f % BRICK_CYCLE) / BRICK_CYCLE;
  const bend = u < 0.35 ? ease(u / 0.35) : u < 0.6 ? 1 - ease((u - 0.35) / 0.25) : 0;
  const victory = after ? Math.min(1, ta / 12) : 0;
  const pose: Pose = after
    ? { x: cur.x, y: standY(cur.gy, scale), scale, torso: -4 * victory, armF: [lerp(60, 150, victory), 8], armB: [lerp(-10, -150, victory), -8] }
    : { x: cur.x, y: standY(cur.gy, scale) + bend * 8, scale, torso: 8 + bend * 48, armF: [u > 0.45 && u < 0.8 ? 86 : 10, 20], armB: [-6 + bend * 20, 20], legF: [8, bend * 30], legB: [-8, bend * 30] };
  return (
    <g>
      <Staircase x0={x0} ground={TOP_GROUND} p={after ? 1 : p} colW={colW} levelH={levelH} />
      <Stickman pose={pose} groundY={cur.gy} />
    </g>
  );
};

// Mountain tunnel: a pickaxe carves a timbered passage until daylight breaks through the far face
const DoerTunnel: React.FC<{ f: number; p: number; payoff: number }> = ({ f, p, payoff }) => {
  const glowC = usePalette();
  const after = f >= payoff, ta = f - payoff;
  const X0 = 302, X1 = 878, CEIL = 604, scale = 0.56;
  const xe = after ? X1 : lerp(X0 + 26, X1 - 12, p); // dig face
  const swing = swingAngle(f, 40, 128, 62);
  const exitT = after ? Math.min(1, ta / 34) : 0;
  const x = after ? lerp(Math.min(xe - 58, X1 - 90), 848, exitT) : xe - 58;
  const pose: Pose = after
    ? victoryPose(x, TOP_GROUND, scale, ta, 34, exitT < 1)
    : { x, y: standY(TOP_GROUND, scale), scale, torso: 14, armF: [swing, 12], armB: [swing - 16, 22], legF: [16, 4], legB: [-12, 6] };
  const j = joints(pose);
  const supports: number[] = [];
  for (let sx = X0 + 96; sx < xe - 56; sx += 112) supports.push(sx);
  const open = after ? Math.min(1, ta / 10) : 0;
  return (
    <g>
      <defs>
        <linearGradient id="rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#77736c" /><stop offset="1" stopColor="#2f2d2a" /></linearGradient>
        <radialGradient id="exitGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={`rgb(${glowC})`} stopOpacity="0.95" /><stop offset="1" stopColor={`rgb(${glowC})`} stopOpacity="0" /></radialGradient>
        <linearGradient id="beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor={`rgb(${glowC})`} stopOpacity="0.55" /><stop offset="1" stopColor={`rgb(${glowC})`} stopOpacity="0" /></linearGradient>
      </defs>
      <polygon points={`300,${TOP_GROUND} 302,566 330,550 356,532 388,526 420,502 452,496 480,474 512,470 540,446 562,436 584,452 606,446 636,468 664,472 700,494 732,498 768,520 800,524 832,544 858,552 878,566 880,${TOP_GROUND}`}
        fill="url(#rock)" stroke="#1f1e1c" strokeWidth={3} />
      <polygon points="562,436 540,446 512,470 480,474 452,496 500,500 530,476 556,470" fill="#8d887f" opacity={0.35} />
      {[[400, 540, 520, 528], [470, 500, 600, 492], [640, 500, 760, 520], [700, 560, 830, 572]].map(([a, b2, c, d], i) => (
        <path key={i} d={`M ${a} ${b2} Q ${(a + c) / 2} ${b2 - 10} ${c} ${d}`} fill="none" stroke="#24221f" strokeWidth={3} opacity={0.55} />
      ))}
      {/* the bore */}
      <path d={`M ${X0} ${TOP_GROUND} L ${X0} ${CEIL + 26} Q ${X0} ${CEIL} ${X0 + 26} ${CEIL} L ${xe - 26} ${CEIL} Q ${xe} ${CEIL} ${xe} ${CEIL + (after ? 0 : 30)} L ${xe} ${TOP_GROUND} Z`}
        fill="#090909" stroke="#4a4844" strokeWidth={3} />
      {supports.map((sx) => (
        <g key={sx} fill="#6b4f33" stroke="#2c1f12" strokeWidth={2}>
          <rect x={sx - 5} y={CEIL + 8} width={10} height={TOP_GROUND - CEIL - 8} />
          <rect x={sx - 28} y={CEIL + 4} width={56} height={11} rx={2} />
        </g>
      ))}
      {!after && xe - X0 > 150 && (
        <g>
          <line x1={xe - 104} y1={CEIL} x2={xe - 104} y2={CEIL + 22} stroke="#555" strokeWidth={2} />
          <circle cx={xe - 104} cy={CEIL + 30} r={36} fill="url(#exitGlow)" opacity={0.45} />
          <circle cx={xe - 104} cy={CEIL + 30} r={6} fill={`rgb(${glowC})`} />
        </g>
      )}
      {!after && <polyline points={`${xe},${CEIL + 30} ${xe - 8},${CEIL + 70} ${xe + 4},${CEIL + 110} ${xe - 6},${CEIL + 150} ${xe + 2},${TOP_GROUND}`} fill="none" stroke="#8a857c" strokeWidth={4} />}
      {after && (
        <g opacity={open}>
          <polygon points={`${X1},${CEIL + 4} ${X1},${TOP_GROUND} ${X1 - 300},${TOP_GROUND} ${X1 - 300},${CEIL + 80}`} fill="url(#beam)" />
          <ellipse cx={X1 + 10} cy={700} rx={150} ry={170} fill="url(#exitGlow)" />
        </g>
      )}
      <Stickman pose={pose} groundY={TOP_GROUND} hand={after ? undefined : () => <Pickaxe hand={j.aF.h} elbow={j.aF.e} />} />
      {!after && <Debris x={xe - 6} y={700} t={(f % HAMMER_CYCLE - HAMMER_STRIKE) / 14} seed={Math.floor(f / HAMMER_CYCLE) + 3} />}
    </g>
  );
};

// Bridge gap: one plank a day across a chasm, then the walk to the far side
const DoerBridge: React.FC<{ f: number; p: number; payoff: number }> = ({ f, p, payoff }) => {
  const after = f >= payoff, ta = f - payoff;
  const L = 300, R = 740, deckY = 640, N = 10, w = (R - L) / N, scale = 0.6;
  const n = after ? N : p * N, full = Math.floor(n), frac = n - full;
  const edge = L + full * w;
  const u = (f % PLANK_CYCLE) / PLANK_CYCLE, push = u < 0.5 ? ease(u / 0.5) : 1 - ease((u - 0.5) / 0.5);
  const walkT = after ? Math.min(1, ta / 40) : 0;
  const x = after ? lerp(edge - 30, 862, walkT) : Math.max(L - 40, edge - 34);
  const pose: Pose = after
    ? victoryPose(x, deckY, scale, ta, 40, walkT < 1)
    : { x, y: standY(deckY, scale) + push * 20, scale, torso: 18 + push * 34, armF: [70 + push * 14, 6], armB: [64 + push * 14, 10], legF: [20 + push * 18, push * 40], legB: [-14, push * 46] };
  return (
    <g>
      <defs>
        <linearGradient id="chasm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#141414" /><stop offset="1" stopColor="#000" /></linearGradient>
        <linearGradient id="cliff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#64605a" /><stop offset="1" stopColor="#24221f" /></linearGradient>
      </defs>
      <rect x={L - 20} y={deckY} width={R - L + 44} height={TOP_GROUND - deckY + 12} fill="url(#chasm)" />
      <polygon points={`40,${deckY} ${L},${deckY} ${L - 18},${TOP_GROUND} 40,${TOP_GROUND}`} fill="url(#cliff)" />
      <polygon points={`${R},${deckY} 1040,${deckY} 1040,${TOP_GROUND} ${R + 20},${TOP_GROUND}`} fill="url(#cliff)" />
      {Array.from({ length: Math.min(N, full + (frac > 0 ? 1 : 0)) }).map((_, i) => {
        const isNew = i === full && !after;
        const slide = isNew ? frac : 1;
        return <rect key={i} x={L + i * w + 1 - (1 - slide) * w * 0.9} y={deckY - 2} width={w - 3} height={14} rx={2} fill="#9b7a52" stroke="#3b2a19" strokeWidth={2} opacity={isNew ? 0.6 + 0.4 * slide : 1} />;
      })}
      {full > 0 && <path d={`M ${L} ${deckY - 46} Q ${(L + edge) / 2} ${deckY - 30} ${edge} ${deckY - 46}`} fill="none" stroke="#c9b48f" strokeWidth={3} opacity={0.7} />}
      {[0, 1, 2].map((i) => <rect key={i} x={110 + i * 6} y={deckY - 18 - i * 13} width={120} height={12} rx={2} fill="#9b7a52" stroke="#3b2a19" strokeWidth={2} />)}
      <Stickman pose={pose} groundY={deckY} />
    </g>
  );
};

// Maze breakthrough: walls smashed one by one toward a glowing exit door
const DoerMaze: React.FC<{ f: number; p: number; payoff: number }> = ({ f, p, payoff }) => {
  const glowC = usePalette();
  const after = f >= payoff, ta = f - payoff;
  const walls = [380, 456, 532, 608, 684, 760], W = walls.length, DOOR = 860, scale = 0.6;
  const broken = after ? W : Math.min(W - 1, Math.floor(p * W));
  const swing = swingAngle(f, 70, 168, 62);
  const nextX = walls[Math.min(broken, W - 1)];
  const walkT = after ? Math.min(1, ta / 26) : 0;
  const x = after ? lerp(walls[W - 1] - 62, DOOR - 2, walkT) : nextX - 62;
  const pose: Pose = after ? victoryPose(x, TOP_GROUND, scale, ta, 26, walkT < 1) : { x, y: standY(TOP_GROUND, scale), scale, torso: 14, armF: [swing, 14], armB: [70, 36], legF: [14, 4], legB: [-12, 6] };
  const j = joints(pose);
  return (
    <g>
      <defs><radialGradient id="mazeExit" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={`rgb(${glowC})`} stopOpacity="0.95" /><stop offset="1" stopColor={`rgb(${glowC})`} stopOpacity="0" /></radialGradient></defs>
      <MazeBackdrop x={300} y={548} cols={15} rows={6} cell={40} seed={11} />
      <ellipse cx={DOOR} cy={694} rx={after ? 150 : 96} ry={after ? 190 : 140} fill="url(#mazeExit)" opacity={0.35 + (after ? 0.6 : p * 0.3)} />
      <rect x={DOOR - 32} y={590} width={64} height={TOP_GROUND - 590} rx={4} fill={`rgba(${glowC},${after ? 0.5 : 0.18 + p * 0.2})`} stroke={`rgb(${glowC})`} strokeWidth={4} />
      {walls.map((wx, k) =>
        k < broken ? (
          <g key={k} opacity={0.55}>
            {[0, 1, 2].map((i) => <rect key={i} x={wx - 14 + i * 14} y={TOP_GROUND - 18 - (i % 2) * 10} width={18} height={14} rx={2} fill="#4b4843" transform={`rotate(${i * 25 - 20} ${wx} ${TOP_GROUND})`} />)}
          </g>
        ) : (
          <rect key={k} x={wx - 15} y={TOP_GROUND - 230} width={30} height={230} rx={3} fill="#5a5751" stroke="#22211f" strokeWidth={2} />
        ),
      )}
      <Stickman pose={pose} groundY={TOP_GROUND} hand={after ? undefined : () => <Hammer hand={j.aF.h} elbow={j.aF.e} />} />
      {!after && <Debris x={nextX - 14} y={680} t={(f % HAMMER_CYCLE - HAMMER_STRIKE) / 14} seed={Math.floor(f / HAMMER_CYCLE) + 9} />}
    </g>
  );
};

// ── bottom stage (losing side) ─────────────────────────────────────────────────────────────────────────────────────
const LoserSide: React.FC<{ m: string; payoff: number }> = ({ m, payoff }) => {
  const G = BOT_GROUND;
  if (m === "brick-staircase")
    return (
      <g>
        {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={150 + (i % 3) * 54} y={G - 13 * (1 + Math.floor(i / 3))} width={52} height={11} rx={2} fill="#bdb4a6" stroke="#3b3631" />)}
        <Wanderer mode="pace" ground={G} scale={0.72} payoffAt={payoff} x0={400} x1={860} />
      </g>
    );
  if (m === "mountain-tunnel")
    return (
      <g>
        <polygon points={`150,${G} 210,${G - 140} 260,${G - 196} 320,${G - 150} 370,${G}`} fill="#3d3b37" stroke="#1f1e1c" strokeWidth={3} />
        <MapEasel x={600} top={G - 320} w={280} h={190} ground={G} frozen={payoff} />
        <Overthinker x={500} ground={G} scale={0.72} objectSide={-1} payoffAt={payoff} />
      </g>
    );
  if (m === "bridge-gap")
    return (
      <g>
        <defs><linearGradient id="cliffB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a5650" /><stop offset="1" stopColor="#1c1b19" /></linearGradient></defs>
        <rect x={634} y={G - 8} width={272} height={50} fill="#000" />
        <polygon points={`40,${G} 640,${G} 628,${G + 36} 40,${G + 36}`} fill="url(#cliffB)" />
        <polygon points={`900,${G} 1040,${G} 1040,${G + 36} 912,${G + 36}`} fill="url(#cliffB)" />
        <rect x={170} y={G - 14} width={120} height={12} rx={2} fill="#9b7a52" stroke="#3b2a19" strokeWidth={2} />
        <Wanderer mode="hesitate" ground={G} scale={0.72} payoffAt={payoff} x0={400} x1={600} />
      </g>
    );
  if (m === "maze-breakthrough")
    return (
      <g>
        <MazeBackdrop x={300} y={G - 240} cols={13} rows={6} cell={40} seed={23} />
        <rect x={300} y={G - 230} width={28} height={230} rx={3} fill="#4b4843" />
        <rect x={800} y={G - 230} width={28} height={230} rx={3} fill="#4b4843" />
        <Wanderer mode="circle" ground={G} scale={0.72} payoffAt={payoff} x0={420} x1={700} />
      </g>
    );
  return (
    <g>
      <StoneShape cx={200} ground={G} size={170} p={0} seed={7} id="bot" />
      <Easel x={520} top={G - 320} w={300} h={200} ground={G} frozen={payoff} />
      <Overthinker x={420} ground={G} scale={0.72} objectSide={-1} payoffAt={payoff} />
    </g>
  );
};

export const DayOneToHundredScene: React.FC<{ video: VideoSpec }> = ({ video }) => {
  const f = useCurrentFrame();
  const glowC = usePalette();
  const b = viralBeats(video);
  const p = progressAt(video, f);
  const day = Math.round(dayAt(video, f));
  const after = f >= b.payoffStart;
  const m = metaphorFor(video);
  const pulse = day !== Math.round(dayAt(video, Math.max(0, f - 1))) ? 1 : 0;
  const Doer = m === "brick-staircase" ? DoerStairs : m === "mountain-tunnel" ? DoerTunnel : m === "bridge-gap" ? DoerBridge : m === "maze-breakthrough" ? DoerMaze : DoerStone;
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <RigDefs />
      {/* top stage */}
      <Spotlight cx={600} top={SPLIT.topLamp} ground={TOP_GROUND} id="t" spread={300} power={after ? 1.25 : 1} cord={14} />
      {m !== "bridge-gap" && <Ground y={TOP_GROUND} id="t" />}
      <Doer f={f} p={p} payoff={b.payoffStart} />
      {/* centre bar: shared challenge + live counter */}
      <line x1={110} y1={BAR_TOP} x2={970} y2={BAR_TOP} stroke="#fff" strokeWidth={3} opacity={0.9} />
      <line x1={110} y1={BAR_BOT} x2={970} y2={BAR_BOT} stroke="#fff" strokeWidth={3} opacity={0.9} />
      <Label text={video.title ?? "SAME CHALLENGE"} x={540} y={SPLIT.title} size={42} />
      <text x={540} y={SPLIT.day} textAnchor="middle" fontFamily={sans} fontWeight={800} fontSize={92} fill="#FFFFFF" letterSpacing={5}
        style={{ filter: after ? `drop-shadow(0 0 18px rgba(${glowC},0.9))` : undefined }}
        transform={`translate(540 ${SPLIT.day - 34}) scale(${1 + pulse * 0.05}) translate(-540 ${-(SPLIT.day - 34)})`}>{`DAY ${day}`}</text>
      {/* bottom stage */}
      <Label text={video.bottom_label ?? "OVERTHINKER"} x={540} y={SPLIT.botLabel} size={38} opacity={0.85} />
      <Spotlight cx={540} top={SPLIT.botLamp} ground={BOT_GROUND} id="b" spread={330} power={after ? 0.55 : 0.95} cord={12} poolRy={26} />
      <Ground y={BOT_GROUND} id="b" />
      <LoserSide m={m} payoff={b.payoffStart} />
    </svg>
  );
};
