import React from "react";
import { amber, cyan, Glow, pink } from "./NightMaterials";
import { Box, LightStrip } from "./NightSet";
import { beaconX, beaconY, beaconZ, crestPhase, lowerPhase, victoryFoil } from "./triumph";

function Beacon({ side, phase }: { side: 1 | -1; phase: number }) {
  const accent = side === 1 ? pink : cyan;
  const gold = phase >= crestPhase && phase < lowerPhase;
  const tint = gold ? amber : accent;
  return <>
    <group position={[side * beaconX, 0, beaconZ]}>
      <Box at={[0, 0.46, 0]} size={[0.179, 0.92, 0.175]} color="#172341" />
      <Box at={[0, 0.066, 0]} size={[0.235, 0.132, 0.217]} color="#31405b" />
      <Box at={[0, 0.899, 0]} size={[0.216, 0.064, 0.215]} color="#435070" />
      <LightStrip at={[0, 0.941, 0]} size={[0.177, 0.021, 0.16]} tint={tint} />
      {[-1, 1].map(s => <group key={s}>
        <Box at={[s * 0.079, 0.501, 0.088]} size={[0.012, 0.739, 0.009]} color="#66829a" />
        {[0, 1, 2, 3, 4].map(i => {
          const lit = phase >= 0.154 + 0.046 * i && phase < 0.893 - 0.036 * i;
          return <mesh key={i} position={[0.029 * s, 0.238 + i * 0.137, 0.091]} rotation-z={-s * 0.55}>
            <boxGeometry args={[0.078, 0.023, 0.01]} />
            <meshBasicMaterial color={lit ? tint : "#354964"} toneMapped={false} />
          </mesh>;
        })}
      </group>)}
      <Glow at={[0, beaconY, 0]} color={tint} w={0.59} h={0.51} opacity={gold ? 0.59 : 0.22} />
    </group>
    {victoryFoil(phase, side).map(p => (
      <mesh key={p.id} position={[p.x, p.y, p.z]} rotation={[p.angle, p.angle * 0.7, side + p.angle * 0.4]}>
        <boxGeometry args={[0.014, p.length, 0.004]} />
        <meshBasicMaterial color={p.id % 3 ? amber : accent} toneMapped={false}
          transparent opacity={p.fade} depthWrite={false} />
      </mesh>
    ))}
  </>;
}

export function TriumphLights({ phase }: { phase: number }) {
  return <>
    <Beacon side={-1} phase={phase} />
    <Beacon side={1} phase={phase} />
  </>;
}
