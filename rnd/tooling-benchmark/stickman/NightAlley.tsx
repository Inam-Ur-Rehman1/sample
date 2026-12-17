import React, { useEffect, useState } from "react";
import { RepeatWrapping } from "three";
import { cyan, Glow, paint, pink, sequence } from "./NightMaterials";
import { Box, LightStrip, NightStairs, Pipe } from "./NightSet";
import { WetPavement } from "./WetPavement";

function bricks() {
  const random = sequence(620);
  const map = paint(1024, 1024, (ctx) => {
    ctx.fillStyle = "#111623";
    ctx.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 7; x++) {
      const a = x * 171 + (y % 2) * 85;
      const b = y * 64;
      ctx.fillStyle = ["#28334d", "#343e55", "#1d2e45", "#263552"][Math.floor(random() * 4)];
      ctx.fillRect(a, b, 169, 62);
      ctx.fillStyle = "#526280";
      ctx.fillRect(a, b, 169, 1.5);
    }
    for (let i = 0; i < 40000; i++) {
      ctx.fillStyle = random() < 0.81 ? "#05051055" : "#cbe3fb37";
      ctx.fillRect(random() * 1024, random() * 1024, 1 + 3 * random(), 2 + random() ** 20 * 76);
    }
    ctx.strokeStyle = "#9db3d060";
    ctx.lineWidth = 8;
    for (let i = 0; i < 4; i++) {
      const x = 65 + 67 * i;
      ctx.beginPath();
      ctx.moveTo(x, 480);
      ctx.bezierCurveTo(x + 164, 240, x + 186, 615, x, 480);
      ctx.lineTo(x + 163, 365);
      ctx.stroke();
    }
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(4, 2);
  return map;
}

export function skyline() {
  const random = sequence(619);
  return paint(1024, 1024, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 1024);
    sky.addColorStop(0, "#07112e");
    sky.addColorStop(0.55, "#183e74");
    sky.addColorStop(1, "#0b1635");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 14; i++) {
      const x = i * 75;
      const top = random() * 302;
      ctx.fillStyle = i % 3 ? "#0a1633" : "#0f2445";
      ctx.fillRect(x, top, 72, 1024);
      ctx.shadowBlur = 10;
      ctx.fillStyle = ctx.shadowColor = i % 4 === 1 ? "#c04aa9" : "#14cdff";
      for (let j = 0; j < 80; j++) {
        ctx.globalAlpha = 0.14 + random() * 0.8;
        ctx.fillRect(x + 6, top + 11 * j, random() > 0.86 ? 60 : 5, 6);
        if (random() > 0.6) ctx.fillRect(x + 25, top + 11 * j, 17, 5);
        if (random() > 0.45) {
          ctx.fillRect(x + 50, top + 11 * j, 5, 5);
          ctx.fillRect(x + 60, top + 11 * j, 5, 5);
        }
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  });
}

function SideWall({ side }: { side: number }) {
  const [wall] = useState(bricks);
  useEffect(() => () => wall.dispose(), [wall]);
  const accent = side < 0 ? cyan : pink;
  return <group scale-x={side}>
    <mesh position={[1.43, 2.9, -4.2]} rotation-y={-Math.PI / 2}>
      <planeGeometry args={[13, 6]} />
      <meshPhongMaterial map={wall} bumpMap={wall} bumpScale={0.014} specular="#655b80" shininess={13} />
    </mesh>
    {[0.26, 1.05, 2.95].map((y, i) => <group key={y} position={[1.27, y, 0]}>
      <Pipe points={[[0,0,0], [0,0,-7.5], [-0.1, 0,-7.84], [-0.55, 0,-8.1]]} r={i === 1 ? 0.043 : 0.105} />
      {[-1.37, -2.68, -3.1, -4.61, -5.83].map((z) => (
        <Pipe key={z} points={[[0, 0, z], [0, 0, z - 0.086]]} r={i === 1 ? 0.06 : 0.13} color="#27344e" />
      ))}
    </group>)}
    {[-1.88, -3.12, -5.8].map((z, i) => <group key={z} position={[1.23, 0, z]}>
      <Pipe points={[[0,0,0],[0,3.8,0],[-0.056,3.98,0],[-0.21,4.04,0],[-0.85,4.04,0]]} r={i ? 0.055 : 0.09} />
      {[0.6, 1.15, 2.68, 3.39].map((y) => <Pipe key={y} points={[[0,y,0],[0,y + 0.064,0]]} r={i ? 0.081 : 0.109} color="#192a45" />)}
    </group>)}
    {[0.8, 0.897, 2.45].map((y) => (
      <group key={y} position={[1.166, y, -3.9]}>
        <Box at={[0.022, 0, 0]} size={[0.04, 0.067, 4.8]} />
        <LightStrip at={[0, 0, 0]} size={[0.022,0.023,4.78]} tint={accent} />
        <Glow at={[-0.03, 0, 0]} w={0.66} h={0.18} color={accent} opacity={0.27} />
      </group>
    ))}
    <pointLight color={accent} intensity={2.15} position={[0.87, 1.78, -2.64]} distance={4.2} />
    <pointLight color={accent} intensity={0.95} position={[0.68, 0.55, -0.9]} distance={2.8} />
    <Glow at={[0.98, 1.41, -3.8]} w={2} h={4.1} opacity={0.15} color={accent} />
    <LightStrip at={[0.892,3.3,-6.2]} size={[0.033,1.2,0.035]} tint={accent} />
  </group>;
}

// A small seeded field of backlit drops gives depth without covering the faces.
function Rain({ frame }: { frame: number }) {
  const positions = new Float32Array(270 * 6);
  const random = sequence(52);
  for (let i = 0; i < positions.length; i += 6) {
    const x = (random() - 0.5) * 2.8;
    const z = -1.38 - random() * 2.14;
    const y = 4 - (random() * 4 + frame * (0.053 + random() * 0.045)) % 4;
    positions.set([x, y, z, x + 0.004, y + 0.022 + random() * 0.048, z], i);
  }
  return <lineSegments>
    <bufferGeometry key={frame}>
      <bufferAttribute attach="attributes-position" args={[positions, 3]} />
    </bufferGeometry>
    <lineBasicMaterial color="#a0cfff" transparent opacity={0.16} depthWrite={false} />
  </lineSegments>;
}

export function NightStreet({ frame, children }: { frame: number; children?: React.ReactNode }) {
  const [city] = useState(skyline);
  useEffect(() => () => city.dispose(), [city]);
  return <>
    <color attach="background" args={["#101e3c"]} />
    <fogExp2 attach="fog" args={["#163666", 0.054]} />
    <hemisphereLight args={["#b1cbff", "#49114f", 0.8]} />
    <directionalLight position={[-4, 3, 3]} intensity={1.3} color="#95eaff" />
    <directionalLight position={[3, 1, -3]} intensity={1.7} color="#ff227c" />
    <mesh position={[0, 3.31, -10.6]}>
      <planeGeometry args={[11, 10]} />
      <meshBasicMaterial map={city} fog={false} toneMapped={false} />
    </mesh>
    <Glow at={[-0.65,2.66,-6.2]} w={4.6} h={5} color="#0097ff" opacity={0.44} />
    {[-1,1].map((side) => <SideWall key={side} side={side} />)}
    {[0,1,2,3,4].map((i) => {
      const y = 3.73 + 0.19*i;
      const z = -1 - 1.4*i;
      return <Pipe key={i} points={[[-1.35,y,z],[-0.51,y-0.44-0.16*i,z-0.27],[0.18,y-0.57-0.16*i,z-0.3],[0.76,y-0.38-0.1*i,z-0.19],[1.35,y+0.2,z]]}
        r={0.011 + 0.003*(i%2)} color="#0b0c1c" />;
    })}
    <Glow at={[0.22, 1.73, -2.15]} color="#266dff" w={3.6} h={2.95} opacity={0.24} />
    <Rain frame={frame} />
    <Glow at={[-0.64, 0.48, -1.29]} color="#009fff" w={1.97} h={1.19} opacity={0.137} />
    <Glow at={[0.64, 0.65, -1.29]} color="#ea287f" w={1.73} h={1.89} opacity={0.11} />
    {children}
    <WetPavement />
  </>;
}

export function NightAlley({ frame }: { frame: number }) {
  return <NightStreet frame={frame}>
    <NightStairs />
  </NightStreet>;
}
