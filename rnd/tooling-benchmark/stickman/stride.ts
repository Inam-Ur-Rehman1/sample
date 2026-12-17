import { Vector3 } from "three";
import type { Pose } from "./rig";

export const strideLength = 2; // metres of forward travel per complete left/right cycle
export const stance = 0.32;
const tau = Math.PI * 2;
const wrap = (n: number) => n - Math.floor(n);
const saturate = (x: number) => Math.max(0, Math.min(1, x));

function smooth(x: number) {
  const t = saturate(x);
  return t * t * (3 - 2 * t);
}

// Cubic Hermite segments match the backward ground velocity at lift and landing.
function arc(t: number, start: number, end: number, a: number, b: number, va = 0, vb = 0) {
  const u = (t - start) / (end - start);
  return a + (b - a) * smooth(u) + u * (1 - u) * (end - start) * (va * (1 - u) - vb * u);
}

function step(phase: number, side: number) {
  const contact = phase < stance;
  const front = 0.27;
  const rear = front - strideLength * stance;
  const z = contact ? front - strideLength * phase
    : phase < 0.48 ? arc(phase, stance, 0.48, rear, -0.555, -strideLength)
    : phase < 0.91 ? arc(phase, 0.48, 0.91, -0.555, 0.36)
    : arc(phase, 0.91, 1, 0.36, front, 0, -strideLength);
  const lift = contact ? 0
    : phase < 0.56 ? arc(phase, stance, 0.56, 0, 0.46)
    : phase < 0.82 ? arc(phase, 0.56, 0.82, 0.46, 0.215, 0, -1.15)
    : arc(phase, 0.82, 1, 0.215, 0, -1.15);
  const pitch = 0.94 * smooth((phase - stance) / 0.21) * (1 - smooth((phase - 0.57) / 0.31));
  return {
    contact,
    ankle: new Vector3(side * 0.092, 0.063 + lift, z),
    footPitch: pitch,
    kneePole: new Vector3(0.04 * side, 0, 1),
  };
}

type RunOptions = { lead?: 1 | -1; fatigue?: number };

// Supply cumulative cycles (including fractional or negative cycles). Translate
// the actor along local +Z by distance, or move the ground by -distance.
export function runningStride(cycles: number, { lead = 1, fatigue = 0 }: RunOptions = {}) {
  const phase = wrap(cycles);
  const beat = wrap(phase * 2) / 2;
  const tired = saturate(fatigue);
  const compression = 1 - Math.cos(beat * tau * 2);
  // A spring-like compression meets a parabolic flight at equal velocity.
  const airtime = 0.5 - stance;
  const impulse = 0.071 * Math.PI / stance;
  const height = beat < stance
    ? 0.908 - 0.071 * Math.sin(beat * Math.PI / stance)
    : 0.908 + impulse * (beat - stance) * (0.5 - beat) / airtime;
  const hip = new Vector3(lead * 0.024 * Math.cos((phase - 0.15) * tau), height - tired * 0.033, 0);
  const lean = 0.145 + compression * 0.021 + 0.135 * tired;
  const limb = (side: 1 | -1) => {
    const p = wrap(phase + (side === lead ? 0 : 0.5));
    const { contact, ...leg } = step(p, side);
    const drive = -Math.cos((p + 0.08) * tau);
    const upper = -0.37 + drive * (0.88 - 0.25 * tired);
    const lower = upper + 1.82 - 0.39 * tired;
    const elbowPole = new Vector3(side * 0.068, -0.317 * Math.cos(upper), 0.317 * Math.sin(upper));
    const hand = hip.clone().add(new Vector3(side * 0.09, 0.455 * Math.cos(lean), 0.455 * Math.sin(lean)))
      .add(elbowPole).add(new Vector3(-side * (drive * 0.088 - 0.007), -0.31 * Math.cos(lower), 0.31 * Math.sin(lower)));
    return { contact, targets: { ...leg, hand, elbowPole } };
  };
  const left = limb(1);
  const right = limb(-1);
  const pose: Pose = {
    hip, lean, left: left.targets, right: right.targets,
    headYaw: -lead * 0.06 * Math.sin(phase * tau),
    headPitch: -0.025 + 0.027 * compression + 0.2 * tired,
    browAngle: 0.32 - 0.48 * tired,
  };
  return { pose, distance: cycles * strideLength, planted: { left: left.contact, right: right.contact } };
}

// Four seconds at 60 fps. Both athletes start on the same beat and cover six
// strides. The rival gains cadence, then pays it back before the loop closes.
export const runFrames = 240;
export function runStudy(frame: number, side: 1 | -1) {
  const t = wrap(frame / runFrames);
  const rival = side === -1;
  const surge = rival ? 0.44 * (1 - Math.cos(t * tau)) : 0;
  const fatigue = rival ? smooth((t - 0.34) / 0.3) * (1 - smooth((t - 0.8) / 0.2)) : 0;
  const motion = runningStride(6 * t + surge, { lead: side, fatigue });
  motion.pose.blink = Math.max(0, 1 - Math.abs(frame - (rival ? 154 : 103)) / 4);
  return motion;
}
