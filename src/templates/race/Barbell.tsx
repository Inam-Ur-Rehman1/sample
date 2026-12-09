import React from "react";
import { joints, standY, type Pose } from "../viral/rig";
import { Bubble, GoldenSpot, Impact, Racer, Smoke, popAgeOf, useTick } from "./fx";
import { cash } from "./money";
import { ACCENTS, LEAD_GRIP, LEAD_POW, STAGE_MID, TICK, isLongLead, clamp, easeOut, focusAt, fr, isOut, lerp, propOf, rageOf, rgba, setdownAt, smooth, strainOf, winnerIndex, type Focus, type RaceSpec } from "./spec";
import { GROUND, OFF_WHITE, lanes, mute } from "./zones";
import type { LayoutKit, Sfx } from "./kit";

// barbell-elimination: 4 colour-coded lifters hold a barbell overhead while the weight ticks 60 KG → 240 KG; each one
// cracks and drops it (close-up, callout, crash) until only the ??? lifter is still holding. Zone B framing (zones.ts):
// the lifters stand on the floor (y 1176) in 4 lanes centred on the text column and fill the stage up to the plates
// (~y 600); the live weight is huge and faint on the back wall. No floor labels (user, 2026-12-04): the names and each
// lifter's live GRIP % sit in the Zone A scoreboard, in lane order, beside the live KG.
const SCALE = 1.36, XS = lanes(4, 190), BAR_HALF = 64, MYSTERY = "205, 212, 255";
const colorOf = (x: { color: string; mystery?: boolean }) => (x.mystery ? MYSTERY : x.color);
const kgAt = (r: RaceSpec, f: number) => {
  const c = r.counter ?? { from: 60, to: 240, unit: "KG" };
  const u = clamp(f / fr(r.finish));
  return c.from + (c.to - c.from) * Math.pow(u, 1.15);
};
// the counter pops every 10 KG — or every $1,000 when the pile is bills (Stickman Finance, unit "$")
const isCash = (r: RaceSpec) => r.counter?.unit === "$";
const shownKg = (r: RaceSpec, f: number) => { const s = isCash(r) ? 1000 : 10; return Math.min(r.counter?.to ?? 240, Math.floor(kgAt(r, f) / s) * s); };
const shownLabel = (r: RaceSpec, f: number, compact = false) => (isCash(r) ? cash(shownKg(r, f), compact) : `${shownKg(r, f)}`);
// each lifter's live grip %: already slipping at frame 0 (mid-action), draining to 0 on their drop; the ??? sinks slowly
// (≈ 38 % at the finish) and holds there — the scoreboard keeps everyone guessing who lets go next
export const gripAt = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i], t = f / TICK;
  const sd = (r.inserts ?? []).find((d) => d.kind === "setdown" && d.racer === i);
  if (sd) return t >= sd.at ? 0 : 86 - 64 * Math.pow(clamp(t / sd.at), 1.5); // less room left: drains to ≈ 22 % by the set-down
  if (x.out === undefined) return 90 - 52 * Math.pow(clamp(t / r.finish), 1.2);
  // long format (Codex QA, 2026-12-08): the status-reward surge (NEW CAR) genuinely leads — 98 % from frame 0, holding until
  // the recurring bills bite, so the board crosses over to the steady winner at the reversal (≈ 37 s of the 66 s Car fixture)
  const lead = isLongLead(r, i), g0 = lead ? LEAD_GRIP : [88, 82, 85, 79][i % 4];
  return t >= x.out ? 0 : g0 * (1 - Math.pow(clamp(t / x.out), lead ? LEAD_POW : 1.6));
};
const strainAt = (r: RaceSpec, f: number) => clamp((kgAt(r, f) - (r.counter?.from ?? 60)) / ((r.counter?.to ?? 240) - (r.counter?.from ?? 60)));
const plateAt = (r: RaceSpec, f: number) => 24 + 30 * strainAt(r, f); // the plates grow with the weight
// Long format (Codex QA of b26e6e3, 2026-12-08): each bar keeps the stack it started with — only the bill plates that land on it
// (FEE_GROW px each) make it heavier, so USED CAR visibly lifts its frame-0 load to the end while the hub's bills pile rises.
// Daily videos keep the shared, growing plates.
const baseLoad = (r: RaceSpec, f: number) => (r.format === "long" ? plateAt(r, 0) : plateAt(r, f));
// a "rep" insert (long format): one full dip-and-press — the bar comes down to the chin and is pressed back to lockout over
// REP_LEN ticks, finishing on the insert tick (the gold ring pulses at that lockout)
export const REP_LEN = 30;
export const repDip = (r: RaceSpec, i: number, f: number) => {
  let d = 0;
  for (const x of r.inserts ?? []) {
    if (x.kind !== "rep" || x.racer !== i) continue;
    const u = (f - (fr(x.at) - REP_LEN)) / REP_LEN;
    if (u > 0 && u < 1) d = Math.max(d, 0.5 - 0.5 * Math.cos(2 * Math.PI * u));
  }
  return d;
};
// "stall": the bar sinks to shoulder height over STALL_IN ticks, reaching it on the insert tick, and stays stuck there;
// "setdown" (no fail, Codex QA of de2d04d): the lifter lowers the bar under control onto the floor by the insert tick and
// stands upright beside it (setdownAt in spec.ts) — RACKED on the board, never OUT, no collapse or callout
export const STALL_IN = 15, STALL_ARM = 56, STALL_ELBOW = 136; // arm / elbow angles that rack the bar at the shoulders
export const stallAt = (r: RaceSpec, i: number, f: number) =>
  Math.max(0, ...(r.inserts ?? []).filter((x) => x.kind === "stall" && x.racer === i).map((x) => smooth((f - (fr(x.at) - STALL_IN)) / STALL_IN)));
// "short": a partial rep over SHORT_LEN ticks ending on the insert tick; the k-th short of a racer dips SHORT_DEPTHS[k]
export const SHORT_LEN = 24, SHORT_DEPTHS = [0.55, 0.38, 0.22];
export const shortDip = (r: RaceSpec, i: number, f: number) => {
  let d = 0;
  (r.inserts ?? []).filter((x) => x.kind === "short" && x.racer === i).forEach((x, k) => {
    const u = (f - (fr(x.at) - SHORT_LEN)) / SHORT_LEN;
    if (u > 0 && u < 1) d = Math.max(d, SHORT_DEPTHS[Math.min(k, SHORT_DEPTHS.length - 1)] * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)));
  });
  return d;
};
// feet planted on the floor whatever the knees do
const plant = (p: Pose): Pose => { const j = joints(p); return { ...p, y: p.y + GROUND - Math.max(j.lF.ft[1], j.lB.ft[1]) }; };

// Frame-0 bar-drop (user, 2026-12-04: barbell never looks static): every lifter is already mid-rep at frame 0 — the bar
// is falling from lockout into a dip-catch (arms buckle, knees drop), bounces off the catch and is driven back to lockout
// by ~1.1 s, the four lifters staggered 0.07 s apart so the drop ripples across the stage. 0 → 1 = depth of the dip.
export const OPEN_REP = { start: 0.3, len: 1.1, stagger: 0.07, catchAt: 0.3 } as const;
export const openDip = (i: number, f: number) => {
  const u = (f / TICK + OPEN_REP.start - i * OPEN_REP.stagger) / OPEN_REP.len;
  if (u < 0) return Math.pow(clamp(OPEN_REP.start / OPEN_REP.len + u), 2) * 0.4; // a later lifter is just starting to drop
  if (u >= 1) return 0;
  const c = OPEN_REP.catchAt;
  if (u < c) return Math.pow(u / c, 2); // gravity: the bar falls faster and faster into the catch
  const k = (u - c) / (1 - c);
  return (1 - easeOut(k)) * (1 + 0.12 * Math.sin(k * Math.PI * 3) * (1 - k)); // bounce off the catch, drive back up
};
export const openCatchTick = (i: number) => fr(OPEN_REP.catchAt * OPEN_REP.len - OPEN_REP.start + i * OPEN_REP.stagger);

// pose + bar of lifter i at tick f
type Lift = { pose: Pose; bar: { x: number; y: number; rot: number }; after: number; pre: number; win: number };
const lifter = (r: RaceSpec, i: number, f: number): Lift => {
  const x0 = XS[i], racer = r.racers[i], out = racer.out !== undefined ? fr(racer.out) : Infinity;
  const strain = strainAt(r, f), pre = out < Infinity ? clamp((f - (out - 45)) / 45) : 0, after = f >= out ? f - out : -1;
  const trem = (1.5 + 5 * strain + 10 * pre) * (after >= 0 ? 0 : 1);
  const jx = Math.sin(f * 1.9 + i * 2.1) * trem;
  const win = racer.winner && f >= fr(r.finish) ? smooth((f - fr(r.finish)) / 10) : 0;
  const dip = openDip(i, f);
  const rep = Math.max(repDip(r, i, f), shortDip(r, i, f)), stall = stallAt(r, i, f), sd = setdownAt(r, i, f);
  const bend = (0.15 + 0.45 * strain + 0.5 * pre + 0.75 * dip + 0.45 * Math.max(rep, stall)) * (1 - sd) + 0.9 * Math.sin(Math.PI * clamp((sd - 0.6) / 0.4)); // knees bend as the bar reaches the floor
  let pose: Pose;
  if (after < 0) {
    // set-down: overhead → racked at the shoulders (first half) → arms down at the sides (second half), never a T-pose
    const s1 = smooth(clamp(sd * 2)), s2 = smooth(clamp(sd * 2 - 1));
    const arm = lerp(lerp(lerp(lerp(158 - 16 * strain - 20 * pre + 18 * win - 34 * dip, 60, rep), STALL_ARM, stall), STALL_ARM, s1), SET_ARM, s2),
      elbow = lerp(lerp(lerp(lerp(10 - 6 * win, 130, rep), STALL_ELBOW, stall), STALL_ELBOW, s1), SET_ELBOW, s2);
    pose = plant({ x: x0 + jx, y: standY(GROUND, SCALE), scale: SCALE, torso: Math.sin(f / 7 + i) * 2 * strain,
      head: -6 + 10 * pre, armF: [arm, elbow], armB: [-arm, -elbow], legF: [12 + bend * 10, bend * 34], legB: [-12 - bend * 10, bend * 34] });
  } else {
    const k = smooth(after / 16);
    pose = plant({ x: x0, y: standY(GROUND, SCALE), scale: SCALE, torso: lerp(0, 24, k), head: lerp(0, 26, k),
      armF: [lerp(140, 30, k), lerp(10, 40, k)], armB: [lerp(-140, -10, k), lerp(-10, 30, k)], legF: [lerp(14, 70, k), lerp(20, 110, k)], legB: [lerp(-14, 10, k), lerp(20, 120, k)] });
  }
  const j = joints(pose);
  const hands = { y: (j.aF.h[1] + j.aB.h[1]) / 2 - 6, x: (j.aF.h[0] + j.aB.h[0]) / 2 };
  let bar = { x: hands.x, y: hands.y, rot: (j.aF.h[1] - j.aB.h[1]) * 0.15 + Math.sin(f * 1.3 + i) * 5 * dip };
  if (sd > 0 && after < 0) {
    // set-down: the bar follows the hands down, then is lowered the last stretch onto its plates on the floor (no bounce)
    const floor = GROUND - baseLoad(r, f) - FEE_GROW * feesOf(r, i, f), k = smooth(clamp((sd - 0.78) / 0.22)); // in the hands until the last stretch
    bar = { x: lerp(bar.x, x0 + 14, k), y: lerp(bar.y, floor, k), rot: lerp(bar.rot, 0, k) };
  }
  if (after >= 0) {
    // the bar drops: gravity to the floor in 11 ticks, a small bounce, then it rests on its plates (slightly tilted)
    const y0 = lifter(r, i, out - 1).bar.y, floor = GROUND - baseLoad(r, out) - FEE_GROW * feesOf(r, i, out), t = Math.min(after, 11) / 11;
    const fall = y0 + (floor - y0) * t * t, bounce = after > 11 && after < 17 ? -Math.sin(((after - 11) / 6) * Math.PI) * 22 : 0;
    bar = { x: x0 + (after > 11 ? 12 : (after / 11) * 12), y: after >= 11 ? floor + bounce : fall, rot: lerp(0, i % 2 ? 6 : -6, clamp(after / 11)) };
  }
  return { pose, bar, after, pre, win };
};

// `fees` = bill plates that landed on this bar (long format inserts): each makes the plates bigger and the inner one crimson
const Bar: React.FC<{ x: number; y: number; rot: number; plate: number; fees?: number }> = ({ x, y, rot, plate, fees = 0 }) => (
  <g transform={`rotate(${rot} ${x} ${y})`}>
    <rect x={x - BAR_HALF - 20} y={y - 6} width={(BAR_HALF + 20) * 2} height={12} rx={5} fill="#d3d6dc" stroke="#3b3f45" strokeWidth={2} />
    {[-1, 1].map((s) => (
      <g key={s}>
        <rect x={x + s * (BAR_HALF - 4) - 10} y={y - plate} width={20} height={plate * 2} rx={5} fill={fees > 0 ? "#5b1414" : "#25272c"} stroke={fees > 0 ? `rgb(${ACCENTS.crimson})` : "#9aa0a9"} strokeWidth={2.5} />
        <rect x={x + s * (BAR_HALF + 11) - 7} y={y - plate * 0.72} width={14} height={plate * 1.44} rx={3} fill="#33363c" stroke="#767b84" strokeWidth={2} />
        {fees > 0 && plate > 30 && <text x={x + s * (BAR_HALF - 4)} y={y + 7} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={18} fill={OFF_WHITE}>$</text>}
      </g>
    ))}
  </g>
);
// long format (status-trap, 2026-12-08): a bill plate drops onto lifter i's bar at each "plate" insert — 10 ticks from above, then
// it stays (the plates grow by FEE_GROW px each); a "rep" insert pulses a gold ring on the bar. Daily videos have no inserts.
const FEE_DROP = 10, FEE_GROW = 7;
export const SET_ARM = 18, SET_ELBOW = 8; // arms down at the sides once the bar rests on the floor
// the cost label over a plate insert (Codex QA of de2d04d): shown LABEL_IN ticks after the plate lands, held LABEL_HOLD
export const LABEL_HOLD = 66, LABEL_SIZE = 18, LABEL_GAP = 18;
const feesOf = (r: RaceSpec, i: number, f: number) => (r.inserts ?? []).filter((x) => x.kind === "plate" && x.racer === i && f >= fr(x.at)).length;
const dropping = (r: RaceSpec, i: number, f: number) => (r.inserts ?? []).filter((x) => x.kind === "plate" && x.racer === i && f >= fr(x.at) - FEE_DROP && f < fr(x.at));

const Scene: React.FC<{ race: RaceSpec }> = ({ race: r }) => {
  const f = useTick();
  const plate = baseLoad(r, f), fo = focusAt(r, f), w = winnerIndex(r), fin = fr(r.finish);
  const lifts = r.racers.map((_, i) => lifter(r, i, f));
  const accentOf = (i: number) => (fo.i === i ? fo.accent : null);
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="bbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#262a35" /><stop offset="1" stopColor="#1e2129" /></linearGradient>
        <linearGradient id="bbFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#353842" /><stop offset="0.25" stopColor="#24262c" /><stop offset="1" stopColor="#17181c" /></linearGradient>
      </defs>
      <rect x={0} y={0} width={1080} height={GROUND} fill="url(#bbWall)" />
      <ellipse cx={520} cy={700} rx={560} ry={330} fill="rgba(190,205,255,0.07)" />
      {/* the live weight, huge and faint on the back wall — keeps the stakes in view behind the lifters */}
      <text x={520} y={880} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={250} fill="#fff" opacity={0.07} letterSpacing={-6}>{shownLabel(r, f, true)}</text>
      <text x={520} y={972} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={84} fill="#fff" opacity={0.08} letterSpacing={30}>{isCash(r) ? "BILLS" : "KG"}</text>
      {/* gym wall: panel seams, a rail and the stored plates */}
      {[200, 330, 460, 590, 720, 850].map((x) => <line key={x} x1={x} y1={440} x2={x} y2={GROUND} stroke="#2c303a" strokeWidth={3} />)}
      <line x1={0} y1={1040} x2={1080} y2={1040} stroke="#2e323c" strokeWidth={10} />
      {Array.from({ length: 7 }).map((_, k) => <circle key={k} cx={160 + k * 120} cy={492} r={34} fill="none" stroke="#343844" strokeWidth={11} />)}
      {/* a spotlight cone per lifter: the focal one in the beat's accent, the rest in their own muted colour */}
      {r.racers.map((x, i) => {
        const out = isOut(r, i, f), c = fo.i === i ? ACCENTS[fo.accent] : mute(colorOf(x));
        return <polygon key={i} points={`${XS[i] - 26},434 ${XS[i] + 26},434 ${XS[i] + 120},${GROUND} ${XS[i] - 120},${GROUND}`} fill={rgba(c, out && fo.i !== i ? 0.04 : fo.i === i ? 0.17 : 0.11)} />;
      })}
      {XS.map((x) => <rect key={x} x={x - 30} y={420} width={60} height={14} rx={4} fill="#454953" />)}
      <rect x={0} y={GROUND} width={1080} height={1920 - GROUND} fill="url(#bbFloor)" />
      <line x1={100} y1={GROUND} x2={980} y2={GROUND} stroke="#62666f" strokeWidth={3} />
      <GoldenSpot x={XS[w]} y={GROUND} at={fin} />
      {r.racers.map((x, i) => {
        const L = lifts[i], out = L.after >= 0;
        return (
          <g key={i}>
            {out && <Bar x={L.bar.x} y={L.bar.y} rot={L.bar.rot} plate={plate + FEE_GROW * feesOf(r, i, fr(x.out!))} fees={feesOf(r, i, fr(x.out!))} />}
            <Racer pose={L.pose} color={colorOf(x)} mystery={x.mystery} focus={accentOf(i)} groundY={GROUND} glow={out ? (fo.i === i ? 0.6 : 0) : 0.8 + 0.6 * L.win}
              dim={out ? lerp(1, 0.55, clamp(L.after / 30)) : 1} strain={strainOf(r, i, f)} prop={propOf(x.name)} rage={rageOf(r, i, f)} lost={out ? L.after : -1} />
            {!out && <Bar x={L.bar.x} y={L.bar.y} rot={L.bar.rot} plate={plate + FEE_GROW * feesOf(r, i, f)} fees={feesOf(r, i, f)} />}
            {(r.inserts ?? []).filter((d) => d.kind === "plate" && d.racer === i && d.label && f >= fr(d.at) && f < fr(d.at) + LABEL_HOLD).map((d, k) => {
              const age = f - fr(d.at), a = Math.min(clamp(age / 5), clamp((LABEL_HOLD - age) / 8)), w = d.label!.length * LABEL_SIZE * 0.78 + 24;
              const y = L.bar.y - plate - FEE_GROW * feesOf(r, i, f) - LABEL_GAP - 34;
              return (
                <g key={`lbl${k}`} opacity={a}>
                  <rect x={XS[i] - w / 2} y={y} width={w} height={34} rx={17} fill="rgba(8,10,16,0.82)" stroke={`rgb(${colorOf(x)})`} strokeWidth={2.5} />
                  <text x={XS[i]} y={y + 23} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={800} fontSize={LABEL_SIZE} letterSpacing={1} fill={OFF_WHITE}>{d.label}</text>
                </g>
              );
            })}
            {!out && dropping(r, i, f).map((d, k) => {
              const u = clamp((f - (fr(d.at) - FEE_DROP)) / FEE_DROP), yy = L.bar.y - 300 * (1 - u * u);
              return [-1, 1].map((s) => <rect key={`${k}${s}`} x={L.bar.x + s * (BAR_HALF - 4) - 11} y={yy - plate - FEE_GROW} width={22} height={(plate + FEE_GROW) * 2} rx={5}
                fill="#5b1414" stroke={`rgb(${ACCENTS.crimson})`} strokeWidth={3} opacity={0.4 + 0.6 * u} />);
            })}
            {(r.inserts ?? []).filter((d) => d.racer === i && d.kind === "plate").map((d, k) => <Impact key={`fee${k}`} x={L.bar.x} y={L.bar.y} at={fr(d.at)} size={0.45} />)}
            {(r.inserts ?? []).filter((d) => d.racer === i && d.kind === "rep" && f >= fr(d.at) && f < fr(d.at) + 24).map((d, k) => (
              <circle key={`rep${k}`} cx={L.bar.x} cy={L.bar.y} r={lerp(40, 150, easeOut((f - fr(d.at)) / 18))} fill="none" stroke={rgba(ACCENTS.gold, 0.85)} strokeWidth={5} opacity={1 - clamp((f - fr(d.at)) / 24)} />
            ))}
            {out && <Impact x={XS[i]} y={lifter(r, i, fr(x.out!) - 1).bar.y} at={fr(x.out!)} size={1.05} />}
            {out && <Smoke x={XS[i]} y={GROUND - 10} at={fr(x.out!) + 11} seed={i + 3} scale={1.25} />}
          </g>
        );
      })}
      {/* the beaten lifters react to ??? — drawn on top, above the dropped bars, pointing away from the winner */}
      {r.racers.map((x, i) => (x.bubbles ?? []).map((bb, k) => {
        const h = joints(lifts[i].pose).head;
        return <Bubble key={`${i}-${k}`} x={h[0]} y={Math.min(h[1] - 24, GROUND - 260)} text={bb.text} at={fr(bb.at)} side={i < w ? -1 : 1} />;
      }))}
      {/* winner lock-out: a gold ring bursts from the bar */}
      {f >= fin && f < fin + 40 && (
        <circle cx={XS[w]} cy={lifts[w].bar.y} r={lerp(60, 210, easeOut((f - fin) / 24))} fill="none" stroke={rgba(ACCENTS.gold, 0.8)} strokeWidth={5} opacity={1 - clamp((f - fin) / 40)} />
      )}
    </svg>
  );
};

// close-up target: the shoulders (bar, straining face and arms in frame), easing down to the collapsed lifter after the drop
const focusY = (r: RaceSpec, i: number, f: number) => {
  const L = lifter(r, i, f), out = r.racers[i].out;
  if (L.after < 0 || out === undefined) return joints(L.pose).sh[1];
  return lerp(joints(lifter(r, i, fr(out) - 1).pose).sh[1], GROUND - 200, smooth(L.after / 16));
};

export const barbell: LayoutKit = {
  Scene,
  pos: (r, i, f) => ({ x: XS[i], y: focusY(r, i, f) }),
  wide: () => ({ x: 540, y: STAGE_MID }),
  live: (r, f) => (isCash(r) ? `${shownLabel(r, f)} BILLS` : `${shownKg(r, f)} ${r.counter?.unit ?? "KG"}`),
  milestone: (r, f) => shownKg(r, f), // the hub pops on every 10 KG / every $1,000 of bills
  board: (r, f) => {
    const fo = focusAt(r, f), w = winnerIndex(r);
    return {
      hub: { label: r.counter?.label ?? (isCash(r) ? "BILLS" : r.counter?.unit ?? "KG"), value: shownLabel(r, f, true), popAge: popAgeOf((t) => shownKg(r, t), f) },
      cells: r.racers.map((x, i) => {
        const out = isOut(r, i, f), g = gripAt(r, i, f);
        return { name: x.name, color: colorOf(x), focus: fo.i === i ? fo.accent : null, out, win: i === w && f >= fr(r.finish),
          value: out ? "OUT" : setdownAt(r, i, f) >= 1 ? "RACKED" : `${Math.round(g)}%`, popAge: popAgeOf((t) => Math.floor(gripAt(r, i, t) / 10), f) };
      }),
    };
  },
  // the opening catch (one jolt as the drop ripples through), then for each fail the snap and the bar hitting the floor
  impacts: (r) => [openCatchTick(1), ...r.racers.filter((x) => x.out !== undefined).flatMap((x) => [fr(x.out!), fr(x.out!) + 11]),
    ...(r.inserts ?? []).filter((d) => d.kind === "plate").map((d) => fr(d.at))],
  sfx: (r) => {
    const out: Sfx[] = [];
    let last = shownKg(r, 0);
    for (let f = 1; f < fr(r.finish) + 2; f++) { const k = shownKg(r, f); if (k !== last) { out.push({ name: "rep", at: f, volume: 0.5 }); last = k; } }
    r.racers.forEach((x) => {
      if (x.out === undefined) return;
      const t = fr(x.out);
      out.push({ name: "air-whoosh", at: t - 34, volume: 0.35 }, { name: "day100-drop", at: t, volume: 0.8 }, { name: "clank", at: t + 11, volume: 0.85 }, { name: "crash", at: t + 11, volume: 0.75 });
    });
    r.racers.forEach((_, i) => out.push({ name: "clank", at: openCatchTick(i), volume: 0.45 })); // the opening catch rattles the plates
    (r.inserts ?? []).forEach((d) => out.push(...(d.kind === "plate"
      ? [{ name: "air-whoosh", at: fr(d.at) - FEE_DROP, volume: 0.3 }, { name: "clank", at: fr(d.at), volume: 0.8 }]
      : d.kind === "rep" ? [{ name: "rep", at: fr(d.at), volume: 0.75 }]
      : d.kind === "short" ? [{ name: "rep", at: fr(d.at), volume: 0.35 }]
      : [{ name: "clank", at: fr(d.at) - 4, volume: 0.4 }]))); // stall: the plates rattle as the bar sinks onto the shoulders
    out.push({ name: "deep-hit", at: fr(r.finish), volume: 0.8 });
    return out;
  },
};
export const barbellPos = (r: RaceSpec, i: number, f: number): Focus => barbell.pos(r, i, f);
