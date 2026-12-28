// PRIOZERNY underfoot (2026-12-28): the pavements either side of its streets with their kerb stones, and what is paved
// that is no street: the square's slabs, the yards' old asphalt, the embankment's concrete. All of it is draped on the
// ground as it is, a finger over it, as the roads' asphalt is (src/world/road.ts): what stops a body is the ground.
// Nobody has mended an edge in years: a pavement's outer one and a yard's wander, and grass has them.

import * as THREE from 'three';
import { PAVED } from '../../sim/priozerny';
import { STREETS, STREET_LINES, off, streetAt, type P2 } from '../../sim/priozerny-ground';
import { ground as groundMark } from './marks';
import { type Laid, type Stock, die, frame } from './mesher';

export type Height = (x: number, z: number) => number;
const wob = (x: number, z: number) => Math.sin(x * 1.31 + z * 0.77) * 0.5 + Math.sin(x * 0.43 - z * 1.9 + 2) * 0.35 + Math.sin(x * 3.1 + z * 2.7) * 0.15;
/** how wide a pavement is, and how high its kerb stands over the street */
const WALK = 2.0, KERB = 0.13;

/** a line's points no farther apart than `step`, with the way across it at each (to its left, looking along it) */
export function fine(line: [number, number][], step: number) {
  const out: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
  let s = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) out.push({ x: ax + ((bx - ax) * k) / n, z: az + ((bz - az) * k) / n, nx: 0, nz: 0, s: s + (L * k) / n });
    s += L;
  }
  const [lx, lz] = line[line.length - 1];
  out.push({ x: lx, z: lz, nx: 0, nz: 0, s });
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out[i].nx = -(b.z - a.z) / L; out[i].nz = (b.x - a.x) / L;
  }
  return out;
}

/** how far a spot is outside a street's asphalt (under 0: on it) */
export function streetOff(j: number, x: number, z: number) {
  const L = STREET_LINES[j];
  let best = Infinity;
  for (let i = 0; i + 1 < L.length; i++) {
    const ex = L[i + 1][0] - L[i][0], ez = L[i + 1][1] - L[i][1], u = Math.max(0, Math.min(1, ((x - L[i][0]) * ex + (z - L[i][1]) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(x - L[i][0] - ex * u, z - L[i][1] - ez * u));
  }
  return best - STREETS[j].w / 2;
}

/** `built`: how far a spot is outside the nearest wall; `mainRoad`: outside the main road's edge */
export function pavements(st: Stock, H: Height, built: Height, mainRoad: Height) {
  const paved = (x: number, z: number) => PAVED.some((q) => off(q.poly, x, z) <= 0);
  STREETS.forEach((street, k) => {
    if (!street.walk) return;
    const line = fine(STREET_LINES[k].map(([x, z]): [number, number] => [x, z]), 1.75);
    for (const side of [-1, 1] as const) {
      const w0 = street.w / 2 - 0.16, at = (i: number, d: number) => { const p = line[i]; return { x: p.x + p.nx * side * d, z: p.z + p.nz * side * d }; };
      /** nothing is laid across another street's mouth, on the main road, or back over its own street in a bend */
      const free = (i: number, d: number) => {
        const p = at(i, d);
        if (mainRoad(p.x, p.z) < 0.9) return false;
        for (let j = 0; j < STREETS.length; j++) if (j !== k && streetOff(j, p.x, p.z) < 0.35) return false;
        return streetOff(k, p.x, p.z) > d - street.w / 2 - 0.5;
      };
      for (let i = 0; i + 1 < line.length; i++) {
        const a = at(i, w0), b = at(i + 1, w0), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, long = Math.hypot(b.x - a.x, b.z - a.z);
        if (!free(i, w0 + 0.1) || !free(i + 1, w0 + 0.1)) continue;
        // the kerb: stones a stride long, one here and there sunk or gone
        const r = die(mx, mz), ya = H(a.x, a.z), yb = H(b.x, b.z), pitch = -Math.atan2(yb - ya, long);
        if (r > 0.05) st.at('concrete', mx, mz).box(0.08, 0.17, long / 2 - 0.008, frame(mx + line[i].nx * side * 0.08, (ya + yb) / 2 + KERB - 0.17 - (r < 0.14 ? 0.06 : 0), mz + line[i].nz * side * 0.08, Math.atan2(b.x - a.x, b.z - a.z), pitch, r < 0.14 ? 0.12 : 0), '-y');
        // the pavement: quads across, its far edge worn away unevenly
        const c0 = w0 + 0.16, c1 = c0 + WALK, far = (j: number) => { const p = at(j, c1); return c1 - 0.28 + 0.34 * wob(p.x, p.z); };
        if (!free(i, c1 - 0.4) || !free(i + 1, c1 - 0.4)) continue;
        const fa = far(i), fb = far(i + 1);
        for (let q = 0; q < 3; q++) {
          const da0 = c0 + ((fa - c0) * q) / 3, da1 = c0 + ((fa - c0) * (q + 1)) / 3, db0 = c0 + ((fb - c0) * q) / 3, db1 = c0 + ((fb - c0) * (q + 1)) / 3;
          const p = [at(i, da0), at(i + 1, db0), at(i + 1, db1), at(i, da1)], m = { x: (p[0].x + p[2].x) / 2, z: (p[0].z + p[2].z) / 2 };
          if (built(m.x, m.z) < 0.12 || paved(m.x, m.z)) continue;
          flat(st.at('pavement', m.x, m.z), p.map((e) => new THREE.Vector3(e.x, H(e.x, e.z) + 0.055, e.z)));
        }
      }
    }
    // what lies in the asphalt: a manhole, a drain at the kerb, oil, a crack the grass has found
    const L = line[line.length - 1].s;
    for (let s = 9; s < L - 6; s += 13) {
      const p = line[Math.min(line.length - 1, Math.round(s / 1.75))], r = die(p.x, p.z, 3), o = (r - 0.5) * street.w * 0.5;
      const cell = r < 0.24 ? 'manhole' : r < 0.42 ? 'drain' : r < 0.72 ? 'cracks' : 'oil', big = cell === 'manhole' ? 0.42 : cell === 'drain' ? 0.32 : 1.6 + r, d = cell === 'drain' ? street.w / 2 - 0.52 : o;
      groundMark(H, p.x + p.nx * d, p.z + p.nz * d, big, big, Math.atan2(p.nx, p.nz), cell, 0.95);
    }
  });
}

/** the white bars of a crossing, over a street at a spot of its line: worn by wheels */
export function crossing(H: Height, k: number, x: number, z: number) {
  const line = fine(STREET_LINES[k].map(([a, b]): [number, number] => [a, b]), 0.5), p = line.reduce((q, e) => (Math.hypot(e.x - x, e.z - z) < Math.hypot(q.x - x, q.z - z) ? e : q)), w = STREETS[k].w, n = Math.floor((w - 0.6) / 0.95), rot = Math.atan2(p.nx, p.nz);
  for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 0.95; groundMark(H, p.x + p.nx * d, p.z + p.nz * d, 1.7, 0.24, rot, i % 2 ? 'bar1' : 'bar0', 0.9); }
}

/** a piece on the ground of four corners, whichever way round, looking up, its picture laid by the world's own measure */
function flat(l: Laid, p: THREE.Vector3[]) {
  const [a, b, , d] = p, up = (b.z - a.z) * (d.x - a.x) - (b.x - a.x) * (d.z - a.z) > 0, q = up ? p : [p[0], p[3], p[2], p[1]], n = l.pos.length / 3;
  for (const e of q) l.pos.push(e.x, e.y, e.z), l.norm.push(0, 1, 0), l.uv.push(e.x / l.tile, e.z / l.tile);
  l.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
}

/** a paved yard laid on the ground: cut along the ground's own net, so that it bends where the ground does; its edge crumbled but where it is slabs, which have a border of kerb stones */
export function yards(st: Stock, H: Height, built: Height) {
  for (const { poly, skin, bare } of PAVED) {
    const rough = skin !== 'slabs', key = skin === 'asphalt' ? 'yard' : skin === 'concrete' ? 'cast_ground' : 'slabs';
    // (its outline a point every metre, worn in and out by a hand or two)
    const edge: P2[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L));
      for (let k = 0; k < n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, o = rough ? 0.42 * wob(x, z) : 0; edge.push([x + ((bz - az) / L) * o, z - ((bx - ax) / L) * o]); }
      if (!rough) for (let d = 0; d < L - 0.2; d += 1.5) {
        const e = Math.min(L, d + 1.48), mx = ax + ((bx - ax) * (d + e)) / 2 / L, mz = az + ((bz - az) * (d + e)) / 2 / L, by = streetAt(mx, mz, 3);
        if ((by && by.d < 0.6) || built(mx, mz) < 0.4 || die(mx, mz) < 0.06) continue;
        st.at('concrete', mx, mz).box(0.07, 0.15, (e - d) / 2, frame(mx, H(mx, mz) - 0.05, mz, Math.atan2(bx - ax, bz - az)), '-y');
      }
    }
    const xs = edge.map((p) => p[0]), zs = edge.map((p) => p[1]), S = 2;
    for (let gz = Math.floor(Math.min(...zs) / S) * S; gz < Math.max(...zs); gz += S) for (let gx = Math.floor(Math.min(...xs) / S) * S; gx < Math.max(...xs); gx += S) {
      let cell = edge;
      for (const [axis, lim, sign] of [[0, gx, 1], [0, gx + S, -1], [1, gz, 1], [1, gz + S, -1]] as const) cell = clip(cell, axis, lim, sign);
      if (cell.length < 3) continue;
      const mx = cell.reduce((a, p) => a + p[0], 0) / cell.length, mz = cell.reduce((a, p) => a + p[1], 0) / cell.length;
      if (built(mx, mz) < -0.8 || (bare && off(bare, mx, mz) <= 0)) continue;
      const l = st.at(key, mx, mz), base = l.pos.length / 3, lift = skin === 'slabs' ? 0.05 : 0.04;
      for (const [x, z] of [[mx, mz], ...cell]) l.pos.push(x, H(x, z) + lift, z), l.norm.push(0, 1, 0), l.uv.push(x / l.tile, z / l.tile);
      const area = cell.reduce((a, p, i) => { const q = cell[(i + 1) % cell.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
      for (let i = 0; i < cell.length; i++) { const p = base + 1 + i, q = base + 1 + ((i + 1) % cell.length); if (area > 0) l.idx.push(base, q, p); else l.idx.push(base, p, q); }
    }
  }
}

/** what of an outline is on one side of a line along the net */
function clip(poly: P2[], axis: 0 | 1, lim: number, sign: 1 | -1): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[axis] - lim) * sign, db = (b[axis] - lim) * sign;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
