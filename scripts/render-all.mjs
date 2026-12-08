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
export const PAD_S = 0.5, PEAK_MAX = -1.2;
export const master = (limit = 0.63) =>
  `adelay=${PAD_S * 1000}:all=1,lowpass=f=16000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,` +
  `alimiter=limit=${limit.toFixed(3)}:level=false:attack=1:release=50,atrim=start=${PAD_S},asetpts=PTS-STARTPTS`;
export const MASTER = master(); // alimiter=limit=0.630 = -4 dBFS
// The decoded true peak of the finished AAC file (ffmpeg's ebur128); null when it cannot be read.
const truePeak = (file) => {
  try {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
    const m = /True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(r.stderr ?? "");
    return m ? (m[1] === "-inf" ? -Infinity : parseFloat(m[1])) : null;
  } catch {
    return null;
  }
};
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
  // The full-ffmpeg path then measures the decoded true peak and, if a transient still overshoots PEAK_MAX (encoder / ffmpeg
  // version differences), masters again with the ceiling lowered by the overshoot (≤ 3 passes) — only a few transients move,
  // so the -14 LUFS level stays put.
  const [bin, pre] = FULL_FFMPEG ? ["ffmpeg", []] : ["npx", ["remotion", "ffmpeg"]];
  const encode = (af) => execFileSync(bin, [...pre, "-y", "-loglevel", "error", "-i", raw, "-c:v", "copy", "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { stdio: "inherit" });
  if (!FULL_FFMPEG) encode("loudnorm=I=-14:TP=-1.5:LRA=11");
  else {
    let limit = 0.63;
    encode(master(limit));
    for (let pass = 1, peak = truePeak(out); peak !== null && peak > PEAK_MAX && pass <= 3; pass++, peak = truePeak(out)) {
      limit *= Math.pow(10, -(peak - PEAK_MAX + 0.3) / 20);
      console.log(`  true peak ${peak.toFixed(1)} dBFS > ${PEAK_MAX} → re-master at limit ${limit.toFixed(3)} (pass ${pass})`);
      encode(master(limit));
    }
  }
  fs.rmSync(raw);
  console.log(`[${i + 1}/${list.length}] ${video.id} → ${out} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
