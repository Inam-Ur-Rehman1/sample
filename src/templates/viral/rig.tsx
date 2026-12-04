import React, { createContext, useContext } from "react";

// Safe-zone audit mode (scripts/audit-safe-zones.py): characters draw a pure-red body box, text a pure-green box
export const SafeDebug = createContext(false);

// Articulated, 3D-shaded stickman. Angles in degrees: 0 = hanging straight down, positive = toward the facing direction.
export type Limb = [number, number]; // [upper segment angle, bend of the lower segment]
export type Pose = {
  x: number; y: number; // hip position
  torso?: number; head?: number; armF?: Limb; armB?: Limb; legF?: Limb; legB?: Limb; facing?: 1 | -1; scale?: number;
};
const L = { torso: 112, neck: 12, head: 29, upper: 62, fore: 58, thigh: 80, shin: 76 };
export const HIP_H = L.thigh + L.shin; // hip height above the ground when standing straight (scale 1)
const P = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

export const joints = (p: Pose) => {
  const s = p.scale ?? 1, f = p.facing ?? 1, rad = (d: number) => (d * Math.PI) / 180;
  const down = (ax: number, ay: number, len: number, deg: number) => [ax + Math.sin(rad(deg)) * len * s * f, ay + Math.cos(rad(deg)) * len * s];
  const up = (ax: number, ay: number, len: number, deg: number) => [ax + Math.sin(rad(deg)) * len * s * f, ay - Math.cos(rad(deg)) * len * s];
  const t = p.torso ?? 0;
  const hip = [p.x, p.y], sh = up(hip[0], hip[1], L.torso, t), head = up(sh[0], sh[1], L.neck + L.head, t + (p.head ?? 0));
  const arm = (a: Limb) => { const e = down(sh[0], sh[1], L.upper, a[0]); return { e, h: down(e[0], e[1], L.fore, a[0] + a[1]) }; };
  const leg = (l: Limb) => { const k = down(hip[0], hip[1], L.thigh, l[0]); return { k, ft: down(k[0], k[1], L.shin, l[0] - l[1]) }; };
  return { hip, sh, head, aF: arm(p.armF ?? [8, 16]), aB: arm(p.armB ?? [-8, 16]), lF: leg(p.legF ?? [3, 0]), lB: leg(p.legB ?? [-3, 0]), s, f };
};

export const RigDefs: React.FC = () => (
  <defs>
    <linearGradient id="rgF" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#C4C8CF" /></linearGradient>
    <linearGradient id="rgB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#A2A7AF" /><stop offset="1" stopColor="#62666E" /></linearGradient>
    <radialGradient id="rgHead" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#FFFFFF" /><stop offset="0.55" stopColor="#D7DAE0" /><stop offset="1" stopColor="#8A8F97" /></radialGradient>
    <radialGradient id="rgShadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#000" stopOpacity="0.85" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
  </defs>
);

export const Stickman: React.FC<{ pose: Pose; groundY?: number; hand?: (h: number[]) => React.ReactNode; dim?: number }> = ({ pose, groundY, hand, dim = 1 }) => {
  const j = joints(pose);
  const w = 15 * j.s, wt = 19 * j.s;
  const seg = (a: number[], b: number[], c: number[], stroke: string, width: number) => (
    <path d={`M ${P(a[0], a[1])} L ${P(b[0], b[1])} L ${P(c[0], c[1])}`} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  );
  const feetY = Math.max(j.lF.ft[1], j.lB.ft[1]);
  const debug = useContext(SafeDebug);
  const pts = [j.hip, j.sh, j.aF.e, j.aF.h, j.aB.e, j.aB.h, j.lF.k, j.lF.ft, j.lB.k, j.lB.ft];
  const r = L.head * j.s, pad = 9 * j.s;
  const bx0 = Math.min(j.head[0] - r, ...pts.map((q) => q[0] - pad)), bx1 = Math.max(j.head[0] + r, ...pts.map((q) => q[0] + pad));
  const by0 = Math.min(j.head[1] - r, ...pts.map((q) => q[1] - pad)), by1 = Math.max(j.head[1] + r, ...pts.map((q) => q[1] + pad));
  return (
    <g opacity={dim}>
      {debug && <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill="none" stroke="#FF0000" strokeWidth={3} />}
      {groundY !== undefined && (
        <ellipse cx={j.hip[0]} cy={groundY + 3} rx={64 * j.s} ry={10 * j.s} fill="url(#rgShadow)" opacity={Math.max(0.15, 1 - Math.abs(groundY - feetY) / 220)} />
      )}
      {seg(j.sh, j.aB.e, j.aB.h, "url(#rgB)", w)}
      {seg(j.hip, j.lB.k, j.lB.ft, "url(#rgB)", w)}
      <line x1={j.hip[0]} y1={j.hip[1]} x2={j.sh[0]} y2={j.sh[1]} stroke="url(#rgF)" strokeWidth={wt} strokeLinecap="round" />
      {seg(j.hip, j.lF.k, j.lF.ft, "url(#rgF)", w)}
      {seg(j.sh, j.aF.e, j.aF.h, "url(#rgF)", w)}
      <circle cx={j.aF.h[0]} cy={j.aF.h[1]} r={8.5 * j.s} fill="#F2F3F5" />
      {hand ? hand(j.aF.h) : null}
      <circle cx={j.head[0]} cy={j.head[1]} r={L.head * j.s} fill="url(#rgHead)" />
      <ellipse cx={j.head[0] + 10 * j.s * j.f} cy={j.head[1] + 2 * j.s} rx={4 * j.s} ry={6 * j.s} fill="#4f535a" opacity={0.35} />
    </g>
  );
};

export const walk = (ph: number, amp = 1): Partial<Pose> => ({
  legF: [Math.sin(ph) * 26 * amp, Math.max(0, -Math.cos(ph)) * 32 * amp],
  legB: [-Math.sin(ph) * 26 * amp, Math.max(0, Math.cos(ph)) * 32 * amp],
  armF: [-Math.sin(ph) * 22 * amp, 22], armB: [Math.sin(ph) * 22 * amp, 22],
});
// Hip height when standing on ground y
export const standY = (groundY: number, scale: number) => groundY - HIP_H * scale;
