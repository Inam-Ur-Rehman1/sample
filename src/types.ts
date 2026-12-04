export const VISUALS = [
  "two-paths-diverging",
  "heavy-mind-tangle",
  "rain-cloud-clearing",
  "broken-hourglass",
  "lone-figure-on-cliff",
  "glowing-heart-shield",
  "overthinking-tangle-to-calm",
  "two-souls-one-line",
  "hand-heart-glow",
] as const;
export type Visual = (typeof VISUALS)[number];

export const ICONS = [
  "phone", "battery-low", "smile-mask", "bed", "closed-door", "message-bubble", "eye",
  "cloud-rain", "cracked-heart", "moon", "shield", "two-people-apart", "clock",
] as const;
export type Icon = (typeof ICONS)[number];

export const TEMPLATES = ["metaphor", "split-comparison", "seamless-loop-diagram", "three-signs-list", "unsent-note", "artwork", "split-contrast",
  "day-1-to-100", "side-by-side-stack", "timeline-evolution", "dark-psych-breakdown", "race"] as const;
// Visual metaphor library (archetype → metaphors)
export const METAPHORS = {
  "day-1-to-100": ["stone-wheel", "brick-staircase", "mountain-tunnel", "bridge-gap", "maze-breakthrough"],
  "side-by-side-stack": ["block-stack", "balance-scale"],
  "timeline-evolution": ["rolling-timeline", "seed-growth"],
  "dark-psych-breakdown": ["tension-line", "puppet-strings"],
} as const;
export type Metaphor = (typeof METAPHORS)[keyof typeof METAPHORS][number] | "staircase";
export const PALETTES = { "warm-amber": "255, 214, 160", "cool-cyan": "150, 228, 255", crimson: "255, 128, 140", emerald: "140, 238, 182", "silver-blue": "196, 210, 255" } as const;
export type Palette = keyof typeof PALETTES;
export const INTROS = ["push-in", "pull-back", "rise", "drift-left", "drift-right"] as const;
export type Intro = (typeof INTROS)[number];
// The 4 viral archetypes (current creative direction)
export const VIRAL_TEMPLATES = ["day-1-to-100", "side-by-side-stack", "timeline-evolution", "dark-psych-breakdown"] as const;

export const MOTIONS = ["slow-push-in", "pull-back-reveal", "pan-left", "pan-right", "dramatic-pan-left", "dramatic-pan-right", "subtle-float"] as const;
export type Motion = (typeof MOTIONS)[number];
export type Template = (typeof TEMPLATES)[number];

export type Side = { label?: string; caption: string; icon: Icon };

// split-contrast: one panel of the top/bottom diptych
export type Panel = { prompt: string; motion?: Motion; visual?: Visual };

export type Scene = {
  text: string; // spoken + shown (word by word, synced to the voice)
  visual?: Visual; // metaphor drawing (metaphor template, or hook/payoff scenes of other templates)
  duration?: number; // seconds — only used when there is no voiceover
  emphasis?: string[]; // words shown in italic
  key?: boolean; // the key realization line → bass-drop + chime
  hold?: number; // extra seconds to hold the scene after its voiceover (e.g. let a split screen sink in)
  day_start?: number; // viral archetypes: counter value when this beat starts
  day_end?: number; // viral archetypes: counter value when this beat ends
  left?: Side; // split-comparison: "What it looks like"
  right?: Side; // split-comparison: "What it really is"
  icon?: Icon; // three-signs-list: the sign's icon
  caption?: string; // three-signs-list micro-caption · artwork: optional fixed 2–3 word caption (default: synced word chunks)
  node?: string; // seamless-loop-diagram: short label of this step in the cycle
  image?: string; // artwork: file in public/art/ (auto-generated from art_prompt if missing)
  art_prompt?: string; // artwork: black-and-white illustration prompt for the fallback generator
  motion?: Motion; // artwork: camera preset
  top?: Panel; // split-contrast: reactive / chaotic side (upper half)
  bottom?: Panel; // split-contrast: composed / winning side (lower half)
};

export type VideoSpec = {
  id: string;
  title?: string;
  template?: Template; // default "metaphor"
  audio?: string; // background track in public/audio/ (default: default-ambient.mp3)
  voice?: "ava" | "emma" | "christopher" | "andrew" | "eleven" | "none";
  series?: string; // links Part 1 / Part 2 of the same topic
  top_label?: string; // split-contrast: e.g. "THE OVERTHINKER" (muted red tag) · day-1-to-100 / dark-psych: top stage label
  left_label?: string; // side-by-side-stack: losing side (left)
  right_label?: string; // side-by-side-stack: winning side (right)
  rows?: string[]; // timeline-evolution row labels
  metaphor?: Metaphor; // visual metaphor (see METAPHORS)
  debug_safe?: boolean; // dev only: draw safe-zone audit boxes (scripts/audit-safe-zones.py)
  palette?: Palette; // spotlight colour accent, rotated per video
  intro?: Intro; // opening camera move, rotated per video
  tactic?: "silence" | "pressure" | "loom"; // dark-psych-breakdown visual
  punchline?: string[]; // bold 2-line payoff
  end_card?: string; // brand sting text — "COACHFLOW" (never a handle / @-mention)
  bottom_label?: string; // split-contrast: e.g. "THE CALM MIND" (white/cyan tag)
  series_theme?: string; // shared art motif + character framing for every episode of the series
  episode_badge?: string; // e.g. "PART 01" — top-left glass pill
  cliffhanger_cta?: string; // final 1.5 s end card + sub-drop, e.g. "Part 2 is live on my profile →"
  eleven_voice_id?: string; // optional ElevenLabs voice for this video
  race?: import("./templates/race/spec").RaceSpec; // template "race": zero-voice multi-competitor race / elimination
  scenes: Scene[];
  caption: string;
  hashtags: string[];
};

export type ScriptsFile = { videos: VideoSpec[] };
