// Renders every video in scripts.json to output/<id>.mp4 (video files only)
// Usage: node scripts/render-all.mjs            (all videos)
//        node scripts/render-all.mjs id1 id2    (only these ids)
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const root = process.cwd();
// 0.5 s of leading silence (PAD_S) gives loudnorm's window and the limiter's lookahead room before the 0.00 s synth hit, and is
// trimmed off again after the limiter, so the video starts on the same sample as before (2026-12-08: ffmpeg 8.0 on CI let the
// very first sample through at +0.6 dBFS).
export const PAD_S = 0.5, PEAK_MAX = -1.2, LUFS = -14, LUFS_TOL = 0.5, PASSES = 4;
// `gain` (dB, after loudnorm) and `limit` (the brick-wall ceiling, linear) are tuned per video by the measure-and-retry loop below
export const master = (limit = 0.63, gain = 0) =>
  `adelay=${PAD_S * 1000}:all=1,lowpass=f=16000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,` +
  (gain ? `volume=${gain.toFixed(2)}dB,` : "") +
  `alimiter=limit=${limit.toFixed(3)}:level=false:attack=1:release=50,atrim=start=${PAD_S},asetpts=PTS-STARTPTS`;
export const MASTER = master(); // alimiter=limit=0.630 = -4 dBFS
// integrated loudness + decoded true peak of the finished AAC file (ffmpeg's ebur128); null when either cannot be read
export const measure = (file) => {
  try {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
    const sum = (r.stderr ?? "").split("Summary:").pop();
    const i = /I:\s+(-?[\d.]+) LUFS/.exec(sum), p = /True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum);
    return i && p ? { lufs: parseFloat(i[1]), peak: p[1] === "-inf" ? -Infinity : parseFloat(p[1]) } : null;
  } catch {
    return null;
  }
};
export const inSpec = (m) => m !== null && Math.abs(m.lufs - LUFS) <= LUFS_TOL && m.peak <= PEAK_MAX;
// the next pass: lift / cut the gain by the loudness error, and lower the ceiling by any true-peak overshoot (+0.3 dB margin)
export const nextMaster = ({ limit, gain }, m) => ({
  gain: gain + (LUFS - m.lufs),
  limit: m.peak > PEAK_MAX ? limit * Math.pow(10, -(m.peak - PEAK_MAX + 0.3) / 20) : limit,
});
const FULL_FFMPEG = (() => {
  try {
    const f = execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return /\balimiter\b/.test(f) && /\blowpass\b/.test(f) && /\bloudnorm\b/.test(f);
  } catch {
    return false;
  }
})();
const { videos } = JSON.parse(fs.readFileSync(path.join(root, "scripts.json"), "utf8"));
const only = process.argv.slice(2);
const list = only.length ? videos.filter((v) => only.includes(v.id)) : videos;
fs.mkdirSync(path.join(root, "output"), { recursive: true });

console.log(`Bundling…`);
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts") });

for (const [i, video] of list.entries()) {
  const t0 = Date.now();
  const inputProps = { video };
  const composition = await selectComposition({ serveUrl, id: video.id, inputProps });
  const out = path.join(root, "output", `${video.id}.mp4`);
  const raw = path.join(root, "output", `${video.id}.raw.mp4`);
  // H.264, BT.709, yuv420p (user, 2026-12-03) — the colour space phones and YouTube expect; race videos come out at 60 fps
  await renderMedia({ composition, serveUrl, codec: "h264", crf: 18, colorSpace: "bt709", pixelFormat: "yuv420p", outputLocation: raw, inputProps, audioBitrate: "192k" });
  // Normalize loudness for TikTok/Reels (-14 LUFS); the video stream is copied untouched. With a full ffmpeg (the workflows
  // install one) the mix is also low-passed at 16 kHz and brick-wall limited at -4 dBFS after loudnorm: the AAC encoder
  // pushed bright synth hats up to +4.8 dBFS (2026-12-04 measurement), and this keeps every decoded peak ≤ -1 dBFS.
  // Remotion's bundled ffmpeg has no lowpass / alimiter, so it keeps the plain loudnorm.
  // The full-ffmpeg path then measures the finished file — integrated loudness AND decoded true peak in the same encode
  // (Codex QA, 2026-12-08: a peak-only retry on ffmpeg 7.1 fixed the peak but left -15.3 LUFS) — and, while either is out of
  // spec (-14 ± 0.5 LUFS, ≤ -1.2 dBFS, tighter than the -14 ± 1 / -1 verify gates), masters again from the raw mix with the
  // gain corrected by the loudness error and the ceiling lowered by any overshoot (≤ 4 passes). The fixture's verify step
  // still fails the run if the final file misses either gate or cannot be measured.
  const [bin, pre] = FULL_FFMPEG ? ["ffmpeg", []] : ["npx", ["remotion", "ffmpeg"]];
  const encode = (af) => execFileSync(bin, [...pre, "-y", "-loglevel", "error", "-i", raw, "-c:v", "copy", "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { stdio: "inherit" });
  if (!FULL_FFMPEG) encode("loudnorm=I=-14:TP=-1.5:LRA=11");
  else {
    let set = { limit: 0.63, gain: 0 }, m = null;
    for (let pass = 0; pass < PASSES; pass++) {
      if (pass) set = nextMaster(set, m);
      encode(master(set.limit, set.gain));
      m = measure(out);
      console.log(`  master pass ${pass + 1}: ${m ? `${m.lufs.toFixed(1)} LUFS, true peak ${m.peak.toFixed(1)} dBFS` : "unreadable"} (gain ${set.gain.toFixed(2)} dB, limit ${set.limit.toFixed(3)})`);
      if (m === null || inSpec(m)) break;
    }
    if (!inSpec(m)) console.warn(`  ⚠ ${video.id}: the master is outside -14 ± ${LUFS_TOL} LUFS / ≤ ${PEAK_MAX} dBFS after ${PASSES} passes`);
  }
  fs.rmSync(raw);
  console.log(`[${i + 1}/${list.length}] ${video.id} → ${out} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
