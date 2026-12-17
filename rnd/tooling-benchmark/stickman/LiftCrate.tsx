import React, { useMemo } from "react";
import { Shape } from "three";
import { amber, cyan, Glow, glowMap } from "./NightMaterials";
import { Box, Pipe } from "./NightSet";
import { gripHeight, gripOffset, standHeight, type crateLift } from "./lift";

type Lift = ReturnType<typeof crateLift>;
type Point = [number, number, number];
const dark = "#121b32";
const steel = "#405877";

function Lamp({ at, size, tint }: { at: Point; size: Point; tint: string }) {
  return <mesh position={at}>
    <boxGeometry args={size} />
    <meshBasicMaterial color={tint} toneMapped={false} />
  </mesh>;
}

export function LiftCrate({ motion }: { motion: Lift }) {
  const { height, base, hold } = motion;
  const tint = hold > 0.01 ? amber : cyan;
  const shell = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-0.126, 0);
    shape.lineTo(0.126, 0);
    shape.lineTo(0.16, 0.034);
    shape.lineTo(0.16, 0.229);
    shape.lineTo(0.126, 0.263);
    shape.lineTo(-0.126, 0.263);
    shape.lineTo(-0.16, 0.229);
    shape.lineTo(-0.16, 0.034);
    shape.closePath();
    return shape;
  }, []);
  return <group position={base}>
    <mesh position={[0, 0.009, -0.122]}>
      <extrudeGeometry args={[shell, { depth: 0.244, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 2 }]} />
      <meshPhongMaterial color={dark} shininess={28} specular="#78acd4" />
    </mesh>
    {[-1, 1].map(s => <group key={s} scale-x={s}>
      <Box at={[0.161, 0.136, 0]} size={[0.027, 0.21, 0.201]} color={steel} />
      <Lamp at={[0.176, 0.128, 0]} size={[0.005, 0.123, 0.014]} tint={tint} />
      <Box at={[0.122, 0.137, 0.131]} size={[0.019, 0.178, 0.012]} color={steel} />
      <Lamp at={[0.122, 0.137, 0.138]} size={[0.006, 0.102, 0.004]} tint={tint} />
      {[-0.088, 0.088].map(z => <group key={z}>
        <Pipe points={[[0.151, 0.218, z], [gripOffset, 0.249, z], [gripOffset, gripHeight, z]]} r={0.013} color={steel} />
        <Pipe points={[[gripOffset, gripHeight, z * 0.75], [gripOffset, gripHeight, z]]} r={0.021} color="#e69f39" />
      </group>)}
      <Pipe points={[[gripOffset, gripHeight, -0.075], [gripOffset, gripHeight, 0.075]]} r={0.016} color="#192741" />
      {[0.127, 0.181].map(y => <group key={y} position={[0.034, y, 0.136]} rotation-z={-0.52}>
        <Lamp at={[0, 0, 0]} size={[0.091, 0.023, 0.01]} tint={tint} />
      </group>)}
    </group>)}
    <Glow at={[0, 0.158, 0.15]} w={0.35} h={0.29} color={tint} opacity={0.42 + hold * 0.25} />
    <Box at={[0, 0.043, 0.131]} size={[0.209, 0.036, 0.006]} color="#060e1e" />
    {Array.from({ length: 5 }, (_, i) =>
      <Lamp key={i} at={[(i - 2) * 0.039, 0.043, 0.136]} size={[0.029, 0.016, 0.005]}
        tint={height * 5 >= i + 0.5 ? amber : "#3f5469"} />)}
  </group>;
}

export function CrateStand({ motion }: { motion: Lift }) {
  return <group position-z={0.443}>
    <Box at={[0, standHeight / 2, 0]} size={[0.334, standHeight, 0.27]} color="#263653" />
    <Box at={[0, 0.038, 0]} size={[0.359, 0.063, 0.29]} color={dark} />
    <Box at={[0, standHeight - 0.019, 0]} size={[0.352, 0.038, 0.284]} color={steel} />
    <Lamp at={[0, 0.084, 0.137]} size={[0.272, 0.01, 0.006]} tint={motion.onStand ? amber : cyan} />
    <mesh position-y={standHeight + 0.001} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[0.35, 0.28]} />
      <meshBasicMaterial map={glowMap()} transparent depthWrite={false}
        opacity={0.94 - 0.82 * motion.height} color="#010317" />
    </mesh>
  </group>;
}
