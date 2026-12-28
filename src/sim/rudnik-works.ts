// WHAT IS BUILT OF STONE, TIMBER AND IRON IN RUDNOGORSK (src/sim/rudnogorsk.ts), as numbers: the benches' stairs and
// gangways, and where a body may stand on any of it, for the server. Drawn and made solid by src/world/rudnik/.

import { BENCHES, type Bench } from './rudnogorsk';

export type P3 = [number, number, number];
/** a flight of stairs, from the middle of its top step's edge to its foot */
export interface Flight { top: P3; foot: P3; w: number; stuff: 'stone' | 'plank'; rail: 'both' | 'left' | 'right' | 'none' }

/** where a bench's edge runs at x, on its side to the river */
export function lipZ(b: Bench, x: number) {
  let best = Infinity;
  for (let i = 0; i + 1 < b.edge.length; i++) {
    const [ax, az] = b.edge[i], [bx, bz] = b.edge[i + 1];
    if (ax !== bx && (x - ax) * (x - bx) <= 0) best = Math.min(best, az + ((bz - az) * (x - ax)) / (bx - ax));
  }
  return best;
}

const [B1, L1, B2, B2E, L2, L2E] = BENCHES, FLOOR = -2.7;
/** straight down off a bench's edge */
const off = (b: Bench, x: number, to: number, run: number, w: number, stuff: Flight['stuff'], rail: Flight['rail'] = 'both'): Flight => {
  const z = lipZ(b, x);
  return { top: [x, b.y, z - 0.06], foot: [x, to, z - 0.06 - run], w, stuff, rail };
};
/** along the foot of a bench's wall, up to a landing beside its edge */
const along = (b: Bench, x0: number, x1: number, from: number): Flight => {
  const z = Math.min(lipZ(b, x0), lipZ(b, x1)) - 0.95;
  return { top: [x1, b.y, z], foot: [x0, from, z], w: 1.25, stuff: 'plank', rail: x1 > x0 ? 'left' : 'right' };
};
/** the ways down the south bank: one in the west, by the office, one in the east, each broken at every bench, so that nobody runs it in one */
export const FLIGHTS: Flight[] = [
  off(B1, -1981, FLOOR, 1.9, 2.2, 'stone', 'none'), off(L1, -1981.2, B1.y, 4.1, 1.5, 'plank'), along(B2, -1976.4, -1971.6, L1.y), off(L2, -1971.4, B2.y, 3.9, 1.6, 'plank'),
  off(B1, -1936, FLOOR, 1.9, 2.2, 'stone', 'none'), off(L1, -1935.6, B1.y, 4.1, 1.5, 'plank'), along(B2, -1946.6, -1941.8, L1.y), off(L2, -1940.6, B2.y, 3.9, 1.6, 'plank'),
  // (between the upper bench's two heights, and the ledge's over it)
  { top: [-1936.9, B2E.y, -386.6], foot: [-1939, B2.y, -386.6], w: 1.8, stuff: 'stone', rail: 'none' }, { top: [-1936.9, L2E.y, -378.7], foot: [-1939.2, L2.y, -378.7], w: 1.6, stuff: 'stone', rail: 'none' },
];
/** the landings beside a bench's edge at the head of the flights along its wall: x0, x1, z0, z1, height */
export const LANDINGS: [number, number, number, number, number][] = [2, 6].map((i) => {
  const f = FLIGHTS[i];
  return [f.top[0] - 0.02, f.top[0] + 1.4, f.top[2] - 0.63, f.top[2] + 1.35, f.top[1]];
});

/** how high the floor of a bench is at a spot, where there is one: the net's own ground lies lower for the stride and a half behind its wall */
export function benchAt(x: number, z: number) {
  let y = -Infinity;
  if (x < -2004 || x > -1902 || z < -408 || z > -376) return y;
  for (const b of BENCHES) {
    let inside = false;
    for (let i = 0, j = b.edge.length - 1; i < b.edge.length; j = i++) {
      const [xi, zi] = b.edge[i], [xj, zj] = b.edge[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) y = Math.max(y, b.y);
  }
  return y;
}

/** where a body may stand on something of the works: x, z and how far round it, metres (server/world.ts asks) */
export const rudnikStands = (): [number, number, number][] => [
  ...BENCHES.flatMap((b) => b.edge.slice(1).map((p, i): [number, number, number] => [(p[0] + b.edge[i][0]) / 2, (p[1] + b.edge[i][1]) / 2, Math.hypot(p[0] - b.edge[i][0], p[1] - b.edge[i][1]) / 2 + 5])),
  ...FLIGHTS.map((f): [number, number, number] => [(f.top[0] + f.foot[0]) / 2, (f.top[2] + f.foot[2]) / 2, 4]),
];
