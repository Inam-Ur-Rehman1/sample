import { Vector3 } from "three";
import type { Pose } from "./rig";

export const cast = [
  { role: "hero", habit: "READS DAILY", facing: 1, accent: "#51edff" },
  { role: "rival", habit: "DOOMSCROLLS", facing: -1, accent: "#ff9856" },
] as const;
export const duration = 240;
export const lane = 0.35;
export const tilt = 0.16;
export const headerY = 264;
export const headerOffset = 162;
const vertical = new Vector3(0, 1, 0);

function ease(frame: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (frame - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// Settle on the front pose in the first half-second. The dip and rebound
// come from the knees and hips so the limb lengths and foot contacts hold.
export function readyTurn(frame: number) {
  const at = (start: number, end: number) => ease(frame, start, end);
  const front = at(6, 19) - at(215, duration);
  const dip = at(0, 7) - at(7, 16);
  const spring = at(8, 16) - at(16, 27);
  const impact = at(10, 16) - at(16, 31);
  return {
    front, dip, spring, impact,
    yaw: 0.43 * (1 - front) - 0.075 * (at(12, 19) - at(19, 28)),
    zoom: 477 + 35 * front + 41 * impact,
  };
}

export function studyMotion(frame: number, facing: 1 | -1) {
  const { front, yaw, dip, spring } = readyTurn(frame);
  const turn = facing * yaw;
  const reading = facing === 1;
  const engaged = ease(frame, 24, 56) - ease(frame, 201, 224);
  const slouch = reading ? 0 : engaged;
  const breath = Math.sin(frame * Math.PI / 60);
  const swipe = (frame + 2) % 36;
  const flick = (ease(swipe, 0, 9) - ease(swipe, 12, 33)) * engaged;
  const page = (frame + 3) % 84;
  const flip = ease(page, 0, 26);
  const scan = Math.sin((page - 26) * Math.PI / 29) * ease(page, 16, 26);
  const lean = 0.085 + 0.24 * dip - 0.065 * front + 0.31 * slouch;
  const hip = new Vector3(0, 0.919 - 0.165 * dip + 0.066 * spring + 0.013 * breath - 0.096 * slouch,
    -0.095 * dip - 0.06 * slouch);
  const prop = hip.clone().add(new Vector3(0, 0.052 + 0.247 * front + 0.04 * spring
    + slouch * (0.045 + 0.026 * flick), 0.26 + 0.162 * front + 0.072 * slouch));
  const grip = (side: number) => {
    const swipeHand = !reading && side === 1;
    const hand = prop.clone().add(new Vector3(
      side * (reading ? 0.201 : swipeHand ? 0.133 - flick * 0.044 : 0.103),
      -0.058 + (swipeHand ? 0.163 * flick : 0),
      reading ? -0.062 : swipeHand ? -0.052 : 0,
    ));
    return {
      hand,
      elbowPole: new Vector3(0.39 * side, -1, -0.46),
      // Counter-rotate the targets to keep both feet planted during the pivot.
      ankle: new Vector3(side * 0.164, 0.063, 0).applyAxisAngle(vertical, -turn),
      footYaw: side * 0.32 - turn,
    };
  };
  const blinkAt = reading ? 82 : 135;
  const pose: Pose = {
    hip, lean, left: grip(1), right: grip(-1),
    headYaw: facing * (0.16 * (1 - front) - 0.09 * spring) + (reading ? scan * engaged * 0.11 : 0),
    headPitch: -0.035 + dip * 0.18 - spring * 0.092 + engaged * (reading ? 0.28 : 0.42 - flick * 0.11),
    blink: Math.max(0, 1 - Math.abs(frame - blinkAt) / 4),
    browAngle: 0.25 - engaged * (reading ? 0.12 : 0.31 + 0.12 * flick),
  };
  return { pose, turn, prop, flip, flick, swipe, engaged };
}

export type StudyMotion = ReturnType<typeof studyMotion>;

export function studyPose(frame: number, facing: 1 | -1): Pose {
  return studyMotion(frame, facing).pose;
}
