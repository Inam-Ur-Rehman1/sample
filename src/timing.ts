import manifest from "../public/voiceovers/manifest.json";
import artManifest from "../public/art/manifest.json";
import { DEFAULT_SCENE_SECONDS, FPS } from "./config";
import type { VideoSpec } from "./types";
import { FPS as RACE_FPS, isRace, raceFrames } from "./templates/race/spec";

type VoScene = { file: string; duration: number; words: number[] };
type Manifest = {
  _meta?: { breath: number; lead: Record<string, number>; chime: boolean; sfx?: Record<string, boolean>; ctaTail?: number };
  [id: string]: unknown;
};
const M = manifest as Manifest;

export const BREATH = M._meta?.breath ?? 0.5; // gentle pause after each spoken line
export const HAS_CHIME = M._meta?.chime ?? false;
export const hasSfx = (name: string) => M._meta?.sfx?.[name] ?? false;
export const CTA_TAIL = M._meta?.ctaTail ?? 1.0; // extra seconds after the last line when a cliffhanger CTA plays
export const CTA_SECONDS = 1.5; // the end card occupies the final 1.5 s (breath + tail)
export const leadFor = (video: VideoSpec) => (M._meta?.lead ?? {})[video.template ?? "metaphor"] ?? 0;

export const voFor = (video: VideoSpec, i: number): VoScene | null => {
  if (video.voice === "none") return null;
  const v = M[video.id] as { scenes: VoScene[] } | undefined;
  return v?.scenes?.[i] ?? null;
};

// Each scene holds for: lead-in (template) + exact voiceover length + breath pause
export const sceneFrames = (video: VideoSpec): number[] =>
  video.scenes.map((s, i) => {
    const v = voFor(video, i);
    const tail = video.cliffhanger_cta && i === video.scenes.length - 1 ? CTA_TAIL : 0;
    const hold = s.hold ?? 0;
    if (!v) return Math.round(((s.duration ?? DEFAULT_SCENE_SECONDS) + tail + hold) * FPS);
    return Math.round((leadFor(video) + v.duration + BREATH + tail + hold) * FPS);
  });

export const END_CARD_FRAMES = 27; // 0.9 s COACHFLOW brand sting on the viral archetypes (short, so the video loops before a swipe)
const VIRAL = ["day-1-to-100", "side-by-side-stack", "timeline-evolution", "dark-psych-breakdown"];
export const isViral = (video: VideoSpec) => VIRAL.includes(video.template ?? "");
// race videos render at 60 fps (user, 2026-12-03: smoother zooms and limbs); the voiced format stays at 30 fps
export const videoFps = (video: VideoSpec) => (isRace(video) ? RACE_FPS : FPS);
export const videoFrames = (video: VideoSpec) =>
  isRace(video) ? raceFrames(video) : sceneFrames(video).reduce((a, b) => a + b, 0) + (isViral(video) ? END_CARD_FRAMES : 0);

// Frame (inside the scene) at which each on-screen word is spoken
export const wordStarts = (video: VideoSpec, i: number, dur: number): number[] => {
  const words = video.scenes[i].text.split(/\s+/).filter(Boolean);
  const v = voFor(video, i);
  const lead = leadFor(video) * FPS;
  if (v && v.words.length === words.length) return v.words.map((t) => Math.max(0, Math.round(lead + t * FPS) - 2));
  const per = Math.max(2, Math.min(5, Math.floor((dur * 0.45) / words.length)));
  return words.map((_, k) => Math.round(lead) + 4 + k * per);
};

// Artwork image for a scene (generated, cached or uploaded) — undefined → hand-drawn SVG fallback
type ArtEntry = string | { file: string; split?: number };
const ART = artManifest as Record<string, ArtEntry>;
const artEntry = (video: VideoSpec, i: number) => ART[`${video.id}#${i}`];
export const artFor = (video: VideoSpec, i: number): string | undefined => {
  const e = artEntry(video, i);
  return typeof e === "string" ? e : e?.file;
};
// split-contrast: where the diptych's seam is (fraction of the image height)
export const artSplit = (video: VideoSpec, i: number): number => {
  const e = artEntry(video, i);
  return typeof e === "object" && e?.split ? e.split : 0.5;
};

// Spoken word groups (≤ 3 words, broken at punctuation = the voice's natural pauses) with their start frame
export const captionChunks = (video: VideoSpec, i: number, dur: number): { text: string; at: number }[] => {
  const words = video.scenes[i].text.split(/\s+/).filter(Boolean);
  const starts = wordStarts(video, i, dur);
  const groups: number[][] = [];
  let cur: number[] = [];
  words.forEach((w, k) => {
    cur.push(k);
    const pause = /(\.\.\.|…|[.,!?:;])["”’']*$/.test(w);
    if (cur.length === 3 || pause) { groups.push(cur); cur = []; }
  });
  if (cur.length) groups.push(cur);
  // merge a lonely trailing word into the previous group when that group did not end on a pause and stays ≤ 4 words
  if (groups.length > 1) {
    const last = groups[groups.length - 1], prev = groups[groups.length - 2];
    const prevPause = /(\.\.\.|…|[.,!?:;])["”’']*$/.test(words[prev[prev.length - 1]]);
    if (last.length === 1 && !prevPause && prev.length < 4) { prev.push(...last); groups.pop(); }
  }
  return groups.map((g) => ({ text: g.map((k) => words[k]).join(" ").replace(/\.\.\./g, "…"), at: starts[g[0]] }));
};
