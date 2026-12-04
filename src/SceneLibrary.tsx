import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { COLORS, FPS } from "./config";
import { Grain, Vignette } from "./components/Grain";
import { sans } from "./fonts";
import { SCENES } from "./scenes";
import { VISUALS } from "./types";

export const LIBRARY_SECONDS_EACH = 4;

// Preview of all 6 metaphors with their ids (use in Remotion Studio)
export const SceneLibrary: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
    {VISUALS.map((v, i) => {
      const Visual = SCENES[v];
      const dur = LIBRARY_SECONDS_EACH * FPS;
      return (
        <Sequence key={v} from={i * dur} durationInFrames={dur}>
          <AbsoluteFill style={{ alignItems: "center", top: 300, height: 960 }}>
            <Visual dur={dur} />
          </AbsoluteFill>
          <AbsoluteFill style={{ top: 1400, alignItems: "center" }}>
            <div style={{ fontFamily: sans, fontSize: 44, color: COLORS.ink, opacity: 0.7 }}>{v}</div>
          </AbsoluteFill>
        </Sequence>
      );
    })}
    <Vignette />
    <Grain />
  </AbsoluteFill>
);
