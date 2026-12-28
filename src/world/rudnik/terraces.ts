// THE SOUTH BANK'S BENCHES (src/sim/rudnogorsk.ts BENCHES): the walls of dry stone that hold them, a stretch here and
// there where the stone went and sleepers and logs were put in its place, a coping of flat stones, the floor behind it
// carried back over the net's own step; the stairs between them; the gangways from a ledge to the upper doors.

import { BENCHES } from '../../sim/rudnogorsk';
import { FLIGHTS, LANDINGS, lipZ } from '../../sim/rudnik-works';
import { Simplex } from '../../core/noise';
import { physics } from '../../core/physics';
import type { BuildingPlot } from '../worldgen/layout';
import { BUILDING_FOOTPRINT } from '../worldgen/layout';
import type { Kit, P3 } from './timber';

type Ground = (x: number, z: number) => number;
/** where along the bank a bench is held by timber: from x to x, by its number */
const CRIBBED: [number, number, number][] = [[0, -1968, -1957], [1, -1930, -1921], [2, -1993, -1985.5], [3, -1917, -1908.5], [4, -1958, -1949]];
/** how far back the floor behind the wall is carried: past where the net has come up (rudnik-ground.ts) */
const BACK = 4.7;

export function buildTerraces(k: Kit, ground: Ground, plots: BuildingPlot[]) {
  const rough = new Simplex(4117);
  k.part = 'bank';
  BENCHES.forEach((b, no) => {
    // (as many courses the whole way round, or the face cracks open where their number changes)
    const rows = b.y > 0 ? 5 : 3;
    // (stations every metre or so along the edge, each with the way out from it)
    const at: { x: number; z: number; s: number }[] = [];
    let run = 0;
    for (let i = 0; i + 1 < b.edge.length; i++) {
      const [ax, az] = b.edge[i], [bx, bz] = b.edge[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.1));
      for (let j = 0; j < n + (i + 2 === b.edge.length ? 1 : 0); j++) at.push({ x: ax + ((bx - ax) * j) / n, z: az + ((bz - az) * j) / n, s: run + (L * j) / n });
      run += L;
    }
    const out = at.map((_, i) => {
      const p = at[Math.max(0, i - 1)], q = at[Math.min(at.length - 1, i + 1)], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      return [dz / l, -dx / l] as [number, number];
    });
    const foot = at.map((p, i) => Math.min(b.y - 0.1, ground(p.x + out[i][0] * 0.7, p.z + out[i][1] * 0.7), ground(p.x + out[i][0] * 0.15, p.z + out[i][1] * 0.15)) - 0.35);
    const crib = (x: number, i: number) => Math.abs(out[i][1]) > 0.8 && CRIBBED.some(([n, x0, x1]) => n === no && x > x0 && x < x1);
    // the face: leaning back into the bank a hand to the metre, bellied where the earth has pushed at it
    const row = (i: number, t: number) => {
      const p = at[i], y = foot[i] + (b.y - 0.06 - foot[i]) * t, o = (1 - t) * (b.y - foot[i]) * 0.09 + (t < 1 ? 0.07 * rough.noise(p.s * 0.45, y * 0.9) + 0.09 * Math.max(0, rough.noise(p.s * 0.13 + no * 9, 3)) * Math.sin(Math.PI * t) : 0);
      return { p: [p.x + out[i][0] * o, y, p.z + out[i][1] * o] as P3, n: [out[i][0], 0.1, out[i][1]] as P3, uv: [p.s / 2.6, y / 2.6] as [number, number] };
    };
    for (let i = 0; i + 1 < at.length; i++) {
      if (b.y - foot[i] < 0.5 && b.y - foot[i + 1] < 0.5) continue;
      const p = at[i], q = at[i + 1], mid = (p.x + q.x) / 2;
      if (crib(mid, i)) {
        // (old sleepers laid one on another behind posts driven in before them)
        const lay = (y: number, w: number) => k.beam('timber', [p.x + out[i][0] * -0.02, y, p.z + out[i][1] * -0.02], [q.x + out[i + 1][0] * -0.02, y + k.jog(0.02), q.z + out[i + 1][1] * -0.02], 0.2, w);
        for (let y = foot[i] + 0.1; y < b.y - 0.08; y += 0.25) lay(y, 0.235);
        if (i % 2 === 0) k.beam('timber', [p.x + out[i][0] * 0.24, foot[i] - 0.2, p.z + out[i][1] * 0.24], [p.x + out[i][0] * 0.12, b.y + 0.12 + k.jog(0.1), p.z + out[i][1] * 0.12], 0.2, 0.2, { up: [out[i][0], 0, out[i][1]] });
      } else {
        k.shape('stone').skin(Array.from({ length: rows + 1 }, (_, j) => [row(i + 1, j / rows), row(i, j / rows)]));
      }
      // the coping: flat stones, no two alike, one missing now and then
      if (k.roll() > 0.07 && !crib(mid, i)) {
        const ux = (q.x - p.x) * 0.485, uz = (q.z - p.z) * 0.485, cx = mid - out[i][0] * 0.2, cz = (p.z + q.z) / 2 - out[i][1] * 0.2, y = b.y - 0.03 + k.jog(0.025);
        k.beam('flag', [cx - ux, y, cz - uz], [cx + ux, y + k.jog(0.02), cz + uz], 0.56 + k.jog(0.09), 0.13);
      }
    }
    // the floor behind it: flags trodden into the earth by the edge, the bank's own sand past them
    const back = (i: number, d: number, y: number) => ({ p: [at[i].x - out[i][0] * d, b.y + y, at[i].z - out[i][1] * d] as P3, n: [0, 1, 0] as P3, uv: [(at[i].x - out[i][0] * d) / 2.6, (at[i].z - out[i][1] * d) / 2.6] as [number, number] });
    k.shape('earth').skin([[0, -0.03], [1.2, 0], [2.6, 0.005], [4.1, -0.03], [BACK, -0.2]].map(([d, y]) => at.map((_, i) => back(i, d, y))).reverse());
    for (let i = 0; i + 1 < b.edge.length; i++) {
      const [ax, az] = b.edge[i], [bx, bz] = b.edge[i + 1], L = Math.hypot(bx - ax, bz - az), n: [number, number] = [(bz - az) / L, -(bx - ax) / L], mx = (ax + bx) / 2, mz = (az + bz) / 2, rot = Math.atan2(-(bz - az), bx - ax);
      const lo = Math.min(ground(ax + n[0], az + n[1]), ground(bx + n[0], bz + n[1]), ground(mx + n[0], mz + n[1]), b.y - 0.3) - 0.5, tall = b.y - lo;
      physics.addStatic(physics.R.ColliderDesc.cuboid(L / 2 + 0.05, 0.15, BACK / 2), 'dirt', { x: mx - (n[0] * BACK) / 2, y: b.y - 0.15, z: mz - (n[1] * BACK) / 2 }, rot);
      physics.addStatic(physics.R.ColliderDesc.cuboid(L / 2 + 0.05, tall / 2, 0.3), 'concrete', { x: mx - n[0] * 0.2, y: lo + tall / 2 - 0.02, z: mz - n[1] * 0.2 }, rot);
    }
  });

  for (const f of FLIGHTS) k.stairs(f.top, f.foot, f.w, { stuff: f.stuff, rail: f.rail });
  for (const [x0, x1, z0, z1, y] of LANDINGS) {
    k.deck([(x0 + x1) / 2, y + 0.02, z0], [(x0 + x1) / 2, y + 0.02, z1], x1 - x0);
    for (const x of [x0 + 0.1, x1 - 0.1]) k.beam('timber', [x, ground(x, z0 + 0.1) - 0.5, z0 + 0.1], [x, y - 0.2, z0 + 0.1], 0.16, 0.16, { solid: true });
    k.rail([[x0, y, z0 + 0.04], [x1 - 0.04, y, z0 + 0.04], [x1 - 0.04, y, z1 - 0.9]]);
  }

  // the gangways: from the ledge behind to a bench house's upper door
  for (const p of plots) {
    const lx = p.type === 'house_bank' ? 2 : p.type === 'house_bank_cart' ? -2.3 : null;
    if (lx === null) continue;
    const lz = BUILDING_FOOTPRINT[p.type][1] / 2, c = Math.cos(p.rot), s = Math.sin(p.rot), x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, y = p.floorY + 3.2;
    const over = BENCHES.filter((b) => Math.abs(b.y - y) < 0.6 && lipZ(b, x) > z - 0.5 && lipZ(b, x) < z + 4)[0];
    if (!over) continue;
    const end = lipZ(over, x) + 0.55;
    k.deck([x, y - 0.02, z - 0.02], [x, over.y + 0.04, end], 1.3);
    for (const e of [-0.64, 0.64]) k.rail([[x + e, y - 0.02, z + 0.1], [x + e, over.y + 0.04, end - 0.5]], { every: 1.2 });
  }
}
