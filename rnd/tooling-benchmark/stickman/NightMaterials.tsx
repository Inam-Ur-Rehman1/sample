import React, { useMemo, useState } from "react";
import type { Finish } from "./contrast";
import { AdditiveBlending, CanvasTexture, Color, SRGBColorSpace } from "three";

export const cyan = "#13efff";
export const pink = "#ff167f";
export const amber = "#ffc856";
export const steel = "#31425b";

export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

// Seeded surfaces stay fixed between separately rendered frames.
export function sequence(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

let halo: CanvasTexture;
export function glowMap() {
  if (!halo) halo = paint(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [radius, alpha] of [[0, 1], [0.22, 0.55], [0.55, 0.13], [1, 0]]) {
      g.addColorStop(radius, "rgba(255,255,255," + alpha + ")");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return halo;
}

export function Glow({ at, color, w, h, opacity = 0.5 }: {
  at: [number, number, number]; color: string; w: number; h: number; opacity?: number;
}) {
  return <sprite position={at} scale={[w, h, 1]}>
    <spriteMaterial map={glowMap()} color={color} blending={AdditiveBlending}
      depthWrite={false} transparent opacity={opacity} toneMapped={false} />
  </sprite>;
}

// Soft reflected key and grazing light from opposite sides of the alley.
// View-space normals also give a readable silhouette in the wet floor.
export function Satin({ ivory = false, finish }: { ivory?: boolean; finish?: Finish }) {
  const uniforms = useMemo(() => ({
    base: { value: new Color(finish?.base ?? (ivory ? "#e4dee3" : "#080b1b")) },
    left: { value: new Color(finish?.left ?? cyan) },
    right: { value: new Color(finish?.right ?? pink) },
    fill: { value: finish?.fill ?? 0.15 },
    rim: { value: finish?.rim ?? 0 },
  }), [ivory, finish]);
  return <shaderMaterial uniforms={uniforms} toneMapped={false} vertexShader={`
    varying vec3 N, V;
    void main(){
      vec4 p = modelViewMatrix * vec4(position, 1.);
      N = normalMatrix * normal;
      V = -p.xyz;
      gl_Position = projectionMatrix * p;
    }
  `} fragmentShader={`
    varying vec3 N, V;
    uniform vec3 base, left, right;
    uniform float fill, rim;
    void main(){
      vec3 n = normalize(N);
      float edge = 1. - max(0., dot(n, normalize(V)));
      float side = smoothstep(-.43, .52, n.x + .17 * n.y);
      vec3 neon = mix(left, right, side);
      float key = clamp(dot(n, normalize(vec3(-.23, .76, .6))), 0., 1.);
      float gloss = pow(max(0., dot(n, normalize(vec3(-.57,.72,.36)))), 18.);
      vec3 rgb = base * (fill + .96 * key) * (1. - .74 * edge) + vec3(.014,.018,.035)*key*key;
      rgb += neon * (1.74 * pow(edge, 3.3) + .2 * pow(edge, 1.85));
      rgb += neon * rim * smoothstep(.04, .56, edge);
      rgb += vec3(.24,.55,.66) * gloss * .55 + .36 * pow(edge, 9.);
      gl_FragColor = vec4(rgb, 1.);
      #include <colorspace_fragment>
    }
  `} />;
}
