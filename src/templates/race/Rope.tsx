import React from "react";
import { joints, type Pose } from "../viral/rig";
import { pillBoxes, pillGone, RaceBubbles, Embers, GoldenSpot, HeadPill, Impact, Racer, Smoke, Streaks, measure, pillLifts, popAgeOf, useCam, useTick, type CamState } from "./fx";
import { cash, netWorth, rescuedWorth, stepped } from "./money";
import { ACCENTS, cameraAt, TICK, clamp, easeOut, focusAt, fr, glide, leaderAt, lerp, hasCrown, propOf, rageOf, rgba, smooth, strainOf, winnerIndex, type RaceRacer, type RaceSpec } from "./spec";
import { GROUND, lanes, mute, pillWidth } from "./zones";
import type { LayoutKit, Sfx } from "./kit";

// rope-climb-race: 4–5 colour-coded climbers race up vertical ropes to the checkered finish beam. The surgers shoot ahead
// early, then slip and fall in smoke; the obsessive burns out; the steady one reaches the top and pulls DAY 1 up after them
// (DAY 1 keeps its own net worth: only the winner hits $1M).
// Zone B framing: the finish beam sits just under the header (y 404), the ropes hang to the floor at y 1176 in lanes centred
// on the text column; climbers grip the rope hand over hand with their legs wrapped. Creative Director (user, 2026-12-04):
// each climber's name pill + live % rides directly above their head; the camera follows the pack up the ropes (×1.1) and
// pushes in ×1.32 on every fall. Underdog twist: the winner starts last (below DAY 1) while the leaders flash a money taunt ("EASY MONEY").
const BEAM_Y = 404, SCALE = 0.9, PULL = 1.8, PULL_AT = 0.4; // the rescue: the pull starts PULL_AT s after the finish, lasts PULL s
const REACH = 210 * SCALE / 0.9; // hip → top hand when the arm is straight up the rope
const TOP_HIP = BEAM_Y + 18 + Math.round(REACH), BOTTOM_HIP = GROUND - 156 * SCALE;
const xsFor = (n: number) => lanes(n, n >= 5 ? 170 : 200);
const HI: [number, number] = [-178, 0], LO: [number, number] = [-120, -128]; // top hand straight up / lower hand, elbow out
const mixL = (a: [number, number], b: [number, number], t: number): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// height 0 → 1 (top) of climber i at tick f, before any fall — the race is already on at frame 0 (mid-action hook): the
// fake-out surger (first to fall) is ahead, the DAY 1 rookie has only just started
const startOf = (r: RaceSpec, x: RaceRacer) => {
  if (x.role === "surge") return r.racers.filter((y) => y.role === "surge").every((y) => (y.out ?? 99) >= (x.out ?? 99)) ? 0.3 : 0.26;
  if (x.winner && r.twist === "underdog") return 0.03; // the underdog: last on the ropes at frame 0
  return ({ burnout: 0.22, rookie: r.twist === "underdog" ? 0.08 : 0.06 } as Record<string, number>)[x.role ?? "steady"] ?? 0.18;
};
const climb = (r: RaceSpec, x: RaceRacer, f: number): number => {
  const h0 = startOf(r, x);
  return h0 + (1 - h0) * rawClimb(r, x, f);
};
const rawClimb = (r: RaceSpec, x: RaceRacer, f: number): number => {
  const t = f / TICK, fin = r.finish, out = x.out;
  switch (x.role) {
    case "surge": return 0.82 * easeOut(t / Math.max(1, (out ?? fin) - 0.4));
    case "burnout": return 0.72 * Math.pow(clamp(t / (out ?? fin)), 0.8); // ahead of the steady one until it burns out
    case "rookie": return t < fin + PULL_AT ? 0.3 * Math.pow(clamp(t / fin), 1.1) : lerp(0.3, 1, smooth((t - fin - PULL_AT) / PULL));
    default: return Math.min(1, Math.pow(clamp(t / fin), 1.08));
  }
};
const state = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i], xs = xsFor(r.racers.length)[i];
  const out = x.out !== undefined ? fr(x.out) : Infinity, after = f - out;
  const h = climb(r, x, Math.min(f, out));
  const hip = lerp(BOTTOM_HIP, TOP_HIP, h);
  if (after < 0) {
    // hand over hand on the rope (one hand straight up, the other lower with the elbow out), legs wrapped round it
    const u = 0.5 + 0.5 * Math.sin((h * 46 + i * 0.37) * Math.PI);
    const pose: Pose = { x: xs + 4, y: hip, scale: SCALE, torso: 2, head: -8, armF: mixL(HI, LO, u), armB: mixL(LO, HI, u), legF: [lerp(60, 48, u), lerp(120, 96, u)], legB: [lerp(48, 60, u), lerp(96, 120, u)] };
    return { pose, h, after, lying: 0, speed: Math.abs(climb(r, x, f) - climb(r, x, f - 3)) * 30 };
  }
  // the fall: drop to the ground (14 ticks), then lie there in the smoke
  const t = clamp(after / 14), y = hip + (BOTTOM_HIP + 50 - hip) * t * t, k = smooth((after - 14) / 12);
  const pose: Pose = after < 14
    ? { x: xs + 6 + t * 18, y, scale: SCALE, torso: 18 * t, head: 20 * t, armF: [150, 20], armB: [-140, -20], legF: [20, 40], legB: [-30, 30] }
    : { x: xs + 24, y: lerp(BOTTOM_HIP + 50, GROUND - 28, k), scale: SCALE, torso: lerp(18, 80, k), head: lerp(20, 10, k), armF: [lerp(150, 40, k), 20], armB: [lerp(-140, 70, k), 20], legF: [lerp(20, 96, k), 10], legB: [lerp(-30, 86, k), 6] };
  return { pose, h, after, lying: k, speed: 0 };
};
// the name pill above climber i: over the highest of the head (+ crown) and the top hand
const pillIn = (r: RaceSpec, i: number, t: number) => {
  const x = r.racers[i], s = state(r, i, t), j = joints(s.pose), R = 22 * j.s;
  const top = Math.min(j.head[1] - R * (hasCrown(x.name) ? 2 : 1.05), s.after >= 0 ? Infinity : Math.min(j.aF.h[1], j.aB.h[1]) - 10);
  const prio = focusAt(r, t).i === i ? 3 : s.after >= 0 ? 0 : x.role === "rookie" ? 1 : 2;
  return { x: j.head[0], headTop: top, feetY: Math.max(j.lF.ft[1], j.lB.ft[1]), w: pillWidth(x.name, worthOf(r, i, t), measure), prio, hidden: pillGone(x.out, r.finish, t / TICK) > 0.99 };
};
// the camera follows the pack up the ropes: between the leader and the climbers' mean (DAY 1 aside), eased; y 800 keeps the
// beam and the floor in frame at the start, y 620 frames the finish
const followY = (r: RaceSpec, t: number) => {
  const alive = r.racers.map((_, i) => i).filter((i) => r.racers[i].role !== "rookie" && !(r.racers[i].out !== undefined && t >= fr(r.racers[i].out!)));
  const ys = alive.map((i) => { const j = joints(state(r, i, t).pose); return (j.hip[1] + j.sh[1]) / 2; });
  if (!ys.length) return 620;
  return clamp((Math.min(...ys) + ys.reduce((a, b) => a + b, 0) / ys.length) / 2, 620, 800);
};
// the live % (how far up the rope the hips are), the leader and the header's live line
const pctAt = (r: RaceSpec, i: number, f: number) => Math.round(clamp((BOTTOM_HIP - state(r, i, f).pose.y) / (BOTTOM_HIP - TOP_HIP)) * 100);
// Stickman Finance (2026-12-04): the pill shows net worth — $1,000 at the bottom of the rope, $1,000,000 at the finish beam.
// The rescued DAY 1 racer (rookie) is the exception: pulled to the beam by the winner, it keeps what it earned itself plus a
// small bump (money.rescuedWorth), so only the winner reaches $1M; its pill pops once as the bump lands, not every 25 % of the pull
const worthAt = (r: RaceSpec, i: number, f: number) => {
  if (r.racers[i].role !== "rookie") return netWorth(pctAt(r, i, f) / 100);
  const start = fr(r.finish + PULL_AT);
  return rescuedWorth(netWorth(pctAt(r, i, Math.min(f, start)) / 100), smooth((f - start) / fr(PULL)));
};
const worthOf = (r: RaceSpec, i: number, f: number) => cash(stepped(worthAt(r, i, f)));
const popKey = (r: RaceSpec, i: number, f: number) => {
  if (r.racers[i].role !== "rookie") return Math.floor(pctAt(r, i, f) / 25);
  const start = fr(r.finish + PULL_AT);
  return f < start + fr(PULL) ? Math.floor(pctAt(r, i, Math.min(f, start)) / 25) : 99;
};
const liveAt = (r: RaceSpec, f: number) => {
  if (f >= fr(r.finish)) return `${r.racers[winnerIndex(r)].name} WINS`;
  return `${r.racers[leaderAt(r, "rope", (i, t) => climb(r, r.racers[i], t), f)].name} LEADS`;
};

const Scene: React.FC<{ race: RaceSpec }> = ({ race: r }) => {
  const f = useTick();
  const XS = xsFor(r.racers.length), w = winnerIndex(r), fin = fr(r.finish), fo = focusAt(r, f);
  const rookie = r.racers.findIndex((x) => x.role === "rookie");
  const states = r.racers.map((_, i) => state(r, i, f)), Wj = joints(states[w].pose);
  const accentOf = (i: number) => (fo.i === i ? fo.accent : null);
  const cam = useCam();
  const pillsAt = (t: number) => r.racers.map((_, k) => pillIn(r, k, t));
  // the camera at any tick (no shake): a speech bubble picks one spot for its whole line from it (fx.bubblePlan)
  const camAt = (t: number): CamState => ({ ...cameraAt(r, t, (k, tt) => rope.pos(r, k, tt), (tt) => rope.wide(r, tt), rope.world?.(r)), sx: 0, sy: 0 });
  const pills = pillsAt(f), lift = pillLifts(pillsAt, f, cam), boxes = pillBoxes(pills, lift, cam);
  const won = f >= fin ? smooth((f - fin) / 6) : 0;
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="rcSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#242836" /><stop offset="1" stopColor="#1d212a" /></linearGradient>
        <pattern id="rcCheck" x={0} y={BEAM_Y - 4} width={16} height={16} patternUnits="userSpaceOnUse"><rect width={8} height={8} fill="#f2f2f2" /><rect x={8} y={8} width={8} height={8} fill="#f2f2f2" /></pattern>
        <linearGradient id="rcFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#32353d" /><stop offset="0.3" stopColor="#212328" /><stop offset="1" stopColor="#17181c" /></linearGradient>
      </defs>
      <rect x={0} y={0} width={1080} height={GROUND} fill="url(#rcSky)" />
      <ellipse cx={520} cy={680} rx={600} ry={340} fill="rgba(190,205,255,0.07)" />
      {/* height marks (25 / 50 / 75 %) across the climbing wall */}
      {[0.25, 0.5, 0.75].map((m) => { const y = lerp(BOTTOM_HIP, TOP_HIP, m) - 40; return <line key={m} x1={120} y1={y} x2={920} y2={y} stroke="#fff" strokeWidth={2} strokeDasharray="6 14" opacity={0.14} />; })}
      {/* a cone of light per rope from the beam: the focal climber's in the beat's accent */}
      {r.racers.map((x, i) => {
        const c = fo.i === i ? ACCENTS[fo.accent] : mute(x.color);
        return <polygon key={i} points={`${XS[i] - 22},${BEAM_Y + 14} ${XS[i] + 22},${BEAM_Y + 14} ${XS[i] + 90},${GROUND} ${XS[i] - 90},${GROUND}`} fill={rgba(c, fo.i === i ? 0.15 : states[i].after >= 0 ? 0.035 : 0.09)} />;
      })}
      {/* the finish beam: wood with a checkered finish band */}
      <rect x={120} y={BEAM_Y - 16} width={800} height={30} rx={6} fill="#76634b" stroke="#2d241a" strokeWidth={3} />
      <rect x={124} y={BEAM_Y - 4} width={792} height={16} fill="#141414" />
      <rect x={124} y={BEAM_Y - 4} width={792} height={16} fill="url(#rcCheck)" opacity={0.9} />
      {/* the winner's stretch of the finish beam lights up gold when they reach it */}
      {won > 0 && <rect x={XS[w] - 70} y={BEAM_Y - 16} width={140} height={30} rx={6} fill={rgba(ACCENTS.gold, 0.9 * won)} style={{ filter: `drop-shadow(0 0 18px ${rgba(ACCENTS.gold, 0.95)})` }} />}
      {r.racers.map((x, i) => <line key={i} x1={XS[i]} y1={BEAM_Y + 14} x2={XS[i] + Math.sin(f / 17 + i) * 4} y2={GROUND} stroke="#c2a578" strokeWidth={7} strokeLinecap="round" />)}
      <rect x={0} y={GROUND} width={1080} height={1920 - GROUND} fill="url(#rcFloor)" />
      <line x1={100} y1={GROUND} x2={980} y2={GROUND} stroke="#5b5f68" strokeWidth={3} />
      <GoldenSpot x={XS[w]} y={TOP_HIP + 130} at={fin} />
      {/* the winner pulls DAY 1 up: a glowing link between their hands */}
      {rookie >= 0 && f > fin + 12 && f < fin + fr(PULL) + 30 && (() => {
        const R = joints(states[rookie].pose);
        return <line x1={Wj.aB.h[0]} y1={Wj.aB.h[1]} x2={R.aF.h[0]} y2={R.aF.h[1]} stroke={rgba(ACCENTS.gold, 0.9)} strokeWidth={6} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 12px ${rgba(ACCENTS.gold, 0.95)})` }} />;
      })()}
      {r.racers.map((x, i) => {
        const s = states[i], out = s.after >= 0, j = joints(s.pose);
        const burn = x.role === "burnout" && !out ? clamp((f - (fr(x.out ?? r.finish) - 150)) / 120) : 0;
        return (
          <g key={i}>
            {x.role === "surge" && !out && <Streaks x={j.hip[0]} y={j.hip[1] + 60} color={mute(x.color)} k={clamp(s.speed * 2)} dir={1} seed={i + 4} />}
            <Embers x={j.sh[0]} y={j.sh[1] + 40} k={burn} seed={i + 1} />
            <Racer pose={s.pose} color={x.color} focus={accentOf(i)} glow={out ? (fo.i === i ? 0.6 : 0) : x.winner && f >= fin ? 1.6 : 0.9} dim={out ? lerp(1, 0.55, s.lying) : 1} groundY={out ? GROUND : undefined}
              strain={strainOf(r, i, f)} prop={propOf(x.name)} rage={rageOf(r, i, f)} lost={out ? s.after : -1} />
            {out && (() => { const h = joints(state(r, i, fr(x.out!) - 1).pose).aF.h; return <Impact x={h[0]} y={h[1]} at={fr(x.out!)} size={0.75} />; })()}
            {out && <Impact x={XS[i]} y={GROUND - 20} at={fr(x.out!) + 14} size={0.9} />}
            {out && <Smoke x={XS[i] + 24} y={GROUND - 10} at={fr(x.out!) + 14} seed={i + 7} scale={1.1} />}
          </g>
        );
      })}
      {/* the name pills ride above the heads, on top of everything in the scene */}
      {r.racers.map((x, i) => (
        <HeadPill key={`p${i}`} x={pills[i].x} headTop={pills[i].headTop} feetY={pills[i].feetY} lift={lift[i]} name={x.name} value={worthOf(r, i, f)}
          color={x.color} focus={accentOf(i)} out={states[i].after >= 0} gone={pillGone(x.out, r.finish, f / TICK)} popAge={states[i].after >= 0 ? undefined : popAgeOf((t) => popKey(r, i, t), f)} />
      ))}
      {/* speech bubbles over the name pills: a pill never covers a line (fx.RaceBubbles) */}
      <RaceBubbles r={r} pills={pills} lift={lift} shown={boxes} pillsAt={pillsAt} camAt={camAt} lean={(i) => (XS[i] > 600 ? -1 : 1)} />
    </svg>
  );
};

export const rope: LayoutKit = {
  Scene,
  pos: (r, i, f) => { const j = joints(state(r, i, f).pose); return { x: xsFor(r.racers.length)[i], y: (j.hip[1] + j.sh[1]) / 2 }; },
  wide: (r, f) => glide((t) => ({ x: 540, y: followY(r, t) }), f),
  live: liveAt, // "EGO LEADS" → "DISCIPLINE WINS"
  milestone: liveAt,
  impacts: (r) => r.racers.filter((x) => x.out !== undefined).flatMap((x) => [fr(x.out!), fr(x.out!) + 14]),
  sfx: (r) => {
    const out: Sfx[] = [];
    r.racers.forEach((x, i) => {
      // a rope grab on every hand switch (until a fall)
      let prev = Math.floor(climb(r, x, 0) * 46 + i * 0.37);
      const end = x.out !== undefined ? fr(x.out) : fr(r.seconds);
      for (let f = 1; f < end; f++) { const k = Math.floor(climb(r, x, f) * 46 + i * 0.37); if (k !== prev) { out.push({ name: "rep", at: f, volume: 0.14 }); prev = k; } }
      if (x.out !== undefined) out.push({ name: "air-whoosh", at: fr(x.out), volume: 0.55 }, { name: "day100-drop", at: fr(x.out), volume: 0.75 }, { name: "crash", at: fr(x.out) + 14, volume: 0.85 });
    });
    out.push({ name: "deep-hit", at: fr(r.finish), volume: 0.85 }, { name: "chime", at: fr(r.finish + PULL + 0.4), volume: 0.6 });
    return out;
  },
};
