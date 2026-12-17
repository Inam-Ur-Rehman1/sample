import { Vector3 } from "three";
import type { Pose } from "./rig";

export const resetFrames = 240;
export const catchPhase = 57 / resetFrames;
export const pushPhase = 126 / resetFrames;
export const standingPhase = 198 / resetFrames;

function ease(t: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// Local metres. A cycle starts and ends upright. Change the lead to mirror
// the weight shift without changing when the hands reach the pavement.
export function collapseReset(cycles: number, { lead = 1, effort = 0.75 }: {
  lead?: 1 | -1;
  effort?: number;
} = {}) {
  // Stabilize contact boundaries when seeking directly into later cycles.
  const phase = Math.round((cycles - Math.floor(cycles)) * 1e12) / 1e12;
  const t = phase * resetFrames;
  const strain = Math.min(1, Math.max(0, effort));
  const pulse = (from: number, to: number) => t >= to ? 0 : Math.sin(Math.PI * ease(t, from, to));
  const tip = pulse(0, 22);
  const fall = Math.min(1, Math.max(0, (t - 9) / (catchPhase * resetFrames - 9)));
  // Accelerate into the catch. Elbows and hips absorb the remaining
  // momentum while the knuckles hold their contact points.
  const rise = ease(phase, pushPhase, standingPhase);
  const hardPart = rise === 1 ? 0 : strain * Math.sin(Math.PI * rise) ** 2;
  const down = fall * fall * (1 + 0.65 * (1 - fall)) - rise + 0.078 * hardPart;
  const compress = ease(t, 57, 67) - ease(t, 100, 126);
  const inhale = pulse(69, 116);
  const rebound = pulse(184, 217);
  const up = ease(t, 84, 118) - ease(t, 186, 232);
  const hip = new Vector3(
    lead * (0.021 * down - 0.014 * tip + 0.009 * hardPart),
    0.938 - 0.582 * down - 0.047 * compress + 0.012 * tip + 0.021 * inhale + 0.017 * rebound,
    -0.017 - 0.166 * down,
  );
  // Draw the hands in between the knees before reaching forward. A direct
  // interpolation from hip height to the ground passes through the thighs.
  const arc = Math.sin(Math.PI * down);
  const limb = (s: number) => ({
    ankle: new Vector3(0.251 * s, 0.063, 0.043 * s * lead),
    hand: new Vector3(
      s * (0.241 - 0.11 * down - 0.095 * arc),
      0.862 - 0.8146 * down + (0.136 + 0.033 * s * lead) * arc + 0.035 * tip,
      0.165 + 0.373 * down + 0.115 * arc,
    ),
    footYaw: s * 0.22,
    elbowPole: new Vector3(s * 0.39, -0.1, -1),
    kneePole: new Vector3(s * 0.61, 0, 1),
  });
  const pose: Pose = {
    hip, left: limb(1), right: limb(-1),
    lean: 0.048 + 1.087 * down + 0.069 * compress - 0.035 * inhale - 0.054 * rebound,
    headPitch: 0.035 + 0.265 * down + 0.081 * compress - 0.32 * up - 0.15 * inhale,
    headYaw: lead * (0.08 * tip - 0.074 * up),
    blink: 0.96 * pulse(49, 79) + 0.4 * hardPart + 0.86 * pulse(207, 218),
    browAngle: 0.14 + 0.26 * hardPart + 0.13 * compress,
  };
  return { pose, down, phase, supported: phase >= catchPhase && phase <= pushPhase };
}

export const resetFov = 50;
export const resetYaw = 0.87;

export function resetStudy(frame: number) {
  const motion = collapseReset(frame / resetFrames);
  const { pose, down, phase } = motion;
  const t = phase * resetFrames;
  pose.headYaw = (pose.headYaw ?? 0) - 0.59 + 0.081 * down;
  const punch = ease(t, 50, 60) - ease(t, 60, 83);
  const z = 3.97 - down - 0.09 * punch;
  const y = 1.24 - 0.07 * down;
  const x = 0.096 + 0.104 * down;
  const tilt = Math.atan2(0.964 - 0.447 * down - y, z);
  const cue = phase < catchPhase ? "FALL DOWN" : phase < pushPhase ? "BREATHE" : "GET BACK UP";
  return { ...motion, camera: { x, y, z, tilt }, cue, punch };
}
