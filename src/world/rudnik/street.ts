// THE STREET, made narrower to the eye than it is wide to a cart: two worn wheel lines down it, old sleepers laid for a
// kerb either side, a walk of boards before the houses on the north as mining towns have for the mud; and what stands
// about the square's edges and in the verges: a cart that lost its wheel, a dead poplar, the pump, rubbish.

import * as THREE from 'three';
import { assets } from '../../core/assets';
import { Simplex } from '../../core/noise';
import { CUTTINGS } from '../../sim/rudnogorsk';
import { mix, type Kit, type P3 } from './timber';

type Ground = (x: number, z: number) => number;

/** the wheel lines' paint: mud darker than the road, worn through in patches, no edge to it */
export function rutPaint(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas'), n = new Simplex(311);
  c.width = 32; c.height = 512;
  const g = c.getContext('2d')!, px = g.createImageData(32, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 32; x++) {
    // (round and round along the strip: the noise is asked on a ring)
    const a = (y / 512) * Math.PI * 2, rx = Math.cos(a) * 2.2, ry = Math.sin(a) * 2.2, u = Math.abs(x / 31 - 0.5) * 2 + 0.22 * n.noise(rx * 3 + x * 0.05, ry * 3);
    const v = Math.max(0, Math.min(1, (1 - u) * 1.9)) * Math.max(0.4, Math.min(1, 0.86 + 0.5 * n.noise(rx * 1.3 + 9, ry * 1.3)));
    px.data.fill(Math.round(v * 255), (y * 32 + x) * 4, (y * 32 + x) * 4 + 3);
    px.data[(y * 32 + x) * 4 + 3] = 255;
  }
  g.putImageData(px, 0, 0);
  const alpha = new THREE.CanvasTexture(c), t = assets.pbr('dry_mud_field_001');
  alpha.wrapT = THREE.RepeatWrapping;
  // (a line is half a metre wide, its picture twelve metres long)
  alpha.repeat.set(1 / 0.5, 1 / 12);
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, alphaMap: alpha, color: 0xa98468, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return m;
}

/** a line of points every so many metres along another, its height the ground's, moved so far to its left */
function beside(line: P3[], every: number, off: (s: number) => number, ground: Ground): { p: P3; d: [number, number]; s: number }[] {
  const out: { p: P3; d: [number, number]; s: number }[] = [];
  let run = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), d: [number, number] = [(b[0] - a[0]) / L, (b[2] - a[2]) / L];
    for (let q = every - (run % every || every); q < L; q += every) {
      // (the turn eased over the two metres either side of a corner)
      const back = line[i - 1], on = line[i + 2], ease = (to: P3, from: P3, k: number): [number, number] => { const l = Math.hypot(to[0] - from[0], to[2] - from[2]); return [d[0] * (1 - k) + ((to[0] - from[0]) / l) * k, d[1] * (1 - k) + ((to[2] - from[2]) / l) * k]; };
      const e = q < 2 && back ? ease(a, back, 0.5 - q / 4) : L - q < 2 && on ? ease(on, b, 0.5 - (L - q) / 4) : d, l = Math.hypot(...e), t = q / L, o = off(run + q);
      const x = a[0] + (b[0] - a[0]) * t + (e[1] / l) * o, z = a[2] + (b[2] - a[2]) * t - (e[0] / l) * o;
      out.push({ p: [x, ground(x, z), z], d: [e[0] / l, e[1] / l], s: run + q });
    }
    run += L;
  }
  return out;
}

/** a tree dead for years: a trunk that forks, each limb thinner and more bent than the one it left */
export function deadTree(k: Kit, x: number, y: number, z: number, tall: number) {
  const limb = (a: P3, d: P3, r: number, L: number, left: number) => {
    const n = 3;
    let p = a, way = d, rr = r;
    for (let i = 0; i < n; i++) {
      const l = L / n, q: P3 = [p[0] + way[0] * l, p[1] + way[1] * l, p[2] + way[2] * l], r1 = rr * 0.84;
      k.rod('bark', p, q, rr, r > 0.06 ? 7 : 4, { r1, solid: r > 0.12 && i < 2 });
      if (left > 0 && i > 0) for (let f = 0; f < (left > 2 ? 1 : 2); f++) {
        const a2 = k.roll() * 6.28, sp = 0.65 + k.roll() * 0.5, w: P3 = [way[0] + Math.cos(a2) * sp, way[1] * 0.8 + 0.1 + k.jog(0.2), way[2] + Math.sin(a2) * sp], wl = Math.hypot(...w);
        limb(q, [w[0] / wl, w[1] / wl, w[2] / wl], r1 * 0.62, L * (0.5 + 0.2 * k.roll()), left - 1);
      }
      const j: P3 = [way[0] + k.jog(0.14), way[1], way[2] + k.jog(0.14)], jl = Math.hypot(...j);
      way = [j[0] / jl, j[1] / jl, j[2] / jl];
      p = q;
      rr = r1;
    }
  };
  limb([x, y - 0.3, z], [0.06, 0.995, 0.05], tall * 0.032, tall * 0.62, 3);
}

/** a horse's cart, down on the side it lost a wheel */
function wagon(k: Kit, x: number, y: number, z: number, rot: number) {
  const c = Math.cos(rot), s = Math.sin(rot), T = (lx: number, ly: number, lz: number): P3 => { const h = y + ly - 0.17 * (lz + 0.7) * (lz > -0.7 ? 1 : 0); return [x + lx * c + lz * s, h, z - lx * s + lz * c]; };
  const up: P3 = [0.17 * s, 0.98, 0.17 * c];
  for (let i = 0; i < 8; i++) if (i !== 5) k.beam('plank', T(-1.3 + k.jog(0.04), 0.78, -0.6 + i * 0.17), T(1.3 + k.jog(0.06), 0.78, -0.6 + i * 0.17), 0.16, 0.035, { up });
  for (const lz of [-0.68, 0.68]) for (const [h, L] of [[0.92, 1.3], [1.12, lz > 0 ? 0.5 : 1.3]]) k.beam('plank', T(-1.3, h, lz), T(L, h, lz), 0.03, 0.17, { up });
  for (const lx of [-0.95, 0.75]) k.beam('timber', T(lx, 0.62, -0.95), T(lx, 0.62, 0.95), 0.11, 0.12, { up });
  for (const lz of [-0.32, 0.32]) k.beam('timber', T(1.2, 0.66, lz), T(3.3, 0.12 + lz * 0.1, lz * 1.6), 0.08, 0.08);
  k.wheel('timber', T(-0.95, 0.5, -0.93), [s, 0, c], 0.5, { spokes: 10, rim: 0.07 }).wheel('timber', T(0.75, 0.46, -0.93), [s, 0, c], 0.46, { spokes: 10, rim: 0.07 }).wheel('timber', T(-0.95, 0.5, 0.95), [s, 0.12, c], 0.5, { spokes: 10, rim: 0.07 });
  // (the wheel it lost, flat by it)
  k.wheel('timber', [x + 0.7 * c + 1.9 * s, y + 0.08, z - 0.7 * s + 1.9 * c], [0.05, 1, 0.08], 0.46, { spokes: 10, rim: 0.07 });
  k.solid('wood', T(-1.3, 0.8, 0), T(1.3, 0.8, 0), 1.45, 0.62);
}

export function street(k: Kit, ground: Ground) {
  const wander = new Simplex(8807), road = CUTTINGS[1].line, into = CUTTINGS[0].line;
  k.part = 'town';
  // the wheel lines
  k.small(() => {
    for (const [line, seed] of [[road, 0], [into, 40]] as const) for (const side of [-0.82, 0.82]) {
      const pts = beside(line, 0.9, (s) => side + 0.5 * wander.noise(s * 0.05 + seed, 1), ground), row = (e: number) => pts.map(({ p, d, s }) => {
        const x = p[0] + d[1] * e, z = p[2] - d[0] * e;
        return { p: [x, ground(x, z) + 0.022, z] as P3, n: [0, 1, 0] as P3, uv: [e + 0.25, s] as [number, number] };
      });
      k.shape('rut').skin([row(-0.25), row(0.25)]);
    }
    // the kerb: sleepers end to end, one gone here, one kicked round there, none where a way comes in
    for (const side of [-1, 1]) for (const { p, d, s } of beside(road, 2.55, (q) => side * (3.05 + 0.25 * wander.noise(q * 0.08, side * 5)), ground)) {
      if (k.roll() < 0.2 || (Math.abs(p[0] + 1972) < 7 && side < 0) || (side > 0 && [-1970.6, -1951.4].some((x) => Math.abs(p[0] - x) < 1.7)) || s < 3) continue;
      const t = k.roll() < 0.12 ? k.jog(0.5) : k.jog(0.05), ux = (d[0] * Math.cos(t) - d[1] * Math.sin(t)) * 1.18, uz = (d[1] * Math.cos(t) + d[0] * Math.sin(t)) * 1.18, y = 0.03 + k.jog(0.03);
      k.beam('timber', [p[0] - ux, ground(p[0] - ux, p[2] - uz) + y, p[2] - uz], [p[0] + ux, ground(p[0] + ux, p[2] + uz) + y, p[2] + uz], 0.23, 0.2);
    }
  });
  // the walk of boards before the north side's doors, in lengths as they were nailed together, each lying as the ground lets it
  for (const [x0, x1] of [[-1998.4, -1987.6], [-1987, -1972.8], [-1968, -1953.4], [-1949.6, -1940.4]]) {
    const pts = beside(road, 0.5, () => 5.15, ground).filter(({ p }) => p[0] > x0 && p[0] < x1);
    for (let i = 0; i + 1 < pts.length; i += 6) {
      const a = pts[i].p, b = pts[Math.min(pts.length - 1, i + 6)].p, w = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (w < 1 || k.roll() < 0.07) continue;
      const e = mix(a, b, 1 - 0.05 / w);
      k.deck([a[0], a[1] + 0.13 + k.jog(0.02), a[2]], [e[0], e[1] + 0.13 + k.jog(0.02), e[2]], 1.25, { bearers: false });
    }
  }
  // THE SQUARE'S EDGES
  deadTree(k, -1964.4, ground(-1964.4, -333), -333, 8.5);
  deadTree(k, -1984.6, ground(-1984.6, -342.2), -342.2, 6.4);
  deadTree(k, -1936.4, ground(-1936.4, -351.6), -351.6, 7.2);
  wagon(k, -1977.6, ground(-1977.6, -328.2), -328.2, 0.35);
  // the pump: an iron post with its spout and handle, the trough of planks under it, the ground wet there once
  const wx = -1965.8, wz = -336.6, wy = ground(wx, wz);
  k.rod('steel', [wx, wy - 0.3, wz], [wx, wy + 1.05, wz], 0.075, 8, { solid: true }).rod('steel', [wx, wy + 0.86, wz], [wx - 0.34, wy + 0.74, wz], 0.03, 6).rod('steel', [wx, wy + 1.02, wz], [wx + 0.38, wy + 1.3, wz + 0.04], 0.018, 5).rod('steel', [wx, wy + 1.05, wz], [wx, wy + 1.14, wz], 0.1, 8, { r1: 0.03 });
  for (const [a, b] of [[[-1.0, -0.26], [0.1, -0.26]], [[-1.0, 0.26], [0.1, 0.26]], [[-1.0, -0.26], [-1.0, 0.26]], [[0.1, -0.26], [0.1, 0.26]]]) k.beam('timber', [wx - 0.4 + a[0], wy + 0.22, wz + a[1]], [wx - 0.4 + b[0], wy + 0.22, wz + b[1]], 0.05, 0.36, { solid: true });
  k.box('timber', wx - 1.4, wx - 0.3, wy + 0.05, wy + 0.12, wz - 0.26, wz + 0.26);
}
