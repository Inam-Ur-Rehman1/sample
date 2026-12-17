import { Euler, Vector3 } from "three";
import type { Pose } from "./rig";

export type Role = "hero" | "rival";
export type Finish = {
  base: string;
  left: string;
  right: string;
  fill: number;
  rim: number;
};

// Keep face values near black. The warmer key on the Rival's body separates
// charcoal from the blue alley even when the thin rim is downsampled.
export const contrastLooks = {
  hero: {
    band: "#14eeff", eye: "#57ffff",
    body: { base: "#f4f1ea", left: "#0cecff", right: "#ffba39", fill: 0.21, rim: 0.35 },
    face: { base: "#070e20", left: "#12eaff", right: "#ffb638", fill: 0.14, rim: 0.11 },
  },
  rival: {
    band: "#ff214f", eye: "#ff5a58",
    body: { base: "#655b68", left: "#ff1248", right: "#ff9828", fill: 0.36, rim: 1.18 },
    face: { base: "#160d1d", left: "#ff1248", right: "#ff9828", fill: 0.14, rim: 0.19 },
  },
} as const;

export const choiceFrames = 240;
export const choiceCamera = { fov: 47, x: 0.105, y: 1.05, z: 4.65, tilt: -0.012 };

function ease(frame: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (frame - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// The hand is the pivot. Rotate the handset around the fingers to put it
// away, and track the opposite hand relative to the screen for the Rival's swipe.
export function choicePose(frame: number, role: Role) {
  const hero = role === "hero";
  const side = hero ? 1 : -1;
  const dip = ease(frame, 3, 13) - ease(frame, 13, 24);
  const choice = ease(frame, 16, 49);
  const focus = hero ? choice : 0;
  const scroll = hero ? 0 : choice;
  const lift = ease(frame, 16, 28) - ease(frame, 28, 48);
  const breath = Math.sin((frame - 49) * Math.PI / 73);
  const phase = frame < 230 ? Math.max(0, frame - 50) % 45 : 0;
  const flick = ease(phase, 0, 10) - ease(phase, 16, 37);
  const tap = (ease(phase, 1, 9) - ease(phase, 9, 23)) * scroll;
  const hip = new Vector3(0, 0.922 - 0.066 * dip + 0.018 * focus - 0.098 * scroll
    + 0.026 * lift + 0.007 * breath, -0.043 - 0.055 * scroll - 0.036 * dip);
  const lean = 0.11 + 0.11 * dip - 0.115 * focus + 0.37 * scroll + 0.036 * tap;
  const grip = new Vector3(side * (0.157 + 0.085 * focus + 0.015 * scroll),
    0.946 - 0.036 * dip + 0.049 * lift - 0.079 * focus + 0.012 * scroll + 0.013 * tap + 0.006 * breath,
    0.273 - 0.17 * focus + 0.188 * scroll);
  const rotation = new Euler(0.26 + 2.7 * focus + 0.12 * scroll - 0.12 * tap, 0.21 * side, 0.06 * side, "YXZ");
  const phone = new Vector3(0, 0.104, 0).applyEuler(rotation).add(grip);
  const hand = new Vector3(side * 0.116, 0, 0).applyEuler(rotation).add(grip);
  const swipe = new Vector3(-side * 0.083, -0.063 + 0.139 * flick, -0.057)
    .applyEuler(rotation).add(phone);
  const free = new Vector3(-side * (0.204 + 0.042 * lift),
    0.864 - 0.044 * dip + 0.052 * lift + 0.01 * breath, 0.111 - 0.076 * focus)
    .lerp(swipe, scroll);
  const targets = (sign: number) => ({
    hand: sign === side ? hand : free,
    elbowPole: new Vector3((0.54 - (sign === side ? 0.42 * scroll : 0)) * sign, -0.66, -0.8),
    ankle: new Vector3(0.12 * sign, 0.063, 0.025 * sign * side),
    footYaw: 0.13 * sign,
  });
  const blink = (at: number) => ease(frame, at - 3, at) - ease(frame, at, at + 4);
  const pose: Pose = {
    hip, lean, left: targets(1), right: targets(-1),
    headPitch: 0.145 + 0.065 * dip - 0.188 * focus + 0.191 * scroll + 0.03 * tap,
    headYaw: side * (0.238 - 0.33 * focus + 0.055 * scroll),
    blink: blink(14) + blink(hero ? 156 : 129),
  };
  const rise = Math.min(1, Math.max(0, (phase - 6) / 34));
  const badge = phone.clone().add(new Vector3(-0.09 - 0.068 * rise, 0.118 + 0.39 * rise, 0.015));
  const size = scroll * Math.min(1, rise * 5, (1 - rise) * 5);
  return { pose, phone, rotation, x: -side * 0.412, yaw: side * 0.08, focus, scroll, badge, size, rise };
}
