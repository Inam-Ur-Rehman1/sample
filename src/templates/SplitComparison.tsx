import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { DrawPath } from "../components/Draw";
import { DrawIcon } from "../components/Icons";
import { Caption, FrameSvg, MicroLabel, type SceneProps } from "./common";
import { MetaphorScene, TextScene } from "./Metaphor";

// "What it looks like" vs "What it really is" — vertical divider, two drawings
export const SplitScene: React.FC<SceneProps> = (p) => {
  const { scene, dur, starts } = p;
  const f = useCurrentFrame();
  if (!scene.left || !scene.right) return scene.visual ? <MetaphorScene {...p} /> : <TextScene {...p} />;
  const reveal = Math.round(dur * 0.42); // right side appears as the "truth" is spoken
  const r = interpolate(f, [reveal, reveal + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const seed = Math.floor(f / 4) % 6;
  return (
    <AbsoluteFill>
      <FrameSvg boilSeed={seed}>
        <DrawPath d="M 540 250 C 536 520, 544 820, 540 1150" start={0} dur={22} width={3} opacity={0.6} />
        <DrawIcon name={scene.left.icon} x={270} y={640} size={330} start={6} opacity={1 - r * 0.5} />
        <g filter={r > 0.05 ? "url(#fglow)" : undefined}>
          <DrawIcon name={scene.right.icon} x={810} y={640} size={330} start={reveal} />
        </g>
      </FrameSvg>
      <MicroLabel x={270} y={300} opacity={0.6}>{scene.left.label ?? "What it looks like"}</MicroLabel>
      <MicroLabel x={810} y={300} opacity={0.35 + r * 0.65}>{scene.right.label ?? "What it really is"}</MicroLabel>
      <MicroLabel x={270} y={860} size={34} upper={false} opacity={interpolate(f, [14, 26], [0, 0.8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (1 - r * 0.35)}>{scene.left.caption}</MicroLabel>
      <MicroLabel x={810} y={860} size={34} upper={false} opacity={r}>{scene.right.caption}</MicroLabel>
      <Caption scene={scene} starts={starts} top={1240} size={68} />
    </AbsoluteFill>
  );
};
