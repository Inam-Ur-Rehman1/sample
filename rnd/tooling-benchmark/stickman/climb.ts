import { Vector3 } from "three";
import type { Pose } from "./rig";

// NightStairs dimensions in metres. Tread zero has its top at y = 0,
// centered at z = 0. The next tread is higher and further along local +Z.
export const rise = 0.154;
export const run = 0.272;
export const climbFrames = 240;
const ankle = 0.063;
const heelOffset = 0.047;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

function ramp(t: number, start: number, end: number) {
  const u = clamp((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}

type Options = { lead?: 1 | -1; effort?: number };

// progress counts individual steps, including the fraction of the current
// one. Each advancing shoe passes the planted foot to land two treads up.
export function stairClimb(progress: number, { lead = 1, effort = 0 }: Options = {}) {
  const step = Math.floor(progress);
  const u = progress - step;
  const advance = step % 2 === 0 ? lead : -lead;
  const push = ramp(u, 0.1, 0.93);
  const lift = ramp(u, 0.04, 0.93);
  const forward = ramp(u, 0.215, 0.93);
  const swing = Math.sin(Math.PI * lift);
  const sideShift = Math.cos(Math.PI * push) * advance;
  const load = clamp(effort);
  const dip = Math.sin(Math.PI * ramp(u, 0, 0.53));
  const hip = new Vector3(
    -sideShift * 0.044,
    (step + 1 + push) * rise + 0.77 - 0.035 * dip - 0.037 * load,
    (step + 0.69 + ramp(u, 0, 1)) * run,
  );
  const lean = 0.153 + 0.118 * dip + 0.074 * load;
  const limb = (side: 1 | -1) => {
    const moving = side === advance;
    // Lift before translating so even the leading toe clears both corners.
    const height = moving ? step * rise + rise * (
      ramp(u, 0.04, 0.215) + ramp(u, 0.215, 0.52)
    ) + 0.059 * swing : (step + 1) * rise;
    const z = (moving ? step + 2 * forward : step + 1) * run - heelOffset;
    const ankleTarget = new Vector3(side * 0.115, height + ankle, z);
    const drive = side * advance * Math.cos(Math.PI * lift);
    const upper = -0.48 + 0.92 * drive;
    const lower = upper + 1.65 + 0.12 * load;
    const elbowPole = new Vector3(side * 0.089, -0.31 * Math.cos(upper), 0.31 * Math.sin(upper));
    const hand = hip.clone().add(new Vector3(side * 0.09, Math.cos(lean) * 0.455, Math.sin(lean) * 0.455))
      .add(elbowPole).add(new Vector3(-side * 0.041 * drive, -0.31 * Math.cos(lower), 0.31 * Math.sin(lower)));
    return {
      targets: { ankle: ankleTarget, kneePole: new Vector3(0.065 * side, 0, 1), hand, elbowPole },
      tread: moving ? (u <= 0.04 ? step : u >= 0.93 ? step + 2 : null) : step + 1,
    };
  };
  const left = limb(1);
  const right = limb(-1);
  const pose: Pose = {
    hip, lean, left: left.targets, right: right.targets,
    headPitch: 0.046 + 0.075 * dip + 0.11 * load,
    headYaw: 0.054 * sideShift, browAngle: 0.25 + 0.13 * load,
  };
  return { pose, treads: { left: left.tread, right: right.tread }, completed: step + (u >= 0.93 ? 1 : 0) };
}

export const viewAngle = 1.475;
export const cameraTilt = 0.332;
export const zoom = 552;

export function climbStudy(frame: number) {
  const progress = Math.min(6, Math.max(0, frame / 36));
  const effort = ramp(frame, 40, 146) - ramp(frame, 177, 222);
  const motion = stairClimb(progress, { effort });
  const finish = ramp(frame, 208, 234);
  const pose = motion.pose;
  pose.headYaw = (pose.headYaw ?? 0) - 0.811 - finish * 0.4;
  pose.headPitch = (pose.headPitch ?? 0) - 0.348 - 0.17 * finish;
  pose.blink = Math.max(0, 1 - Math.min(Math.abs(frame - 84), Math.abs(frame - 185)) / 4);
  // Follow the flight at a steady rate. Keep the bounce in the actor.
  const tracking = new Vector3(0, 0.926 + (progress + 1) * rise, (progress + 0.92) * run);
  return { ...motion, progress, tracking };
}
