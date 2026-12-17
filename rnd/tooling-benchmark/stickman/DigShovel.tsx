import React, { useMemo } from "react";
import { DoubleSide, Shape } from "three";
import { amber, cyan, Glow } from "./NightMaterials";
import { Pipe } from "./NightSet";
import type { digCycle } from "./dig";

export function DigShovel({ motion }: { motion: ReturnType<typeof digCycle> }) {
  const scoop = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.127, 0.021, 0.122, 0.112);
    shape.lineTo(0.126, 0.25);
    shape.lineTo(-0.126, 0.25);
    shape.lineTo(-0.122, 0.112);
    shape.quadraticCurveTo(-0.127, 0.021, 0, 0);
    return shape;
  }, []);
  const accent = motion.loaded ? amber : cyan;
  return <group position={motion.tip} rotation={motion.rotation}>
    <mesh position-z={-0.012}>
      <extrudeGeometry args={[scoop, { depth: 0.014, bevelSegments: 2, bevelSize: 0.005, bevelThickness: 0.004 }]} />
      <meshPhongMaterial color="#607895" specular="#e0f6ff" shininess={19} side={DoubleSide} />
    </mesh>
    {[-1, 1].map(s => <group key={s}>
      <mesh position={[s * 0.119, 0.162, 0.027]} rotation-y={s * 0.19}>
        <boxGeometry args={[0.012, 0.183, 0.061]} />
        <meshPhongMaterial color="#384969" specular="#b4ecff" shininess={22} />
      </mesh>
      <Pipe points={[[0, 0, 0], [s * 0.09, 0.04, 0.003], [s * 0.12, 0.10, 0.006]]} r={0.008} color="#98b4cb" />
      <mesh position={[s * 0.128, 0.161, 0.028]} rotation-y={s * 0.19}>
        <boxGeometry args={[0.006, 0.142, 0.013]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
    </group>)}
    <mesh position-y={0.623}>
      <cylinderGeometry args={[0.018, 0.019, 0.947, 20]} />
      <meshPhongMaterial color="#7795b8" specular="#cfedff" shininess={26} />
    </mesh>
    {[0.259, 0.74, 1.06].map((y, i) => <group key={y} position-y={y}>
      <mesh>
        <cylinderGeometry args={[0.028, 0.028, 0.16, 20]} />
        <meshPhongMaterial color="#1b2943" specular="#88b4dc" />
      </mesh>
      {[-0.069, 0.069].map(dy => <mesh key={dy} position-y={dy}>
        <cylinderGeometry args={[0.03, 0.03, 0.013, 20]} />
        <meshBasicMaterial color={i ? amber : accent} toneMapped={false} />
      </mesh>)}
    </group>)}
    <Glow at={[-0.13, 0.14, 0.037]} w={0.22} h={0.33} opacity={0.43} color={accent} />
  </group>;
}
