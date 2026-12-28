// THE MINING TOWN'S GROUNDWORK (src/sim/rudnogorsk.ts says where): its street and tracks cut into the canyon's rims,
// a footing under each house, the waste rock tipped over the edge. The canyon's own ground is kept but where somebody
// would have had to dig: each piece says a height, and how steep the bank over it and the bank under it stand, and the
// ground is moved only so far as those two ask. So a footing in a slope has a cut behind it and a lip of fill before
// it, as one dug by hand has, and on flat ground there is nothing to see. Nothing is eased toward a level over tens of
// metres, which is what had made pads look stamped.
//
// The benches down the south bank are the other way: level, and held by a wall (`BENCHES`). The ground steps up behind
// that wall, never before it: a sample nearer the edge than a step of the net keeps the height below.
//
// Laid after the roads' beds and the river's, which it never moves (`kept`). Pieces come in their list's order and a
// later one cuts into an earlier: the mill's bench into the crusher's bank over it.

import { Simplex, clamp } from '../../core/noise';
import { BENCHES, CUTTINGS, HEAPS, footings } from '../../sim/rudnogorsk';
import { BUILDING_FOOTPRINT } from './layout';
import { CELL, WORLD_SEED } from './places';
import type { Net } from './west-relief';

/** how far past its edge a piece may reach (m): the crusher's bank runs six metres down, a heap's foot twenty-five out */
const REACH = 16, HEAP_REACH = 34;

/** a line of (x, height, z): how far a spot is from it, and its height beside the spot */
function beside(line: [number, number, number][], x: number, z: number): [number, number] {
  let best = Infinity, y = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, ay, az] = line[k], [bx, by, bz] = line[k + 1], ex = bx - ax, ez = bz - az;
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < best) { best = d; y = ay + (by - ay) * t; }
  }
  return [best, y];
}

/** all of it, into the ground and as much into the ground as it is seen */
export function layRudnik(H: Float32Array, seen: Float32Array | null, net: Net, kept: (i: number) => boolean) {
  const rough = new Simplex(WORLD_SEED + 1951);
  const over = (x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number, was: number) => number) => {
    for (let iz = Math.max(0, Math.floor((z0 - net.z0) / CELL)); iz <= Math.min(net.nz - 1, Math.ceil((z1 - net.z0) / CELL)); iz++)
      for (let ix = Math.max(0, Math.floor((x0 - net.x0) / CELL)); ix <= Math.min(net.nx - 1, Math.ceil((x1 - net.x0) / CELL)); ix++) {
        const i = iz * net.nx + ix;
        if (kept(i)) continue;
        const was = H[i], y = f(net.x0 + ix * CELL, net.z0 + iz * CELL, was);
        if (y === was) continue;
        H[i] = y;
        if (seen) seen[i] += H[i] - was;
      }
  };
  const lineBox = (line: [number, number, number][], r: number) => [Math.min(...line.map((p) => p[0])) - r, Math.min(...line.map((p) => p[2])) - r, Math.max(...line.map((p) => p[0])) + r, Math.max(...line.map((p) => p[2])) + r] as const;
  // (a bank dug by hand is no plane: it bellies in and out a little along its length)
  const uneven = (x: number, z: number) => 1 + 0.3 * rough.noise(x * 0.16, z * 0.16);

  for (const c of CUTTINGS) over(...lineBox(c.line, c.w / 2 + REACH), (x, z, was) => {
    const [d, y] = beside(c.line, x, z), e = Math.max(0, d - c.w / 2) * uneven(x, z);
    return d > c.w / 2 + REACH ? was : clamp(was, y - e * c.fill, y + e * c.cut);
  });
  for (const f of footings(BUILDING_FOOTPRINT)) {
    const c = Math.cos(f.rot), s = Math.sin(f.rot), r = Math.hypot(f.hx, f.hz) + REACH;
    over(f.x - r, f.z - r, f.x + r, f.z + r, (x, z, was) => {
      const dx = x - f.x, dz = z - f.z, lx = dx * c - dz * s, lz = dx * s + dz * c, px = clamp(lx, -f.hx, f.hx), pz = clamp(lz, -f.hz, f.hz), out = Math.hypot(lx - px, lz - pz);
      if (out > REACH) return was;
      const e = Math.max(0, out - f.inner) * uneven(x, z), y = f.y + (f.dx ?? 0) * clamp(dx, -f.hx, f.hx) + (f.dz ?? 0) * clamp(dz, -f.hz, f.hz);
      return clamp(was, y - e * f.fill, y + e * f.cut);
    });
  }
  for (const b of BENCHES) {
    const xs = b.edge.map((p) => p[0]), zs = b.edge.map((p) => p[1]), wall = b.edge.map(([x, z]): [number, number, number] => [x, 0, z]), shut = [...wall, wall[0]];
    over(Math.min(...xs) - 12, Math.min(...zs) - 12, Math.max(...xs) + 12, Math.max(...zs) + 12, (x, z, was) => {
      let inside = false;
      for (let i = 0, j = b.edge.length - 1; i < b.edge.length; j = i++) {
        const [xi, zi] = b.edge[i], [xj, zj] = b.edge[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (!inside) return Math.min(was, b.y + beside(shut, x, z)[0] * uneven(x, z));
      const d = beside(wall, x, z)[0];
      // (the wall's own top lies over it for the four metres in which the net comes up: a hand under it there)
      return d < CELL ? Math.min(was, b.y - 0.15) : d < 2 * CELL + 0.3 ? b.y - 0.06 : b.y;
    });
  }
  for (const h of HEAPS) over(...lineBox(h.line, HEAP_REACH), (x, z, was) => {
    const [d, y] = beside(h.line, x, z), e = Math.max(0, d - h.top / 2);
    // (runnels down its face, where the rain took it)
    const top = y - e * h.lie * (1 + 0.1 * rough.noise(x * 0.3, z * 0.12)) + (d < h.top ? 0.2 * rough.noise(x * 0.5, z * 0.5) : 0);
    return d > HEAP_REACH ? was : Math.max(was, top);
  });
}
