import React, { useEffect, useState } from "react";
import { amber, cyan, Glow, glowMap } from "./NightMaterials";
import { Box, LightStrip, metal, Pipe } from "./NightSet";
import { gripHeight, gripOffset, type pushPull } from "./pushPull";

type Motion = ReturnType<typeof pushPull>;
const rim = "#718aad";
const dark = "#101629";

function Hub({ drive, tint }: { drive: number; tint: string }) {
  return <group position={[-0.127, 0.615, 0.872]} rotation-y={-Math.PI / 2}>
    <mesh rotation-x={Math.PI / 2}>
      <cylinderGeometry args={[0.147, 0.146, 0.078, 48]} />
      <meshPhongMaterial color="#2c3953" specular="#90cfff" shininess={22} />
    </mesh>
    <mesh position-z={0.04}>
      <circleGeometry args={[0.128, 48]} />
      <meshBasicMaterial color={dark} />
    </mesh>
    <mesh position-z={0.045}>
      <torusGeometry args={[0.124, 0.005, 8, 48]} />
      <meshBasicMaterial color={tint} toneMapped={false} />
    </mesh>
    <group rotation-z={-drive * 4.2} position-z={0.049}>
      {[0, 1, 2].map(i => <mesh key={i} rotation-z={i * Math.PI * 2 / 3}>
        <torusGeometry args={[0.082, 0.014, 8, 25, 1.4]} />
        <meshBasicMaterial color={tint} toneMapped={false} />
      </mesh>)}
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.036, 0.046, 0.038, 6]} />
        <meshPhongMaterial color={rim} />
      </mesh>
    </group>
    <Glow at={[0, 0, 0.103]} color={tint} w={0.52} h={0.52} opacity={0.25} />
  </group>;
}

// Actor and carriage are siblings in the same metre-scale coordinate system.
export function ResistanceStation({ motion }: { motion: Motion }) {
  const { pose, drive, barZ, pushing } = motion;
  const tint = pushing ? cyan : amber;
  const [surface] = useState(metal);
  useEffect(() => () => surface.dispose(), [surface]);
  return <>
    <mesh position={[0, -0.035, 0.296]}>
      <boxGeometry args={[0.52, 0.07, 1.43]} />
      <meshPhongMaterial map={surface} specular="#557398" shininess={22} />
    </mesh>
    <Box at={[0, -0.09, 0.296]} size={[0.52, 0.056, 1.4]} color={dark} />
    <group position={[-0.269, -0.034, 0.296]} rotation-y={-Math.PI / 2}>
      <mesh>
        <boxGeometry args={[1.36, 0.008, 0.008]} />
        <meshBasicMaterial color={cyan} toneMapped={false} />
      </mesh>
    </group>
    {([pose.left, pose.right]).map(({ ankle }, i) =>
      <mesh key={i} rotation-x={-Math.PI / 2} position={[ankle.x, 0.002, ankle.z + 0.047]}>
        <planeGeometry args={[0.246, 0.36]} />
        <meshBasicMaterial map={glowMap()} color="#000310" transparent depthWrite={false} />
      </mesh>)}
    <Box at={[0, 0.041, 0.842]} size={[0.41, 0.082, 0.342]} />
    <Box at={[0, 0.516, 0.882]} size={[0.234, 0.98, 0.186]} color="#293853" />
    {[-1, 1].map(s => <group key={s}>
      <Pipe points={[[s * 0.1, 0.064, 0.783], [s * 0.1, 0.992, 0.783]]} r={0.017} color={rim} />
      <Pipe points={[[s * 0.082, 0.073, 0.693], [s * 0.082, 0.268, 0.792]]} r={0.035} />
    </group>)}
    <group position={[-0.119, 0, 0.88]} rotation-y={-Math.PI / 2}>
      <Box at={[0, 0.312, 0]} size={[0.145, 0.33, 0.016]} color={dark} />
      {Array.from({ length: 7 }, (_, i) => (
        <group key={i} position-y={0.197 + i * 0.038} rotation-z={0.14}>
          <mesh position-z={0.01}>
            <boxGeometry args={[0.092, 0.019, 0.006]} />
            <meshBasicMaterial color={drive * 7 >= i + 0.5 ? tint : "#374961"} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {[0.829, 0.874, 0.919].map(y =>
        <Box key={y} at={[0, y, 0]} size={[0.119, 0.02, 0.017]} color={dark} />)}
    </group>
    <Hub drive={drive} tint={tint} />
    <group position-y={gripHeight}>
      <Box at={[0, 0, 0.946]} size={[0.193, 0.192, 0.15]} color={dark} />
      <Box at={[0, 0.107, 0.946]} size={[0.197, 0.022, 0.154]} color={rim} />
      <Pipe points={[[0, 0, barZ], [0, 0, 0.9]]} r={0.028} color="#a4cae3" />
      <Pipe points={[[0, 0, 0.847], [0, 0, 0.896]]} r={0.052} color={rim} />
      <group position-z={barZ}>
        <Pipe points={[[-0.26, 0, 0], [0.26, 0, 0]]} r={0.022} color={rim} />
        <Box at={[0, 0, 0]} size={[0.091, 0.084, 0.062]} />
        {[-1, 1].map(s => <group key={s} position-x={s * gripOffset} rotation-z={Math.PI / 2}>
          <mesh>
            <cylinderGeometry args={[0.03, 0.03, 0.159, 24]} />
            <meshPhongMaterial color={dark} />
          </mesh>
          {[-0.071, 0.071].map(y => <mesh key={y} position-y={y}>
            <cylinderGeometry args={[0.034, 0.034, 0.01, 24]} />
            <meshBasicMaterial color={tint} toneMapped={false} />
          </mesh>)}
        </group>)}
      </group>
      <LightStrip at={[-0.099, 0.009, 0.946]} size={[0.006, 0.022, 0.118]} tint={tint} />
      <Glow at={[-0.154, 0.009, 0.946]} w={0.34} h={0.18} color={tint} opacity={0.34} />
    </group>
  </>;
}
