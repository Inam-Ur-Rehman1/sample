import { Vector3 } from "three";
import type { Pose } from "./rig";

export const gripHeight = 1.1;
export const gripOffset = 0.18;
export const stroke = 0.48;
export const nearStop = 0.23;
export const resistanceFrames = 240;
export const yaw = 1.2;
export const tilt = 0.20;
export const scale = 480;
export const originX = 370;
export const floorY = 1440;

function ramp(t: number, a: number, b: number) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

// One cycle is a press followed by a row. The legs initiate each stroke,
// then the shoulders follow and the bar moves between fixed end stops.
export function pushPull(cycles: number, { lead = 1, effort = 0.5 }: {
  lead?: 1 | -1;
  effort?: number;
} = {}) {
  const t = cycles - Math.floor(cycles);
  const pushing = t < 0.5;
  const u = (t * 2) % 1;
  const travel = (start: number, finish: number) => {
    const f = ramp(u, start, finish);
    return pushing ? f : 1 - f;
  };
  const effort01 = Math.min(1, Math.max(0, effort));
  const drive = travel(pushing ? 0.18 : 0.12, pushing ? 0.86 : 0.81);
  const load = Math.sin(Math.PI * ramp(u, 0, 0.64));
  const brace = Math.sin(Math.PI * ramp(u, 0, 0.24));
  const settle = Math.sin(Math.PI * ramp(u, 0.7, 1));
  const direction = pushing ? 1 : -1;
  const weight = travel(0.07, 0.78) + direction * (0.043 * settle - 0.055 * brace);
  const hip = new Vector3(
    lead * (weight - 0.5) * 0.076,
    0.82 + weight * 0.018 - load * (0.036 + effort01 * 0.048),
    -0.077 + 0.112 * weight,
  );
  const lean = -0.118 + 0.39 * travel(0.115, 0.82) + direction * (0.034 * settle - 0.052 * brace);
  const barZ = nearStop + stroke * drive;
  const limb = (s: number) => ({
    ankle: new Vector3(0.125 * s, 0.063, 0.215 * s * lead),
    hand: new Vector3(gripOffset * s, gripHeight, barZ),
    kneePole: new Vector3(0.16 * s, 0, 1),
    elbowPole: new Vector3(0.56 * s, -1, -0.3),
  });
  const effortFace = load * (0.14 + effort01 * 0.19);
  const pose: Pose = {
    hip, lean, left: limb(1), right: limb(-1),
    headPitch: -0.05 + 0.15 * load + 0.064 * drive,
    headYaw: 0.08 * drive,
    blink: effortFace + (pushing ? 0 : 0.94 * Math.sin(Math.PI * ramp(u, 0.78, 0.92))),
    browAngle: 0.22 + effortFace,
  };
  return { pose, barZ, drive, pushing, load };
}

export function resistanceStudy(frame: number) {
  const phase = (frame % resistanceFrames) / resistanceFrames;
  const motion = pushPull(phase * 2, { effort: 0.68 - 0.32 * Math.sin(phase * Math.PI * 2) });
  motion.pose.headYaw = (motion.pose.headYaw ?? 0) - 0.64 - 0.226 * (1 - ramp(Math.min(phase, 1 - phase), 0, 0.09));
  return motion;
}
