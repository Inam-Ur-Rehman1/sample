import React, { createContext, useContext } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { sans } from "../../fonts";
import { rand } from "../../components/Draw";
import { joints, type Pose } from "../viral/rig";
import { textWidth } from "../viral/textfit";
import { SAFE } from "../viral/layout";
import { ACCENTS, STAGE_MID, TICK, clamp, fr, easeOut, rgba, shade, smooth, type Accent, type Cam, type Prop, type Weather } from "./spec";
import { BOARD, COL, JUMP_BAND, LINE, OFF_WHITE, OFF_WHITE_RGB, PAD, PILL, PILL_H, WORD_GAP, ZONE, boardLayout, calloutLayout, headerLayout, jumpLayout, mute, bubbleSpots, pillWidth, placeBubble, promptLayout, spotFree, stackPills, tooClose, type Box, type PillIn, type TagSpot } from "./zones";

const P = (x: number) => Math.round(x * 10) / 10;
export const measure = (t: string, s: number, tr?: number) => textWidth(t, s, tr);

// ── clock, springs, camera ───────────────────────────────────────────────────────────────────────────────────────────
// The race clock in ticks of 1/30 s — continuous, so at 60 fps every motion is sampled twice as often (see spec.ts).
export const useTick = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (frame * TICK) / fps;
};
// a snappy spring (0 → 1, slight overshoot) measured in ticks — callouts, cards and counter milestones pop with it
export const pop = (t: number, config: { damping: number; stiffness: number; mass?: number } = { damping: 10, stiffness: 300, mass: 0.6 }) =>
  t <= 0 ? 0 : spring({ frame: t, fps: TICK, config });
// ticks since `key` last changed (a counter milestone, a new leader…), up to `span` ticks back; undefined when it didn't
export const popAgeOf = (key: (t: number) => number | string, f: number, span = 24) => {
  const f0 = Math.floor(f);
  for (let k = 0; k <= span; k++) {
    const t = f0 - k;
    if (t < 1) return undefined;
    if (key(t) !== key(t - 1)) return f - t;
  }
  return undefined;
};
const popScale = (age: number | undefined, amount: number) => (age === undefined || age > 24 ? 1 : 1 + amount * (1 - pop(age)));

// the camera (screen = (scene − cam) × z + (540, 850) + shake): in-scene labels use it to stay inside Zone B
export type CamState = Cam & { sx: number; sy: number };
export const CamContext = createContext<CamState>({ x: 540, y: STAGE_MID, z: 1, sx: 0, sy: 0 });
export const useCam = () => useContext(CamContext);
const toScreen = (c: CamState, x: number, y: number) => ({ x: (x - c.x) * c.z + 540 + c.sx, y: (y - c.y) * c.z + STAGE_MID + c.sy });
// the scene-x shift that keeps a w-wide head pill centred at x inside the x 120–920 column on screen (0 when it already fits)
export const pillShift = (c: CamState, x: number, w: number) => {
  const p0 = toScreen(c, x - w / 2, 0), p1 = toScreen(c, x + w / 2, 0);
  return (Math.max(0, COL.left + 4 - p0.x) - Math.max(0, p1.x - (COL.right - 4))) / c.z;
};
// 1 while a scene box sits inside Zone B and the x 120–920 column on screen, fading to 0 within 24 px outside it
export const zoneFade = (c: CamState, b: Box) => {
  const p0 = toScreen(c, b.x, b.y), p1 = toScreen(c, b.x + b.w, b.y + b.h);
  const over = Math.max(ZONE.B.top - p0.y, p1.y - ZONE.B.bottom, COL.left - p0.x, p1.x - COL.right, 0);
  return clamp(1 - over / 24);
};

// ── racers ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Colour-coded stickman on the shared rig skeleton with a soft outer rim glow. Single-focus colour hierarchy (user,
// 2026-12-03): the focal racer of the beat (`focus`) keeps its full colour and wears a neon rim in the beat's accent
// (gold / cyan / crimson); everyone else is drawn in a muted version of their colour. `mystery` = dark silhouette with a
// glowing rim (the ??? racer). `strain` 0..1 (the last seconds before a fail): trembling limbs, crimson arms, sweat drops.
// Signature props (user, 2026-12-04): `prop` crown / headband / aura; `rage` 0..1 = the aura's strength (red glow, sparks,
// trembling limbs); `lost` = ticks since the fail (the crown tumbles off the head).
export const Racer: React.FC<{ pose: Pose; color: string; focus?: Accent | null; glow?: number; dim?: number; mystery?: boolean; groundY?: number; hand?: (h: number[]) => React.ReactNode; strain?: number; prop?: Prop; rage?: number; lost?: number }> = ({ pose, color, focus = null, glow = 1, dim = 1, mystery = false, groundY, hand, strain = 0, prop, rage = 0, lost = -1 }) => {
  const f = useTick();
  const tr = 5 * Math.max(strain, prop === "aura" ? rage * rage * 0.8 : 0), jit = (a: number, b: number) => (tr > 0.05 ? Math.sin(f * a + b) * tr : 0);
  const shake = (v: [number, number] | undefined, k: number): [number, number] | undefined => (v ? [v[0] + jit(2.9, k), v[1] + jit(3.7, k + 1)] : v);
  const j = joints(tr > 0.05 ? { ...pose, armF: shake(pose.armF, 1), armB: shake(pose.armB, 2), legF: shake(pose.legF, 3), legB: shake(pose.legB, 4) } : pose);
  const w = 15 * j.s, wt = 19 * j.s;
  const c = focus ? color : mute(color);
  const rimC = focus ? ACCENTS[focus] : c;
  const front = mystery ? "rgb(16,17,22)" : `rgb(${c})`, back = mystery ? "rgb(9,10,13)" : `rgb(${shade(c, 0.55)})`;
  const seg = (a: number[], b: number[], cc: number[], stroke: string, width: number) => (
    <path d={`M ${P(a[0])} ${P(a[1])} L ${P(b[0])} ${P(b[1])} L ${P(cc[0])} ${P(cc[1])}`} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  );
  const body = (rim: boolean) => {
    const e = rim ? (focus ? 9 : 7) * j.s : 0, cF = rim ? rgba(rimC, 0.95) : front, cB = rim ? rgba(rimC, 0.7) : back;
    return (
      <g>
        {seg(j.sh, j.aB.e, j.aB.h, cB, w + e)}
        {seg(j.hip, j.lB.k, j.lB.ft, cB, w + e)}
        <line x1={P(j.hip[0])} y1={P(j.hip[1])} x2={P(j.sh[0])} y2={P(j.sh[1])} stroke={cF} strokeWidth={wt + e} strokeLinecap="round" />
        {seg(j.hip, j.lF.k, j.lF.ft, cF, w + e)}
        {seg(j.sh, j.aF.e, j.aF.h, cF, w + e)}
        <circle cx={P(j.head[0])} cy={P(j.head[1])} r={22 * j.s + e / 2} fill={cF} />
      </g>
    );
  };
  // soft outer rim glow on everyone; the focal racer's rim is the neon accent of the beat
  const auraK = prop === "aura" ? rage : 0;
  const base = glow <= 0.02 ? "" : focus
    ? `drop-shadow(0 0 ${P(5 * j.s)}px ${rgba(rimC, 0.95)}) drop-shadow(0 0 ${P(18 * j.s * glow)}px ${rgba(rimC, 0.85)})`
    : `drop-shadow(0 0 ${P(9 * j.s * glow)}px ${rgba(c, 0.5)})`;
  // the aura: a red heat halo that pulses harder as the burnout nears
  // finance (2026-12-04): the compounding tiers wear a steady green-gold glow that breathes slowly
  const gold = prop === "goldaura" && !mystery ? `drop-shadow(0 0 ${P(12 * j.s)}px ${rgba(ACCENTS.gold, P(0.5 + 0.12 * Math.sin(f / 9)))}) drop-shadow(0 0 ${P(30 * j.s)}px ${rgba(MONEY_GREEN, 0.38)}) ` : "";
  const filter = (auraK > 0.02 ? `drop-shadow(0 0 ${P((10 + 22 * auraK) * j.s)}px ${rgba(AURA, P(0.35 + 0.5 * auraK * (0.8 + 0.2 * Math.sin(f / 2.4))))}) ` : "") + gold + base || undefined;
  return (
    <g opacity={dim} style={{ filter }}>
      {groundY !== undefined && <ellipse cx={P(j.hip[0])} cy={groundY + 3} rx={62 * j.s} ry={10 * j.s} fill="#000" opacity={0.55} />}
      {(mystery || focus) && body(true)}
      {body(false)}
      {!mystery && <circle cx={P(j.head[0] - 6 * j.s)} cy={P(j.head[1] - 7 * j.s)} r={7 * j.s} fill="#fff" opacity={0.35} />}
      {strain > 0.05 && (
        <g style={{ filter: `drop-shadow(0 0 ${P(10 * j.s)}px ${rgba(ACCENTS.crimson, 0.95)})` }} opacity={strain * (0.65 + 0.35 * Math.sin(f / 2.2))}>
          {seg(j.sh, j.aF.e, j.aF.h, `rgb(${ACCENTS.crimson})`, w * 0.62)}
          {seg(j.sh, j.aB.e, j.aB.h, `rgb(${ACCENTS.crimson})`, w * 0.62)}
        </g>
      )}
      {strain > 0.3 && [0, 1, 2].map((k) => {
        const life = 16, t = ((f + k * 6) % life) / life, side = k % 2 ? 1 : -1;
        const x = j.head[0] + side * (16 + 10 * t) * j.s, y = j.head[1] + (4 + 46 * t * t) * j.s;
        return <path key={k} d={`M ${P(x)} ${P(y - 7 * j.s)} q ${P(5 * j.s)} ${P(7 * j.s)} 0 ${P(10 * j.s)} q ${P(-5 * j.s)} ${P(-3 * j.s)} 0 ${P(-10 * j.s)} Z`} fill="#9fd8ff" opacity={(1 - t) * Math.min(1, strain * 1.4)} />;
      })}
      {hand ? hand(j.aF.h) : null}
      {auraK > 0.02 && <Sparks j={j} k={auraK} f={f} />}
      {prop === "crown" && !mystery && <Crown j={j} lost={lost} />}
      {prop === "headband" && !mystery && <Headband j={j} f={f} />}
      {prop === "coins" && !mystery && lost < 0 && <LeakCoins j={j} k={rage} f={f} />}
      {prop === "chain" && !mystery && <DebtChain j={j} f={f} groundY={groundY} />}
      {prop === "goldaura" && !mystery && <GoldSparkle j={j} f={f} />}
      {prop === "tycoon" && !mystery && <><Briefcase j={j} /><Crown j={j} lost={lost} /></>}
    </g>
  );
};

// ── signature props (drawn in the racer's own frame: they follow the head's tilt) ─────────────────────────────────────
export const AURA = "255, 72, 36";
const headFrame = (j: ReturnType<typeof joints>) => {
  const ux = j.head[0] - j.sh[0], uy = j.head[1] - j.sh[1], L = Math.hypot(ux, uy) || 1;
  return { ux: ux / L, uy: uy / L, deg: (Math.atan2(ux / L, -uy / L) * 180) / Math.PI, R: 22 * j.s };
};
// gold crown on EGO / PRIDE; it tumbles off the head when they fail
export const Crown: React.FC<{ j: ReturnType<typeof joints>; lost?: number }> = ({ j, lost = -1 }) => {
  const { ux, uy, deg, R } = headFrame(j);
  let cx = j.head[0] + ux * R * 0.78, cy = j.head[1] + uy * R * 0.78, rot = deg, op = 1;
  if (lost >= 0) {
    const t = lost / TICK; // seconds since the fail: knocked up and away, spinning, then gone
    cx += 120 * t * j.f; cy += -180 * t + 620 * t * t; rot += 260 * t * j.f; op = clamp(1 - (t - 0.55) / 0.35);
    if (op <= 0.01) return null;
  }
  const w = R * 1.5, h = R * 1.05, g = ACCENTS.gold;
  return (
    <g transform={`translate(${P(cx)} ${P(cy)}) rotate(${P(rot)})`} opacity={op} style={{ filter: `drop-shadow(0 0 ${P(8 * j.s)}px ${rgba(g, 0.85)})` }}>
      <path d={`M ${P(-w / 2)} 0 L ${P(-w / 2)} ${P(-h * 0.62)} L ${P(-w / 4)} ${P(-h * 0.25)} L 0 ${P(-h)} L ${P(w / 4)} ${P(-h * 0.25)} L ${P(w / 2)} ${P(-h * 0.62)} L ${P(w / 2)} 0 Z`}
        fill={`rgb(${g})`} stroke="#7a5a00" strokeWidth={P(2.5 * j.s)} strokeLinejoin="round" />
      <rect x={P(-w / 2)} y={P(-h * 0.2)} width={P(w)} height={P(h * 0.2)} fill="#e0b000" />
      {[-w / 2, 0, w / 2].map((x, k) => <circle key={k} cx={P(x)} cy={P(k === 1 ? -h : -h * 0.62)} r={P(3.2 * j.s)} fill="#fff6c8" />)}
      <circle cx={0} cy={P(-h * 0.1)} r={P(3 * j.s)} fill="#EF4444" />
    </g>
  );
};
// headband on DISCIPLINE / GRIT / CONSISTENCY: an off-white band across the forehead, two tails streaming behind
export const Headband: React.FC<{ j: ReturnType<typeof joints>; f: number }> = ({ j, f }) => {
  const { deg, R } = headFrame(j), back = -j.f, wave = Math.sin(f / 3.2) * 5 * j.s;
  return (
    <g transform={`translate(${P(j.head[0])} ${P(j.head[1])}) rotate(${P(deg)})`}>
      <path d={`M ${P(back * R * 0.86)} ${P(-R * 0.3)} q ${P(back * 16 * j.s)} ${P(4 * j.s + wave)} ${P(back * 34 * j.s)} ${P(2 * j.s + wave)} M ${P(back * R * 0.86)} ${P(-R * 0.18)} q ${P(back * 14 * j.s)} ${P(10 * j.s - wave)} ${P(back * 28 * j.s)} ${P(16 * j.s - wave)}`}
        fill="none" stroke={OFF_WHITE} strokeWidth={P(5 * j.s)} strokeLinecap="round" />
      <rect x={P(-R * 1.04)} y={P(-R * 0.46)} width={P(R * 2.08)} height={P(R * 0.4)} rx={P(R * 0.12)} fill={OFF_WHITE} stroke="#20232b" strokeWidth={P(1.5 * j.s)} />
      <rect x={P(-R * 1.04)} y={P(-R * 0.3)} width={P(R * 2.08)} height={P(R * 0.08)} fill="#EF4444" opacity={0.85} />
    </g>
  );
};
// ── finance props (user, 2026-12-04) ──────────────────────────────────────────────────────────────────────────────
export const MONEY_GREEN = "74, 222, 128", COIN_RED = "239, 68, 68";
// SPENDER: red coins leaking from the pocket and tumbling to the floor; `k` 0..1 = how fast (pours just before the fail)
export const LeakCoins: React.FC<{ j: ReturnType<typeof joints>; k: number; f: number }> = ({ j, k, f }) => {
  const n = Math.round(3 + 6 * k), back = -j.f;
  return (
    <g style={{ filter: `drop-shadow(0 0 ${P(6 * j.s)}px ${rgba(COIN_RED, 0.8)})` }}>
      {Array.from({ length: n }).map((_, i) => {
        const LIFE = 24 - 8 * k, age = (f + i * (LIFE / n)) % LIFE, ph = age / LIFE, R = rand(i * 31 + Math.floor((f + i * (LIFE / n)) / LIFE) * 13 + 5);
        const x = j.hip[0] + back * (10 + 26 * R() + 30 * ph) * j.s, y = j.hip[1] + (6 + 150 * ph * ph) * j.s, spin = Math.abs(Math.cos(f / 3 + i));
        return (
          <g key={i} opacity={P(1 - ph * ph)}>
            <ellipse cx={P(x)} cy={P(y)} rx={P(10 * j.s * (0.35 + 0.65 * spin))} ry={P(10 * j.s)} fill={`rgb(${COIN_RED})`} stroke="#7f1d1d" strokeWidth={P(2 * j.s)} />
            {spin > 0.6 && <text x={P(x)} y={P(y + 4.5 * j.s)} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={P(13 * j.s)} fill={OFF_WHITE}>$</text>}
          </g>
        );
      })}
    </g>
  );
};
// DEBT: a heavy chain from the back ankle to an iron ball (on the floor, or dangling under a hanging / climbing racer)
export const DebtChain: React.FC<{ j: ReturnType<typeof joints>; f: number; groundY?: number }> = ({ j, f, groundY }) => {
  const a = j.lB.ft, back = -j.f;
  const ball = groundY !== undefined ? [a[0] + back * 95 * j.s, groundY - 17 * j.s] : [a[0] + back * 18 * j.s + 10 * j.s * Math.sin(f / 9), a[1] + 92 * j.s];
  const mid = [(a[0] + ball[0]) / 2, Math.max(a[1], ball[1]) + 14 * j.s];
  const at = (t: number) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mid[0] + t * t * ball[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * mid[1] + t * t * ball[1]];
  return (
    <g>
      {Array.from({ length: 7 }).map((_, i) => {
        const p0 = at(i / 7), p1 = at((i + 1) / 7), deg = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
        return <ellipse key={i} cx={P((p0[0] + p1[0]) / 2)} cy={P((p0[1] + p1[1]) / 2)} rx={P(8 * j.s)} ry={P((i % 2 ? 3 : 5) * j.s)} transform={`rotate(${P(deg)} ${P((p0[0] + p1[0]) / 2)} ${P((p0[1] + p1[1]) / 2)})`}
          fill="none" stroke="#9aa0ab" strokeWidth={P(3.2 * j.s)} />;
      })}
      <circle cx={P(ball[0])} cy={P(ball[1])} r={P(19 * j.s)} fill="#23262e" stroke={`rgb(${COIN_RED})`} strokeWidth={P(2.5 * j.s)} />
      <text x={P(ball[0])} y={P(ball[1] + 5 * j.s)} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={P(15 * j.s)} fill={OFF_WHITE}>-$</text>
    </g>
  );
};
// INVESTOR / COMPOUND: gold and green sparkles drifting up around the body
export const GoldSparkle: React.FC<{ j: ReturnType<typeof joints>; f: number }> = ({ j, f }) => (
  <g style={{ mixBlendMode: "screen" }}>
    {Array.from({ length: 8 }).map((_, i) => {
      const LIFE = 40, age = (f + i * 5) % LIFE, ph = age / LIFE, R = rand(i * 17 + Math.floor((f + i * 5) / LIFE) * 11 + 1);
      const x = j.hip[0] + (R() - 0.5) * 90 * j.s, y = j.hip[1] + 40 * j.s - ph * 170 * j.s, rr = (2.5 + 2.5 * R()) * j.s;
      return <circle key={i} cx={P(x)} cy={P(y)} r={P(rr)} fill={i % 2 ? `rgb(${ACCENTS.gold})` : `rgb(${MONEY_GREEN})`} opacity={P(Math.sin(Math.PI * ph) * 0.9)} />;
    })}
  </g>
);
// 1%: a black briefcase with a gold clasp in the back hand (the crown is drawn on top)
export const Briefcase: React.FC<{ j: ReturnType<typeof joints> }> = ({ j }) => {
  const [hx, hy] = j.aB.h, w = 40 * j.s, h = 28 * j.s;
  return (
    <g style={{ filter: `drop-shadow(0 0 ${P(6 * j.s)}px ${rgba(ACCENTS.gold, 0.6)})` }}>
      <path d={`M ${P(hx - 8 * j.s)} ${P(hy + 6 * j.s)} q ${P(8 * j.s)} ${P(-10 * j.s)} ${P(16 * j.s)} 0`} fill="none" stroke="#111" strokeWidth={P(4 * j.s)} />
      <rect x={P(hx - w / 2)} y={P(hy + 6 * j.s)} width={P(w)} height={P(h)} rx={P(4 * j.s)} fill="#17181c" stroke={`rgb(${ACCENTS.gold})`} strokeWidth={P(2.2 * j.s)} />
      <rect x={P(hx - 4 * j.s)} y={P(hy + 13 * j.s)} width={P(8 * j.s)} height={P(6 * j.s)} fill={`rgb(${ACCENTS.gold})`} />
    </g>
  );
};

// red sparks crackling off an overdriven body
const Sparks: React.FC<{ j: ReturnType<typeof joints>; k: number; f: number }> = ({ j, k, f }) => {
  const pts = [j.head, j.sh, j.aF.e, j.aF.h, j.aB.e, j.aB.h, j.hip, j.lF.k];
  return (
    <g style={{ mixBlendMode: "screen" }}>
      {Array.from({ length: Math.round(6 + 10 * k) }).map((_, i) => {
        const LIFE = 9, age = (f + i * 3.7) % LIFE, ph = age / LIFE, R = rand(i * 19 + Math.floor((f + i * 3.7) / LIFE) * 7 + 3);
        const o = pts[Math.floor(R() * pts.length)], a = R() * Math.PI * 2, d0 = (18 + 10 * R()) * j.s, d1 = d0 + (14 + 26 * ph) * j.s;
        return <line key={i} x1={P(o[0] + Math.cos(a) * d0)} y1={P(o[1] + Math.sin(a) * d0)} x2={P(o[0] + Math.cos(a) * d1)} y2={P(o[1] + Math.sin(a) * d1)}
          stroke={i % 3 ? `rgb(${AURA})` : "#FFD27A"} strokeWidth={P(3 * j.s)} strokeLinecap="round" opacity={k * (1 - ph)} />;
      })}
    </g>
  );
};

// the instant of a fail: a white snap ring + white / crimson sparks bursting from the racer (scene coordinates)
export const Impact: React.FC<{ x: number; y: number; at: number; size?: number }> = ({ x, y, at, size = 1 }) => {
  const f = useTick();
  const t = (f - at) / 14;
  if (t < 0 || t > 1) return null;
  const k = easeOut(t);
  return (
    <g opacity={1 - t}>
      <circle cx={x} cy={y} r={(20 + 110 * k) * size} fill="none" stroke="#fff" strokeWidth={(9 - 6 * t) * size} />
      <circle cx={x} cy={y} r={(10 + 70 * k) * size} fill="#fff" opacity={0.35 * (1 - t) * (1 - t)} />
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.3, r0 = (30 + 60 * k) * size, r1 = (54 + 120 * k) * size;
        return <line key={i} x1={x + Math.cos(a) * r0} y1={y + Math.sin(a) * r0} x2={x + Math.cos(a) * r1} y2={y + Math.sin(a) * r1} stroke={i % 2 ? "#fff" : `rgb(${ACCENTS.crimson})`} strokeWidth={5 * size} strokeLinecap="round" />;
      })}
    </g>
  );
};

// warm golden (#FACC15) spotlight on the winner from the finish on (scene coordinates: x = racer, y = their feet)
export const GoldenSpot: React.FC<{ x: number; y: number; at: number; top?: number }> = ({ x, y, at, top = ZONE.B.top }) => {
  const f = useTick();
  if (f < at) return null;
  const k = smooth((f - at) / 18), pulse = 0.9 + 0.1 * Math.sin(f / 9), g = ACCENTS.gold;
  return (
    <g opacity={k * pulse} style={{ mixBlendMode: "screen" }}>
      <defs>
        <linearGradient id="goldCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={`rgb(${g})`} stopOpacity="0.04" /><stop offset="1" stopColor={`rgb(${g})`} stopOpacity="0.3" /></linearGradient>
        <radialGradient id="goldPool" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={`rgb(${g})`} stopOpacity="0.5" /><stop offset="1" stopColor={`rgb(${g})`} stopOpacity="0" /></radialGradient>
      </defs>
      <polygon points={`${x - 40},${top} ${x + 40},${top} ${x + 190},${y} ${x - 190},${y}`} fill="url(#goldCone)" />
      <ellipse cx={x} cy={y} rx={230} ry={60} fill="url(#goldPool)" />
    </g>
  );
};

// ── labels (scene coordinates; they live only inside Zone B and the x 120–920 column on screen) ───────────────────────
// name tag: crisp off-white tracked caps on a pill — the racer's muted colour, the accent on the focal racer, neutral when out
export const Tag: React.FC<{ spot: TagSpot; text: string; color: string; focus?: Accent | null; out?: boolean }> = ({ spot, text, color, focus = null, out = false }) => {
  const k = zoneFade(useCam(), { x: spot.x - spot.w / 2, y: spot.y - spot.h / 2, w: spot.w, h: spot.h });
  if (k <= 0.01) return null;
  const ring = focus ? ACCENTS[focus] : out ? OFF_WHITE_RGB : mute(color);
  const fill = focus ? rgba(ACCENTS[focus], 0.24) : out ? "rgba(255,255,255,0.06)" : rgba(mute(color), 0.2);
  return (
    <g opacity={k} style={focus ? { filter: `drop-shadow(0 0 10px ${rgba(ACCENTS[focus], 0.75)})` } : undefined}>
      {/* a solid dark base under the tint: the off-white name stays high-contrast on any floor (Day 365 snow, the golden spot) */}
      <rect x={spot.x - spot.w / 2} y={spot.y - spot.h / 2} width={spot.w} height={spot.h} rx={spot.h / 2} fill="rgba(8,10,16,0.84)" />
      <rect x={spot.x - spot.w / 2} y={spot.y - spot.h / 2} width={spot.w} height={spot.h} rx={spot.h / 2} fill={fill} stroke={rgba(ring, out ? 0.4 : 1)} strokeWidth={focus ? 3 : 2.5} />
      <text x={spot.x + spot.spacing / 2} y={spot.y + spot.size * 0.36} textAnchor="middle" fontFamily={sans} fontWeight={800} fontSize={spot.size} letterSpacing={spot.spacing} fill={OFF_WHITE}>{text}</text>
    </g>
  );
};

// live counter above a racer (reps / %): crisp off-white, the accent glow on the focal racer, a snappy spring pop on milestones
export const countBox = (x: number, y: number, value: string, size: number): Box => {
  const w = textWidth(value, size);
  return { x: x - w / 2, y: y - size * 0.78, w, h: size * 0.86 };
};
export const Count: React.FC<{ x: number; y: number; value: string; size?: number; focus?: Accent | null; out?: boolean; popAge?: number; hidden?: boolean }> = ({ x, y, value, size = 44, focus = null, out = false, popAge, hidden = false }) => {
  const s = size * (out ? 0.82 : 1);
  const k = hidden ? 0 : zoneFade(useCam(), countBox(x, y, value, s));
  if (k <= 0.01) return null;
  const sc = out ? 1 : popScale(popAge, 0.34);
  return (
    <text x={x} y={y} textAnchor="middle" fontFamily={sans} fontWeight={800} fontSize={s} fill={OFF_WHITE} opacity={k}
      transform={sc !== 1 ? `translate(${x} ${y - s * 0.35}) scale(${sc}) translate(${-x} ${-(y - s * 0.35)})` : undefined}
      style={{ filter: focus ? `drop-shadow(0 0 10px ${rgba(ACCENTS[focus], 0.95)})` : "drop-shadow(0 2px 4px rgba(0,0,0,0.9))" }}>{value}</text>
  );
};

// tiny 1–3 word speech bubble (pops in, holds ~1.6 s), kept inside Zone B and the column on screen
const BUBBLE = { size: 30, h: 58 } as const;
export const bubbleBox = (x: number, y: number, text: string, side: 1 | -1): Box => {
  const w = textWidth(text, BUBBLE.size, 0.5) + 36;
  return { x: x + side * 30 - (side < 0 ? w : 0), y: y - BUBBLE.h - 24, w, h: BUBBLE.h };
};
export const bubbleOn = (f: number, at: number, hold = 48) => f >= at && f <= at + hold + 8;
// `own` / `avoid` / `spot` (moving races, via RaceBubbles): the speaker's head pill, every pill drawn this frame and the spot
// the line keeps (zones.bubbleSpots: above the pill, beside it or beside the head, with a side tail); without them a bubble
// keeps its place above the anchor
export const Bubble: React.FC<{ x: number; y: number; text: string; at: number; hold?: number; side?: 1 | -1; own?: Box | null; avoid?: (Box | null)[]; spot?: number }> = ({ x, y, text, at, hold = 48, side = 1, own = null, avoid = [], spot }) => {
  const f = useTick();
  const cam = useCam();
  if (!bubbleOn(f, at, hold)) return null;
  const s = pop(f - at, { damping: 11, stiffness: 190 });
  const out = f > at + hold ? 1 - (f - at - hold) / 8 : 1;
  const b = placeBubble(bubbleBox(x, y, text, side), side, x, own, (sx, sy) => toScreen(cam, sx, sy), cam.z, avoid, spot);
  const bx = b.x, by = b.y, tx = clamp(x + side * 30, bx + 24, bx + b.w - 24), cy = by + b.h / 2;
  // the tail: down to the anchor above the pill, or sideways at the pill / the head when the bubble moved beside it
  const beside = b.tail !== "down" && !!b.tip, right = b.tail === "right";
  const tip: [number, number] = beside && b.tip ? b.tip : [x + side * 8, y - 4];
  const ex = right ? bx + b.w - 2 : bx + 2, [ox, oy] = beside ? tip : [x, Math.max(y, by + b.h + 24)];
  return (
    <g opacity={clamp(out)} transform={`translate(${ox} ${oy}) scale(${0.6 + 0.4 * s}) translate(${-ox} ${-oy})`}>
      <path d={beside ? `M ${ex} ${cy - 11} L ${tip[0]} ${tip[1]} L ${ex} ${cy + 11} Z` : `M ${tx - 14} ${by + b.h - 2} L ${tip[0]} ${tip[1]} L ${tx + 14} ${by + b.h - 2} Z`}
        fill={OFF_WHITE} stroke="#111" strokeWidth={3} strokeLinejoin="round" />
      <rect x={bx} y={by} width={b.w} height={b.h} rx={18} fill={OFF_WHITE} stroke="#111" strokeWidth={3} />
      {beside ? <rect x={right ? bx + b.w - 5 : bx + 1} y={cy - 10} width={4} height={20} fill={OFF_WHITE} />
        : <rect x={tx - 12} y={by + b.h - 5} width={24} height={4} fill={OFF_WHITE} />}
      <text x={bx + b.w / 2} y={by + b.h / 2 + BUBBLE.size * 0.36} textAnchor="middle" fontFamily={sans} fontWeight={800} fontSize={BUBBLE.size} fill="#111">{text}</text>
    </g>
  );
};
// counters never touch a bubble or each other: bubbles win, then the focal racer, then by priority (hidden while they'd collide)
export const hiddenCounts = (counts: { i: number; box: Box; prio: number }[], blockers: Box[]) => {
  const keep: Box[] = [...blockers], hidden = new Set<number>();
  for (const c of [...counts].sort((a, b) => b.prio - a.prio)) {
    if (keep.some((k) => tooClose(k, c.box, PAD))) hidden.add(c.i);
    else keep.push(c.box);
  }
  return hidden;
};

// ── effects ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// smoke / dust puff after a crash or a burnout
export const Smoke: React.FC<{ x: number; y: number; at: number; seed?: number; n?: number; life?: number; scale?: number }> = ({ x, y, at, seed = 3, n = 9, life = 42, scale = 1 }) => {
  const f = useTick();
  const t = (f - at) / life;
  if (t < 0 || t > 1) return null;
  const R = rand(seed + 11);
  return (
    <g style={{ filter: "blur(3px)" }}>
      {Array.from({ length: n }).map((_, i) => {
        const a = -Math.PI * (0.1 + R() * 0.8), v = (50 + R() * 110) * scale, r0 = (14 + R() * 18) * scale;
        const px = x + Math.cos(a) * v * smooth(t) * (R() > 0.5 ? 1 : -1), py = y - 20 * scale + Math.sin(a) * v * smooth(t) * 0.7 - 40 * t * scale;
        return <circle key={i} cx={px} cy={py} r={r0 * (0.6 + 1.6 * t)} fill={i % 3 ? "#7d7f86" : "#a3a6ad"} opacity={0.55 * (1 - t)} />;
      })}
    </g>
  );
};

// embers + heat glow while a racer is "burning" (obsession), cooling to smoke when they burn out
export const Embers: React.FC<{ x: number; y: number; k: number; seed?: number }> = ({ x, y, k, seed = 9 }) => {
  const f = useTick();
  if (k <= 0.02) return null;
  return (
    <g>
      <ellipse cx={x} cy={y} rx={70} ry={110} fill="rgba(255,120,40,0.16)" opacity={k * (0.7 + 0.3 * Math.sin(f / 3))} />
      {Array.from({ length: 12 }).map((_, i) => {
        const LIFE = 20, age = (f + i * 7) % LIFE, ph = age / LIFE, R = rand(seed * 31 + i * 13 + Math.floor((f + i * 7) / LIFE) * 3);
        const px = x + (R() - 0.5) * 90 + Math.sin(ph * 6 + i) * 8, py = y + 60 - ph * (120 + R() * 80);
        return <circle key={i} cx={px} cy={py} r={(2 + R() * 3) * (1 - ph * 0.6)} fill={i % 2 ? "#FFB347" : "#FF6A2B"} opacity={k * (1 - ph)} />;
      })}
    </g>
  );
};

// small speed / effort particles (climbers, reps): streaks streaming away from a point
export const Streaks: React.FC<{ x: number; y: number; color: string; k: number; dir?: number; seed?: number }> = ({ x, y, color, k, dir = 1, seed = 5 }) => {
  const f = useTick();
  if (k <= 0.02) return null;
  return (
    <g>
      {Array.from({ length: 8 }).map((_, i) => {
        const LIFE = 14, age = (f + i * 2) % LIFE, ph = age / LIFE, R = rand(seed * 17 + i * 5 + Math.floor((f + i * 2) / LIFE) * 7);
        const ox = (R() - 0.5) * 60, len = 18 + R() * 30;
        return <line key={i} x1={x + ox} y1={y + dir * ph * 70} x2={x + ox} y2={y + dir * (ph * 70 + len)} stroke={rgba(color, 0.8)} strokeWidth={3} strokeLinecap="round" opacity={k * (1 - ph)} />;
      })}
    </g>
  );
};

// ── weather (screen layer, inside the safe window) ───────────────────────────────────────────────────────────────────
export const WeatherLayer: React.FC<{ kind: Weather; k?: number }> = ({ kind, k = 1 }) => {
  const f = useTick();
  if (k <= 0.02 || kind === "clear") return null;
  const W = 1080, H = SAFE.bottom - SAFE.top;
  if (kind === "snow")
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", left: 0, top: SAFE.top, opacity: k }}>
        {Array.from({ length: 70 }).map((_, i) => {
          const R = rand(400 + i * 7), sp = 1.2 + R() * 2.2, x0 = R() * W, y = ((R() * H + f * sp) % (H + 20)) - 10;
          return <circle key={i} cx={x0 + Math.sin(f / 24 + i) * 16} cy={y} r={2 + R() * 3.5} fill="#fff" opacity={0.75} />;
        })}
        {Array.from({ length: 16 }).map((_, i) => {
          const R = rand(700 + i * 13), sp = 1.4 + R() * 1.6, x0 = R() * W, y = H - ((R() * H + f * sp) % (H + 20));
          return <circle key={`e${i}`} cx={x0 + Math.sin(f / 15 + i) * 22} cy={y} r={2 + R() * 2.5} fill={i % 2 ? "#FFB347" : "#FF7A2B"} opacity={0.55 + 0.35 * Math.sin(f / 4 + i)} />;
        })}
      </svg>
    );
  if (kind === "dawn")
    return <div style={{ position: "absolute", left: 0, top: SAFE.top, width: W, height: H, opacity: 0.55 * k,
      background: "radial-gradient(ellipse at 50% 18%, rgba(255,190,120,0.55) 0%, rgba(255,140,90,0.18) 35%, rgba(0,0,0,0) 65%)" }} />;
  // rain / storm
  const flash = kind === "storm" && f % 150 > 136 ? (f % 150 < 140 ? 0.55 : 0.18) : 0;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", left: 0, top: SAFE.top, opacity: k }}>
        {Array.from({ length: 90 }).map((_, i) => {
          const R = rand(900 + i * 11), sp = 26 + R() * 18, x0 = R() * (W + 200), y = ((R() * H + f * sp) % (H + 120)) - 60;
          return <line key={i} x1={x0 - y * 0.25} y1={y} x2={x0 - y * 0.25 - 9} y2={y + 34} stroke="#9fb3c8" strokeWidth={2} opacity={0.55} />;
        })}
      </svg>
      {flash > 0 && <div style={{ position: "absolute", left: 0, top: SAFE.top, width: W, height: H, background: `rgba(220,230,255,${flash * k})` }} />}
    </>
  );
};

// subtle film grain (3.5 %): fresh noise every frame, 2 px grain, over the whole picture (HUD included)
export const GRAIN = 0.035;
export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <svg viewBox="0 0 540 960" width={1080} height={1920} preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: 0, opacity: GRAIN, pointerEvents: "none" }}>
      <filter id="raceGrain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.92" numOctaves={1} seed={frame % 97} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={540} height={960} filter="url(#raceGrain)" />
    </svg>
  );
};

// ── HUD (screen layer: never moved by the camera) ────────────────────────────────────────────────────────────────────
// high-contrast bold sans: white / crisp off-white with a subtle dark stroke + drop shadow; words set with a 0.28 em gap
const SHADOW = "0 0 22px rgba(0,0,0,0.85), 0 3px 10px rgba(0,0,0,0.95)";
const STROKE = { WebkitTextStroke: "1.5px rgba(0,0,0,0.55)", paintOrder: "stroke fill" } as const;
export const Words: React.FC<{ line: string }> = ({ line }) => (
  <div style={{ display: "flex", justifyContent: "center", gap: `${WORD_GAP}em`, whiteSpace: "nowrap" }}>
    {line.split(" ").map((w, i) => <span key={i}>{w}</span>)}
  </div>
);
const textBlock = (top: number, size: number): React.CSSProperties => ({
  position: "absolute", left: COL.left, width: COL.width, top, textAlign: "center", fontFamily: sans, fontWeight: 800, fontSize: size, lineHeight: LINE,
});

// Zone A — the bet header, on screen at frame 0 (no fade): the live counter line (pops on milestones) over the one-line bet
export const Header: React.FC<{ live?: string; bet: string; hide?: number; livePop?: number }> = ({ live, bet, hide = 0, livePop }) => {
  const L = headerLayout(live, bet, measure);
  const sc = popScale(livePop, 0.16);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - hide }}>
      {L.live && (
        <div style={{ ...textBlock(L.liveTop, L.live.size), color: "#FFFFFF", textShadow: SHADOW, ...STROKE, transform: `scale(${sc})`, transformOrigin: "50% 55%" }}>
          {L.live.lines.map((l, i) => <Words key={i} line={l} />)}
        </div>
      )}
      <div style={{ ...textBlock(L.betTop, L.bet.size), color: OFF_WHITE, textShadow: SHADOW, ...STROKE }}>
        {L.bet.lines.map((l, i) => <Words key={i} line={l} />)}
      </div>
    </div>
  );
};

// Zone C — the 2–3 word fail callout, crimson like the failing racer's rim, with a snappy spring pop
export const Callout: React.FC<{ text: string; at: number; hold?: number }> = ({ text, at, hold = 34 }) => {
  const f = useTick();
  if (f < at || f > at + hold + 6) return null;
  const s = pop(f - at, { damping: 9, stiffness: 260, mass: 0.7 });
  const out = f > at + hold ? 1 - (f - at - hold) / 6 : 1;
  const c = calloutLayout(text, measure), red = ACCENTS.crimson;
  return (
    <div style={{ ...textBlock(c.top, c.size), color: `rgb(${red})`, opacity: clamp(out) * Math.min(1, s * 1.6), transform: `scale(${0.45 + 0.55 * s}) rotate(${(1 - Math.min(1, s)) * -4}deg)`,
      textShadow: `0 0 24px ${rgba(red, 0.55)}, ${SHADOW}`, WebkitTextStroke: "2px rgba(0,0,0,0.6)", paintOrder: "stroke fill" }}>
      {c.lines.map((l, i) => <Words key={i} line={l} />)}
    </div>
  );
};

// Zone C — time-jump card ("30 DAYS LATER"): a flash over the picture, then a dark card across the caption zone for ~1 s
export const JumpCard: React.FC<{ text: string; at: number; hold?: number }> = ({ text, at, hold = 30 }) => {
  const f = useTick();
  const t = f - at;
  if (t < 0 || t > hold + 8) return null;
  const inK = smooth(t / 5), out = t > hold ? 1 - (t - hold) / 8 : 1, flash = t < 4 ? 1 - t / 4 : 0, s = pop(t);
  const c = jumpLayout(text, measure);
  return (
    <>
      {flash > 0 && <div style={{ position: "absolute", left: 0, top: SAFE.top, width: 1080, height: SAFE.bottom - SAFE.top, background: `rgba(255,255,255,${0.45 * flash})` }} />}
      <div style={{ position: "absolute", left: COL.left, width: COL.width, top: JUMP_BAND.top, height: JUMP_BAND.height, borderRadius: 26, background: "rgba(8,9,12,0.8)", opacity: clamp(out),
        border: `2px solid ${rgba(OFF_WHITE_RGB, 0.7)}`, transform: `scaleX(${inK})`, boxSizing: "border-box" }} />
      <div style={{ ...textBlock(c.top, c.size), color: OFF_WHITE, opacity: clamp(out) * inK, transform: `scale(${0.55 + 0.45 * s})`, textShadow: SHADOW, ...STROKE }}>
        {c.lines.map((l, i) => <Words key={i} line={l} />)}
      </div>
    </>
  );
};

// Zone A — the one-line debate / comment prompt: replaces the bet header and holds to the very last frame (no brand card)
export const EndPrompt: React.FC<{ text: string; at: number }> = ({ text, at }) => {
  const f = useTick();
  if (f < at) return null;
  const s = pop(f - at, { damping: 13, stiffness: 340, mass: 0.6 }); // on screen ≤ 1 s: it has to land at once
  // one clean line: the largest size (78 → 56 px) at which the whole prompt fits the 800 px column
  const c = promptLayout(text, measure);
  return (
    <div style={{ ...textBlock(c.top, c.size), whiteSpace: "nowrap", color: "#FFFFFF", opacity: Math.min(1, s * 1.3), transform: `scale(${0.85 + 0.15 * Math.min(1, s)})`, textShadow: SHADOW, ...STROKE }}>
      {c.lines.map((l, i) => <Words key={i} line={l} />)}
    </div>
  );
};

// impact shake (user, 2026-12-04: 3–5 px) on every impact — fails, drops, engulfs, time-jump bass drops: a 4 px (x) / 3 px (y)
// jolt (≈ 5 px at its peak), decaying over 12 ticks
export const SHAKE = { x: 4, y: 3, decay: 12 } as const;
export const shakeAt = (impacts: number[], f: number) => {
  let k = 0;
  for (const t0 of impacts) { const t = f - t0; if (t >= 0 && t < SHAKE.decay) k = Math.max(k, Math.pow(1 - t / SHAKE.decay, 1.6)); }
  return { x: Math.sin(f * 2.7 + 1.1) * SHAKE.x * k, y: Math.cos(f * 3.1) * SHAKE.y * k };
};

// ── Creative Director labels (user, 2026-12-04) ──────────────────────────────────────────────────────────────────────
// Moving races: the colour-coded name pill rides directly above the racer's head ("EGO 62%"), its live counter inside;
// `lift` (from zones.stackPills, eased over neighbouring ticks) stacks it above a neighbour's pill instead of touching it,
// and a pointer runs down to the head. On screen it is nudged into the x 120–920 column and fades out beyond Zone B.
// A racer who is out keeps a struck-through pill for 1 s, which then clears away (`pillGone`) and returns, dimmed, for the
// final question.
export const HeadPill: React.FC<{ x: number; headTop: number; feetY: number; lift?: number; name: string; value?: string; color: string;
  focus?: Accent | null; out?: boolean; popAge?: number; gone?: number }> = ({ x, headTop, feetY, lift = 0, name, value = "", color, focus = null, out = false, popAge, gone = 0 }) => {
  const cam = useCam();
  const w = pillWidth(name, value, measure), h = PILL_H;
  const y = headTop - PILL.above - h - lift, below = false;
  void feetY;
  const dx = pillShift(cam, x, w);
  const k = zoneFade(cam, { x: x - w / 2 + dx, y, w, h }) * (1 - gone);
  if (k <= 0.01) return null;
  const cx = x + dx, sc = out ? 1 : popScale(popAge, 0.22);
  const ring = focus ? ACCENTS[focus] : out ? OFF_WHITE_RGB : mute(color);
  const nameW = measure(name, PILL.size, PILL.size * PILL.track), left = cx - w / 2 + PILL.padX;
  const tipY = below ? feetY + 6 : headTop - 6, edgeY = below ? y : y + h;
  return (
    <g opacity={k * (out ? 0.7 : 1)} transform={sc !== 1 ? `translate(${cx} ${y + h / 2}) scale(${sc}) translate(${-cx} ${-(y + h / 2)})` : undefined}
      style={focus ? { filter: `drop-shadow(0 0 10px ${rgba(ACCENTS[focus], 0.75)})` } : undefined}>
      <path d={`M ${P(cx - 9)} ${P(edgeY)} L ${P(x)} ${P(tipY)} L ${P(cx + 9)} ${P(edgeY)} Z`} fill={`rgb(${ring})`} opacity={0.9} />
      <rect x={P(cx - w / 2)} y={P(y)} width={P(w)} height={P(h)} rx={h / 2} fill="rgba(8,10,16,0.88)" />
      <rect x={P(cx - w / 2)} y={P(y)} width={P(w)} height={P(h)} rx={h / 2} fill={focus ? rgba(ACCENTS[focus], 0.26) : out ? "rgba(255,255,255,0.05)" : rgba(color, 0.28)}
        stroke={rgba(ring, out ? 0.45 : 1)} strokeWidth={focus ? 3 : 2.5} />
      <text x={P(left)} y={P(y + h / 2 + PILL.size * 0.36)} fontFamily={sans} fontWeight={800} fontSize={PILL.size} letterSpacing={PILL.size * PILL.track} fill={OFF_WHITE}
        textDecoration={out ? "line-through" : undefined}>{name}</text>
      {value && <text x={P(left + nameW + WORD_GAP * PILL.size)} y={P(y + h / 2 + PILL.value * 0.36)} fontFamily={sans} fontWeight={800} fontSize={PILL.value}
        fill={OFF_WHITE}>{value}</text>}
    </g>
  );
};

// Stationary challenges: the Zone A scoreboard — the bold bet as its title over the live hub (KG / DAY) and one cell per racer
// in lane order: name over its live counter. The focal racer's cell wears the beat's accent; a racer who is out is struck
// through with its counter frozen in crimson.
export type BoardCell = { name: string; value: string; color: string; focus?: Accent | null; out?: boolean; popAge?: number; win?: boolean };
export const Scoreboard: React.FC<{ bet: string; hub: { label: string; value: string; popAge?: number }; cells: BoardCell[]; hide?: number }> = ({ bet, hub, cells, hide = 0 }) => {
  const L = boardLayout(bet, cells.map((c) => c.name), measure);
  if (hide >= 0.99) return null;
  const abs = (b: Box): React.CSSProperties => ({ position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, boxSizing: "border-box" });
  const value = (v: string, color: string, popAge?: number): React.CSSProperties => ({ position: "absolute", left: 0, right: 0, top: 46, textAlign: "center", fontFamily: sans,
    fontWeight: 800, fontSize: BOARD.value, lineHeight: 1, color, textShadow: SHADOW, transform: `scale(${popScale(popAge, 0.3)})`, transformOrigin: "50% 60%" });
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - hide }}>
      <div style={{ ...abs(L.box), borderRadius: 28, background: "rgba(8,10,16,0.62)", border: `2px solid ${rgba(OFF_WHITE_RGB, 0.22)}` }} />
      <div style={{ ...textBlock(L.titleBox.y, L.title.size), color: "#FFFFFF", textShadow: SHADOW, ...STROKE }}>
        {L.title.lines.map((l, i) => <Words key={i} line={l} />)}
      </div>
      <div style={{ ...abs(L.hub), borderRadius: 18, background: "rgba(255,255,255,0.08)", border: `2px solid ${rgba(OFF_WHITE_RGB, 0.5)}` }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 12, textAlign: "center", fontFamily: sans, fontWeight: 800, fontSize: 20, letterSpacing: "0.12em", color: OFF_WHITE }}>{hub.label}</div>
        <div style={value(hub.value, "#FFFFFF", hub.popAge)}>{hub.value}</div>
      </div>
      {cells.map((c, i) => {
        const b = L.cells[i], ring = c.focus ? ACCENTS[c.focus] : c.out ? OFF_WHITE_RGB : c.color;
        return (
          <div key={i} style={{ ...abs(b), borderRadius: 18, overflow: "hidden", opacity: c.out && !c.focus ? 0.62 : 1,
            background: c.focus ? rgba(ACCENTS[c.focus], 0.2) : rgba(mute(c.color), 0.16), border: `${c.focus ? 3 : 2}px solid ${rgba(ring, c.out ? 0.4 : 0.95)}`,
            boxShadow: c.focus ? `0 0 18px ${rgba(ACCENTS[c.focus], 0.7)}` : undefined }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 6, background: `rgb(${c.out ? mute(c.color, 0.7) : c.color})` }} />
            <div style={{ position: "absolute", left: 0, right: 0, top: 14, textAlign: "center", fontFamily: sans, fontWeight: 800, fontSize: b.size, letterSpacing: `${BOARD.track}em`,
              color: OFF_WHITE, whiteSpace: "nowrap", textDecoration: c.out ? "line-through" : undefined }}>{c.name}</div>
            <div style={value(c.value, c.out ? `rgb(${ACCENTS.crimson})` : c.win ? `rgb(${ACCENTS.gold})` : "#FFFFFF", c.out ? undefined : c.popAge)}>{c.value}</div>
          </div>
        );
      })}
    </div>
  );
};

// a fallen racer's pill: struck through for 1 s, then cleared away; back (dimmed) 0.3 s after the finish for the final question
export const pillGone = (out: number | undefined, finish: number, t: number) =>
  out === undefined || t < out ? 0 : clamp((t - out - 1.0) / 0.4) * (1 - clamp((t - finish - 0.3) / 0.4));
// pill stacking eased over ± 9 ticks (sampled every 3), so a pill that has to make room glides up and back down
// `cam`: stack the pills where HeadPill draws them — after the column clamp (pillShift) — so a pill pushed in from the
// frame edge can never land on its neighbour (2026-12-04)
// Pills that are off screen (zoneFade ≈ 0 at their natural spot) take no room — before 2026-12-04 an off-screen racer's
// clamped pill still pushed the visible ones up. The eased lifts are an average of several stackings, which can put a pill
// on a neighbour's slot, so a final stackPills pass starts from them and settles any pair that would touch (test render
// 2026-12-04: FIRST JOB under COMPOUND in the rope close-up).
export const pillLifts = (pills: (t: number) => PillIn[], f: number, cam?: CamState, half = 9, step = 3) => {
  const placed = (t: number) => pills(t).map((p) => {
    if (!cam) return p;
    const x = p.x + pillShift(cam, p.x, p.w);
    const hidden = p.hidden || zoneFade(cam, { x: x - p.w / 2, y: p.headTop - PILL.above - PILL_H, w: p.w, h: PILL_H }) <= 0.01;
    return { ...p, x, hidden };
  });
  let acc: number[] | null = null, n = 0;
  for (let d = -half; d <= half; d += step) {
    const l = stackPills(placed(Math.max(0, f + d))), wgt = half + step - Math.abs(d);
    acc = acc ? acc.map((a, i) => a + l[i] * wgt) : l.map((v) => v * wgt);
    n += wgt;
  }
  // never below the stacking this very tick needs, then settled so no two visible pills touch while the easing catches up
  const cur = placed(f), now = stackPills(cur);
  return stackPills(cur, (acc ?? []).map((a, i) => Math.max(a / n, now[i])));
};
// the scene box of a head pill (after the column clamp and the stacking lift), and of every pill HeadPill draws this frame
// (null when the pill is cleared away or off screen) — what a speech bubble must not land on
export const pillBox = (p: PillIn, lift: number, cam: CamState): Box => {
  const x = p.x + pillShift(cam, p.x, p.w);
  return { x: x - p.w / 2, y: p.headTop - PILL.above - PILL_H - lift, w: p.w, h: PILL_H };
};
export const pillBoxes = (pills: PillIn[], lift: number[], cam: CamState): (Box | null)[] => pills.map((p, i) => {
  if (p.hidden) return null;
  const box = pillBox(p, lift[i] ?? 0, cam);
  return zoneFade(cam, box) > 0.01 ? box : null;
});
// a moving race's speech bubble: the side it leans to (`lean`, on its first tick) and ONE spot (zones.bubbleSpots' k) for
// its whole line — the one free on the most ticks of it (ties: the lower k, so above the pill wins) — so it never jumps while
// it talks, however the camera and the pills move. `pillsAt(t)` / `camAt(t)` = the head pills / the camera (no shake) at
// tick t, `lean(x, cam)` = the side a bubble over head x leans to. Pure, memoized per race.
const plans = new WeakMap<object, Map<string, { side: 1 | -1; k: number }>>();
export const bubblePlan = (r: object, text: string, i: number, at: number, pillsAt: (t: number) => PillIn[],
  camAt: (t: number) => CamState, lean: (x: number, cam: CamState) => 1 | -1, hold = 48) => {
  const memo = plans.get(r) ?? new Map<string, { side: 1 | -1; k: number }>(), key = `${i}|${at}|${text}`;
  plans.set(r, memo);
  const hit = memo.get(key);
  if (hit) return hit;
  let side: 1 | -1 = 1;
  const free = [0, 0, 0, 0, 0];
  for (let t = at; t <= at + hold + 8; t += 2) { // every 1/15 s of the line (+ its fade-out, which counts half)
    const cam = camAt(t), pills = pillsAt(t), lift = pillLifts(pillsAt, t, cam), p = pills[i], own = pillBox(p, lift[i], cam);
    if (t === at) side = lean(p.x, cam);
    const shown = pillBoxes(pills, lift, cam);
    for (const s of bubbleSpots(bubbleBox(p.x, own.y - 4, text, side), side, p.x, own, (sx, sy) => toScreen(cam, sx, sy), cam.z))
      if (spotFree(s, own, shown)) free[s.k] += t > at + hold ? 0.5 : 1;
  }
  const plan = { side, k: free.indexOf(Math.max(...free)) };
  memo.set(key, plan);
  return plan;
};
// a moving race's speech bubbles, drawn after (over) the head pills so a pill never covers a line; each keeps the one spot
// bubblePlan picked for it. `lean(i, x, cam)` = the side racer i's bubble leans to, `fade(i)` = how far racer i has faded
// out of the scene (the escape wave), `shown` = the pills drawn this frame (pillBoxes)
type Speaker = { bubbles?: { at: number; text: string }[] };
export const RaceBubbles: React.FC<{ r: { racers: Speaker[] }; pills: PillIn[]; lift: number[]; shown: (Box | null)[];
  pillsAt: (t: number) => PillIn[]; camAt: (t: number) => CamState; lean: (i: number, x: number, cam: CamState) => 1 | -1;
  fade?: (i: number) => number }> = ({ r, pills, lift, shown, pillsAt, camAt, lean, fade = () => 0 }) => {
  const f = useTick(), cam = useCam();
  return (
    <g>
      {r.racers.map((x, i) => (x.bubbles ?? []).map((bb, k) => {
        const at = fr(bb.at), gone = fade(i);
        if (!bubbleOn(f, at) || gone >= 1) return null;
        const plan = bubblePlan(r, bb.text, i, at, pillsAt, camAt, (hx, c) => lean(i, hx, c));
        return (
          <g key={`${i}-${k}`} opacity={1 - gone}>
            <Bubble x={pills[i].x} y={pills[i].headTop - PILL.above - PILL_H - lift[i] - 4} text={bb.text} at={at} side={plan.side} spot={plan.k}
              own={pillBox(pills[i], lift[i], cam)} avoid={shown} />
          </g>
        );
      }))}
    </g>
  );
};
