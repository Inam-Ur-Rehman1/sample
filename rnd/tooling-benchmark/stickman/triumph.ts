import { Vector3 } from "three";
import type { Pose } from "./rig";

export const triumphFrames = 240;
export const crestPhase = 0.39;
export const pumpPhase = 0.59;
export const lowerPhase = 0.71;

function ease(t: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// Keep both shoes fixed. The leading fist opens the V first, then pulls
// down toward its shoulder for the second accent. All distances are metres.
export function triumphCycle(cycles: number, { lead = 1, power = 1 }: {
  lead?: 1 | -1;
  power?: number;
} = {}) {
  const phase = cycles - Math.floor(cycles);
  const strength = Math.min(1, Math.max(0, power));
  const beat = (from: number, peak: number, end: number) =>
    ease(phase, from, peak) - ease(phase, peak, end);
  const dip = beat(0, 0.095, 0.25);
  const tall = ease(phase, 0.1, 0.275) - ease(phase, 0.75, 0.91);
  const pump = beat(0.432, 0.522, pumpPhase) * strength;
  const exhale = beat(pumpPhase, 0.661, 0.76);
  const settle = beat(0.82, 0.916, 1);
  const lean = 0.058 + 0.27 * dip - 0.115 * tall + 0.089 * pump + 0.073 * settle;
  const hip = new Vector3(
    lead * (0.019 * tall + 0.04 * pump - 0.016 * dip),
    0.939 - 0.2 * dip + 0.019 * tall - 0.059 * pump - 0.012 * exhale - 0.033 * settle,
    -0.039 - 0.1 * dip - 0.021 * pump,
  );
  const chest = hip.clone().add(new Vector3(0, 0.455 * Math.cos(lean), 0.455 * Math.sin(lean)));
  const limb = (side: number) => {
    const delay = side === lead ? 0 : 0.045;
    const lift = ease(phase, 0.112 + delay, crestPhase - 0.045 + delay)
      - ease(phase, lowerPhase + delay, 0.942 + delay);
    const pull = side === lead ? pump : 0.09 * pump;
    // Sweep around the head instead of cutting through it on the way up.
    const angle = -1.214 + 2.164 * lift - 0.73 * pull - 0.065 * exhale;
    const reach = 0.536 + 0.057 * lift - 0.122 * dip - 0.264 * pull;
    const hand = chest.clone().add(new Vector3(
      side * (0.09 + reach * Math.cos(angle)),
      reach * Math.sin(angle),
      0.137 - 0.095 * lift + 0.158 * pull,
    ));
    return {
      hand,
      ankle: new Vector3(0.242 * side, 0.063, 0.03 * lead * side),
      elbowPole: new Vector3(0.66 * side, -0.95, -0.52),
      footYaw: 0.22 * side,
    };
  };
  const pose: Pose = {
    hip, lean, left: limb(1), right: limb(-1),
    headPitch: 0.045 + 0.26 * dip - 0.187 * tall + 0.24 * pump + 0.12 * exhale + 0.115 * settle,
    headYaw: lead * (0.093 * dip + 0.183 * pump - 0.085 * exhale),
    blink: 0.91 * beat(0.062, 0.104, 0.146) + 0.46 * pump + 0.89 * beat(0.79, 0.814, 0.847),
    browAngle: 0.12 + 0.16 * dip + 0.17 * pump,
  };
  const raised = phase >= crestPhase && phase < lowerPhase;
  return { phase, pose, raised, pump, dip };
}

export const beaconX = 0.769;
export const beaconY = 0.96;
export const beaconZ = -1.24;

// The two bursts follow the V and the pump. Distribute launch times and
// velocities by piece index so any frame can render in isolation.
export function victoryFoil(phase: number, side: 1 | -1) {
  const pieces = [];
  for (let i = 0; i < 38; i++) {
    const k = i + (side === 1 ? 38 : 0);
    const second = i >= 23;
    const start = (second ? pumpPhase : crestPhase) + ((k * 13) % 23) * 0.0016;
    const age = (phase - start) * (triumphFrames / 60);
    if (age < 0) continue;
    const vx = 0.077 - (k * 17 % 37) * 0.014;
    const vy = (second ? 3.35 : 3.74) + (k * 7 % 19) * 0.05;
    const vz = -0.04 - (k * 11 % 23) * 0.018;
    // Fade on descent before the foil could intersect the launcher.
    const flight = 2 * vy / 9.81;
    if (age >= flight) continue;
    pieces.push({
      id: i, x: side * (beaconX + vx * age),
      y: beaconY + vy * age - 4.905 * age * age,
      z: beaconZ + vz * age,
      length: 0.026 + (k * 3 % 13) * 0.0027,
      angle: ((k * 19 % 31) - 15) * age,
      fade: 1 - ease(age, flight * 0.74, flight),
    });
  }
  return pieces;
}

export const triumphFov = 50;

export function triumphStudy(frame: number) {
  const motion = triumphCycle(frame / triumphFrames);
  const { phase, pump } = motion;
  const push = ease(phase, 0.282, crestPhase) - ease(phase, lowerPhase, 0.791);
  const z = 4.26 - 0.425 * push + 0.083 * pump;
  const y = 1.09 - 0.19 * push;
  const x = z * 0.024;
  const tilt = Math.atan2(1.007 - y, z);
  return { ...motion, camera: { x, y, z, tilt } };
}
