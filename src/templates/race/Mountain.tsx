import React from "react";
import { walk, type Pose, joints } from "../viral/rig";
import { pillBoxes, pillGone, RaceBubbles, GoldenSpot, HeadPill, Impact, Racer, Smoke, measure, pillLifts, popAgeOf, useCam, useTick, type CamState } from "./fx";
import { cash, netWorth, stepped } from "./money";
import { ACCENTS, cameraAt, TICK, clamp, easeOut, focusAt, fr, glide, leaderAt, lerp, hasCrown, propOf, rageOf, rgba, smooth, strainOf, winnerIndex, type RaceRacer, type RaceSpec } from "./spec";
import { GROUND, OFF_WHITE, mute, pillWidth } from "./zones";
import type { LayoutKit, Sfx } from "./kit";

// mountain-climb-race: 3–4 colour-coded climbers race up a dark stormy face with live % counters. The leader hits a
// false peak (the cloud cap hides the real summit until lightning tears it open) and slips back, the storm knocks one
// down, the early leader runs out of gas — and the slow starter comes back to take the summit.
// Zone B framing: the face rises from the floor (y 1176) to the summit flag (y ~420), routes stay inside x 120–920.
// (Authored on the earlier 1440-high face; X / Y map it onto Zone B.) Creative Director (user, 2026-12-04): each climber's
// name pill + live % rides above their head, the camera follows the pack up the face (×1.1) and pushes in ×1.32 on every
// fall; the comeback winner starts last while the leaders flash a money taunt ("EASY MONEY").
const X = (x: number) => x - 20, Y = (y: number) => Math.round(540 + (y - 560) * 0.716);
const SCALE = 0.66, SUMMIT = { x: X(540), y: Y(520) }, FALSE_PEAK = { x: X(716), y: Y(842) };
const ROUTES = [
  [[230, 1430], [300, 1300], [280, 1180], [370, 1060], [420, 920], [470, 790], [500, 660], [540, 560]],
  [[430, 1440], [400, 1300], [460, 1160], [430, 1020], [480, 880], [510, 740], [530, 630], [540, 560]],
  [[640, 1440], [680, 1300], [620, 1170], [660, 1030], [610, 900], [585, 765], [560, 640], [540, 560]],
  [[840, 1430], [800, 1300], [850, 1170], [780, 1040], [736, 906], [716, 842], [650, 760], [600, 650], [540, 560]],
].map((pts) => pts.map(([x, y]) => [X(x), Y(y)]));
const FACE = [[40, 1480], [160, 1240], [250, 1150], [330, 1000], [420, 820], [480, 650], [540, 520], [600, 630], [650, 750], [716, 826], [762, 930], [840, 1060], [920, 1220], [1040, 1480]].map(([x, y]) => [X(x), Y(y)]);
// the distant range (screen coordinates; the face hides its middle): far ridge hazier, near ridge lighter and lower
const RIDGES = [
  { fill: "#283041", rim: "rgba(170,186,224,0.34)", pts: [[-20, 770], [60, 706], [128, 748], [200, 664], [262, 718], [330, 676], [400, 720], [640, 700], [706, 660], [780, 716], [852, 646], [924, 704], [996, 668], [1100, 740]] },
  { fill: "#343a48", rim: "rgba(186,200,236,0.3)", pts: [[-20, 930], [54, 872], [112, 902], [172, 842], [236, 894], [300, 866], [360, 910], [760, 900], [820, 858], [880, 896], [944, 836], [1008, 884], [1100, 860]] },
];
const routeFor = (r: RaceSpec, i: number) => (r.racers.length <= 3 ? [ROUTES[0], ROUTES[1], ROUTES[3]][i] : ROUTES[i]);
const lengths = (pts: number[][]) => pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
const at = (pts: number[][], p: number) => {
  const L = lengths(pts), total = L.reduce((a, b) => a + b, 0);
  let d = clamp(p) * total;
  for (let k = 0; k < L.length; k++) { if (d <= L[k]) { const u = d / L[k]; return [lerp(pts[k][0], pts[k + 1][0], u), lerp(pts[k][1], pts[k + 1][1], u)]; } d -= L[k]; }
  return pts[pts.length - 1];
};
const progressOf = (pts: number[][], q: { x: number; y: number }) => {
  const L = lengths(pts), total = L.reduce((a, b) => a + b, 0);
  let d = 0;
  for (let k = 0; k < L.length; k++) { if (pts[k + 1][0] === q.x && pts[k + 1][1] === q.y) return (d + L[k]) / total; d += L[k]; }
  return 0.6;
};

const progress = (r: RaceSpec, i: number, x: RaceRacer, f: number) => {
  const t = f / TICK, fin = r.finish, out = x.out, pts = routeFor(r, i);
  const after = out !== undefined ? t - out : -1;
  switch (x.role) {
    case "falsepeak": {
      const fp = progressOf(pts, FALSE_PEAK), reach = r.false_peak ?? (out ?? fin) - 1.4;
      if (t < reach) return fp * (0.27 + 0.73 * easeOut(t / reach)); // the fake-out leader: ahead from frame 0
      return after < 0 ? fp : lerp(fp, fp - 0.2, smooth(after / 1.1));
    }
    case "storm": {
      const p0 = 0.08 + 0.47 * Math.pow(clamp(t / (out ?? fin)), 0.95);
      return after < 0 ? p0 : lerp(0.55, 0.24, smooth(after / 1.2));
    }
    case "surge": return 0.12 + 0.74 * easeOut(Math.min(t, out ?? fin) / (out ?? fin));
    default: return Math.min(1, 0.03 + 0.97 * Math.pow(clamp(t / fin), 1.8)); // comeback: slow start, then overtakes everyone
  }
};
const state = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i], pts = routeFor(r, i), p = progress(r, i, x, f);
  const pos = at(pts, p), out = x.out !== undefined && f >= fr(x.out), fin = x.winner && f >= fr(r.finish);
  const peak = x.role === "falsepeak" && r.false_peak !== undefined && f >= fr(r.false_peak) && !out;
  const sitK = out ? smooth((f - fr(x.out!)) / 30) : 0;
  const ph = p * 60;
  let pose: Pose;
  if (fin || peak) {
    const v = smooth((f - fr(fin ? r.finish : r.false_peak!)) / 10);
    pose = { x: pos[0], y: pos[1] - 140 * SCALE, scale: SCALE, torso: -4, head: -10, armF: [lerp(40, 160, v), 8], armB: [lerp(-30, -160, v), -8] };
  } else if (out) {
    pose = { x: pos[0], y: pos[1] - lerp(140, 60, sitK) * SCALE, scale: SCALE, torso: lerp(20, 34, sitK), head: 30 * sitK, armF: [lerp(140, 50, sitK), 40], armB: [lerp(-60, 40, sitK), 40], legF: [lerp(30, 84, sitK), 10], legB: [lerp(-20, 76, sitK), 16] };
  } else {
    pose = { x: pos[0], y: pos[1] - 140 * SCALE, scale: SCALE, torso: 24, head: -14, ...walk(ph, 0.9), armF: [150 + 20 * Math.sin(ph), -10], armB: [110 - 20 * Math.sin(ph), 10] };
  }
  return { pose, p, out, fin, peak };
};
const liveAt = (r: RaceSpec, f: number) => {
  if (f >= fr(r.finish)) return `${r.racers[winnerIndex(r)].name} WINS`;
  return `${r.racers[leaderAt(r, "mountain", (i, t) => progress(r, i, r.racers[i], t), f)].name} LEADS`;
};
// Stickman Finance (2026-12-04): net worth up the face — $1,000 at the base, $1,000,000 on the summit
const pctOf = (r: RaceSpec, i: number, t: number) => cash(stepped(netWorth(Math.round(state(r, i, t).p * 100) / 100)));
const pillIn = (r: RaceSpec, i: number, t: number) => {
  const x = r.racers[i], s = state(r, i, t), j = joints(s.pose), R = 22 * j.s;
  const top = Math.min(j.head[1] - R * (hasCrown(x.name) ? 2 : 1.05), j.aF.h[1] - 8, j.aB.h[1] - 8);
  const prio = focusAt(r, t).i === i ? 3 : s.out ? 0 : 2;
  return { x: j.head[0], headTop: top, feetY: Math.max(j.lF.ft[1], j.lB.ft[1]), w: pillWidth(x.name, pctOf(r, i, t), measure), prio, hidden: pillGone(x.out, r.finish, t / TICK) > 0.99 };
};
// the camera follows the pack up the face: between the leader and the climbers' mean, eased (y 820 → 700)
const followY = (r: RaceSpec, t: number) => {
  const alive = r.racers.map((_, i) => i).filter((i) => !(r.racers[i].out !== undefined && t >= fr(r.racers[i].out!)));
  const ys = alive.map((i) => { const j = joints(state(r, i, t).pose); return (j.hip[1] + j.sh[1]) / 2; });
  if (!ys.length) return 700;
  return clamp((Math.min(...ys) + ys.reduce((a, b) => a + b, 0) / ys.length) / 2 - 60, 700, 820);
};

// the cloud cap hides the real summit until the false peak, then lightning tears it open
const capAt = (r: RaceSpec, f: number) => (r.false_peak === undefined ? 0 : 1 - smooth((f - fr(r.false_peak) - 6) / 40));
const strikes = (r: RaceSpec) => [r.false_peak, ...r.racers.filter((x) => x.role === "storm").map((x) => x.out)].filter((t): t is number => t !== undefined).map(fr);

const Scene: React.FC<{ race: RaceSpec }> = ({ race: r }) => {
  const f = useTick();
  const cap = capAt(r, f), w = winnerIndex(r), won = f >= fr(r.finish), fo = focusAt(r, f);
  const flash = Math.max(0, ...strikes(r).map((s) => (f >= s && f < s + 8 ? 1 - (f - s) / 8 : 0)));
  const stormX = r.racers.findIndex((x) => x.role === "storm");
  const states = r.racers.map((_, i) => state(r, i, f));
  const accentOf = (i: number) => (fo.i === i ? fo.accent : null);
  // climbers converge on the summit: the pills stack instead of touching (eased over neighbouring ticks)
  const cam = useCam();
  const pillsAt = (t: number) => r.racers.map((_, k) => pillIn(r, k, t));
  // the camera at any tick (no shake): a speech bubble picks one spot for its whole line from it (fx.bubblePlan)
  const camAt = (t: number): CamState => ({ ...cameraAt(r, t, (k, tt) => mountain.pos(r, k, tt), (tt) => mountain.wide(r, tt), mountain.world?.(r)), sx: 0, sy: 0 });
  const pills = pillsAt(f), lift = pillLifts(pillsAt, f, cam), boxes = pillBoxes(pills, lift, cam);
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="mtSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e2330" /><stop offset="1" stopColor="#232b3b" /></linearGradient>
        <linearGradient id="mtRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a4f59" /><stop offset="1" stopColor="#2b2e35" /></linearGradient>
        <linearGradient id="mtFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#30333b" /><stop offset="0.3" stopColor="#212328" /><stop offset="1" stopColor="#17181c" /></linearGradient>
        <radialGradient id="mtCloud" cx="0.45" cy="0.3" r="0.75"><stop offset="0" stopColor="#4d576b" /><stop offset="1" stopColor="#2a313f" /></radialGradient>
        <radialGradient id="mtGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor={`rgb(${ACCENTS.gold})`} stopOpacity="0.9" /><stop offset="1" stopColor={`rgb(${ACCENTS.gold})`} stopOpacity="0" /></radialGradient>
      </defs>
      <rect x={0} y={0} width={1080} height={1920} fill="url(#mtSky)" />
      <ellipse cx={520} cy={620} rx={600} ry={300} fill="rgba(190,205,255,0.08)" />
      {/* a distant range behind the face (atmospheric depth): fills Zone B's flanks so the subject never floats in flat sky */}
      {RIDGES.map((g, k) => (
        <g key={k}>
          <polygon points={`-20,${GROUND + 40} ${g.pts.map((p) => p.join(",")).join(" ")} 1100,${GROUND + 40}`} fill={g.fill} />
          <polyline points={g.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={g.rim} strokeWidth={3} strokeLinejoin="round" />
          {g.pts.filter((_, n) => n % 2 === 1).map(([x, y], n) => (
            <path key={n} d={`M ${x - 26} ${y + 30} L ${x} ${y} L ${x + 24} ${y + 28} L ${x + 9} ${y + 22} L ${x - 2} ${y + 34} Z`} fill="rgba(214,224,245,0.16)" />
          ))}
        </g>
      ))}
      {won && <circle cx={SUMMIT.x} cy={SUMMIT.y - 30} r={200} fill="url(#mtGlow)" opacity={smooth((f - fr(r.finish)) / 20) * 0.6} />}
      <GoldenSpot x={SUMMIT.x} y={SUMMIT.y} at={fr(r.finish)} top={SUMMIT.y - 90} />
      <polygon points={`0,1920 0,${FACE[0][1]} ${FACE.map((p) => p.join(",")).join(" ")} 1080,${FACE[FACE.length - 1][1]} 1080,1920`} fill="url(#mtRock)" stroke="#646a76" strokeWidth={3} />
      {[[300, 1180, 380, 1120], [520, 980, 600, 1040], [700, 1150, 790, 1100], [430, 760, 500, 820], [250, 1300, 330, 1340], [760, 1290, 850, 1330]].map(([a, b, c, d], k) => <path key={k} d={`M ${X(a)} ${Y(b)} L ${X(c)} ${Y(d)}`} stroke="#25282e" strokeWidth={4} />)}
      <rect x={0} y={GROUND} width={1080} height={1920 - GROUND} fill="url(#mtFloor)" />
      <line x1={100} y1={GROUND} x2={980} y2={GROUND} stroke="#5d616a" strokeWidth={3} />
      {r.racers.map((x, i) => <polyline key={i} points={routeFor(r, i).map((p) => p.join(",")).join(" ")} fill="none" stroke={rgba(fo.i === i ? ACCENTS[fo.accent] : mute(x.color), fo.i === i ? 0.4 : 0.2)} strokeWidth={5} strokeDasharray="10 12" />)}
      {/* summit flag */}
      <line x1={SUMMIT.x} y1={SUMMIT.y} x2={SUMMIT.x} y2={SUMMIT.y - 88} stroke="#ddd" strokeWidth={5} />
      <path d={`M ${SUMMIT.x} ${SUMMIT.y - 88} q 34 ${8 + 6 * Math.sin(f / 4)} 66 0 l 0 34 q -32 ${-8 + 6 * Math.sin(f / 4 + 1)} -66 0 Z`} fill={won ? `rgb(${ACCENTS.gold})` : "#E6E6E6"}
        style={{ filter: won ? `drop-shadow(0 0 16px ${rgba(ACCENTS.gold, 0.9)})` : undefined }} />
      {/* false-peak marker (up and right of the peak, clear of the leader's route) + cloud cap over the real summit */}
      <text x={FALSE_PEAK.x + 62} y={FALSE_PEAK.y - 50} fontFamily="Inter, sans-serif" fontWeight={800} fontSize={26} fill={OFF_WHITE}
        stroke="rgba(0,0,0,0.6)" strokeWidth={5} paintOrder="stroke" opacity={1 - smooth((f - fr(r.false_peak ?? 99) - 20) / 16)}>PEAK?</text>
      {cap > 0.01 && [[540, 430, 150, 66], [460, 560, 190, 72], [600, 590, 200, 66], [530, 500, 170, 64], [690, 640, 140, 48]].map(([cx, cy, rx, ry], k) => (
        <ellipse key={k} cx={X(cx) + Math.sin(f / 40 + k) * 14} cy={Y(cy)} rx={rx} ry={ry} fill="url(#mtCloud)" opacity={0.97 * cap} />
      ))}
      {/* lightning bolt on a strike */}
      {flash > 0 && (() => {
        const tx = stormX >= 0 && fr(r.racers[stormX].out ?? -9) <= f ? at(routeFor(r, stormX), progress(r, stormX, r.racers[stormX], f))[0] : SUMMIT.x + 60;
        return <polyline points={`${tx - 80},430 ${tx - 30},540 ${tx - 60},575 ${tx},700`} fill="none" stroke="#eef4ff" strokeWidth={6} opacity={flash} style={{ filter: "drop-shadow(0 0 16px #cfe0ff)" }} />;
      })()}
      {r.racers.map((x, i) => {
        const s = states[i], j = joints(s.pose);
        return (
          <g key={i}>
            <Racer pose={s.pose} color={x.color} focus={accentOf(i)} glow={s.out ? (fo.i === i ? 0.6 : 0) : s.fin ? 1.7 : 0.95} dim={s.out ? 0.55 : 1} strain={strainOf(r, i, f)}
              prop={propOf(x.name)} rage={rageOf(r, i, f)} lost={s.out ? f - fr(x.out!) : -1} />
            {s.out && (() => { const jj = joints(state(r, i, fr(x.out!)).pose); return <Impact x={jj.hip[0]} y={jj.hip[1]} at={fr(x.out!)} size={0.7} />; })()}
            {s.out && x.role !== "surge" && <Smoke x={j.hip[0]} y={j.hip[1] + 40} at={fr(x.out!) + 4} seed={i + 2} scale={0.8} />}
          </g>
        );
      })}
      {r.racers.map((x, i) => (
        <HeadPill key={`p${i}`} x={pills[i].x} headTop={pills[i].headTop} feetY={pills[i].feetY} lift={lift[i]} name={x.name} value={pctOf(r, i, f)}
          color={x.color} focus={accentOf(i)} out={states[i].out} gone={pillGone(x.out, r.finish, f / TICK)} popAge={states[i].out ? undefined : popAgeOf((t) => Math.floor(progress(r, i, x, t) * 4), f)} />
      ))}
      {/* speech bubbles over the name pills: a pill never covers a line (fx.RaceBubbles) */}
      <RaceBubbles r={r} pills={pills} lift={lift} shown={boxes} pillsAt={pillsAt} camAt={camAt} lean={(i, hx) => (hx > 600 ? -1 : 1)} />
      {flash > 0 && <rect x={0} y={-400} width={1080} height={2600} fill="#dfe8ff" opacity={0.35 * flash} />}
      {won && w >= 0 && <circle cx={SUMMIT.x} cy={SUMMIT.y - 60} r={lerp(40, 160, easeOut((f - fr(r.finish)) / 24))} fill="none" stroke={rgba(ACCENTS.gold, 0.75)} strokeWidth={4} opacity={1 - clamp((f - fr(r.finish)) / 40)} />}
    </svg>
  );
};

export const mountain: LayoutKit = {
  Scene,
  pos: (r, i, f) => { const j = joints(state(r, i, f).pose); return { x: j.hip[0], y: (j.hip[1] + j.sh[1]) / 2 }; },
  wide: (r, f) => glide((t) => ({ x: 540, y: followY(r, t) }), f),
  live: liveAt, // "PRIDE LEADS" → "DISCIPLINE WINS"
  milestone: liveAt,
  weather: (r, f) => ({ kind: "storm", k: 0.85 - 0.6 * smooth((f - fr(r.finish)) / 30) }), // the storm clears as the winner tops out
  impacts: (r) => r.racers.filter((x) => x.out !== undefined).flatMap((x) => [fr(x.out!), fr(x.out!) + 6]),
  sfx: (r) => {
    const out: Sfx[] = [];
    r.racers.forEach((x, i) => {
      let prev = Math.floor(progress(r, i, x, 0) * 30);
      const end = x.out !== undefined ? fr(x.out) : fr(r.finish);
      for (let f = 1; f < end; f++) { const k = Math.floor(progress(r, i, x, f) * 30); if (k > prev) { out.push({ name: "rep", at: f, volume: 0.12 }); prev = k; } }
      if (x.out !== undefined) out.push({ name: "day100-drop", at: fr(x.out), volume: 0.75 }, { name: "crash", at: fr(x.out) + 6, volume: 0.6 });
    });
    strikes(r).forEach((s) => out.push({ name: "thunder", at: s, volume: 0.7 }));
    for (let f = 137; f < fr(r.seconds); f += 150) out.push({ name: "thunder", at: f, volume: 0.3 });
    if (r.false_peak !== undefined) out.push({ name: "air-whoosh", at: fr(r.false_peak), volume: 0.5 });
    out.push({ name: "deep-hit", at: fr(r.finish), volume: 0.85 }, { name: "chime", at: fr(r.finish) + 6, volume: 0.5 });
    return out;
  },
};
