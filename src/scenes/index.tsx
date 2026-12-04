import React from "react";
import type { Visual } from "../types";
import { TwoPathsDiverging } from "./TwoPathsDiverging";
import { HeavyMindTangle } from "./HeavyMindTangle";
import { RainCloudClearing } from "./RainCloudClearing";
import { BrokenHourglass } from "./BrokenHourglass";
import { LoneFigureOnCliff } from "./LoneFigureOnCliff";
import { GlowingHeartShield } from "./GlowingHeartShield";
import { OverthinkingTangleToCalm } from "./OverthinkingTangleToCalm";
import { TwoSoulsOneLine } from "./TwoSoulsOneLine";
import { HandHeartGlow } from "./HandHeartGlow";

export const SCENES: Record<Visual, React.FC<{ dur: number }>> = {
  "two-paths-diverging": TwoPathsDiverging,
  "heavy-mind-tangle": HeavyMindTangle,
  "rain-cloud-clearing": RainCloudClearing,
  "broken-hourglass": BrokenHourglass,
  "lone-figure-on-cliff": LoneFigureOnCliff,
  "glowing-heart-shield": GlowingHeartShield,
  "overthinking-tangle-to-calm": OverthinkingTangleToCalm,
  "two-souls-one-line": TwoSoulsOneLine,
  "hand-heart-glow": HandHeartGlow,
};
