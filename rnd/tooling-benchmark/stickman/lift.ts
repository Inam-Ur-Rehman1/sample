import { Vector3 } from "three";
import type { Pose } from "./rig";

export const liftFrames = 240;
export const standHeight = 0.145;
export const gripHeight = 0.307;
export const gripOffset = 0.211;
export const travel = 0.692;
export const lockout = 0.43;
export const setDown = 0.92;

function ease(t: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// One repetition begins and ends with the crate resting on its stand.
// Grips are fixed in crate space. Keep the actor, crate and stand together.
export function crateLift(cycles: number, { lead = 1, effort = 0.5 }: {
  lead?: 1 | -1;
  effort?: number;
} = {}) {
  const rep = Math.floor(cycles);
  const t = cycles - rep;
  const load = Math.max(0, Math.min(1, effort));
  const brace = Math.sin(Math.PI * ease(t, 0, 0.17));
  const rise = ease(t, 0.096, lockout);
  const strain = load * Math.sin(Math.PI * rise) ** 2;
  const hold = ease(t, lockout, 0.465) - ease(t, 0.54, 0.595);
  const lower = ease(t, 0.59, setDown);
  const absorb = Math.sin(Math.PI * ease(t, 0.865, 1));
  // Slow briefly at the hard part of the pull. A small tremor belongs
  // to the body while the load stays level at full height.
  const height = rise - 0.082 * strain - lower;
  const shake = 0.005 * hold * load * Math.sin(24 * Math.PI * t);
  const base = new Vector3(0, standHeight + travel * height, 0.443 - 0.054 * height);
  const hip = new Vector3(
    0.014 * lead * (brace - absorb),
    0.575 + 0.30 * height - 0.029 * brace - 0.025 * absorb + shake,
    -0.083 + 0.081 * height - 0.021 * brace,
  );
  const lean = 0.625 - 0.57 * height + 0.045 * brace + 0.032 * strain + 0.034 * absorb;
  const limb = (side: number) => ({
    hand: base.clone().add(new Vector3(gripOffset * side, gripHeight, 0)),
    ankle: new Vector3(side * 0.319, 0.063, side * lead * 0.045),
    footYaw: side * 0.355,
    elbowPole: new Vector3(side * 0.93, -0.65, -0.53),
    kneePole: new Vector3(side * 0.48, 0, 1),
  });
  const pose: Pose = {
    hip, lean, left: limb(1), right: limb(-1),
    headYaw: 0.051 * lead * (brace - absorb),
    headPitch: 0.24 - height * 0.33 + 0.115 * brace + 0.09 * absorb + 2 * shake,
    blink: 0.21 * brace + 0.4 * strain + 0.94 * Math.sin(Math.PI * ease(t, 0.674, 0.75)),
    browAngle: 0.22 + 0.21 * strain,
  };
  return {
    pose, base, height, hold,
    onStand: t <= 0.096 || t >= setDown,
    completed: rep + (t >= lockout ? 1 : 0),
  };
}

export function liftStudy(frame: number) {
  const f = Math.min(liftFrames - 1, Math.max(0, frame));
  const motion = crateLift(f / 120, { effort: f < 120 ? 0.24 : 0.95 });
  const orbit = Math.sin(2 * Math.PI * f / liftFrames);
  const yaw = 0.025 + 0.096 * orbit;
  const zoom = 536 + 18 * motion.height;
  motion.pose.headYaw = (motion.pose.headYaw ?? 0) - yaw * (0.29 + 0.5 * motion.height);
  return { ...motion, yaw, zoom, tilt: 0.137, x: 472, y: 1470 };
}
