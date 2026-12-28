// WHAT MAKES RUDNOGORSK A PLACE SOMEBODY LIVED IN: the sand the wind has laid against its walls, so that they stand in
// the ground and not on it; what fire left of two houses; the cart on its plinth in the square; the name at the road;
// washing left out; logs let into the paths where they are steep.

import { Simplex, clamp } from '../../core/noise';
import { CUTTINGS, RUINS } from '../../sim/rudnogorsk';
import { RUDNIK_FOOTPRINT, type RudnikType } from '../../sim/rudnogorsk-sizes';
import { BUILDING_FOOTPRINT, type BuildingPlot } from '../worldgen/layout';
import { rudnikPlan } from './plans';
import { hang } from './signs';
import type { Kit, P3 } from './timber';

type Ground = (x: number, z: number) => number;
const PI = Math.PI;

/** the outside doors of a building of ours at its own ground floor, along each side: where no sand lies. Another's: its front's middle */
function doors(p: BuildingPlot): Record<string, [number, number][]> {
  const out: Record<string, [number, number][]> = { front: [], back: [], left: [], right: [] };
  if (!(p.type in RUDNIK_FOOTPRINT)) return { ...out, front: [[-2, 2]] };
  for (const w of rudnikPlan(p.type as RudnikType).walls) if (w.side !== 'inner') for (const o of w.openings) if (o.kind !== 'window' && (o.bottom ?? 0) < 0.2) out[w.side].push([o.a - 0.3, o.b + 0.3]);
  return out;
}

/** the sand against the walls: deepest on the sides the wind comes from (the south and the west), none at a door */
export function drifts(k: Kit, ground: Ground, plots: BuildingPlot[]) {
  const n = new Simplex(5501);
  k.part = 'town';
  k.small(() => {
    for (const p of plots) {
      const [w, d] = BUILDING_FOOTPRINT[p.type], c = Math.cos(p.rot), s = Math.sin(p.rot), open = doors(p);
      const at = (lx: number, lz: number): [number, number] => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
      for (const [side, half, reach, nx, nz] of [['front', w / 2, d / 2, 0, 1], ['back', w / 2, d / 2, 0, -1], ['left', d / 2, w / 2, -1, 0], ['right', d / 2, w / 2, 1, 0]] as const) {
        const [wx, wz] = [nx * c + nz * s, -nx * s + nz * c], windy = clamp(0.5 + 0.5 * (wz * 0.8 - wx * 0.6), 0.15, 1), m = Math.max(3, Math.round((half * 2 + 0.6) / 0.7));
        const rows: { p: P3; n: P3; uv: [number, number] }[][] = [[], [], [], []];
        for (let i = 0; i <= m; i++) {
          const u = -half - 0.3 + ((half * 2 + 0.6) * i) / m, [bx, bz] = nz ? at(u, nz * reach) : at(nx * reach, u);
          const door = open[side].reduce((q, [a, b]) => Math.min(q, clamp(Math.max(a - u, u - b) / 0.9, 0, 1)), 1), end = clamp((half + 0.3 - Math.abs(u)) / 0.8, 0, 1);
          const h = (0.1 + 0.62 * windy * clamp(0.35 + n.noise(bx * 0.22, bz * 0.22) + 0.3 * n.noise(bx * 0.9, bz * 0.9), 0, 1.1)) * door * (0.35 + 0.65 * end), out = 0.35 + 2.4 * h;
          [[-0.08, 1], [0.3, 0.5], [0.65, 0.16], [1, -0.05]].forEach(([t, f], r) => {
            const x = bx + wx * out * t, z = bz + wz * out * t, y = ground(x, z) + (f < 0 ? f : h * f) - (h < 0.03 ? 0.05 : 0);
            rows[r].push({ p: [x, y, z], n: [wx * 0.35, 0.93, wz * 0.35], uv: [x / 3, z / 3] });
          });
        }
        // (seen from above: along the wall by out from it has to come round upward)
        k.shape('sand').skin(nz > 0 || nx < 0 ? rows : rows.map((r) => r.reverse()));
      }
    }
  });
}

/** a house burnt out: its footing of stone, charred posts and what of the boards still stands, the stove and its chimney over all, the roof's iron on the ground */
function ruin(k: Kit, r: (typeof RUINS)[number]) {
  const c = Math.cos(r.rot), s = Math.sin(r.rot), T = (x: number, y: number, z: number): P3 => [r.x + x * c + z * s, r.y + y, r.z - x * s + z * c], w = r.w / 2, d = r.d / 2, up: P3 = [s, 0, c];
  // (the footing, let down at the door)
  for (const [a, b] of [[[-w, d], [-0.6, d]], [[0.7, d], [w, d]], [[w, d], [w, -d]], [[w, -d], [-w, -d]], [[-w, -d], [-w, d]]]) k.beam('stone', T(a[0], 0.02, a[1]), T(b[0], 0.02, b[1]), 0.42, 0.7, { solid: true });
  k.beam('char', T(-w + 0.2, -0.01, 0), T(w - 0.2, -0.01, 0), r.d - 0.4, 0.05);
  const posts: [number, number, number][] = [[-w, d, 2.7], [-w / 2, d, 1.4], [w, d, 0.9], [w, -d, 3.1], [w / 3, -d, 2.8], [-w / 3, -d, 2.2], [-w, -d, 2.9], [-w, 0, 2.4]];
  for (const [x, z, h] of posts) k.beam('char', T(x, 0.2, z), T(x + k.jog(0.12), h, z + k.jog(0.12)), 0.17, 0.17, { solid: true, up });
  // (what boards are left: high in the corner the fire came to last, stubs elsewhere)
  const wall = (x0: number, z0: number, x1: number, z1: number, tall: (t: number) => number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.19);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, h = tall(t) * (0.8 + 0.3 * k.roll()), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (h > 0.45) k.beam('char', T(x, 0.3, z), T(x, h, z), Math.abs(z1 - z0) > Math.abs(x1 - x0) ? 0.03 : 0.17, Math.abs(z1 - z0) > Math.abs(x1 - x0) ? 0.17 : 0.03, { up });
    }
    for (const [a, b] of [[0, 0.5], [0.5, 1]]) { const h = Math.min(tall(a), tall(b)) * 0.85; if (h > 0.7) k.solid('wood', T(x0 + (x1 - x0) * a, h / 2 + 0.1, z0 + (z1 - z0) * a), T(x0 + (x1 - x0) * b, h / 2 + 0.1, z0 + (z1 - z0) * b), 0.12, h); }
  };
  wall(-w, -d, w, -d, (t) => 2.6 - 1.1 * Math.sin(t * PI) - (t > 0.55 && t < 0.72 ? 1.3 : 0));
  wall(-w, -d, -w, d, (t) => 2.5 - 1.7 * t);
  wall(w, -d, w, d, (t) => 2.6 * (1 - t) ** 1.6);
  wall(-w, d, -w / 2 + 0.4, d, (t) => 1.5 - t);
  // the stove, white once, and the chimney
  k.beam('brick', T(0.9, 0, -0.5), T(0.9, 1.5, -0.5), 1.5, 1.1, { solid: true, up });
  k.beam('brick', T(1.25, 1.4, -0.6), T(1.25, 5.1, -0.6), 0.62, 0.55, { solid: true, up });
  k.beam('brick', T(1.25, 5.05, -0.6), T(1.25, 5.3, -0.6), 0.78, 0.7, { up });
  // (rafters fallen in, sheets of the roof)
  k.beam('char', T(-w + 0.6, 0.1, d - 0.8), T(-0.4, 2.5, -d + 0.1), 0.12, 0.17, { solid: true }).beam('char', T(-w + 1.8, 0.1, d - 0.4), T(0.2, 1.3, -0.2), 0.12, 0.17).beam('char', T(1.8, 0.12, 2.2), T(w - 0.2, 0.9, -d + 0.4), 0.13, 0.17, { solid: true }).beam('char', T(-2.6, 0.12, -1.4), T(1.9, 0.2, 1.5), 0.12, 0.16);
  k.beam('tin', T(-1.8, 0.14, 1.4), T(-0.2, 0.34, 0.2), 0.9, 0.02).beam('tin', T(2.4, 0.2, 1.7), T(3.3, 0.62, -0.2), 0.95, 0.02).beam('tin', T(-w - 0.9, 0.12, 1.2), T(-w - 0.1, 0.9, -0.5), 0.9, 0.02);
}

/** a line of washing between two posts */
function washing(k: Kit, ground: Ground, a: [number, number], b: [number, number]) {
  const [A, B] = [a, b].map(([x, z]): P3 => [x, ground(x, z) + 1.95, z]);
  for (const p of [A, B]) k.beam('timber', [p[0], p[1] - 2.4, p[2]], [p[0], p[1] + 0.1, p[2]], 0.1, 0.1, { solid: true });
  k.rope(A, B, 0.16, 0.012);
  const dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz);
  for (let q = 0.5; q < L - 0.7; ) {
    const w = 0.45 + k.roll() * 0.7, h = 0.55 + k.roll() * 0.75, y = (t: number) => A[1] + (B[1] - A[1]) * t - 0.16 * 4 * t * (1 - t), t0 = q / L, t1 = Math.min(0.98, (q + w) / L), sway = k.jog(0.12);
    const P = (t: number, down: number, o: number): P3 => [A[0] + dx * t - (dz / L) * o, y(t) - down, A[2] + dz * t + (dx / L) * o];
    k.face('linen', P(t0, h, sway), P(t1, h * (0.92 + 0.1 * k.roll()), sway * 0.6), P(t1, 0, 0), P(t0, 0, 0), { both: true });
    q += w + 0.12 + k.roll() * 0.5;
  }
}

export function townBits(k: Kit, ground: Ground) {
  k.part = 'town';
  for (const r of RUINS) ruin(k, r);
  // THE SQUARE: the first cart brought up out of the mine, on its plinth (the cart itself: rudnogorsk-things.ts)
  const px = -1972, pz = -337.4, py = 12;
  k.box('stone', px - 1.7, px + 1.7, py - 0.6, py + 0.22, pz - 1.25, pz + 1.25, { solid: true }).box('stone', px - 1.4, px + 1.4, py + 0.22, py + 0.44, pz - 0.95, pz + 0.95, { solid: true });
  k.box('concrete', px - 1.05, px + 1.05, py + 0.44, py + 1.2, pz - 0.62, pz + 0.62, { solid: true });
  k.track([[px - 1.0, py + 1.2, pz], [px + 1.0, py + 1.2, pz]]);
  hang(k, 'glory', [px, py + 0.84, pz - 0.63], PI, 1.7, false);
  hang(k, 'glory', [px, py + 0.84, pz + 0.63], 0, 1.7, false);
  // (whitewashed kerbstones round it, a stride out, two of them kicked over; the flagstaff; the board where the shifts were posted)
  k.small(() => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * PI * 2, x = px + Math.cos(a) * 2.9, z = pz + Math.sin(a) * 2.5, y = ground(x, z), o = i === 7 || i === 18 ? 0.24 : 0;
      if (Math.abs(Math.cos(a)) > 0.9) continue;
      k.beam('kerb', [x - Math.sin(a) * 0.19 + o, y + 0.05 + k.jog(0.03), z + Math.cos(a) * 0.19 + o], [x + Math.sin(a) * 0.19, y + 0.05 + k.jog(0.03), z - Math.cos(a) * 0.19 + o * 1.4], 0.17, 0.26);
    }
  });
  const fy = ground(-1977.2, -333.4);
  k.rod('steel', [-1977.2, fy - 0.4, -333.4], [-1977.2, fy + 7.2, -333.4], 0.055, 7, { solid: true, r1: 0.03 }).box('kerb', -1977.6, -1976.8, fy - 0.3, fy + 0.22, -333.8, -333.0, { solid: true });
  k.rope([-1977.13, fy + 7.0, -333.4], [-1977.05, fy + 1.2, -333.4], 0, 0.008);
  for (const x of [-1981.9, -1979.7]) k.beam('timber', [x, 11.5, -350.2], [x, 14.1, -350.2], 0.1, 0.1, { solid: true });
  k.box('plank', -1981.85, -1979.75, 12.95, 14.0, -350.23, -350.17, { solid: true, along: 'x' }).box('timber', -1982.05, -1979.55, 14.05, 14.1, -350.5, -349.85);
  hang(k, 'shifts', [-1980.8, 13.48, -350.17], 0, 1.7, false);
  // THE NAME, where the road comes down over the hill's shoulder
  const n: [number, number] = [-1981.6, -304], ny = ground(...n);
  for (const x of [-1.5, 1.5]) k.beam('concrete', [n[0] + x, ny - 0.6, n[1]], [n[0] + x, ny + 2.7, n[1]], 0.18, 0.18, { solid: true });
  hang(k, 'town', [n[0], ny + 2.15, n[1] + 0.1], 0.02, 3.8);
  hang(k, 'river', [-1969, 14.0, -358.6], 0.1, 1.3);
  k.beam('timber', [-1969, 11.4, -358.7], [-1969, 14.2, -358.7], 0.11, 0.11);
  washing(k, ground, [-1950, -350.6], [-1939.4, -352.2]);
  washing(k, ground, [-1999.6, -353], [-1995.6, -353.4]);
  washing(k, ground, [-1987.4, -403.8], [-1987.2, -397.4]);
  washing(k, ground, [-1906.4, -357], [-1911, -360.6]);
  // (logs let in across the steep paths, each held by two pegs)
  k.small(() => {
    for (const no of [2, 3, 7]) {
      const line = CUTTINGS[no].line, w = CUTTINGS[no].w;
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, ay, az] = line[i], [bx, by, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az);
        if (Math.abs(by - ay) / L < 0.16) continue;
        for (let q = 0.5; q < L; q += 0.85 + 0.2 * k.roll()) {
          const x = ax + ((bx - ax) * q) / L, z = az + ((bz - az) * q) / L, nx = (-(bz - az) / L) * (w / 2 - 0.2), nz = ((bx - ax) / L) * (w / 2 - 0.2), j = k.jog(0.12);
          k.rod('timber', [x - nx + j, ground(x - nx, z - nz) + 0.01, z - nz], [x + nx - j, ground(x + nx, z + nz) + 0.01, z + nz], 0.085, 7);
        }
      }
    }
  });
}
