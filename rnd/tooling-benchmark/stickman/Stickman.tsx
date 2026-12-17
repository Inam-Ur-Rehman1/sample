import React from "react";
import { BackSide, DoubleSide, Quaternion, Vector3 } from "three";
import { ANKLE_HEIGHT, solve, type Pose } from "./rig";

const looks = {
  hero: { body: "#edf6fa", rim: "#43e8ff", band: "#00cfe8", ink: "#0a1b33" },
  rival: { body: "#39455f", rim: "#ff974d", band: "#ff712d", ink: "#fff3de" },
};
type Look = typeof looks.hero;
const up = new Vector3(0, 1, 0);
const radius = 0.177;

// Back faces give a narrow, camera-independent edge without postprocessing.
function Bone({ a, b, r, look }: { a: Vector3; b: Vector3; r: number; look: Look }) {
  const axis = b.clone().sub(a);
  const length = axis.length();
  if (!length) return null;
  const rotation = new Quaternion().setFromUnitVectors(up, axis.normalize());
  return (
    <group quaternion={rotation} position={a.clone().lerp(b, 0.5)}>
      <mesh castShadow>
        <capsuleGeometry args={[r, length, 5, 16]} />
        <meshStandardMaterial color={look.body} roughness={0.48} />
      </mesh>
      <mesh>
        <capsuleGeometry args={[r + 0.004, length, 5, 16]} />
        <meshBasicMaterial side={BackSide} color={look.rim} toneMapped={false} />
      </mesh>
    </group>
  );
}

// Latitude strips hug the skull even when the head turns into profile.
function Stripe({ top, bottom, color }: { top: number; bottom: number; color: string }) {
  return (
    <mesh>
      <sphereGeometry args={[radius + 0.005, 48, 6, 0, Math.PI * 2, top, bottom - top]} />
      <meshLambertMaterial color={color} emissive={color} emissiveIntensity={0.22} toneMapped={false} />
    </mesh>
  );
}

function Ribbon({ t, lower, color }: { t: number; lower: boolean; color: string }) {
  const vertices = [];
  const indices = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const x = u * (lower ? 0.124 : 0.18);
    const y = u * ((lower ? -0.135 : -0.055) + 0.018 * Math.sin(t * 3 * Math.PI - 6 * u));
    const width = 0.021 - 0.009 * u;
    // Cut both ends on the same diagonal as the crest letters.
    vertices.push(x, y + width, -u * 0.06, x - 0.018 * u, y - width, -u * 0.06);
    const j = 2 * i;
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  return (
    <mesh>
      <bufferGeometry key={t}>
        <bufferAttribute attach="attributes-position" args={[new Float32Array(vertices), 3]} />
        <bufferAttribute attach="index" args={[new Uint16Array(indices), 1]} />
      </bufferGeometry>
      <meshBasicMaterial color={color} side={DoubleSide} toneMapped={false} />
    </mesh>
  );
}

function Head({ look, t, knot, blink, browAngle = 0.25 }: {
  look: Look; t: number; knot: number; blink: number; browAngle?: number;
}) {
  return (
    <>
      <mesh castShadow>
        <sphereGeometry args={[radius, 48, 32]} />
        <meshStandardMaterial color={look.body} roughness={0.52} />
      </mesh>
      <mesh>
        <sphereGeometry args={[radius + 0.005, 48, 32]} />
        <meshBasicMaterial side={BackSide} color={look.rim} toneMapped={false} />
      </mesh>
      <Stripe top={0.89} bottom={1.29} color={look.band} />
      <Stripe top={1.29} bottom={1.35} color={"#ffd381"} />
      <group scale={[knot, 1, 1]}>
        <group position={[0.142, 0.074, -0.08]}>
          <Ribbon t={t} lower color={look.band} />
          <Ribbon t={t} lower={false} color={look.band} />
          <mesh>
            <sphereGeometry args={[0.035, 16, 12]} />
            <meshStandardMaterial color={look.band} />
          </mesh>
        </group>
      </group>
      {[-1, 1].map((side) => (
        <group key={side} rotation-y={side * 0.34}>
          <mesh position={[0, -0.042, 0.173]} scale={[1, 1.52 - 1.4 * blink, 0.58]}>
            <sphereGeometry args={[0.015, 16, 12]} />
            <meshBasicMaterial color={look.ink} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.001, 0.177]} rotation-z={Math.PI / 2 + side * browAngle}>
            <capsuleGeometry args={[0.011, 0.066, 4, 12]} />
            <meshBasicMaterial color={look.ink} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export type StickmanProps = {
  role: keyof typeof looks;
  pose: Pose;
  seconds: number;
  knotSide?: -1 | 1;
};

export function Stickman({ role, pose, seconds, knotSide = -1 }: StickmanProps) {
  const look = looks[role];
  const { hip, chest, head, sides } = solve(pose);
  return (
    <group>
      <Bone a={hip} b={chest} r={0.05} look={look} />
      <Bone a={chest} b={head} r={0.035} look={look} />
      <Bone a={sides[0].arm.root} b={sides[1].arm.root} r={0.035} look={look} />
      <Bone a={sides[0].leg.root} b={sides[1].leg.root} r={0.039} look={look} />
      <group position={head} rotation={[pose.headPitch ?? 0, pose.headYaw ?? 0, 0, "YXZ"]}>
        <Head look={look} t={seconds} knot={knotSide} blink={pose.blink ?? 0} browAngle={pose.browAngle} />
      </group>
      {sides.map(({ arm, leg, footYaw, footPitch }, i) => (
        <group key={i}>
          <Bone a={arm.root} b={arm.joint} r={0.034} look={look} />
          <Bone a={arm.joint} b={arm.end} r={0.032} look={look} />
          <Bone a={leg.root} b={leg.joint} r={0.04} look={look} />
          <Bone a={leg.joint} b={leg.end} r={0.036} look={look} />
          <mesh position={arm.end} castShadow>
            <sphereGeometry args={[0.051, 20, 14]} />
            <meshStandardMaterial color={look.body} />
          </mesh>
          <group position={arm.joint.clone().lerp(arm.end, 0.72)}
            quaternion={new Quaternion().setFromUnitVectors(up, arm.end.clone().sub(arm.joint).normalize())}>
          </group>
          <group position={leg.end} rotation={[footPitch, footYaw, 0, "YXZ"]}>
            <mesh position={[0, -0.003, 0.05]} rotation-x={Math.PI / 2} scale={[1, 1, 0.77]} castShadow>
              <capsuleGeometry args={[0.059, 0.105, 6, 20]} />
              <meshStandardMaterial color={look.body} />
            </mesh>
            <mesh position={[0, 0.018 - ANKLE_HEIGHT, 0.05]} rotation-x={Math.PI / 2} scale={[1, 1, 0.3]}>
              <capsuleGeometry args={[0.06, 0.105, 6, 20]} />
              <meshBasicMaterial color={look.band} toneMapped={false} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
