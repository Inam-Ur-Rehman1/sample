// Multi-competitor race & elimination studio (user, 2026-12-03): zero voiceover, driving synth music + SFX, colour-coded
// stickmen, live counters, dynamic close-up camera on every fail, a debate prompt on the final frame — no brand end card.
import type { VideoSpec } from "../../types";

export const RACE_LAYOUTS = ["pullup-bar-endurance", "rope-climb-race", "barbell-elimination", "mountain-climb-race", "escape-chase"] as const;
// moving races: the camera follows the race, labels ride above the heads; stationary challenges: the Zone A scoreboard
export type RaceLayout = (typeof RACE_LAYOUTS)[number];
export const MOVING: readonly RaceLayout[] = ["rope-climb-race", "mountain-climb-race", "escape-chase"];
export const isMoving = (r: { layout: RaceLayout }) => MOVING.includes(r.layout);

export type RaceRacer = {
  name: string; // "FEAR" — colour-coded label: above the head (moving races) or in the Zone A scoreboard (stationary)
  color: string; // "r, g, b"
  out?: number; // seconds: the fail beat (cracks, drops, falls, burns out) — absent for finishers
  callout?: string; // 2–3 words shown on the close-up of the fail ("FEAR FOLDS")
  winner?: boolean;
  mystery?: boolean; // dark silhouette with a ??? tag (barbell)
  role?: "steady" | "surge" | "burnout" | "quitter" | "rookie" | "comeback" | "falsepeak" | "storm" | "caught";
  bubbles?: { at: number; text: string }[]; // tiny 2–3 word speech bubbles
};
export type RaceEvent = { at: number; card: string; weather?: Weather; day?: number; year?: number }; // time-jump title card ("5 YEARS LATER")
export type Weather = "clear" | "rain" | "snow" | "storm" | "dawn";
export type Hazard = "fire" | "flood" | "toxic" | "sand"; // escape-chase: what chases the runners (2026-12-04)
export type RaceSpec = {
  layout: RaceLayout;
  seconds: number; // 18–26 s (Creative Director, user 2026-12-04)
  header: string; // the bet, on screen from frame 0
  racers: RaceRacer[];
  counter?: { from: number; to: number; unit: string; label?: string }; // label: the hub's word (default BILLS / unit), e.g. "EXAMPLE COSTS"; barbell: unit "$" = the bills pile in dollars (finance), "KG" = legacy
  events?: RaceEvent[]; // pull-up: 30 / 100 / 365 DAYS LATER
  finish: number; // seconds: the winner's moment (last one holding / reaches the top)
  prompt_at: number; // seconds: the debate prompt appears and holds to the last frame
  end_prompt: string; // "WHICH ONE ARE YOU?"
  false_peak?: number; // mountain: seconds when the leader hits the false peak
  weather?: Weather; // base weather
  resets?: RaceReset[]; // attention resets between the beats (the generator keeps a reset at least every 4 s)
  music?: { seed?: number; track?: string }; // track = a cached ElevenLabs file in public/audio (race-track-N.mp3); none → procedural synth
  sfx_pack?: { impact?: string; whoosh?: string }; // cached ElevenLabs SFX in public/sfx, layered on the impacts / push-ins when present
  hazard?: Hazard; // escape-chase only; default "fire"
  twist?: "underdog"; // the winner starts last while the others flash a money taunt ("EASY MONEY", "PAYDAY!", "CASH FLOW!"), then overtakes
  // long format (Stickman Finance, owner 2026-12-08): a 60–120 s narrated race (scripts/status_trap.py), checked by its own gate
  // (race_studio LONG_SECONDS) — the 18–23 s daily videos never set it
  format?: "long";
  narration?: NarrationCue[]; // timed voiceover lines; the music ducks under each one (RaceStudio duckAt)
  captions?: RaceCaption[]; // long format: one short line per story segment in Zone C (hidden under a fail close-up / callout)
  quiet_voice?: boolean;
  music_out?: number; // long format: the music bed is silent from here (s) to the end — the approved silent hold before the prompt // long format: every SFX inside a spoken line plays at SFX_CLEAR (Codex brief, 2026-12-09: no impact over a word)
  inserts?: RaceInsert[]; // long format: a new consequence lands between the fails (a bill plate on a lifter's bar, a clean rep)
};
// one spoken line: on screen-time `at` → `end` (seconds), the clip in public/ (`file`), its words (`text`, for the checks)
export type NarrationCue = { at: number; end: number; text: string; file: string };
// "plate" = a bill plate drops onto racer `racer`'s bar (heavier from then on); "rep" = a clean rep pulses gold on it;
// "stall" = the bar sinks to shoulder height by `at` and stays stuck there until the racer fails; "short" = a partial rep
// ending at `at` — each later "short" of the same racer is shallower, so the reps visibly get shorter (Codex QA, 2026-12-08)
// label (long format): a short lane-linked name for the new cost, shown above that lifter's bar after the plate lands
export type RaceInsert = { at: number; racer: number; kind: "plate" | "rep" | "stall" | "short" | "setdown"; label?: string };
export type RaceCaption = { at: number; end: number; text: string };
// an attention reset: the camera pushes in on one racer (at = seconds, focus = racer index), holds, and pulls back out wide
export type RaceReset = { at: number; focus: number; z?: number };

// Timing (user, 2026-12-03: 60 fps): race videos render at 60 fps, but every beat, camera key and effect is authored in ticks
// of 1/30 s (fr = seconds → ticks). The studio reads a continuous tick clock (frame × TICK / fps), so 60 fps samples the same
// motion twice as often — smoother zooms and limbs, identical timing.
export const FPS = 60;
export const TICK = 30;
export const fr = (s: number) => Math.round(s * TICK);
export const raceOf = (v: VideoSpec) => (v as VideoSpec & { race: RaceSpec }).race;
export const isRace = (v: VideoSpec) => v.template === ("race" as VideoSpec["template"]) && !!raceOf(v);
export const raceFrames = (v: VideoSpec) => Math.round(raceOf(v).seconds * FPS);

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const u = clamp(t); return u * u * (3 - 2 * u); };
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const rgba = (c: string, a: number) => `rgba(${c},${a})`;
export const shade = (c: string, k: number) => c.split(",").map((x) => Math.round(Number(x) * k)).join(", ");

// eliminations in time order
export const outs = (r: RaceSpec) => r.racers.map((x, i) => ({ i, at: x.out })).filter((o): o is { i: number; at: number } => o.at !== undefined).sort((a, b) => a.at - b.at);
export const winnerIndex = (r: RaceSpec) => Math.max(0, r.racers.findIndex((x) => x.winner));
export const isOut = (r: RaceSpec, i: number, f: number) => r.racers[i].out !== undefined && f >= fr(r.racers[i].out!);

// ── camera ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// The layout says where each racer is (racerPos) and what the wide shot looks at; the camera eases between keyframes:
// wide → close-up on the racer about to fail → hold through the fail + callout → pan to the next survivor → wide …
// and for the finale: wide → close-up on the winner → back out wide for the debate prompt. Attention resets (r.resets) add a
// push-in on one racer between the beats (the opening tease on the fake-out lead, any 40 % / 80 % runtime reset).
// The subject is centred on Zone B (y 850, see zones.ts); at z = 1 the scene maps 1:1 onto the screen.
export type Focus = { x: number; y: number };
export type Cam = { x: number; y: number; z: number };
type Key = { f: number; target: "wide" | number; z: number };
export const CLOSE = 1.85, WIN_CLOSE = 1.55, TEASE_Z = 1.35, STAGE_MID = 850;
// Creative Director (user, 2026-12-04): on moving races the wide shot FOLLOWS the race (the layout's `wide` target tracks the
// pack, at a slight zoom), each fail gets a 1.30–1.35× push-in (+ a 3–5 px impact shake), then the camera pulls back to
// follow the winner; stationary challenges keep the deep ×1.85 close-up.
export type CamStyle = { close: number; win: number; wideZ: number };
export const CAM_STYLE: Record<RaceLayout, CamStyle> = {
  "barbell-elimination": { close: CLOSE, win: WIN_CLOSE, wideZ: 1 },
  "pullup-bar-endurance": { close: CLOSE, win: WIN_CLOSE, wideZ: 1 },
  "rope-climb-race": { close: 1.32, win: 1.2, wideZ: 1.1 },
  "mountain-climb-race": { close: 1.32, win: 1.2, wideZ: 1.1 },
  "escape-chase": { close: 1.32, win: 1.2, wideZ: 1 },
};
export const camStyle = (r: RaceSpec): CamStyle => CAM_STYLE[r.layout] ?? CAM_STYLE["barbell-elimination"];
// key offsets in ticks — scripts/race_studio.py (attention_moments) mirrors these numbers
export const KEY = { pre: 34, close: 8, hold: 24, pan: 44, wide: 66, finPre: 26, finClose: 4, finHold: 34, resetIn: 18, resetHold: 24, resetOut: 18 } as const;
export const cameraKeys = (r: RaceSpec): Key[] => {
  const st = camStyle(r), W = st.wideZ;
  const keys: Key[] = [{ f: 0, target: "wide", z: W }];
  const os = outs(r);
  os.forEach((o, k) => {
    const t = fr(o.at);
    const alive = r.racers.map((_, i) => i).filter((i) => i !== o.i && !os.slice(0, k + 1).some((p) => p.i === i));
    const next = os[k + 1] ? os[k + 1].i : alive.includes(winnerIndex(r)) ? winnerIndex(r) : alive[0];
    keys.push({ f: t - KEY.pre, target: "wide", z: W }, { f: t - KEY.close, target: o.i, z: st.close }, { f: t + KEY.hold, target: o.i, z: st.close });
    if (next !== undefined) keys.push({ f: t + KEY.pan, target: next, z: Math.max(W, st.close * 0.92) });
    keys.push({ f: t + KEY.wide, target: "wide", z: W });
  });
  for (const s of r.resets ?? []) {
    const t = fr(s.at), z = s.z ?? TEASE_Z, held = t + KEY.resetIn + KEY.resetHold;
    keys.push({ f: t, target: "wide", z: W }, { f: t + KEY.resetIn, target: s.focus, z }, { f: held, target: s.focus, z }, { f: held + KEY.resetOut, target: "wide", z: W });
  }
  const fin = fr(r.finish), w = winnerIndex(r);
  keys.push({ f: fin - KEY.finPre, target: "wide", z: W }, { f: fin + KEY.finClose, target: w, z: st.win }, { f: fin + KEY.finHold, target: w, z: st.win }, { f: fr(r.prompt_at), target: "wide", z: W });
  // keep keys strictly increasing (the generator spaces beats and resets apart; this only guards odd specs)
  return keys.sort((a, b) => a.f - b.f).filter((k, i, a) => i === 0 || k.f > a[i - 1].f);
};

// The scene world (default: the 1080 × 1920 stage; the escape chase is wider). The view only has to cover the safe window
// (screen y 190–1560, everything else is clipped), so the camera may pan anywhere that keeps that window inside the world.
export type World = { w: number; h: number };
export const STAGE: World = { w: 1080, h: 1920 };
export const cameraAt = (r: RaceSpec, f: number, pos: (i: number, f: number) => Focus, wide: (f: number) => Focus, world: World = STAGE): Cam => {
  const keys = cameraKeys(r);
  const at = (k: Key) => (k.target === "wide" ? { ...wide(f), z: k.z } : { ...pos(k.target, f), z: k.z });
  let a = keys[0], b = keys[0];
  for (let i = 0; i < keys.length; i++) { if (keys[i].f <= f) { a = keys[i]; b = keys[Math.min(keys.length - 1, i + 1)]; } }
  const u = b.f > a.f ? smooth((f - a.f) / (b.f - a.f)) : 0;
  const A = at(a), B = at(b);
  const breathe = a.target === "wide" && b.target === "wide" ? 1 + 0.018 * Math.sin(f / 70) : 1;
  const z = lerp(A.z, B.z, u) * breathe;
  const x = clamp(lerp(A.x, B.x, u), 540 / z, world.w - 540 / z);
  const y = clamp(lerp(A.y, B.y, u), (STAGE_MID - 190) / z, world.h - (1560 - STAGE_MID) / z);
  return { x, y, z };
};
// a follow target eased over neighbouring ticks (± half, every `step`), so the tracking camera glides when a racer drops out
export const glide = (fn: (t: number) => Focus, f: number, half = 24, step = 6): Focus => {
  let x = 0, y = 0, n = 0;
  for (let d = -half; d <= half; d += step) { const p = fn(Math.max(0, f + d)); const wgt = half + step - Math.abs(d); x += p.x * wgt; y += p.y * wgt; n += wgt; }
  return { x: x / n, y: y / n };
};
// is the camera on a close-up of racer i right now (the fail beat)?
export const closeOn = (r: RaceSpec, f: number): number | null => {
  for (const o of outs(r)) { const t = fr(o.at); if (f >= t - KEY.close && f <= t + KEY.hold) return o.i; }
  return null;
};

// ── single-focus colour hierarchy (user, 2026-12-03) ─────────────────────────────────────────────────────────────────
// One racer carries a neon accent per beat, so the eye locks onto one subject: crimson while it strains and fails, gold for
// the winner from the finale push-in on, cyan for the active racer otherwise — the fake-out lead the opening tease is on,
// then the next racer to fail, then the winner. Everyone else keeps a muted version of their own colour.
export type Accent = "gold" | "cyan" | "crimson";
export const ACCENTS: Record<Accent, string> = { gold: "250, 204, 21", cyan: "56, 189, 248", crimson: "239, 68, 68" }; // #FACC15 #38BDF8 #EF4444
export const STRAIN = 75; // ticks of strain before a fail (trembling, red arms, sweat)
export const SET_LEN = 24; // a "setdown": the bar comes down under control over SET_LEN ticks and rests on the floor by the insert tick
export const setdownAt = (r: RaceSpec, i: number, f: number) =>
  Math.max(0, ...(r.inserts ?? []).filter((x) => x.kind === "setdown" && x.racer === i).map((x) => clamp((f - (fr(x.at) - SET_LEN)) / SET_LEN)));
export const focusAt = (r: RaceSpec, f: number): { i: number; accent: Accent } => {
  const w = winnerIndex(r), os = outs(r);
  // a no-fail set-down (long format) owns the beat while the bar comes down; the winner's gold waits until it has landed
  const sd = (r.inserts ?? []).filter((x) => x.kind === "setdown");
  for (const x of sd) { const t = fr(x.at); if (f >= t - SET_LEN && f < t + 6) return { i: x.racer, accent: "cyan" }; }
  if (f >= Math.max(fr(r.finish) - KEY.finPre, ...sd.map((x) => fr(x.at) + 6))) return { i: w, accent: "gold" };
  for (const o of os) { const t = fr(o.at); if (f >= t - STRAIN && f < t + KEY.hold + 6) return { i: o.i, accent: "crimson" }; }
  for (const s of r.resets ?? []) { const t = fr(s.at); if (f >= t && f < t + KEY.resetIn + KEY.resetHold + KEY.resetOut) return { i: s.focus, accent: "cyan" }; }
  const first = r.resets?.[0];
  if (first && os.length && f < fr(os[0].at) - STRAIN) return { i: first.focus, accent: "cyan" };
  const next = os.find((o) => fr(o.at) > f);
  return { i: next ? next.i : w, accent: "cyan" };
};

// the leader at tick f among the racers still in (the DAY 1 rookie never leads), with a little hysteresis so the header's
// "X LEADS" line never flickers between two close racers; `height` = progress 0..1 of racer i at tick f
const leaders = new WeakMap<RaceSpec, Map<string, number[]>>();
export const leaderAt = (r: RaceSpec, tag: string, height: (i: number, f: number) => number, f: number, margin = 0.02) => {
  let byTag = leaders.get(r);
  if (!byTag) leaders.set(r, (byTag = new Map()));
  let t = byTag.get(tag);
  if (!t) {
    t = [];
    let cur = -1;
    for (let k = 0; k <= fr(r.seconds) + 1; k++) {
      const alive = r.racers.map((_, i) => i).filter((i) => !isOut(r, i, k) && r.racers[i].role !== "rookie");
      if (!alive.length) { t.push(Math.max(0, cur)); continue; }
      const best = alive.reduce((a, b) => (height(b, k) > height(a, k) ? b : a));
      if (cur < 0 || !alive.includes(cur) || height(best, k) > height(cur, k) + margin) cur = best;
      t.push(cur);
    }
    byTag.set(tag, t);
  }
  return t[Math.max(0, Math.min(t.length - 1, Math.floor(f)))];
};

// strain 0..1 of racer i at frame f: builds over the 2.5 s before their fail (trembling, red arms, sweat), 0 after it
export const strainOf = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i];
  if (x.out === undefined) return 0;
  const out = fr(x.out);
  return f >= out ? 0 : clamp((f - (out - STRAIN)) / 60);
};
// Signature props. Stickman Finance (user, 2026-12-04): leaking red coins on SPENDER (and the other spending habits), a debt
// chain + ball on DEBT (and loans / credit card / bills), a glowing green-gold aura on INVESTOR / COMPOUND (and the other
// compounding tiers), a crown + briefcase on 1% ("tycoon"), a crown on RICH, a headband on HUSTLER. The original crown /
// headband / red aura props stay available.
export type Prop = "crown" | "headband" | "aura" | "coins" | "chain" | "goldaura" | "tycoon" | "carkey";
export const PROPS: Record<string, Prop> = {
  SPENDER: "coins", IMPULSE: "coins", SHOPPING: "coins", LIFESTYLE: "coins",
  DEBT: "chain", LOANS: "chain", "CREDIT CARD": "chain", BILLS: "chain",
  INVESTOR: "goldaura", COMPOUND: "goldaura", "INDEX FUND": "goldaura", DIVIDENDS: "goldaura", ASSETS: "goldaura", "REAL ESTATE": "goldaura",
  "1%": "tycoon", RICH: "crown", HUSTLER: "headband",
  "NEW CAR": "carkey", // status-trap long format (2026-12-08): a shiny key dangling from the hand, flashing mid-rep
};
export const propOf = (name: string): Prop | undefined => PROPS[name];
export const hasCrown = (name: string) => propOf(name) === "crown" || propOf(name) === "tycoon"; // the head pill sits above it
export const RAGE = 120; // ticks: the aura builds over the 4 s before the fail
// aura 0..1 of racer i at tick f: a faint signature glow from frame 0 (0.3), building to 1 just before the fail, gone after it
// leaking coins use the same curve: a steady trickle from frame 0, pouring out just before the fail, gone after it
export const rageOf = (r: RaceSpec, i: number, f: number) => {
  const x = r.racers[i];
  if (propOf(x.name) !== "aura" && propOf(x.name) !== "coins") return 0;
  if (x.out === undefined) return 0.3;
  const out = fr(x.out);
  return f >= out ? 0 : 0.3 + 0.7 * smooth((f - (out - RAGE)) / RAGE);
};
// Narration (long format, owner 2026-12-08): each spoken line plays at its cue; the music ducks to DUCK (≈ -10 dB) under it,
// easing down over DUCK_IN_S before the first word and back up over DUCK_OUT_S after the last, so the read stays clear while
// the beat keeps driving between lines. The master (render-all.mjs) brings the whole mix to -14 LUFS.
export const NARRATION = 1, DUCK = 0.3, DUCK_IN_S = 0.12, DUCK_OUT_S = 0.3;
// long format: an SFX that lands in the first SFX_CLEAR_S of a spoken line (where the line names its racer: "Lease…",
// "One Percent…") plays at SFX_CLEAR of its level (0.4 masked the end of "Lease" on d4cc133), so the name stays clear over the impact (Codex QA, 2026-12-08)
export const SFX_CLEAR = 0.2, SFX_CLEAR_S = 0.7;
// quiet_voice (the daily long scripts): the whole spoken window is protected, not just its first SFX_CLEAR_S
export const sfxClear = (r: { format?: string; narration?: { at: number; end?: number }[]; quiet_voice?: boolean }, tick: number) => {
  if (r.format !== "long") return 1;
  const t = tick / TICK;
  return (r.narration ?? []).some((c) => t >= c.at - 0.1 && t <= (r.quiet_voice && c.end !== undefined ? c.end + 0.1 : c.at + SFX_CLEAR_S)) ? SFX_CLEAR : 1;
};
export const duckAt = (cues: { at: number; end: number }[] | undefined, frame: number, fps: number) => {
  if (!cues?.length) return 1;
  const t = frame / fps;
  let k = 0;
  for (const c of cues) k = Math.max(k, Math.min(clamp((t - (c.at - DUCK_IN_S)) / DUCK_IN_S), clamp((c.end + DUCK_OUT_S - t) / DUCK_OUT_S)));
  return 1 - (1 - DUCK) * k;
};
export const impactsOf = (r: RaceSpec) => [...r.racers.filter((x) => x.out !== undefined).map((x) => fr(x.out!)), ...(r.events ?? []).map((e) => fr(e.at))];

// Long format (Codex QA of the Car fixture, 2026-12-08) — the daily videos are unchanged:
// · the ending: the HUD clears PROMPT_LEAD ticks before prompt_at and the prompt pops in on that tick, so from prompt_at to the
//   last frame (0.9 s) the line reads alone, with no outgoing scoreboard behind it;
// · each fail close-up masks the magnified legs / props under Zone C (solid from CAPTION_MASK_TOP, 20 px above the callout
//   band at y 1300, a soft 40 px edge above it) from the push-in through the callout's hold.
export const PROMPT_LEAD = 6, HUD_FADE = 5, CAPTION_MASK_TOP = 1280;
export const hudHide = (long: boolean, f: number, promptAt: number) =>
  long ? clamp((f - (promptAt - PROMPT_LEAD - HUD_FADE)) / HUD_FADE) : clamp((f - promptAt) / 4);
export const captionMask = (r: { format?: string; racers: { out?: number; callout?: string }[] }, f: number) => {
  if (r.format !== "long") return 0;
  let k = 0;
  for (const x of r.racers) {
    if (x.out === undefined || !x.callout) continue;
    const t = fr(x.out), end = t + 2 + 34 + 6; // the Callout: at out + 2, held 34 ticks, out over 6
    k = Math.max(k, Math.min(clamp((f - (t - KEY.close - 6)) / 6), clamp((end + 6 - f) / 6)));
  }
  return k;
};

// long format: the status-reward surge (NEW CAR in the Car fixture) genuinely leads the barbell board — LEAD_GRIP % from frame 0,
// holding (power LEAD_POW) until the recurring bills bite, so the board crosses over to the steady winner at the reversal
export const LEAD_GRIP = 98, LEAD_POW = 4;
export const isLongLead = (r: RaceSpec, i: number) => r.format === "long" && r.racers[i].role === "surge" && r.racers[i].out !== undefined;
