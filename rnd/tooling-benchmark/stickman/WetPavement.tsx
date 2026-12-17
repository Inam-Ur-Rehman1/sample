import React, { useEffect, useState } from "react";
import { Color, DataTexture, LinearFilter, PlaneGeometry, RepeatWrapping, ShaderMaterial } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { cyan, glowMap, pink, sequence } from "./NightMaterials";
import type { Pose } from "./rig";

function roughness() {
  const n = 256;
  const bytes = new Uint8Array(n * n * 4);
  const random = sequence(3741);
  for (let i = 0; i < bytes.length; i++) bytes[i] = random() * 256;
  const tex = new DataTexture(bytes, n, n);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function pavement() {
  // A low resolution mirror supplies real silhouettes and lighting. Break it
  // up with world-anchored ripples, wet grit and staggered paving joints.
  const floor = new Reflector(new PlaneGeometry(20, 30), {
    textureWidth: 512, textureHeight: 912, multisample: 0, clipBias: 0.001,
    shader: {
      uniforms: {
        tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null },
        grain: { value: null }, blue: { value: new Color(cyan) }, rose: { value: new Color(pink) },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflected;
        varying vec2 pavement;
        void main() {
          reflected = textureMatrix * vec4(position, 1.);
          pavement = (modelMatrix * vec4(position, 1.)).xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse, grain;
        uniform vec3 blue, rose;
        varying vec4 reflected;
        varying vec2 pavement;
        void main() {
          vec2 p = pavement;
          vec4 fine = texture2D(grain, p * vec2(.67,1.41));
          vec4 mid = texture2D(grain, p * vec2(.081,.33));
          vec4 coarse = texture2D(grain, p * .017);
          vec2 grid = p * vec2(1.32, 2.35);
          grid.x += .5 * mod(floor(grid.y), 2.);
          vec2 d = abs(fract(grid)-.5);
          float seam = smoothstep(.488,.499,max(d.x,d.y)+.006*fine.g);
          float wet = smoothstep(.21,.81,coarse.x*.58+mid.z*.22+fine.x*.20);
          vec2 uv = reflected.xy/reflected.w;
          uv += vec2(.019,.061) * (mid.xy + .72*fine.xy - .86) * (1.08 - .82*wet);
          vec3 mirror = texture2D(tDiffuse,uv).rgb;
          float grit = fine.x * mid.y;
          float cool = pow(max(0., 1.-abs(p.x+.76-.19*p.y)), 5.);
          float warm = pow(max(0., 1.-abs(p.x-.76+.12*p.y)), 6.);
          vec3 sheen = blue*cool + rose*warm;
          vec3 asphalt = vec3(.004,.011,.029)*(.52+grit);
          vec3 rgb = asphalt + (.08 + .46*wet)*mirror;
          rgb += sheen*(.08 + .48*grit + .89*pow(fine.x,12.))*(.36+.64*wet);
          rgb *= 1. - .89*seam;
          gl_FragColor = vec4(rgb,1.);
          #include <colorspace_fragment>
        }
      `,
    },
  });
  const map = roughness();
  (floor.material as ShaderMaterial).uniforms.grain.value = map;
  floor.rotation.x = -Math.PI / 2;
  return { floor, map };
}

export function WetPavement() {
  const [{ floor, map }] = useState(pavement);
  useEffect(() => () => {
    floor.geometry.dispose();
    floor.dispose();
    map.dispose();
  }, [floor, map]);
  return <primitive object={floor} />;
}

export function GroundContact({ pose, count, facing }: { pose: Pose; count: number; facing: number }) {
  const beat = Math.floor(count);
  const phase = (count - beat) * 3.5;
  const shoe = (beat % 2 === 0) === (facing === 1) ? pose.left : pose.right;
  const random = sequence(305);
  const drops = new Float32Array(26 * 3);
  for (let i = 0; i < drops.length; i += 3) {
    const a = random() * 2 * Math.PI;
    const r = 0.053 + (0.04 + random() * 0.07) * phase;
    drops.set([Math.cos(a) * r, 4 * phase * (1 - phase) * (0.02 + random() * 0.09), Math.sin(a) * r], i);
  }
  return <>
    {phase < 1 && beat < 4 && (
      <group position={[shoe.ankle.x, 0.008, shoe.ankle.z + 0.09]}>
        <points>
          <bufferGeometry key={count}>
            <bufferAttribute attach="attributes-position" args={[drops, 3]} />
          </bufferGeometry>
          <pointsMaterial size={0.014} color={facing === 1 ? "#83faff" : "#ff8ae3"} transparent
            depthWrite={false} opacity={1 - phase} />
        </points>
        <mesh rotation-x={-Math.PI / 2} scale={0.085 + phase * 0.139}>
          <ringGeometry args={[0.968,1,48]} />
          <meshBasicMaterial color={facing === 1 ? cyan : pink} depthWrite={false} transparent opacity={(1 - phase) * 0.55} />
        </mesh>
      </group>
    )}
    {[pose.left, pose.right].map(({ ankle }, i) => (
    <mesh key={i} position={[ankle.x, 0.003, ankle.z + 0.048]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[0.45, 0.63]} />
      <meshBasicMaterial map={glowMap()} color="#01030a" depthWrite={false} transparent opacity={1.21 - ankle.y * 5} />
    </mesh>
    ))}
  </>;
}
