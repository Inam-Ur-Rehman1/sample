import type { VideoSpec } from "../../types";

// 9:16 platform safe window for the 1080×1920 frame (TikTok / YouTube Shorts / Reels overlays):
// top nav + status bar above y 190, caption / hashtags / audio bar below y 1560, action buttons right of x 940.
// Every caption, title, label, character and floor line lives inside it; the scene layer is also clipped to y 190–1560.
export const SAFE = { top: 190, bottom: 1560, left: 140, right: 940, textW: 800, mid: 875, charRight: 900 } as const;

// Split layouts (day-1-to-100, dark-psych-breakdown): spoken caption → top label → top stage → centre bar → bottom stage
export const SPLIT = {
  captionBottom: 330, // ≤ 2 caption lines (60 px) → y 196–330 (ascender box ≥ 193)
  topLabel: 346, // HTML label box top (cap height ≈ y 355–383)
  topLamp: 410,
  topGround: 800,
  barTop: 838,
  barBot: 1006,
  title: 892, // centre-bar title baseline
  day: 984, // DAY counter / step baseline
  botLabel: 1056,
  botLamp: 1082,
  botGround: 1516, // feet, floor line and floor glow end ≤ 1548
  payoff: { top: 196, size: 72 }, // 2 lines → y 196–357 (top label hides at the payoff)
  cam: { cy: 960, maxZoom: 1.06 },
} as const;

// Header layouts (side-by-side-stack, timeline-evolution): title + DAY counter → caption → scene
export const HEAD = {
  title: 192, // title box top (y 192–257)
  dayTop: 262, // DAY counter box (y 262–310)
  caption: 322, // ≤ 2 caption lines (53 px) → y 322–441
  payoff: { top: 196, size: 66 }, // the payoff replaces the title (y 196–344); DAY counter slides under it
  dayAtPayoff: 354,
  sceneTop: 472,
  ground: 1516,
  cam: { cy: 994, maxZoom: 1.034 },
} as const;

// In-scene (SVG) text zooms with the camera: keep it inside x 163–917 (→ 140–940 at the 1.06 max zoom)
export const SCENE_TEXT_W = 740;
export const SCENE_TEXT_X = { min: 163, max: 917 } as const;

const DEFAULT_METAPHOR = {
  "day-1-to-100": "stone-wheel",
  "side-by-side-stack": "block-stack",
  "timeline-evolution": "rolling-timeline",
  "dark-psych-breakdown": "tension-line",
} as const;
export const metaphorFor = (v: VideoSpec): string => {
  const m = v.metaphor as string | undefined;
  if (m === "staircase") return "brick-staircase";
  return m ?? DEFAULT_METAPHOR[v.template as keyof typeof DEFAULT_METAPHOR] ?? "stone-wheel";
};
