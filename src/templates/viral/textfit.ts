import metrics from "./inter-metrics.json";

// Deterministic text measurement for the on-screen captions (Inter ExtraBold advance widths, see scripts/font-metrics.py).
// No canvas / DOM measuring, so every render (and the Python topic linter) wraps a caption exactly the same way.
const W = metrics.widths as Record<string, number>;
const FALLBACK = metrics.fallback;
export const TEXT_WIDTH = 800; // safe text column: x 140–940 (clear of the right-hand action buttons)
export const LINE_HEIGHT = 1.12;
export const TRACKING = 1;

export const textWidth = (s: string, size: number, tracking = TRACKING) => {
  const chars = Array.from(s);
  return chars.reduce((a, c) => a + (W[c] ?? FALLBACK), 0) * size + tracking * Math.max(0, chars.length - 1);
};

const ENDS_CLAUSE = /[.,!?;:—–]$/;
// One line if it fits, otherwise the best two-line split: prefer breaking after a sentence / clause, then the most even pair.
export const twoLines = (text: string, size: number, maxW = TEXT_WIDTH - 16): string[] | null => {
  const t = text.trim();
  if (textWidth(t, size) <= maxW) return [t];
  const words = t.split(/\s+/);
  let best: string[] | null = null, bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const wa = textWidth(a, size), wb = textWidth(b, size);
    if (wa > maxW || wb > maxW) continue;
    const score = Math.abs(wa - wb) + (ENDS_CLAUSE.test(words[i - 1]) ? 0 : 0.35 * maxW);
    if (score < bestScore) { bestScore = score; best = [a, b]; }
  }
  return best;
};

// Caption: largest size in [min, size] that fits in ≤ 2 lines. The linter keeps captions short enough to fit at full size.
export const fitCaption = (text: string, size: number, min: number) => {
  for (let s = size; s >= min; s--) {
    const lines = twoLines(text, s);
    if (lines) return { lines, size: s };
  }
  return { lines: twoLines(text, min * 0.8) ?? [text], size: Math.round(min * 0.8) };
};

// Fixed lines (the 2-line punchline): shrink only as much as needed so no line wraps.
export const fitLines = (lines: string[], size: number) => {
  const widest = (s: number) => Math.max(...lines.map((l) => textWidth(l, s)), 0.01);
  let s = size;
  while (s > 12 && widest(s) > TEXT_WIDTH - 24) s--;
  return s;
};

// Tracked uppercase label: tighten the letter-spacing first (down to 0.12 em), then the size, until it fits maxW.
export const fitLabel = (text: string, size: number, trackingEm: number, maxW: number) => {
  let s = size, t = trackingEm;
  const w = () => textWidth(text, s, s * t);
  while (w() > maxW && t > 0.12) t = Math.max(0.12, t - 0.02);
  while (w() > maxW && s > 12) s -= 1;
  return { size: s, spacing: s * t };
};
