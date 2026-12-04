import React from "react";
import { AbsoluteFill } from "remotion";
import { SCENES } from "../scenes";
import { Caption, type SceneProps } from "./common";

// Classic: one hand-drawn metaphor + the spoken line
export const MetaphorScene: React.FC<SceneProps> = ({ scene, dur, index, starts }) => {
  const Visual = SCENES[scene.visual ?? "heavy-mind-tangle"];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", top: 210, height: 960 }}>
        <Visual dur={dur} />
      </AbsoluteFill>
      <Caption scene={scene} starts={starts} top={1230} size={index === 0 ? 82 : 74} />
    </AbsoluteFill>
  );
};

// Text-only scene for hooks/payoffs without a drawing
export const TextScene: React.FC<SceneProps & { top?: number; size?: number }> = ({ scene, starts, top = 760, size = 88 }) => (
  <Caption scene={scene} starts={starts} top={top} size={size} />
);
