// 9:16 eye-tracking layout for race videos (user, 2026-12-03). Pure geometry (no React), so tests/test_race_studio.py can
// evaluate it with Node and check every text box against the zones.
//   Zone A  y 200–380    hook / counter bar: the live counter + the bet header, later the one-line debate prompt
//   Zone B  y 420–1280   action stage: every racer, name tag and per-racer counter at the wide shot; the camera centres its
//                        subject on y 850; at frame 0 at most 40 % of it may be empty black
//   Zone C  y 1300–1520  caption anchor: fail callouts and DAYS LATER cards (1–2 lines, 2–4 words)
// All text, labels and key visuals stay inside x 120–920 (≥ 160 px clear of the right-hand buttons), any two labels / pills /
// HUD boxes keep ≥ 20 px between them, and words are set with an explicit 0.28 em gap. (No imports: the tests load this file
// straight into Node.)

export const ZONE = { A: { top: 200, bottom: 380 }, B: { top: 420, bottom: 1280 }, C: { top: 1300, bottom: 1520 } } as const;
export const COL = { left: 120, right: 920, width: 800, mid: 520 } as const;
export const PAD = 20; // minimum gap between any two labels, callout pills or HUD boxes
export const WORD_GAP = 0.28; // em between words (flex gap)
export const LINE = 1.08; // caption line height
export const GROUND = 1176; // every layout's floor line: one or two rows of name tags fit between it and y 1280

// colours (user, 2026-12-03): crisp off-white for secondary text, pure white for the primary line, neon only on the focal element
export const OFF_WHITE = "#F4F4F6";
export const OFF_WHITE_RGB = "244, 244, 246";
export const MUTE_TO = "150, 156, 170"; // non-focal racers' colours lean toward this slate (muted, still colour-coded)
export const mute = (c: string, k = 0.38) => {
  const a = c.split(",").map(Number), b = MUTE_TO.split(",").map(Number);
  return a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(", ");
};

// text measuring is passed in (textfit.textWidth in the renderer, the same Inter metrics in the tests)
export type Measure = (text: string, size: number, tracking?: number) => number;
export const wordsWidth = (words: string[], size: number, m: Measure) =>
  words.reduce((a, w) => a + m(w, size), 0) + WORD_GAP * size * Math.max(0, words.length - 1);

// the most balanced split of `text` into ≤ maxLines lines that each fit maxW (words joined by the 0.28 em gap)
export const cardLines = (text: string, size: number, maxW: number, maxLines: number, m: Measure): string[] | null => {
  const words = text.trim().split(/\s+/);
  if (wordsWidth(words, size, m) <= maxW) return [words.join(" ")];
  if (maxLines < 2) return null;
  let best: string[] | null = null, score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i), b = words.slice(i), wa = wordsWidth(a, size, m), wb = wordsWidth(b, size, m);
    if (wa > maxW || wb > maxW) continue;
    if (Math.abs(wa - wb) < score) { score = Math.abs(wa - wb); best = [a.join(" "), b.join(" ")]; }
  }
  return best;
};
// largest size in [min, size] at which the card fits; below min it is still set (shrunk) so nothing ever overflows
export const fitCard = (text: string, size: number, min: number, maxLines: number, m: Measure, maxW = COL.width - 16) => {
  for (let s = size; s >= min; s--) {
    const lines = cardLines(text, s, maxW, maxLines, m);
    if (lines) return { lines, size: s, fits: true };
  }
  let s = min;
  while (s > 12 && !cardLines(text, s, maxW, maxLines, m)) s--;
  return { lines: cardLines(text, s, maxW, maxLines, m) ?? [text], size: s, fits: false };
};
export type Box = { x: number; y: number; w: number; h: number };
const centred = (lines: string[], size: number, top: number, m: Measure): Box => {
  const w = Math.max(...lines.map((l) => wordsWidth(l.split(" "), size, m)));
  return { x: COL.mid - w / 2, y: top, w, h: lines.length * size * LINE };
};

// Zone A: the live counter line (84 → 56 px, one line) over the bet (50 → 36 px, one line; two only without a live line)
export const headerLayout = (live: string | undefined, bet: string, m: Measure) => {
  const L = live ? fitCard(live, 84, 56, 1, m) : null;
  const B = fitCard(bet, 50, 36, L ? 1 : 2, m);
  const liveTop = ZONE.A.top, liveH = L ? L.size * LINE : 0, betTop = liveTop + liveH + (L ? PAD : 0);
  const liveBox = L ? centred(L.lines, L.size, liveTop, m) : null, betBox = centred(B.lines, B.size, betTop, m);
  return { live: L, bet: B, liveTop, betTop, boxes: liveBox ? [liveBox, betBox] : [betBox], bottom: betTop + betBox.h };
};
// Zone A: the one-line debate prompt that replaces the header at the end
export const promptLayout = (text: string, m: Measure) => {
  const c = fitCard(text, 78, 56, 1, m), h = c.size * LINE, top = (ZONE.A.top + ZONE.A.bottom) / 2 - h / 2;
  return { ...c, top, box: centred(c.lines, c.size, top, m) };
};
// Zone C: the fail callout (88 → 60 px, ≤ 2 lines), centred in the caption zone
export const calloutLayout = (text: string, m: Measure) => {
  const c = fitCard(text, 88, 60, 2, m), h = c.lines.length * c.size * LINE, top = (ZONE.C.top + ZONE.C.bottom) / 2 - h / 2;
  return { ...c, top, box: centred(c.lines, c.size, top, m) };
};
// Zone C: the time-jump card — a dark band across the caption zone with one line of text
export const JUMP_BAND = { top: ZONE.C.top + 24, height: 172 } as const;
export const jumpLayout = (text: string, m: Measure) => {
  const c = fitCard(text, 80, 56, 1, m), h = c.size * LINE, top = JUMP_BAND.top + JUMP_BAND.height / 2 - h / 2;
  return { ...c, top, box: centred(c.lines, c.size, top, m) };
};

// Name tags under the racers (scene coordinates = screen at the wide shot): one row when every name fits its lane at ≥ 21 px,
// otherwise two staggered rows (even / odd lanes) so long names stay readable; boxes keep ≥ 20 px apart and inside x 120–920.
export const TAG = { size: 24, track: 0.12, padX: 28, line: 1.45, row1: GROUND + 30 } as const;
const tagW = (name: string, size: number, m: Measure) => m(name, size, size * TAG.track) + TAG.padX;
export type TagSpot = { x: number; y: number; w: number; h: number; size: number; spacing: number };
export const tagPlan = (names: string[], xs: number[], m: Measure): TagSpot[] => {
  const h = (s: number) => s * TAG.line;
  const fitIn = (name: string, maxW: number, min: number) => { let s = TAG.size; while (s > min && tagW(name, s, m) > maxW) s--; return s; };
  const lane = Math.min(...xs.slice(1).map((x, k) => x - xs[k]), 9999);
  const single = names.every((n) => tagW(n, 21, m) <= lane - PAD);
  const spots = names.map((n, k) => {
    const sameRow = single ? [xs[k - 1], xs[k + 1]] : [xs[k - 2], xs[k + 2]];
    const gap = Math.min(...sameRow.filter((x): x is number => x !== undefined).map((x) => Math.abs(x - xs[k])), 9999);
    const size = fitIn(n, Math.min(gap - PAD, COL.width), single ? 21 : 16), w = tagW(n, size, m);
    const y = TAG.row1 + (single ? 0 : (k % 2) * (h(TAG.size) + PAD));
    return { x: Math.min(COL.right - w / 2, Math.max(COL.left + w / 2, xs[k])), y, w, h: h(size), size, spacing: size * TAG.track };
  });
  return spots;
};
export const tagBox = (s: TagSpot): Box => ({ x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h });
// racer lanes centred on the text column (x 520), `gap` apart — so the cast sits clear of the right-hand buttons
export const lanes = (n: number, gap: number) => Array.from({ length: n }, (_, k) => COL.mid + (k - (n - 1) / 2) * gap);
// does box a come closer than PAD to box b?
export const tooClose = (a: Box, b: Box, pad = PAD) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

// ── Creative Director layout (user, 2026-12-04) ──────────────────────────────────────────────────────────────────────
// Stationary challenges (pull-up, barbell): no floor labels — one scoreboard card in Zone A. The bet is its bold title
// (44 → 30 px, one line); under it, at y 262–358 (the "y 240–360" scoreboard band), a row of cells: the live hub (KG / DAY)
// then one cell per racer in lane order, left to right — the name (22 → 16 px) over its live counter (34 px).
export const BOARD = { top: 200, bottom: 366, titleTop: 206, rowTop: 262, rowBottom: 358, hubW: 120, gap: 12, inset: 8,
  name: 22, nameMin: 16, value: 34, track: 0.06 } as const;
export const boardNameSize = (name: string, cellW: number, m: Measure) => {
  let s: number = BOARD.name;
  while (s > BOARD.nameMin && m(name, s, s * BOARD.track) > cellW - 16) s--;
  return { size: s, fits: m(name, s, s * BOARD.track) <= cellW - 16 };
};
export const boardLayout = (bet: string, names: string[], m: Measure) => {
  const title = fitCard(bet, 44, 30, 1, m, COL.width - 40);
  const n = names.length, h = BOARD.rowBottom - BOARD.rowTop;
  const cellW = (COL.width - 2 * BOARD.inset - BOARD.hubW - n * BOARD.gap) / n;
  const hub: Box = { x: COL.left + BOARD.inset, y: BOARD.rowTop, w: BOARD.hubW, h };
  const cells = names.map((name, k) => ({ x: hub.x + hub.w + BOARD.gap + k * (cellW + BOARD.gap), y: BOARD.rowTop, w: cellW, h, ...boardNameSize(name, cellW, m) }));
  return { title, titleBox: centred(title.lines, title.size, BOARD.titleTop, m), hub, cells, box: { x: COL.left, y: BOARD.top, w: COL.width, h: BOARD.bottom - BOARD.top } as Box };
};

// Moving races (rope, mountain, escape): each racer's colour-coded name pill rides directly above their head (scene
// coordinates), "NAME 62%" — the live counter inside the pill. Pills never touch (≥ PAD): where two would, the one with the
// lower priority stacks above the other (a thin pointer still runs down to its head); the renderer averages the stacking over
// neighbouring ticks so a pill glides, never jumps.
export const PILL = { size: 22, value: 22, track: 0.08, padX: 14, line: 1.5, gap: 10, above: 18 } as const;
export const pillWidth = (name: string, value: string, m: Measure) =>
  m(name, PILL.size, PILL.size * PILL.track) + (value ? WORD_GAP * PILL.size + m(value, PILL.value) : 0) + 2 * PILL.padX;
export const PILL_H = PILL.size * PILL.line;
export type PillIn = { x: number; headTop: number; w: number; prio: number; hidden?: boolean };
// lift (px, ≥ 0) per pill so no two pills come closer than PAD; the highest priority keeps its natural spot.
// `hidden` pills (off screen / cleared away) take no room and get lift 0. `from` = a starting lift per pill (the eased lifts
// of pillLifts): each pill starts there and only ever moves further up, so the result keeps the easing but never touches.
export const stackPills = (pills: PillIn[], from?: number[]) => {
  const lift = pills.map(() => 0), placed: Box[] = [];
  const order = pills.map((p, i) => i).filter((i) => !pills[i].hidden).sort((a, b) => pills[b].prio - pills[a].prio || a - b);
  for (const i of order) {
    const p = pills[i];
    let y = p.headTop - PILL.above - PILL_H - Math.max(0, from?.[i] ?? 0);
    for (let guard = 0; guard < 8; guard++) {
      const box = { x: p.x - p.w / 2, y, w: p.w, h: PILL_H };
      const hit = placed.filter((b) => tooClose(b, box));
      if (!hit.length) break;
      y = Math.min(...hit.map((b) => b.y)) - PAD - PILL_H;
    }
    lift[i] = p.headTop - PILL.above - PILL_H - y;
    placed.push({ x: p.x - p.w / 2, y, w: p.w, h: PILL_H });
  }
  return lift;
};

// ── speech bubbles (2026-12-04) ──────────────────────────────────────────────────────────────────────────────────────
// A bubble sits above its speaker's head pill, its tail pointing down at it (spot k 0). Near the top of the frame (a runner
// on the escape catwalk, a climber high on the rope) the Zone B clamp would push it down onto the pill — the finance taunts'
// test stills showed "CASH FLOW!" half under LIFESTYLE's own pill — so a moving race's bubble can also sit beside the pill,
// level with it (k 1 = the side it leans to, k 2 = the other; tail sideways at the pill), or beside the head, just under the
// pill (k 3 / k 4; tail sideways at the head). `bubbleSpots` = the spots this frame, each nudged into Zone B and the x 120–920
// column; `ok` = still where it belongs after the nudge (level with the pill / clear of the head). `spotFree` = ok and
// ≥ 8 px from the speaker's pill and every pill on screen. fx.bubblePlan picks ONE spot per line — the one free over most of
// it — so a bubble never jumps while it talks. `box` = the bubble above the pill (scene units), `headX` = the speaker's
// head, `own` = the speaker's pill (null: no pill, the bubble only takes k 0), `toScreen` / `z` = the camera.
export const BUBBLE_TAIL = 26; // px between a side bubble and the pill it points at (its tail spans the gap)
export const HEAD_CLEAR = 28; // a bubble beside the head keeps its near edge this far from the head's centre line
export type BubbleSpot = Box & { k: number; tail: "down" | "left" | "right"; tip?: [number, number]; ok: boolean };
export const bubbleSpots = (box: Box, side: 1 | -1, headX: number, own: Box | null | undefined,
  toScreen: (x: number, y: number) => { x: number; y: number }, z: number): BubbleSpot[] => {
  const fit = (x: number, y: number) => { // nudged so the screen box stays inside Zone B and the column
    const p0 = toScreen(x, y), p1 = toScreen(x + box.w, y + box.h);
    return { x: x + (Math.max(0, COL.left + 6 - p0.x) - Math.max(0, p1.x - (COL.right - 6))) / z,
      y: y + (Math.max(0, ZONE.B.top + 6 - p0.y) - Math.max(0, p1.y - (ZONE.B.bottom - 6))) / z, w: box.w, h: box.h };
  };
  const spots: BubbleSpot[] = [{ ...fit(box.x, box.y), k: 0, tail: "down", ok: true }];
  if (!own) return spots;
  const mid = own.y + own.h / 2;
  [side, -side].forEach((s, n) => { // beside the pill, level with it
    const p = fit(s < 0 ? own.x - BUBBLE_TAIL - box.w : own.x + own.w + BUBBLE_TAIL, mid - box.h / 2);
    spots.push({ ...p, k: 1 + n, tail: s < 0 ? "right" : "left", tip: [s < 0 ? own.x - 5 : own.x + own.w + 5, mid],
      ok: Math.abs(p.y + box.h / 2 - mid) <= box.h / 2 });
  });
  [side, -side].forEach((s, n) => { // beside the head, just under the pill
    const p = fit(s < 0 ? headX - 36 - box.w : headX + 36, own.y + own.h + 12);
    spots.push({ ...p, k: 3 + n, tail: s < 0 ? "right" : "left", tip: [headX + s * 16, p.y + box.h / 2],
      ok: s < 0 ? p.x + box.w <= headX - HEAD_CLEAR : p.x >= headX + HEAD_CLEAR });
  });
  return spots;
};
export const spotFree = (s: BubbleSpot, own: Box | null | undefined, shown: (Box | null)[]) =>
  s.ok && ![own, ...shown].some((b) => !!b && tooClose(b, s, 8));
// this frame's bubble: spot `spot` when the line has one (fx.bubblePlan), else the first free spot (none: above the pill)
export const placeBubble = (box: Box, side: 1 | -1, headX: number, own: Box | null | undefined,
  toScreen: (x: number, y: number) => { x: number; y: number }, z: number, shown: (Box | null)[] = [], spot?: number): BubbleSpot => {
  const spots = bubbleSpots(box, side, headX, own, toScreen, z);
  return spots.find((s) => s.k === spot) ?? spots.find((s) => spotFree(s, own, shown)) ?? spots[0];
};
