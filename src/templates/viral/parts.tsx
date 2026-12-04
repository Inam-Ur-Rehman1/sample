import React from "react";
import { useCurrentFrame } from "remotion";
import { rand } from "../../components/Draw";
import { sans } from "../../fonts";
import { Stickman, standY, type Pose } from "./rig";

export const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Rough square → smooth wheel. p: 0 = rough square, 1 = wheel
export const stoneGeometry = (cx: number, ground: number, size: number, p: number, seed: number) => {
  const N = 72, R = rand(seed), half = size / 2, rc = half * 1.1, e = ease(p);
  const noise = Array.from({ length: N }, () => R() * 2 - 1);
  const pts = Array.from({ length: N }, (_, k) => {
    const th = (k / N) * Math.PI * 2;
    const rsq = half / Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)));
    return { th, r: lerp(rsq, rc, e) + noise[k] * (1 - e) * 10 };
  });
  const bottom = lerp(half, rc, e) + 4;
  return { pts, cy: ground - bottom, rc };
};
export const StoneShape: React.FC<{ cx: number; ground: number; size: number; p: number; seed: number; rot?: number; id: string; wheel?: number }> = ({ cx, ground, size, p, seed, rot = 0, id, wheel = 0 }) => {
  const g = stoneGeometry(cx, ground, size, p, seed);
  const d = g.pts.map((q, i) => `${i ? "L" : "M"} ${(cx + Math.cos(q.th) * q.r).toFixed(1)} ${(g.cy + Math.sin(q.th) * q.r).toFixed(1)}`).join(" ") + " Z";
  return (
    <g transform={`rotate(${rot} ${cx} ${g.cy})`}>
      <defs>
        <radialGradient id={`stone-${id}`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#E3DDD1" /><stop offset="0.55" stopColor="#A49D91" /><stop offset="1" stopColor="#57524b" />
        </radialGradient>
      </defs>
      <path d={d} fill={`url(#stone-${id})`} stroke="#2b2925" strokeWidth={2} />
      {wheel > 0 && (
        <g opacity={wheel} stroke="#3a3732" strokeWidth={6} strokeLinecap="round">
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2;
            return <line key={i} x1={cx + Math.cos(a) * 18} y1={g.cy + Math.sin(a) * 18} x2={cx + Math.cos(a) * g.rc * 0.82} y2={g.cy + Math.sin(a) * g.rc * 0.82} />;
          })}
          <circle cx={cx} cy={g.cy} r={18} fill="#2f2c28" />
          <circle cx={cx} cy={g.cy} r={g.rc * 0.86} fill="none" />
        </g>
      )}
    </g>
  );
};

// Whiteboard easel with endless flowcharts, arrows and "??" that keep getting wiped and redrawn
export const Easel: React.FC<{ x: number; top: number; w: number; h: number; ground: number; frozen?: number }> = ({ x, top, w, h, ground, frozen }) => {
  const f0 = useCurrentFrame();
  const f = frozen !== undefined ? Math.min(f0, frozen) : f0;
  const CYCLE = 210, cyc = Math.floor(f / CYCLE), t = f % CYCLE;
  const R = rand(1000 + cyc * 17);
  const items = Array.from({ length: 9 }).map((_, i) => {
    const kind = Math.floor(R() * 5);
    const ix = x + 24 + R() * (w - 70), iy = top + 22 + R() * (h - 64), iw = 34 + R() * 46, ih = 22 + R() * 20;
    return { kind, ix, iy, iw, ih, at: 8 + i * 18 };
  });
  const wipe = t > CYCLE - 16 ? (t - (CYCLE - 16)) / 16 : 0;
  return (
    <g>
      <line x1={x + w * 0.2} y1={top + h} x2={x + w * 0.05} y2={ground} stroke="#8a8f97" strokeWidth={6} strokeLinecap="round" />
      <line x1={x + w * 0.8} y1={top + h} x2={x + w * 0.95} y2={ground} stroke="#8a8f97" strokeWidth={6} strokeLinecap="round" />
      <line x1={x + w * 0.5} y1={top + h} x2={x + w * 0.5} y2={ground + 4} stroke="#6b7078" strokeWidth={5} strokeLinecap="round" />
      <rect x={x} y={top} width={w} height={h} rx={6} fill="#EDEAE3" stroke="#B9BDC4" strokeWidth={5} />
      <g opacity={1 - wipe}>
        {items.map((it, i) => {
          const k = Math.min(1, Math.max(0, (t - it.at) / 10));
          if (k <= 0) return null;
          const ink = "#23262b", sw = 3.2;
          if (it.kind === 0) return <rect key={i} x={it.ix} y={it.iy} width={it.iw * k} height={it.ih} fill="none" stroke={ink} strokeWidth={sw} />;
          if (it.kind === 1) return <line key={i} x1={it.ix} y1={it.iy} x2={it.ix + it.iw * k} y2={it.iy + it.ih * 0.6 * k} stroke={ink} strokeWidth={sw} markerEnd="" />;
          if (it.kind === 2) return <circle key={i} cx={it.ix + 16} cy={it.iy + 12} r={14 * k} fill="none" stroke={ink} strokeWidth={sw} />;
          if (it.kind === 3) return <text key={i} x={it.ix} y={it.iy + 24} fontFamily={sans} fontWeight={700} fontSize={30} fill="#b3122e" opacity={k}>??</text>;
          return <path key={i} d={`M ${it.ix} ${it.iy + 10} q 10 -14 20 0 t 20 0 t 20 0`} fill="none" stroke={ink} strokeWidth={sw} strokeDasharray="90" strokeDashoffset={90 * (1 - k)} />;
        })}
      </g>
      {wipe > 0 && <rect x={x + 4} y={top + 4} width={(w - 8) * wipe} height={h - 8} fill="#EDEAE3" />}
    </g>
  );
};

// The overthinker: draws at the easel, keeps scratching head and glancing at the untouched object
export const Overthinker: React.FC<{ x: number; ground: number; scale: number; objectSide: 1 | -1; payoffAt: number; dim?: number }> = ({ x, ground, scale, objectSide, payoffAt, dim = 1 }) => {
  const f = useCurrentFrame();
  const after = f >= payoffAt;
  const t = f % 180;
  const scratching = after || (t > 128 && t < 170);
  const glance = after ? Math.floor(f / 40) % 2 === 0 : t > 132 && t < 160;
  const facing: 1 | -1 = glance ? (objectSide as 1 | -1) : (objectSide === 1 ? -1 : 1);
  const osc = Math.sin(f / 2.6);
  const pose: Pose = {
    x, y: standY(ground, scale) + (after ? 6 : 0), scale, facing,
    torso: after ? 14 : 6, head: scratching ? -10 + osc * 4 : 4,
    armF: scratching ? [28, 30] : [104 + osc * 9, 16 + osc * 10],
    armB: scratching ? [170 + osc * 8, 150] : [-6, 18],
    legF: [4, 2], legB: [-4, 2],
  };
  return (
    <g>
      <Stickman pose={pose} groundY={ground} dim={dim} />
      {after && (
        <text x={x + 10} y={standY(ground, scale) - 250 * scale - 6 * Math.sin(f / 6)} textAnchor="middle" fontFamily={sans} fontWeight={700}
          fontSize={64} fill="#ffffff" opacity={Math.min(1, (f - payoffAt) / 12)}>??</text>
      )}
    </g>
  );
};

// Brick columns that rise level by level (staircase). Returns the SVG and the top of the last complete level.
export const Staircase: React.FC<{ x0: number; ground: number; p: number; levels?: number; colW?: number; levelH?: number }> = ({ x0, ground, p, levels = 10, colW = 52, levelH = 26 }) => {
  const built = p * levels; // fractional number of complete levels
  return (
    <g>
      <defs>
        <linearGradient id="brick" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E7DFD2" /><stop offset="1" stopColor="#9a9184" /></linearGradient>
      </defs>
      {Array.from({ length: levels }).map((_, k) => {
        const colFill = Math.min(1, Math.max(0, built - k)); // 0..1 fill of column k
        const rowsTotal = (k + 1) * 2, rows = Math.floor(colFill * rowsTotal + 1e-6);
        return Array.from({ length: rows }).map((__, r) => (
          <rect key={`${k}-${r}`} x={x0 + k * colW + 1} y={ground - (r + 1) * (levelH / 2) + 1} width={colW - 2} height={levelH / 2 - 2} rx={2}
            fill="url(#brick)" stroke="#3b3631" strokeWidth={1} />
        ));
      })}
    </g>
  );
};

// Losing-side behaviours (bottom stage) for the newer metaphors
export const Wanderer: React.FC<{ mode: "pace" | "hesitate" | "circle"; ground: number; scale: number; payoffAt: number; x0: number; x1: number }> = ({ mode, ground, scale, payoffAt, x0, x1 }) => {
  const f = useCurrentFrame();
  const after = f >= payoffAt;
  const C = mode === "hesitate" ? 150 : 120;
  const t = (after ? payoffAt : f) % C, u = t / C;
  let x: number, facing: 1 | -1 = 1, moving = true, lean = 0, headDown = 0;
  if (mode === "hesitate") {
    // walk up to the edge, look down, back away
    if (u < 0.35) { x = lerp(x0, x1, ease(u / 0.35)); facing = 1; }
    else if (u < 0.6) { x = x1; moving = false; lean = 26 * Math.sin(((u - 0.35) / 0.25) * Math.PI); headDown = 22; }
    else { x = lerp(x1, x0, ease((u - 0.6) / 0.4)); facing = -1; }
  } else {
    // pace / circle: back and forth between two points
    const half = u < 0.5;
    x = half ? lerp(x0, x1, ease(u / 0.5)) : lerp(x1, x0, ease((u - 0.5) / 0.5));
    facing = half ? 1 : -1;
  }
  const ph = f / 5;
  const pose: Pose = {
    x, y: standY(ground, scale), scale, facing, torso: lean + (mode === "pace" ? 8 : 4), head: mode === "pace" ? 14 : headDown,
    ...(moving && !after ? { legF: [Math.sin(ph) * 22, Math.max(0, -Math.cos(ph)) * 26], legB: [-Math.sin(ph) * 22, Math.max(0, Math.cos(ph)) * 26] } : {}),
    armF: mode === "pace" ? [40, 120] : [10 + Math.sin(ph) * (moving ? 14 : 0), 18],
    armB: after ? [168 + Math.sin(f / 2.6) * 8, 150] : [-6 - Math.sin(ph) * (moving ? 14 : 0), 18],
  };
  return (
    <g>
      {mode === "circle" && <ellipse cx={(x0 + x1) / 2} cy={ground + 2} rx={(x1 - x0) / 2 + 30} ry={16} fill="none" stroke="#fff" strokeOpacity={0.18} strokeDasharray="10 12" strokeWidth={3} />}
      <Stickman pose={pose} groundY={ground} />
      {after && (
        <text x={x} y={standY(ground, scale) - 250 * scale - 6 * Math.sin(f / 6)} textAnchor="middle" fontFamily={sans} fontWeight={700} fontSize={64} fill="#fff"
          opacity={Math.min(1, (f - payoffAt) / 12)}>??</text>
      )}
    </g>
  );
};

// Map-drawing easel variant (dashed routes, X marks, arrows)
export const MapEasel: React.FC<{ x: number; top: number; w: number; h: number; ground: number; frozen?: number }> = ({ x, top, w, h, ground, frozen }) => {
  const f0 = useCurrentFrame();
  const f = frozen !== undefined ? Math.min(f0, frozen) : f0;
  const C = 200, cyc = Math.floor(f / C), t = f % C, R = rand(500 + cyc * 13);
  const routes = Array.from({ length: 4 }).map((_, i) => {
    const pts = Array.from({ length: 5 }).map(() => [x + 20 + R() * (w - 40), top + 18 + R() * (h - 36)]);
    return { d: "M " + pts.map((p) => `${p[0].toFixed(0)} ${p[1].toFixed(0)}`).join(" L "), at: 6 + i * 40, end: pts[4] };
  });
  return (
    <g>
      <line x1={x + w * 0.2} y1={top + h} x2={x + w * 0.05} y2={ground} stroke="#8a8f97" strokeWidth={6} strokeLinecap="round" />
      <line x1={x + w * 0.8} y1={top + h} x2={x + w * 0.95} y2={ground} stroke="#8a8f97" strokeWidth={6} strokeLinecap="round" />
      <rect x={x} y={top} width={w} height={h} rx={6} fill="#EAE3D2" stroke="#B9BDC4" strokeWidth={5} />
      {routes.map((r, i) => {
        const k = Math.min(1, Math.max(0, (t - r.at) / 30));
        if (k <= 0) return null;
        return (
          <g key={i}>
            <path d={r.d} fill="none" stroke={i % 2 ? "#b3122e" : "#23262b"} strokeWidth={3} strokeDasharray="9 7" pathLength={100} strokeDashoffset={0}
              opacity={1} style={{ clipPath: `inset(0 ${100 - k * 100}% 0 0)` }} />
            {k >= 1 && <text x={r.end[0]} y={r.end[1]} fontFamily={sans} fontWeight={700} fontSize={22} fill="#b3122e" textAnchor="middle">X</text>}
          </g>
        );
      })}
    </g>
  );
};

// Faint maze plan behind the maze metaphor (seeded, so every render is identical)
export const MazeBackdrop: React.FC<{ x: number; y: number; cols: number; rows: number; cell: number; seed: number; opacity?: number }> = ({ x, y, cols, rows, cell, seed, opacity = 0.16 }) => {
  const R = rand(seed);
  const segs: string[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) if (r === 0 || r === rows || R() < 0.42) segs.push(`M ${x + c * cell} ${y + r * cell} h ${cell}`);
  for (let c = 0; c <= cols; c++) for (let r = 0; r < rows; r++) if (c === 0 || c === cols || R() < 0.42) segs.push(`M ${x + c * cell} ${y + r * cell} v ${cell}`);
  return <path d={segs.join(" ")} fill="none" stroke="#ffffff" strokeOpacity={opacity} strokeWidth={3} strokeLinecap="square" />;
};
