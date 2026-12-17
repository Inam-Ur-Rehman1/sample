import { Vector3 } from "three";
import type { Pose } from "./rig";

export const nightFrames = 240;
export const fieldOfView = 44;
export const eyeHeight = 0.86;
export const cameraZ = 4.44;
export const elevation = 0.028;

function ease(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Four walking steps. During support, local ankle travel cancels the forward
// translation exactly. At the end the pair settle and exchange a glance.
export function nightWalk(frame: number, facing: 1 | -1) {
  const time = Math.min(nightFrames, Math.max(0, frame));
  const stop = ease((time - 139) / 49);
  const count = time < 144 ? time / 42 : 4 - Math.max(0, 192 - time) ** 2 / (96 * 42);
  const distance = 0.292 * count;
  const yaw = 0.186 * facing;
  const beat = count * Math.PI;
  const sway = Math.sin(beat);
  const breath = Math.sin(time * Math.PI / 62);
  const lean = 0.07 - stop * 0.052 + 0.012 * breath;
  const hip = new Vector3(0.037 * sway * facing, 0.938 + 0.026 * sway ** 2 + 0.006 * breath, 0);
  const limb = (side: 1 | -1) => {
    const phase = (count + (side === facing ? 0 : 1)) % 2;
    const support = phase <= 1 || count === 4;
    const swing = support ? 0 : Math.sin((phase - 1) * Math.PI);
    const z = 0.146 - 0.292 * phase + 0.584 * ease(phase - 1);
    const reach = -0.252 * Math.cos(Math.PI * phase) * (1 - 0.69 * stop);
    const armX = 0.112 - 0.14 * reach;
    const drop = Math.sqrt(0.641 ** 2 - armX ** 2 - reach ** 2);
    const hand = hip.clone().add(new Vector3(side * (0.09 + armX),
      0.455 * Math.cos(lean) - drop, 0.455 * Math.sin(lean) + reach));
    return {
      support,
      targets: {
        hand, elbowPole: new Vector3(side * 0.38, -0.18, -1),
        ankle: new Vector3(side * 0.089, 0.063 + 0.109 * swing ** 2, z),
        footPitch: 0.42 * swing ** 2, footYaw: side * 0.38,
        kneePole: new Vector3(0.035 * side, 0, 1),
      },
    };
  };
  const left = limb(1);
  const right = limb(-1);
  const glance = ease((time - (facing === 1 ? 103 : 137)) / 32) - ease((time - 202) / 30);
  const blinkFrame = facing === 1 ? 103 : 129;
  const pose: Pose = {
    hip, lean, left: left.targets, right: right.targets,
    headYaw: facing * (-0.046 + 0.422 * glance + 0.038 * sway),
    headPitch: 0.014 + 0.024 * Math.cos(beat * 2) - 0.055 * glance,
    blink: Math.max(0, 1 - Math.abs(frame - blinkFrame) / 4),
  };
  return {
    pose, yaw, count, x: -facing * 0.333 + (distance - 1.168) * Math.sin(yaw),
    z: (distance - 1.168) * Math.cos(yaw),
    planted: { left: left.support, right: right.support },
  };
}
