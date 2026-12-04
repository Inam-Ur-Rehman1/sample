import { END_CARD_FRAMES, sceneFrames, voFor } from "../../timing";
import type { VideoSpec } from "../../types";

// Beat layout of a viral archetype video: hook → contrast → payoff, then the 1.5 s end card
export const viralBeats = (video: VideoSpec) => {
  const fr = sceneFrames(video);
  const starts = fr.map((_, i) => fr.slice(0, i).reduce((a, b) => a + b, 0));
  const last = fr.length - 1;
  const payoffStart = starts[last];
  const endStart = starts[last] + fr[last];
  return { fr, starts, last, payoffStart, endStart, total: endStart + END_CARD_FRAMES };
};

const DEF = [[1, 22], [23, 95], [96, 100]];
// Continuous day value (1 → 100) at frame f, following each beat's day_start/day_end.
// Inside a beat the counter moves while the line is spoken; the payoff beat ticks to 100 in its first 6 frames.
export const dayAt = (video: VideoSpec, f: number): number => {
  const b = viralBeats(video);
  let i = b.starts.length - 1;
  while (i > 0 && f < b.starts[i]) i--;
  const sc = video.scenes[i];
  const d0 = sc.day_start ?? (DEF[Math.min(i, 2)][0]), d1 = sc.day_end ?? (DEF[Math.min(i, 2)][1]);
  const vo = voFor(video, i);
  const span = i === b.last ? 6 : Math.max(6, vo ? Math.round(vo.duration * 30) : b.fr[i]);
  const u = Math.min(1, Math.max(0, (f - b.starts[i]) / span));
  return d0 + (d1 - d0) * u;
};
export const progressAt = (video: VideoSpec, f: number) => Math.min(1, Math.max(0, (dayAt(video, f) - 1) / 99));
