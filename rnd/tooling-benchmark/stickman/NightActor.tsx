import "@react-three/fiber";
import React, { useEffect, useMemo, useState } from "react";
import { CatmullRomCurve3, DoubleSide, Quaternion, TubeGeometry, Vector3 } from "three";
import { solve, type Pose } from "./rig";
import { contrastLooks, type Finish, type Role } from "./contrast";
import { amber, cyan, Glow, paint, pink, Satin } from "./NightMaterials";

type Point = [number, number, number];
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

// A continuous contour around each bent chain avoids separate ball joints.
function Curve({ points, width, ivory, color, finish }: {
  points: Vector3[]; width: number; ivory?: boolean; color?: string; finish?: Finish;
}) {
  const shape = useMemo(() => {
    const path = new CatmullRomCurve3(points);
    const tube = new TubeGeometry(path, 24, width, 12, false);
    if (!color) {
      const pos = tube.attributes.position;
      for (let i = 0; i <= 24; i++) {
        const center = path.getPointAt(i / 24);
        const scale = 1 - 0.23 * Math.sin(Math.PI * i / 24);
        for (let j = 0; j <= 12; j++) {
          const k = i * 13 + j;
          const p = new Vector3().fromBufferAttribute(pos, k).lerp(center, 1 - scale);
          pos.setXYZ(k, p.x, p.y, p.z);
        }
      }
    }
    return tube;
  }, [points, width, color]);
  useEffect(() => () => shape.dispose(), [shape]);
  return (
    <mesh geometry={shape}>
      {color ? <meshStandardMaterial color={color} roughness={0.43} /> : <Satin ivory={ivory} finish={finish} />}
    </mesh>
  );
}

function Round({ at, scale, ivory, finish }: { at: Vector3; scale: Point; ivory?: boolean; finish?: Finish }) {
  return <mesh position={at} scale={scale}>
    <sphereGeometry args={[1, 32, 24]} />
    <Satin ivory={ivory} finish={finish} />
  </mesh>;
}

export function NightActor({ pose, role, seconds, hands = "open", look = "alley" }: {
  pose: Pose; role: Role; seconds: number; hands?: "open" | "fist"; look?: "alley" | "contrast";
}) {
  const ivory = role === "hero";
  const palette = look === "contrast" ? contrastLooks[role] : undefined;
  const accent = palette?.band ?? (ivory ? cyan : pink);
  const { hip, head, chest, sides } = solve(pose);
  return <group>
    <Curve points={[hip, chest, head]} width={0.033} ivory={ivory} finish={palette?.body} />
    <Round at={hip} scale={[0.042, 0.065, 0.037]} ivory={ivory} finish={palette?.body} />
    <group position={head} rotation={[pose.headPitch ?? 0, pose.headYaw ?? 0, 0, "YXZ"]}>
      <Round at={v(0, 0, 0)} scale={[0.191, 0.195, 0.191]} finish={palette?.face} />
      {[-1, 1].map((s) => (
        <group key={s} rotation-y={s * 0.323}>
          <group position={[0, -0.013, 0.19]} scale-y={1 - (pose.blink ?? 0) * 0.91}>
            <mesh scale={[0.019, 0.05, 0.01]}>
              <sphereGeometry args={[1, 24, 16]} />
              <meshBasicMaterial color={palette?.eye ?? (ivory ? "#49fbff" : "#ff49ae")} toneMapped={false} side={DoubleSide} />
            </mesh>
            <Glow at={[0, 0, 0.013]} color={accent} w={0.154} h={0.215} opacity={0.89} />
          </group>
        </group>
      ))}
    </group>
    {sides.map(({ arm, leg, footPitch, footYaw }, i) => {
      const sign = i ? -1 : 1;
      const tip = arm.end.clone().add(v(sign * 0.004, -0.073, 0.024));
      const thumb = arm.end.clone().add(v(-sign * 0.046, -0.042, 0.026));
      const path = [chest, arm.root.clone().lerp(arm.joint, 0.32), arm.joint, arm.end];
      if (hands === "open") path.push(arm.end.clone().add(v(sign * 0.009, -0.045, 0)), tip);
      return <group key={sign}>
        <Curve points={path} width={0.027} ivory={ivory} finish={palette?.body} />
        <Curve points={[hip, leg.root.clone().lerp(leg.joint, 0.43), leg.joint, leg.end]} width={0.034} ivory={ivory} finish={palette?.body} />
        {hands === "fist" ? (
          <group position={arm.end}
            quaternion={new Quaternion().setFromUnitVectors(v(0, 1, 0), arm.end.clone().sub(arm.joint).normalize())}>
            <Round at={v(0, 0, 0)} scale={[0.047, 0.053, 0.044]} ivory={ivory} finish={palette?.body} />
            <Round at={v(-sign * 0.034, -0.005, 0.01)} scale={[0.021, 0.031, 0.023]} ivory={ivory} finish={palette?.body} />
          </group>
        ) : <>
          <Round at={tip} scale={[0.026, 0.025, 0.026]} ivory={ivory} finish={palette?.body} />
          <Curve points={[arm.end, thumb]} width={0.016} ivory={ivory} finish={palette?.body} />
          <Round at={thumb} scale={[0.016, 0.019, 0.016]} ivory={ivory} finish={palette?.body} />
        </>}
        <group position={leg.end} rotation={[footPitch, footYaw, 0, "YXZ"]}>
          <Round at={v(0, -0.001, 0.047)} scale={[0.059, 0.06, 0.125]} ivory={ivory} finish={palette?.body} />
        </group>
      </group>;
    })}
  </group>;
}
