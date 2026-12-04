// Renders every video in scripts.json to output/<id>.mp4 (video files only)
// Usage: node scripts/render-all.mjs            (all videos)
//        node scripts/render-all.mjs id1 id2    (only these ids)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const root = process.cwd();
export const MASTER = "lowpass=f=16000,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.63:level=false:attack=1:release=50";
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
  const [bin, pre] = FULL_FFMPEG ? ["ffmpeg", []] : ["npx", ["remotion", "ffmpeg"]];
  execFileSync(bin, [...pre, "-y", "-loglevel", "error", "-i", raw, "-c:v", "copy", "-af", FULL_FFMPEG ? MASTER : "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { stdio: "inherit" });
  fs.rmSync(raw);
  console.log(`[${i + 1}/${list.length}] ${video.id} → ${out} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
