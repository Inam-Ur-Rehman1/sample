import React from "react";
import { joints, standY, walk, type Pose } from "../viral/rig";
import { pillBoxes, pillGone, RaceBubbles, GoldenSpot, HeadPill, Impact, Racer, Smoke, measure, pillLifts, popAgeOf, useCam, useTick, type CamState } from "./fx";
import { cash } from "./money";
import { ACCENTS, cameraAt, STAGE_MID, TICK, clamp, easeOut, focusAt, fr, glide, lerp, hasCrown, propOf, rageOf, rgba, smooth, strainOf, winnerIndex, type Hazard, type RaceRacer, type RaceSpec } from "./spec";
import { GROUND, OFF_WHITE, mute, pillWidth } from "./zones";
import type { LayoutKit, Sfx } from "./kit";

// escape-chase (user, 2026-12-04: the "Who Escapes?" survival chase — mechanics only, original art): four colour-coded runners
// sprint right along two levels of an industrial tunnel (an upper catwalk at y 820 and the floor at y 1176) while a red wall of
// smoke and embers — THE WAVE — rolls in from the left. The camera tracks the chase (the tunnel scrolls past); the panicking
// runner falls back into the wave, the overdriven one burns out and the wave swallows them, the fake-out leader trips — and
// the underdog, last at frame 0 while the others flash a money taunt ("PAYDAY!"), overtakes everyone and makes the EXIT gate.
// Every runner's position = the chase's base (the camera) + their own offset, so the whole pack always stays in the x 120–920
// column at the wide shot; name pills ("FEAR 7 M": metres ahead of the wave) ride above the heads.
const V = 230, SCALE = 0.8, UPPER = 820, LOWER = GROUND, M = 40; // px per second · runner scale · lane floors · px per metre
const WAVE = -385; // the wave's front, relative to the camera
const laneOf = (x: RaceRacer, i: number) => (x.role === "caught" || x.role === "burnout" ? UPPER : x.role === "surge" || x.winner ? LOWER : i % 2 ? UPPER : LOWER);
const base = (r: RaceSpec, t: number) => 540 + V * clamp(t, 0, r.finish);
const waveOff = (t: number) => WAVE + 16 * Math.sin(t * 2.2);
const exitX = (r: RaceSpec) => base(r, r.finish) + 230 + 40;
// the camera leads to the right over the last 3 s so the EXIT gate slides in and the wave drops out of frame
const leadOf = (r: RaceSpec, t: number) => 150 * smooth((t - (r.finish - 3.2)) / 2.6);

// offset (px, relative to the camera's base) of runner i at time t (seconds) — before any engulf
const offRaw = (r: RaceSpec, x: RaceRacer, t: number): number => {
  const out = x.out ?? Infinity, fin = r.finish;
  switch (x.role) {
    case "caught": // panics and falls back into the wave
      return t < out ? lerp(-90, waveOff(out), smooth(t / out)) : waveOff(t) - 40 - 140 * (t - out);
    case "burnout": { // overdrives out front, then collapses where it stands (the chase moves on without it)
      const run = (u: number) => 120 + 90 * easeOut(u / (0.6 * out)) - 40 * smooth((u - 0.6 * out) / (0.4 * out));
      return t < out ? run(t) : run(out) - V * (t - out);
    }
    case "surge": { // the fake-out leader: out front from frame 0 (taunting "CASH FLOW!"), trips, lies where it fell
      const run = (u: number) => 290 - 14 * Math.sin(u * 1.3);
      return t < out ? run(t) : run(out) + 30 * easeOut((t - out) / 0.4) - V * (Math.min(t, fin) - out);
    }
    default: // the underdog: last at frame 0, overtakes everyone, through the gate at the finish
      return r.twist === "underdog" || x.winner ? -250 + 480 * Math.pow(clamp(t / fin), 1.5) : 0;
  }
};
// when the wave swallows a runner who went down (seconds), or undefined
const engulfs = new WeakMap<RaceSpec, (number | undefined)[]>();
export const engulfAt = (r: RaceSpec, i: number) => {
  let e = engulfs.get(r);
  if (!e) {
    e = r.racers.map((x) => {
      if (x.out === undefined) return undefined;
      if (x.role === "caught") return x.out;
      for (let t = x.out; t < r.seconds + 4; t += 1 / TICK) if (offRaw(r, x, t) <= waveOff(t) + 10) return Math.round(t * 100) / 100;
      return undefined;
    });
    engulfs.set(r, e);
  }
  return e[i];
};
const worldX = (r: RaceSpec, i: number, t: number) => base(r, t) + offRaw(r, r.racers[i], t);

type Run = { pose: Pose; X: number; lane: number; down: number; gone: number; out: boolean; safe: boolean };
const run = (r: RaceSpec, i: number, f: number): Run => {
  const x = r.racers[i], t = f / TICK, lane = laneOf(x, i), X = worldX(r, i, t);
  const out = x.out !== undefined && t >= x.out, after = out ? t - x.out! : -1, eng = engulfAt(r, i);
  const gone = eng !== undefined && t >= eng ? clamp((t - eng) / 0.6) : 0;
  const ph = X / 34; // stride phase follows the distance covered
  const w = walk(ph, 1.35), bob = Math.abs(Math.sin(ph)) * 9 * SCALE;
  const stand = standY(lane, SCALE);
  const runPose = (lean: number, arms = 1): Pose => ({ x: X, y: stand - bob + 4, scale: SCALE, torso: lean, head: -lean * 0.5, legF: w.legF, legB: w.legB,
    armF: [-Math.sin(ph) * 58 * arms + 8, 78], armB: [Math.sin(ph) * 58 * arms + 8, 78] });
  const fin = x.winner && t >= r.finish;
  if (fin) {
    const v = smooth((t - r.finish) / 0.35);
    return { pose: { x: X, y: stand, scale: SCALE, torso: -2, head: -10, armF: [lerp(40, 165, v), 8], armB: [lerp(-30, -165, v), -8], legF: [8, 0], legB: [-8, 0] }, X, lane, down: 0, gone: 0, out: false, safe: true };
  }
  if (!out) {
    let pose = runPose(x.role === "caught" ? lerp(18, -6, smooth((t - (x.out! - 1.3)) / 1.0)) : x.role === "burnout" ? 24 : 18);
    if (x.role === "caught" && x.out !== undefined && t > x.out - 1.3) // panic: upright, arms flailing
      pose = { ...pose, armF: [130 + 30 * Math.sin(t * 19), 30], armB: [-120 + 30 * Math.cos(t * 17), -30] };
    // the underdog hops over a runner lying in its lane
    if (x.winner) {
      for (let k = 0; k < r.racers.length; k++) {
        const o = r.racers[k];
        if (k === i || o.out === undefined || t < o.out || laneOf(o, k) !== lane) continue;
        const d = worldX(r, k, t) - X;
        if (Math.abs(d) < 110) pose = { ...pose, y: pose.y - 92 * Math.cos((d / 110) * (Math.PI / 2)), legF: [70, 90], legB: [-40, 60] };
      }
    }
    return { pose, X, lane, down: 0, gone, out: false, safe: false };
  }
  if (x.role === "caught") { // swallowed: arms up, dragged back into the smoke
    return { pose: { x: X, y: stand - 10, scale: SCALE, torso: -18, head: -20, armF: [170, 10], armB: [-160, -14], legF: [30, 40], legB: [-40, 30] }, X, lane, down: 0, gone: Math.max(gone, clamp(after / 0.7)), out: true, safe: false };
  }
  // burnout collapses forward / the surger trips and dives: flat on the deck
  const k = smooth(after / (x.role === "surge" ? 0.33 : 0.45));
  const pose: Pose = { x: X, y: lerp(stand, lane - 26, k), scale: SCALE, torso: lerp(20, 86, k), head: lerp(-10, 8, k),
    armF: [lerp(40, 150, k), lerp(70, 10, k)], armB: [lerp(-30, 120, k), lerp(70, 10, k)], legF: [lerp(30, 96, k), lerp(20, 8, k)], legB: [lerp(-30, 82, k), lerp(20, 6, k)] };
  return { pose, X, lane, down: k, gone, out: true, safe: false };
};

const metres = (r: RaceSpec, i: number, t: number) => {
  const x = r.racers[i];
  if (x.out !== undefined && t >= x.out) return "OUT";
  if (x.winner && t >= r.finish) return "SAFE";
  // Stickman Finance (2026-12-04): the cushion ahead of the wave in dollars ($1,000 per metre)
  return cash(Math.max(0, Math.round((offRaw(r, x, t) - waveOff(t)) / M)) * 1000);
};
const pillIn = (r: RaceSpec, i: number, t: number) => {
  const x = r.racers[i], s = run(r, i, t * TICK), j = joints(s.pose), R = 22 * j.s;
  const top = Math.min(j.head[1] - R * (hasCrown(x.name) ? 2 : 1.05), j.aF.h[1] - 8, j.aB.h[1] - 8);
  const prio = focusAt(r, t * TICK).i === i ? 3 : s.out ? 0 : 2;
  return { x: j.head[0], headTop: top, feetY: s.lane + 4, w: pillWidth(x.name, metres(r, i, t), measure), prio,
    hidden: (engulfAt(r, i) !== undefined && t >= engulfAt(r, i)!) || pillGone(x.out, r.finish, t) > 0.99 };
};
const liveAt = (r: RaceSpec, f: number) => {
  const t = f / TICK;
  if (t >= r.finish) return `${r.racers[winnerIndex(r)].name} ESCAPES`;
  const alive = r.racers.map((_, i) => i).filter((i) => !(r.racers[i].out !== undefined && t >= r.racers[i].out!));
  // a little hysteresis: the lead changes only once a runner is clearly ahead
  const lead = alive.reduce((a, b) => (worldX(r, b, t) > worldX(r, a, t) + 24 ? b : a), alive[0] ?? 0);
  return `${r.racers[lead].name} LEADS`;
};

// speed lines streaming back from a runner
const SpeedLines: React.FC<{ x: number; y: number; color: string; f: number; seed: number }> = ({ x, y, color, f, seed }) => (
  <g>
    {Array.from({ length: 5 }).map((_, k) => {
      const LIFE = 12, ph = ((f + k * 2.6 + seed * 3) % LIFE) / LIFE, yy = y + (k - 2) * 26 + ((seed * 7 + k * 13) % 11);
      return <line key={k} x1={x - ph * 60} y1={yy} x2={x - ph * 60 - 34 - (k % 3) * 14} y2={yy} stroke={rgba(color, 0.7)} strokeWidth={4} strokeLinecap="round" opacity={1 - ph} />;
    })}
  </g>
);

// what chases the runners (race.hazard, 2026-12-04): gradient back → front, glow, smoke, two particle colours
export const HAZARDS: Record<Hazard, { stops: [string, string, string, string]; glow: string; smoke: string; sparks: [string, string] }> = {
  fire: { stops: ["#1a0303", "#5e0d07", "#b3240f", "#ff6a2b"], glow: "rgba(255,90,40,0.75)", smoke: "#2a0605", sparks: ["#FFB347", "#FF6A2B"] },
  flood: { stops: ["#020c1a", "#06305e", "#0f6fb3", "#7fd8ff"], glow: "rgba(70,180,255,0.75)", smoke: "#03182c", sparks: ["#E6F7FF", "#8FDCFF"] },
  toxic: { stops: ["#041204", "#0d4a10", "#2fa31a", "#b6ff4a"], glow: "rgba(150,255,60,0.7)", smoke: "#0a2208", sparks: ["#D9FF7A", "#8CFF3C"] },
  sand: { stops: ["#1a1004", "#5e3c0d", "#b3801f", "#ffd27a"], glow: "rgba(255,196,90,0.7)", smoke: "#3a2808", sparks: ["#FFE3A3", "#E8B45C"] },
};

// the money word on each wave (scripts/race_studio.py HAZARDS mirrors it)
export const WAVE_WORD: Record<Hazard, string> = { fire: "INFLATION", flood: "BILLS", toxic: "DEBT", sand: "TAXES" };
// the wave: a churning wall (fire / flood / toxic sludge / sandstorm) with a glowing front and particles blowing ahead of it
const Wave: React.FC<{ front: number; f: number; hazard?: Hazard }> = ({ front, f, hazard = "fire" }) => {
  const cam = useCam();
  const hz = HAZARDS[hazard] ?? HAZARDS.fire, id = `esWave-${hazard}`;
  const ys = Array.from({ length: 33 }, (_, k) => 300 + k * 34);
  const edge = ys.map((y) => [front + 24 * Math.sin(y / 58 + f / 5) + 14 * Math.sin(y / 21 - f / 3), y]);
  const pts = [[front - 2200, 300], ...edge, [front - 2200, ys[ys.length - 1]]].map((p) => p.join(",")).join(" ");
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">{hz.stops.map((c, k) => <stop key={k} offset={[0, 0.72, 0.93, 1][k]} stopColor={c} />)}</linearGradient>
      </defs>
      <polygon points={pts} fill={`url(#${id})`} style={{ filter: `drop-shadow(0 0 26px ${hz.glow})` }} />
      {/* Stickman Finance (2026-12-04): what the wave is, written on it — INFLATION / BILLS / DEBT / TAXES */}
      {/* written up the wave's leading edge (reads bottom → top), so it stays on screen while the body of the wave is off
          the left of the frame — the horizontal version sat at front - 70 and was mostly cropped (test render 2026-12-04) */}
      {/* it fades as the wave drops out of frame (the camera leads to the EXIT over the last 3 s) rather than showing a cut word */}
      <text x={front + 6} y={850 + 10 * Math.sin(f / 7)} transform={`rotate(-90 ${front + 6} ${850 + 10 * Math.sin(f / 7)})`} textAnchor="middle"
        fontFamily="Inter, sans-serif" fontWeight={800} fontSize={84} fill={OFF_WHITE} opacity={0.92 * clamp(((front - 58 - cam.x) * cam.z + 540) / 40)} stroke="rgba(0,0,0,0.6)" strokeWidth={4}
        paintOrder="stroke" letterSpacing={4}>{WAVE_WORD[hazard] ?? "INFLATION"}</text>
      {Array.from({ length: 9 }).map((_, k) => {
        const y = 420 + ((k * 97 + f * 3) % 860), r0 = 70 + (k % 3) * 26;
        return <circle key={k} cx={front - 60 - (k % 4) * 50 + 20 * Math.sin(f / 9 + k)} cy={y} r={r0} fill={hz.smoke} opacity={0.55} style={{ filter: "blur(14px)" }} />;
      })}
      {Array.from({ length: 22 }).map((_, k) => {
        const LIFE = 26, age = (f + k * 5) % LIFE, ph = age / LIFE;
        const x = front + 10 + ph * (120 + (k % 5) * 30), y = 360 + ((k * 151) % 900) - ph * 40 + 10 * Math.sin(f / 6 + k);
        return <circle key={`e${k}`} cx={x} cy={y} r={2.5 + (k % 3)} fill={hz.sparks[k % 2]} opacity={(1 - ph) * 0.9} />;
      })}
    </g>
  );
};

const Scene: React.FC<{ race: RaceSpec }> = ({ race: r }) => {
  const f = useTick(), t = f / TICK, cam = useCam();
  const fo = focusAt(r, f), w = winnerIndex(r), fin = fr(r.finish), EX = exitX(r);
  const accentOf = (i: number) => (fo.i === i ? fo.accent : null);
  const runs = r.racers.map((_, i) => run(r, i, f));
  const pillsAt = (tt: number) => r.racers.map((_, k) => pillIn(r, k, tt / TICK));
  // the camera at any tick (no shake): a speech bubble picks one spot for its whole line from it (fx.bubblePlan)
  const camAt = (t: number): CamState => ({ ...cameraAt(r, t, (k, tt) => escape.pos(r, k, tt), (tt) => escape.wide(r, tt), escape.world?.(r)), sx: 0, sy: 0 });
  const pills = pillsAt(f), lift = pillLifts(pillsAt, f, cam), boxes = pillBoxes(pills, lift, cam);
  const front = base(r, t) + waveOff(t);
  const x0 = cam.x - 700, x1 = cam.x + 700; // draw the repeating tunnel only around the camera
  const every = (step: number, off = 0) => { const a: number[] = []; for (let x = Math.floor((x0 - off) / step) * step + off; x < x1; x += step) a.push(x); return a; };
  const W = exitWorld(r).w, won = t >= r.finish ? smooth((t - r.finish) / 0.4) : 0;
  return (
    <svg viewBox={`0 0 ${W} 1920`} width={W} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id="esWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d212c" /><stop offset="1" stopColor="#262b37" /></linearGradient>
        <linearGradient id="esFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#363a44" /><stop offset="0.3" stopColor="#23252b" /><stop offset="1" stopColor="#17181c" /></linearGradient>
        <radialGradient id="esDoor" cx="0.3" cy="0.55" r="0.85"><stop offset="0" stopColor="rgba(235,250,255,0.95)" /><stop offset="0.45" stopColor="rgba(160,220,255,0.55)" /><stop offset="1" stopColor="rgba(60,120,170,0.25)" /></radialGradient>
        <radialGradient id="esDoorGold" cx="0.3" cy="0.6" r="0.85"><stop offset="0" stopColor="rgba(255,246,200,0.95)" /><stop offset="0.5" stopColor={rgba(ACCENTS.gold, 0.55)} /><stop offset="1" stopColor={rgba(ACCENTS.gold, 0.12)} /></radialGradient>
        <linearGradient id="esExit" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="rgba(190,240,255,0)" /><stop offset="1" stopColor="rgba(190,240,255,0.22)" /></linearGradient>
      </defs>
      <rect x={x0} y={0} width={x1 - x0} height={GROUND} fill="url(#esWall)" />
      {/* tunnel wall: panel seams, two rails, the overhead pipes with brackets, amber hazard lamps */}
      {every(240).map((x) => <line key={`s${x}`} x1={x} y1={420} x2={x} y2={GROUND} stroke="#2e3340" strokeWidth={4} />)}
      <line x1={x0} y1={560} x2={x1} y2={560} stroke="#30353f" strokeWidth={10} />
      <line x1={x0} y1={1010} x2={x1} y2={1010} stroke="#30353f" strokeWidth={10} />
      <rect x={x0} y={440} width={x1 - x0} height={16} fill="#4b505b" /><rect x={x0} y={466} width={x1 - x0} height={10} fill="#3c414b" />
      {every(240, 120).map((x) => <rect key={`b${x}`} x={x - 8} y={432} width={16} height={50} rx={3} fill="#5a5f6a" />)}
      {every(480, 60).map((x) => { const on = Math.sin(f / 5 + x) > 0; return <g key={`l${x}`}><rect x={x - 16} y={500} width={32} height={18} rx={5} fill="#3a3326" /><ellipse cx={x} cy={520} rx={26} ry={9} fill={on ? "rgba(255,176,40,0.85)" : "rgba(255,176,40,0.25)"} /><polygon points={`${x - 14},524 ${x + 14},524 ${x + 90},780 ${x - 90},780`} fill={`rgba(255,176,40,${on ? 0.06 : 0.02})`} /></g>; })}
      {/* the upper catwalk: railing, deck and struts down to the floor */}
      <line x1={x0} y1={UPPER - 52} x2={x1} y2={UPPER - 52} stroke="#5d626d" strokeWidth={4} />
      {every(120).map((x) => <line key={`p${x}`} x1={x} y1={UPPER - 52} x2={x} y2={UPPER} stroke="#4c515b" strokeWidth={4} />)}
      {every(360, 180).map((x) => <path key={`t${x}`} d={`M ${x - 70} ${UPPER + 16} L ${x} ${UPPER + 150} L ${x + 70} ${UPPER + 16}`} fill="none" stroke="#2f343e" strokeWidth={8} />)}
      <rect x={x0} y={UPPER} width={x1 - x0} height={16} fill="#6a6f7a" stroke="#2a2d34" strokeWidth={2} />
      <rect x={x0} y={GROUND} width={x1 - x0} height={1920 - GROUND} fill="url(#esFloor)" />
      <line x1={x0} y1={GROUND} x2={x1} y2={GROUND} stroke="#62666f" strokeWidth={3} />
      {every(160).map((x) => <line key={`g${x}`} x1={x} y1={GROUND + 6} x2={x - 40} y2={GROUND + 40} stroke="#2c2f36" strokeWidth={5} />)}
      {/* EXIT markers stencilled on the floor just under the runners' feet — no runner or label can ever cover them; they fade out in a push-in so the magnified floor never meets a callout */}
      {every(720, 360).filter((x) => x < EX - 300).map((x) => (
        <g key={`x${x}`} opacity={1 - clamp((cam.z - 1.04) / 0.12)}>
          <rect x={x - 112} y={GROUND + 16} width={224} height={50} rx={10} fill="#10131a" stroke="rgba(244,244,246,0.55)" strokeWidth={3} />
          {/* Stickman Finance: the distance to the EXIT in the same dollar units as the head pills (was "EXIT 108M") */}
          <text x={x - 14} y={GROUND + 51} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={26} fill={OFF_WHITE}>{`EXIT ${cash(((EX - x) / M) * 1000)}`}</text>
          <path d={`M ${x + 78} ${GROUND + 30} l 18 11 l -18 11 Z`} fill={OFF_WHITE} />
        </g>
      ))}
      {/* the EXIT gate at the end of the tunnel: cold light spilling toward the runners, gold once the winner is through */}
      {EX - x0 < 1800 && (
        <g>
          <rect x={EX - 900} y={420} width={900} height={GROUND - 420} fill="url(#esExit)" />
          <rect x={EX} y={520} width={260} height={GROUND - 520} fill="url(#esDoor)" />
          {won > 0 && <rect x={EX} y={520} width={260} height={GROUND - 520} fill="url(#esDoorGold)" opacity={won} />}
          <rect x={EX - 24} y={500} width={34} height={GROUND - 500} fill="#585d68" stroke="#2a2d34" strokeWidth={3} />
          <rect x={EX - 40} y={470} width={320} height={40} rx={6} fill="#585d68" />
          <rect x={EX + 30} y={540} width={150} height={56} rx={10} fill="#0f1a14" stroke={won > 0 ? `rgb(${ACCENTS.gold})` : "rgba(244,244,246,0.8)"} strokeWidth={3} />
          <text x={EX + 105} y={580} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={32} fill={OFF_WHITE}>EXIT</text>
        </g>
      )}
      <GoldenSpot x={base(r, r.finish) + 230} y={GROUND} at={fin} top={420} />
      {r.racers.map((x, i) => {
        const s = runs[i], j = joints(s.pose), down = s.out && x.role !== "caught";
        if (s.gone >= 1) return null;
        return (
          <g key={i} opacity={1 - s.gone}>
            {!s.out && !s.safe && <SpeedLines x={j.hip[0] - 50} y={j.sh[1]} color={mute(x.color)} f={f} seed={i} />}
            <Racer pose={s.pose} color={x.color} focus={accentOf(i)} groundY={s.lane} glow={s.out ? (fo.i === i ? 0.6 : 0) : s.safe ? 1.7 : 0.9} dim={down ? lerp(1, 0.6, s.down) : 1}
              strain={strainOf(r, i, f)} prop={propOf(x.name)} rage={rageOf(r, i, f)} lost={s.out ? f - fr(x.out!) : -1} />
            {s.out && <Impact x={j.hip[0]} y={j.hip[1]} at={fr(x.out!)} size={0.8} />}
            {down && <Smoke x={j.hip[0]} y={s.lane - 6} at={fr(x.out!) + 8} seed={i + 4} scale={0.9} />}
          </g>
        );
      })}
      {/* the wave is drawn over the runners it swallows */}
      <Wave front={front} f={f} hazard={r.hazard} />
      {r.racers.map((x, i) => {
        const e = engulfAt(r, i);
        return e !== undefined ? <Impact key={`w${i}`} x={front + 30} y={runs[i].lane - 120} at={fr(e)} size={1.1} /> : null;
      })}
      {r.racers.map((x, i) => (
        <HeadPill key={`p${i}`} x={pills[i].x} headTop={pills[i].headTop} feetY={pills[i].feetY} lift={lift[i]} name={x.name} value={metres(r, i, t)}
          color={x.color} focus={accentOf(i)} out={runs[i].out} gone={Math.max(runs[i].gone, engulfAt(r, i) !== undefined && t >= engulfAt(r, i)! ? 1 : pillGone(x.out, r.finish, t))}
          popAge={runs[i].out ? undefined : popAgeOf((tt) => metres(r, i, tt / TICK), f)} />
      ))}
      {/* speech bubbles over the name pills: a pill never covers a line (fx.RaceBubbles) */}
      <RaceBubbles r={r} pills={pills} lift={lift} shown={boxes} pillsAt={pillsAt} camAt={camAt} lean={(i, hx, c) => (hx - c.x > 0 ? -1 : 1)} fade={(i) => runs[i].gone} />
      {won > 0 && <circle cx={base(r, r.finish) + 230} cy={GROUND - 200} r={lerp(60, 230, easeOut((t - r.finish) / 0.8))} fill="none" stroke={rgba(ACCENTS.gold, 0.8)} strokeWidth={5} opacity={1 - clamp((t - r.finish) / 1.3)} />}
    </svg>
  );
};
const exitWorld = (r: RaceSpec) => ({ w: Math.ceil(exitX(r) + 900), h: 1920 });

export const escape: LayoutKit = {
  Scene,
  pos: (r, i, f) => { const j = joints(run(r, i, f).pose); return { x: j.hip[0], y: (j.hip[1] + j.sh[1]) / 2 }; },
  // the camera rides with the chase (and leads toward the EXIT over the last 3 s)
  wide: (r, f) => glide((tt) => ({ x: base(r, tt / TICK) + leadOf(r, tt / TICK), y: STAGE_MID }), f, 12, 4),
  world: exitWorld,
  live: liveAt, // "SHORTCUT LEADS" → "GRIT ESCAPES"
  milestone: liveAt,
  impacts: (r) => [
    ...r.racers.filter((x) => x.out !== undefined).map((x) => fr(x.out!)),
    ...r.racers.map((_, i) => engulfAt(r, i)).filter((e, i): e is number => e !== undefined && r.racers[i].role !== "caught" && e < r.finish - 0.9).map(fr),
  ],
  sfx: (r) => {
    const out: Sfx[] = [{ name: "thunder", at: 2, volume: 0.45 }];
    r.racers.forEach((x, i) => {
      // footfalls: one tap per stride while running
      let prev = Math.floor(worldX(r, i, 0) / (34 * Math.PI));
      const end = fr(x.out ?? r.finish);
      for (let f = 1; f < end; f++) { const k = Math.floor(worldX(r, i, f / TICK) / (34 * Math.PI)); if (k !== prev) { out.push({ name: "tap", at: f, volume: 0.07 }); prev = k; } }
      if (x.out !== undefined) {
        const t = fr(x.out);
        out.push({ name: "day100-drop", at: t, volume: 0.8 }, { name: x.role === "caught" ? "thunder" : "crash", at: x.role === "caught" ? t : t + 8, volume: 0.75 });
        if (x.role === "surge") out.push({ name: "air-whoosh", at: t - 6, volume: 0.5 });
      }
      const e = engulfAt(r, i);
      if (e !== undefined && x.role !== "caught" && e < r.seconds) out.push({ name: "air-whoosh", at: fr(e) - 6, volume: 0.45 }, { name: "sub-drop", at: fr(e), volume: 0.65 });
    });
    for (let f = 150; f < fr(r.seconds); f += 160) out.push({ name: "thunder", at: f, volume: 0.25 });
    out.push({ name: "deep-hit", at: fr(r.finish), volume: 0.85 }, { name: "clank", at: fr(r.finish) + 10, volume: 0.7 }, { name: "chime", at: fr(r.finish) + 14, volume: 0.55 });
    return out;
  },
};
