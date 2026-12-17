import { Vector3 } from "three";

// Actor-local metres. Y is up, +Z is forward. The approved runner's arm and
// leg lengths stay constant even when a prop moves out of reach.
export const ARM = 0.325;
export const LEG = 0.475;
export const ANKLE_HEIGHT = 0.063;

export function bend(root: Vector3, target: Vector3, pole: Vector3, length: number) {
  const axis = target.clone().sub(root);
  const distance = Math.min(axis.length(), 2 * length);
  if (distance === 0) axis.set(0, -1, 0);
  else axis.normalize();

  // The pole is a direction, projected perpendicular to the reach axis.
  // Choose a stable plane for a fully folded limb or a parallel pole.
  const normal = pole.clone().projectOnPlane(axis);
  if (normal.lengthSq() < 1e-10) {
    if (Math.abs(axis.z) < 0.9) normal.set(0, 0, 1);
    else normal.set(1, 0, 0);
    normal.projectOnPlane(axis);
  }
  const end = root.clone().addScaledVector(axis, distance);
  const height = Math.sqrt(Math.max(0, length ** 2 - (distance / 2) ** 2));
  const joint = root.clone().lerp(end, 0.5).addScaledVector(normal.normalize(), height);
  return { root, joint, end };
}

type Targets = {
  hand: Vector3;
  ankle: Vector3;
  elbowPole?: Vector3;
  kneePole?: Vector3;
  footYaw?: number;
  footPitch?: number;
};

export type Pose = {
  hip: Vector3;
  lean: number;
  left: Targets;
  right: Targets;
  headYaw?: number;
  headPitch?: number;
  blink?: number;
  browAngle?: number;
};

export function solve(pose: Pose) {
  const { hip, lean } = pose;
  const up = new Vector3(0, Math.cos(lean), Math.sin(lean));
  const chest = hip.clone().addScaledVector(up, 0.455);
  const head = chest.clone().addScaledVector(up, 0.264);
  const side = (sign: number, t: Targets) => ({
    arm: bend(chest.clone().add(new Vector3(sign * 0.09, 0, 0)), t.hand,
      t.elbowPole ?? new Vector3(sign * 0.45, -0.5, -1), ARM),
    leg: bend(hip.clone().add(new Vector3(sign * 0.061, 0, 0)), t.ankle,
      t.kneePole ?? new Vector3(sign * 0.18, 0, 1), LEG),
    footYaw: t.footYaw ?? 0,
    footPitch: t.footPitch ?? 0,
  });
  return { hip, chest, head, sides: [side(1, pose.left), side(-1, pose.right)] };
}
