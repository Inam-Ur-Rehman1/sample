import React from "react";
import { joints, type Pose } from "../viral/rig";
import { Bubble, Embers, GoldenSpot, Impact, Racer, Smoke, popAgeOf, useTick } from "./fx";
import { cash, stepped } from "./money";
import { ACCENTS, STAGE_MID, clamp, focusAt, fr, lerp, propOf, rageOf, rgba, smooth, strainOf, winnerIndex, type RaceRacer, type RaceSpec, type Weather } from "./spec";
import { GROUND, OFF_WHITE, lanes, mute } from "./zones";
import type { LayoutKit, Sfx } from "./kit";

// pullup-bar-endurance: 3 colour-coded racers hang on one bar doing reps; time-jump cards (30 / 100 / 365 DAYS LATER)
// shift the weather and the counters; the quitter lets go early, the obsessive burns out, the steady one is still there.
// Zone B framing: the bar at y 600 spans the column (posts at x 150 / 890), the racers hang from it (feet ~y 1080) and drop
// to the floor at y 1176 when they let go. No floor labels (user, 2026-12-04): the names and live rep counters sit in the
// Zone A scoreboard, in lane order, beside the live DAY. Underdog twist: the steady one starts with the fewest reps while
// the others flash a money taunt ("PAYDAY!"), then the time jumps carry it past them.
const BAR_Y = 600, SCALE = 1.22, XS = lanes(3, 250), POSTS = [150, 890];
const RIG_Y = 440; // the lighting truss just inside Zone B (its lamps hang to y 498, above the counters)
const PER_DAY: Record<string, number> = { steady: 20, burnout: 45, quitter: 8 };
// already mid-set at frame 0 (mid-action hook): reps done so far, mid-pull
const START_CYCLES: Record<string, number> = { steady: 1.2, burnout: 5.6, quitter: 2.6 };

// reps per tick for each personality (steady 0.75/s; burnout accelerates; quitter fades)
const rate = (x: RaceRacer, f: number) => {
  const out = x.out !== undefined ? fr(x.out) : Infinity;
  if (f >= out) return 0;
  if (x.role === "burnout") return 1 / lerp(24, 15, clamp(f / out));
  if (x.role === "quitter") return 1 / lerp(26, 72, clamp(f / out));
  return 1 / 40;
};
const tables = new Map<string, number[][]>();
// rep cycles done by racer i at tick f — tabulated per tick and interpolated, so 60 fps moves the body smoothly
const cycles = (r: RaceSpec, i: number, f: number) => {
  const key = JSON.stringify(r.racers.map((x) => [x.role, x.out])) + r.seconds;
  let t = tables.get(key);
  if (!t) {
    const n = fr(r.seconds) + 3;
    t = r.racers.map((x) => { const c = [START_CYCLES[x.role ?? "steady"] ?? 3]; for (let k = 1; k < n; k++) c.push(c[k - 1] + rate(x, k - 1)); return c; });
    tables.set(key, t);
  }
  const c = t[i], k = Math.max(0, Math.min(c.length - 2, Math.floor(f)));
  return lerp(c[k], c[k + 1], clamp(f - k));
};
const liftOf = (c: number) => { const u = c % 1; return u < 0.45 ? smooth(u / 0.45) : u < 0.55 ? 1 : 1 - smooth((u - 0.55) / 0.45); };
// Stickman Finance (user, 2026-12-04): the time jumps are YEARS (1 → 5 → 10 → 30) when the events carry `year`
const isYears = (r: RaceSpec) => (r.events ?? []).some((e) => e.year !== undefined);
const unitOf = (r: RaceSpec) => (isYears(r) ? "YEAR" : "DAY");
const dayAt = (r: RaceSpec, f: number) => { let d = 1; for (const e of r.events ?? []) if (f >= fr(e.at)) d = e.year ?? e.day ?? d; return d; };
// the year eased over the 0.8 s after each card, so the net-worth counters sweep up instead of jumping
const yearSmooth = (r: RaceSpec, f: number) => {
  let y = 1;
  for (const e of r.events ?? []) { const t = fr(e.at); if (f >= t) y = lerp(y, e.year ?? y, smooth((f - t) / 24)); }
  return y;
};
// live net worth: the steady investor compounds (+27 % a year: $1K → ≈ $1M by year 30), the spender earns fast but saves
// nothing that grows, the quitter barely moves — the investor starts last (underdog) and wins late
const GROWTH: Record<string, (y: number, c: number) => number> = {
  steady: (y, c) => 1000 * Math.pow(1.27, y - 1) + c * 30,
  burnout: (y, c) => 1000 + c * 140 + (y - 1) * 2600,
  quitter: (y, c) => 1000 + c * 25 + (y - 1) * 300,
};
export const worthAt = (r: RaceSpec, i: number, f: number) => stepped((GROWTH[r.racers[i].role ?? "steady"] ?? GROWTH.steady)(yearSmooth(r, f), cycles(r, i, f)));
export const repsAt = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i], done = Math.floor(cycles(r, i, f) + 0.55);
  let bonus = 0;
  for (const e of r.events ?? []) {
    const t = fr(e.at);
    if (x.out !== undefined && t >= fr(x.out)) continue;
    if (f >= t) bonus += Math.round((Math.max(1, e.day ?? 1) - 1) * (PER_DAY[x.role ?? "steady"] ?? 20) * smooth((f - t) / 24) / 10) * 10;
  }
  return done + bonus;
};

const hang = (xc: number, lift: number, legs: number): Pose => {
  // wide grip: the hands stay ~150 px apart on the bar through the whole rep (arms clear of the face)
  const up = lerp(150, 98, lift), bend = lerp(0, 82, lift);
  const base: Pose = { x: 0, y: 0, scale: SCALE, torso: 0, head: -4 * lift, armF: [up, bend], armB: [-up, -bend], legF: [6 + legs * 34, legs * 70], legB: [-6 + legs * 22, legs * 80] };
  const j = joints(base);
  return { ...base, x: xc - (j.aF.h[0] + j.aB.h[0]) / 2, y: BAR_Y - (j.aF.h[1] + j.aB.h[1]) / 2 };
};
// slumped on the floor: the lowest of the feet / the seat rests on the ground line
const plant = (p: Pose): Pose => { const j = joints(p); return { ...p, y: p.y + GROUND - 4 - Math.max(j.lF.ft[1], j.lB.ft[1], j.hip[1] + 10 * SCALE) }; };
// where racer i is and how they look at tick f
const body = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i], out = x.out !== undefined ? fr(x.out) : Infinity, after = f - out;
  const c = cycles(r, i, f), lift = liftOf(c);
  const swing = Math.sin(f / 13 + i) * 3;
  if (after < 0) {
    const p = hang(XS[i] + swing, lift, lift * 0.6);
    return { pose: p, fallen: 0, head: joints(p).head, burn: x.role === "burnout" ? clamp((f - (out - 150)) / 120) : 0 };
  }
  // let go: drop to the ground in 12 ticks, then sit slumped
  const from = hang(XS[i], 0, 0), t = clamp(after / 12), k = smooth((after - 12) / 14), land = GROUND - 150 * SCALE;
  const sit = plant({ x: XS[i], y: GROUND - 60 * SCALE, scale: SCALE, torso: 26, head: 30, armF: [56, 40], armB: [40, 50], legF: [84, 8], legB: [78, 14] });
  const pose: Pose = after < 12
    ? { ...from, y: from.y + (land - from.y) * t * t, armF: [lerp(150, 165, t), 10], armB: [lerp(-150, -165, t), -10], legF: [10, 30 * t], legB: [-10, 30 * t] }
    : { x: XS[i], y: lerp(land, sit.y, k), scale: SCALE, torso: lerp(4, sit.torso!, k), head: lerp(0, sit.head!, k), armF: [lerp(150, 56, k), 40 * k], armB: [lerp(-150, 40, k), 50 * k], legF: [lerp(10, 84, k), lerp(30, 8, k)], legB: [lerp(-10, 78, k), lerp(30, 14, k)] };
  return { pose, fallen: k, head: joints(pose).head, burn: 0 };
};

const weatherAt = (r: RaceSpec, f: number): { kind: Weather; k: number } => {
  let kind: Weather = r.weather ?? "clear", at = -999;
  for (const e of r.events ?? []) if (f >= fr(e.at) && e.weather) { kind = e.weather; at = fr(e.at); }
  return { kind, k: clamp((f - at) / 12) };
};
const SKY: Record<Weather, [string, string]> = { clear: ["#232733", "#1c1f28"], rain: ["#202a37", "#1c2531"], snow: ["#263042", "#2c3a4b"], storm: ["#1b1f28", "#1a1f28"], dawn: ["#43291a", "#1e2027"] };

const Scene: React.FC<{ race: RaceSpec }> = ({ race: r }) => {
  const f = useTick();
  const w = weatherAt(r, f), [top, bottom] = SKY[w.kind], fo = focusAt(r, f), win = winnerIndex(r);
  const bodies = r.racers.map((_, i) => body(r, i, f));
  const outAt = (i: number) => r.racers[i].out !== undefined && f >= fr(r.racers[i].out!);
  const accentOf = (i: number) => (fo.i === i ? fo.accent : null);
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="puSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
        <linearGradient id="puGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={w.kind === "snow" ? "#c9d3de" : "#31343c"} /><stop offset="0.3" stopColor={w.kind === "snow" ? "#8a95a3" : "#22242a"} /><stop offset="1" stopColor="#17181c" /></linearGradient>
      </defs>
      <rect x={0} y={0} width={1080} height={GROUND} fill="url(#puSky)" />
      <ellipse cx={520} cy={640} rx={600} ry={320} fill="rgba(190,205,255,0.07)" />
      {/* back wall: panel seams + the live day, huge and faint behind the racers */}
      {[260, 395, 645, 780].map((x) => <line key={x} x1={x} y1={RIG_Y + 16} x2={x} y2={GROUND} stroke="rgba(255,255,255,0.06)" strokeWidth={3} />)}
      {/* the lighting rig at the top of Zone B: a truss with one lamp over each racer (the source of its cone of light) */}
      <g stroke="rgba(226,232,245,0.2)" strokeWidth={3} fill="none">
        <line x1={POSTS[0]} y1={RIG_Y} x2={POSTS[1]} y2={RIG_Y} />
        <line x1={POSTS[0]} y1={RIG_Y + 16} x2={POSTS[1]} y2={RIG_Y + 16} />
        <polyline strokeWidth={2} points={Array.from({ length: 19 }, (_, k) => `${POSTS[0] + k * ((POSTS[1] - POSTS[0]) / 18)},${k % 2 ? RIG_Y + 16 : RIG_Y}`).join(" ")} />
      </g>
      {XS.map((x, i) => {
        const c = fo.i === i ? ACCENTS[fo.accent] : mute(r.racers[i].color);
        return (
          <g key={i}>
            <line x1={x} y1={RIG_Y + 16} x2={x} y2={RIG_Y + 28} stroke="rgba(226,232,245,0.3)" strokeWidth={3} />
            <path d={`M ${x - 18} ${RIG_Y + 28} L ${x + 18} ${RIG_Y + 28} L ${x + 26} ${RIG_Y + 58} L ${x - 26} ${RIG_Y + 58} Z`} fill="#2b2f3a" stroke="rgba(226,232,245,0.24)" strokeWidth={2} />
            <ellipse cx={x} cy={RIG_Y + 58} rx={24} ry={6} fill={rgba(c, outAt(i) ? 0.25 : 0.75)} />
          </g>
        );
      })}
      {/* the milestone strip: DAY 1 · 30 · 100 · 365 plaques, each lighting up as the race reaches it */}
      <line x1={POSTS[0] + 40} y1={548} x2={POSTS[1] - 40} y2={548} stroke="rgba(255,255,255,0.12)" strokeWidth={4} />
      {(isYears(r) ? [1, 5, 10, 30] : [1, 30, 100, 365]).map((d, k) => {
        const x = POSTS[0] + 90 + k * ((POSTS[1] - POSTS[0] - 180) / 3), on = dayAt(r, f) >= d;
        return (
          <g key={`d${d}`}>
            <rect x={x - 62} y={526} width={124} height={44} rx={10} fill={on ? "#2a2f3b" : "#191c23"} stroke={on ? "rgba(244,244,246,0.55)" : "rgba(244,244,246,0.16)"} strokeWidth={2.5} />
            <text x={x} y={556} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={22} fill={OFF_WHITE} opacity={on ? 1 : 0.4} letterSpacing={2}>{`${unitOf(r)} ${d}`}</text>
          </g>
        );
      })}
      <text x={520} y={1120} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={220} fill="#fff" opacity={0.065}>{`${unitOf(r)} ${dayAt(r, f)}`}</text>
      {/* Day 1: one cold overhead spotlight in the dark (rain on Day 100, snow + embers on Day 365, gold on the winner) */}
      {w.kind === "clear" && <polygon points={`${XS[1] - 70},420 ${XS[1] + 70},420 905,${GROUND} 135,${GROUND}`} fill="rgba(215,225,255,0.07)" />}
      {/* a cone of light per racer from the bar: the focal racer's in the beat's accent */}
      {r.racers.map((x, i) => {
        const c = fo.i === i ? ACCENTS[fo.accent] : mute(x.color);
        return <polygon key={i} points={`${XS[i] - 30},${BAR_Y + 12} ${XS[i] + 30},${BAR_Y + 12} ${XS[i] + 130},${GROUND} ${XS[i] - 130},${GROUND}`} fill={rgba(c, fo.i === i ? 0.16 : outAt(i) ? 0.04 : 0.1)} />;
      })}
      {/* posts + bar */}
      {POSTS.map((x) => <rect key={x} x={x - 10} y={BAR_Y - 22} width={20} height={GROUND - BAR_Y + 22} rx={5} fill="#646973" stroke="#2c2f35" strokeWidth={2} />)}
      <rect x={POSTS[0] - 4} y={BAR_Y - 8} width={POSTS[1] - POSTS[0] + 8} height={16} rx={8} fill="#d6dae0" stroke="#4a4e56" strokeWidth={2} />
      <rect x={0} y={GROUND} width={1080} height={1920 - GROUND} fill="url(#puGround)" />
      <line x1={100} y1={GROUND} x2={980} y2={GROUND} stroke="#5d616a" strokeWidth={3} />
      {/* gym floor: tile seams + a rubber mat under each racer (lane-coloured edge) */}
      {[160, 280, 400, 520, 640, 760, 880].map((x) => <line key={x} x1={x} y1={GROUND + 4} x2={x + (x - 520) * 0.18} y2={1290} stroke={w.kind === "snow" ? "rgba(90,100,115,0.35)" : "rgba(255,255,255,0.07)"} strokeWidth={3} />)}
      {XS.map((x, i) => (
        <g key={`m${i}`}>
          <path d={`M ${x - 96} ${GROUND + 10} L ${x + 96} ${GROUND + 10} L ${x + 112} ${GROUND + 74} L ${x - 112} ${GROUND + 74} Z`} fill="#1b1d22" stroke={rgba(fo.i === i ? ACCENTS[fo.accent] : mute(r.racers[i].color), outAt(i) ? 0.3 : 0.75)} strokeWidth={4} />
          <line x1={x - 80} y1={GROUND + 40} x2={x + 80} y2={GROUND + 40} stroke="rgba(255,255,255,0.08)" strokeWidth={3} strokeDasharray="10 10" />
        </g>
      ))}
      <GoldenSpot x={XS[win]} y={GROUND} at={fr(r.finish)} />
      {r.racers.map((x, i) => {
        const b = bodies[i], out = outAt(i);
        const j = joints(b.pose);
        return (
          <g key={i}>
            <Embers x={j.sh[0]} y={j.sh[1] + 40} k={b.burn} seed={i + 2} />
            <Racer pose={b.pose} color={x.color} focus={accentOf(i)} groundY={out ? GROUND : undefined} glow={out ? (fo.i === i ? 0.6 : 0) : 0.9} dim={out ? lerp(1, 0.55, b.fallen) : 1} strain={strainOf(r, i, f)}
              prop={propOf(x.name)} rage={rageOf(r, i, f)} lost={out ? f - fr(x.out!) : -1} />
            {out && <Impact x={XS[i]} y={BAR_Y + 10} at={fr(x.out!)} size={0.95} />}
            {out && <Smoke x={XS[i]} y={GROUND - 8} at={fr(x.out!) + 12} seed={i + 5} scale={1.15} />}
            {x.role === "burnout" && out && <Smoke x={XS[i]} y={BAR_Y + 180} at={fr(x.out!)} seed={i + 9} scale={0.95} />}
            {(x.bubbles ?? []).map((bb, k) => <Bubble key={k} x={b.head[0]} y={b.head[1] - 26} text={bb.text} at={fr(bb.at)} side={i === 2 ? -1 : 1} />)}
          </g>
        );
      })}
    </svg>
  );
};

export const pullup: LayoutKit = {
  Scene,
  pos: (r, i, f) => { const j = joints(body(r, i, f).pose); return { x: XS[i], y: (j.hip[1] + j.sh[1]) / 2 }; },
  wide: () => ({ x: 540, y: STAGE_MID }),
  live: (r, f) => `${unitOf(r)} ${dayAt(r, f)}`,
  milestone: (r, f) => dayAt(r, f), // the DAY hub pops on every time jump
  board: (r, f) => {
    const fo = focusAt(r, f), w = winnerIndex(r);
    return {
      hub: { label: unitOf(r), value: `${dayAt(r, f)}`, popAge: popAgeOf((t) => dayAt(r, t), f) },
      cells: r.racers.map((x, i) => {
        const out = x.out !== undefined && f >= fr(x.out);
        return { name: x.name, color: x.color, focus: fo.i === i ? fo.accent : null, out, win: i === w && f >= fr(r.finish),
          value: isYears(r) ? cash(worthAt(r, i, f)) : repsAt(r, i, f).toLocaleString("en-US"),
          popAge: isYears(r) ? popAgeOf((t) => cash(worthAt(r, i, t)), f) : popAgeOf((t) => Math.floor(repsAt(r, i, t) / 10), f) };
      }),
    };
  },
  weather: weatherAt,
  impacts: (r) => [...r.racers.filter((x) => x.out !== undefined).flatMap((x) => [fr(x.out!), fr(x.out!) + 12]), ...(r.events ?? []).map((e) => fr(e.at))],
  sfx: (r) => {
    const out: Sfx[] = [];
    r.racers.forEach((x, i) => {
      for (let f = 1; f < fr(r.seconds); f++) if (Math.floor(cycles(r, i, f) + 0.55) > Math.floor(cycles(r, i, f - 1) + 0.55)) out.push({ name: "rep", at: f, volume: 0.2 });
      if (x.out !== undefined) out.push({ name: "day100-drop", at: fr(x.out), volume: 0.75 }, { name: "crash", at: fr(x.out) + 12, volume: 0.8 });
    });
    // each time jump: the music cuts out for 0.3 s (generate-audio-assets.py), a whoosh fills the gap, then it slams back in
    for (const e of r.events ?? []) out.push({ name: "air-whoosh", at: fr(e.at) - 8, volume: 0.55 }, { name: "day100-drop", at: fr(e.at), volume: 0.9 }, { name: "sub-drop", at: fr(e.at), volume: 0.7 });
    out.push({ name: "deep-hit", at: fr(r.finish), volume: 0.8 });
    return out;
  },
};
