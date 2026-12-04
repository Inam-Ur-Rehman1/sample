import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { DrawIcon } from "../components/Icons";
import { SegmentedBar } from "../components/Polish";
import { Caption, FrameSvg, MicroLabel, type SceneProps } from "./common";
import { MetaphorScene, TextScene } from "./Metaphor";
import { SCENES } from "../scenes";
import type { Scene } from "../types";

// A sign = any scene after the hook that has a micro-caption and an icon or a metaphor drawing
const isSign = (s: Scene, i: number) => i > 0 && !!s.caption && (!!s.icon || !!s.visual);

// Top story bar with 3 timed signs: hand-drawn icon + crisp micro-caption
export const ThreeSignsScene: React.FC<SceneProps> = (p) => {
  const { video, scene, index, dur, starts } = p;
  const f = useCurrentFrame();
  const signIdx = video.scenes.slice(0, index + 1).filter(isSign).length - 1; // 0-based sign number
  const nSigns = Math.max(3, video.scenes.filter(isSign).length);
  const sign = isSign(scene, index);
  const fills = Array.from({ length: nSigns }).map((_, k) => {
    if (!sign) return index === 0 ? 0 : 1; // hook: empty, payoff: full
    return k < signIdx ? 1 : k === signIdx ? f / dur : 0;
  });
  const seed = Math.floor(f / 4) % 6;
  return (
    <AbsoluteFill>
      <SegmentedBar segments={nSigns} fills={fills} />
      {sign ? (
        <>
          <MicroLabel x={540} y={250} opacity={0.5} size={32}>{`Sign 0${signIdx + 1}`}</MicroLabel>
          {scene.icon ? (
            <FrameSvg boilSeed={seed}>
              <DrawIcon name={scene.icon} x={540} y={640} size={430} start={2} />
            </FrameSvg>
          ) : (
            <AbsoluteFill style={{ alignItems: "center", top: 300, height: 620, transform: "scale(0.6)", transformOrigin: "50% 0%" }}>
              {React.createElement(SCENES[scene.visual!], { dur })}
            </AbsoluteFill>
          )}
          <MicroLabel x={540} y={920} w={900} size={40} opacity={interpolate(f, [18, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}>{scene.caption ?? ""}</MicroLabel>
          <Caption scene={scene} starts={starts} top={1240} size={68} />
        </>
      ) : scene.visual ? (
        <MetaphorScene {...p} />
      ) : (
        <TextScene {...p} />
      )}
    </AbsoluteFill>
  );
};
