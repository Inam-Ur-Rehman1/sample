// Quick visual check: renders PNG stills of videos at given seconds (bundles once).
// Usage: node scripts/render-stills.mjs <video-id> 1 5 9 13
//        node scripts/render-stills.mjs [--json other.json] <id>=1,8,14.5 <id2>=2,9 ...
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const args = process.argv.slice(2);
let json = "scripts.json";
if (args[0] === "--json") { json = args[1]; args.splice(0, 2); }
const jobs = args.some((a) => a.includes("="))
  ? args.map((a) => { const [id, s] = a.split("="); return { id, secs: s.split(",") }; })
  : [{ id: args[0], secs: args.slice(1).length ? args.slice(1) : ["1"] }];
const { videos } = JSON.parse(fs.readFileSync(json, "utf8"));
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
fs.mkdirSync("output/stills", { recursive: true });
for (const { id, secs } of jobs) {
  const video = videos.find((v) => v.id === id);
  const inputProps = video ? { video } : {};
  const composition = await selectComposition({ serveUrl, id: video ? "preview" : id, inputProps });
  for (const s of secs) {
    const frame = Math.min(composition.durationInFrames - 1, Math.round(Number(s) * composition.fps));
    const out = `output/stills/${id}-${s}s.png`;
    await renderStill({ composition, serveUrl, frame, output: out, inputProps });
    console.log(out, `(${(composition.durationInFrames / composition.fps).toFixed(2)} s total)`);
  }
}
