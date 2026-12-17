import { Euler, Vector3 } from "three";
import type { Pose } from "./rig";

type Options = { lead?: 1 | -1; effort?: number };
export const digFrames = 240;
export const scoopSeconds = 2;
export const pickup = 0.24;
export const release = 0.55;

function ease(t: number, from: number, to: number) {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

// The edge of the scoop is the origin. Local +Y points up the shaft.
// Body weight drops before the cut, then the legs drive the loaded lift.
export function digCycle(cycles: number, { lead = 1, effort = 0.5 }: Options = {}) {
  const t = cycles - Math.floor(cycles);
  const cut = ease(t, 0.086, pickup);
  // Release during the upstroke so the soil inherits the scoop's momentum.
  const lift = ease(t, 0.316, 0.626);
  const follow = Math.sin(Math.PI * ease(t, release, 0.758));
  const reset = ease(t, 0.69, 1);
  const windup = Math.sin(Math.PI * ease(t, 0, 0.15));
  const load = Math.sin(Math.PI * ease(t, 0.184, 0.515));
  const reach = ease(t, 0.275, 0.58) - reset;
  const shift = ease(t, 0.048, 0.24) - ease(t, 0.29, 0.58);
  const turn = ease(t, 0.48, 0.64) - ease(t, 0.705, 0.935);
  const strain = Math.min(1, Math.max(0, effort)) * load;
  const hip = new Vector3(
    lead * (0.015 + 0.043 * shift - 0.03 * reach),
    0.765 - 0.09 * shift + 0.037 * reach + 0.027 * windup - 0.027 * strain,
    0.012 + 0.052 * shift - 0.026 * reach,
  );
  const lean = 0.327 + 0.11 * shift - 0.11 * reach - 0.052 * windup + 0.017 * strain;
  const tip = new Vector3(
    lead * (0.081 + 0.144 * turn),
    0.192 * (1 - cut) + 0.064 * windup + 0.37 * lift - 0.178 * reset,
    0.921 - 0.049 * cut + 0.146 * reach + 0.049 * reset - 0.031 * follow,
  );
  const angle = 0.335 - 0.095 * cut + 0.40 * reach + 0.095 * reset - 0.096 * follow;
  const rotation = new Euler(-angle, lead * turn * 0.238, lead * turn * 0.108, "YXZ");
  const axis = new Vector3(0, 1, 0).applyEuler(rotation);
  const limb = (side: number) => ({
    ankle: new Vector3(0.116 * side, 0.063, side * lead * 0.21),
    hand: tip.clone().addScaledVector(axis, side === lead ? 0.74 : 1.06),
    elbowPole: new Vector3(side * 0.86, -0.78, -0.41),
    kneePole: new Vector3(side * 0.19, 0, 1),
  });
  const pose: Pose = {
    hip, lean, left: limb(1), right: limb(-1),
    headPitch: 0.18 + 0.155 * shift - 0.22 * reach + 0.073 * strain,
    headYaw: 0.18 * turn * lead,
    browAngle: 0.22 + 0.15 * strain,
    blink: 0.26 * strain + 0.92 * Math.sin(Math.PI * ease(t, 0.738, 0.815)),
  };
  return { pose, tip, rotation, loaded: t >= pickup && t < release };
}

export const view = { yaw: 1.00, tilt: 0.162, zoom: 457, x: 307, y: 1392 };

export function digStudy(frame: number) {
  const motion = digCycle(frame / (60 * scoopSeconds));
  motion.pose.headYaw = (motion.pose.headYaw ?? 0) - 0.52 - 0.31 * ease(frame, 210, 236);
  return motion;
}

type Motion = ReturnType<typeof digCycle>;

// Each of the two scoops removes a different layer. Keep the same clods
// through pickup, the ballistic arc and the final pile, even on a seek.
// Start in a low, irregular heap. Settle onto the scoop as it tips back.
const layers = [0, 1].flatMap(layer =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i + layer * 3) * 2.4;
    const spread = Math.sqrt(i / 15);
    const radius = 0.036 + 0.015 * (0.5 + 0.5 * Math.sin(i * 14 + layer));
    const height = layer ? radius * 0.86 : 0.126 - 0.061 * spread ** 2;
    const width = layer ? 0.167 : 0.113;
    const start = new Vector3(
      0.081 + width * spread * Math.sin(a), height, 0.932 + width * spread * Math.cos(a),
    );
    const offset = new Vector3(0.094 * spread * Math.sin(a),
      0.126 + 0.092 * spread * Math.cos(a), 0.042 + 0.064 * (1 - spread));
    const end = new Vector3(
      0.224 + 0.117 * spread * Math.sin(a),
      layer ? 0.129 - 0.064 * spread ** 2 : radius * 0.86,
      1.104 + 0.082 * spread * Math.cos(a),
    );
    return { layer, start, offset, end, radius, speed: 0.617 + (i % 5) * 0.076 };
  }),
);

function onScoop(offset: Vector3, motion: Motion) {
  return offset.clone().applyEuler(motion.rotation).add(motion.tip);
}

const releasePose = digCycle(release);

export function digSoil(cycles: number, { lead = 1 }: Pick<Options, "lead"> = {}) {
  const motion = digCycle(cycles);
  return layers.map(({ layer, start: ground, offset, end, radius, speed }) => {
    const t = cycles - layer;
    if (t < release) {
      const u = Math.max(0, Math.min(1, (t - pickup) / 0.118));
      const pos = ground.clone().lerp(onScoop(offset, motion), u * u * (3 - 2 * u));
      pos.x *= lead;
      return { pos, radius, spin: 0, landed: false };
    }
    const start = onScoop(offset, releasePose);
    const gravity = 9.81;
    const duration = (speed + Math.sqrt(speed ** 2 + 2 * gravity * (start.y - end.y))) / gravity;
    const elapsed = Math.min(duration, (t - release) * scoopSeconds);
    const pos = start.clone().lerp(end, elapsed / duration);
    pos.y = start.y + speed * elapsed - gravity * elapsed ** 2 / 2;
    pos.x *= lead;
    return { pos, radius, spin: lead * elapsed * 7, landed: elapsed >= duration };
  });
}
