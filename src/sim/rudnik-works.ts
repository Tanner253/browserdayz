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

// ---- THE MINE. The ore came up the shaft under the headframe, ran over the yard to the crusher or over the trestle to the
// south rim, and what was crushed came down the cliff from house to house to the bins at its foot; men went the same
// ways, and down the incline, and through the adit, which comes in at the river to the bottom of the shaft.

/** the ore railway's trestle from rim to rim: where it runs, its two ends, its deck's height and half its width; `rail` the track's own line, off to the west, the footway beside it */
export const TRESTLE = { x: -2066, z0: -491.4, z1: -412.6, y: 14.15, half: 1.9, rail: -2067.1, bents: [-484, -476, -468, -460, -452, -430, -422] };
/** the tipple at its south end, where carts were emptied for the road under it */
export const TIPPLE = { x0: -2063.8, x1: -2050, z0: -403.6, z1: -396.4, y: 14.2 };
/** the plank bridge by the post */
export const BRIDGE = { x: -1964, z0: -488.6, z1: -475.4, y: -2.3, half: 1.1 };
/** the incline by which stores and men went up and down: its line, its two ends and their heights */
export const INCLINE = { x: -1955, z0: -541.6, y0: 14.2, z1: -507.6, y1: -2.55, half: 1.6, rail: -1955.7 };
/** the headframe over the shaft: its middle, the ground there, the height of its first platform and of its head */
export const HEAD = { x: -2036, z: -545, y: 13.4, floor: 13.55, deck: 21.55, top: 33, foot: 3.5, neck: 1.9 };
/** the adit from the river to the shaft's bottom: its line, its mouth, its floor; half its width and its height; half the shaft's; its two side drifts */
export const ADIT = { x: -2036, z0: -510.4, y: -2.5, half: 1.4, tall: 2.7, shaft: 2.1, side: [{ z: -526, way: -1, long: 15 }, { z: -534.6, way: 1, long: 8.5 }], drift: 1.25 } as const;
/** where the shaft and the adit's mouth open the ground, as the terrain's wells take such things */
export const RUDNIK_MOUTHS = [
  { cave: -1, x: HEAD.x, z: HEAD.z, rot: 0, hx: ADIT.shaft, hz: ADIT.shaft, floor: 0 },
  { cave: -1, x: ADIT.x, z: -511.5, rot: 0, hx: 2.2, hz: 1.35, floor: 0 },
];
/** is a point in the adit or the shaft? */
export function inAdit(x: number, y: number, z: number, m = 0) {
  const A = ADIT;
  // (a body is let in a stride before the door: its own width meets the cliff over it before its middle is through)
  if (y < A.y - 1 - m || x < -2056 || x > -2022 || z < -548 || z > A.z0 + m + (m > 0 && Math.abs(x - A.x) < A.half + 0.4 ? 0.8 : 0)) return false;
  if (Math.abs(x - A.x) < A.shaft + m && Math.abs(z - HEAD.z) < A.shaft + m) return y < HEAD.y - 0.1;
  if (y > A.y + A.tall + 0.6 + m) return false;
  if (Math.abs(x - A.x) < A.half + 0.4 + m) return z > HEAD.z;
  return A.side.some((s) => Math.abs(z - s.z) < A.drift + 0.4 + m && (x - A.x) * s.way > 0 && (x - A.x) * s.way < A.half + s.long + 0.4 + m);
}
/** where the infected stand in it */
export const aditSpots = (): P3[] => [[ADIT.x, ADIT.y, -520], [ADIT.x - 12, ADIT.y, ADIT.side[0].z], [ADIT.x + 6, ADIT.y, ADIT.side[1].z], [ADIT.x, ADIT.y, -539]];

/** where things lie in it: the two drifts' ends, by the car that left the rails, at the shaft's foot */
export const aditPlaces = (): P3[] => [[ADIT.x - 14.6, ADIT.y, -525.2], [ADIT.x - 9.2, ADIT.y, -526.8], [ADIT.x + 7.6, ADIT.y, -535.2], [ADIT.x - 0.9, ADIT.y, -530.8], [ADIT.x + 1.5, ADIT.y, -546.4]];

/** the flights of the works: from house to house down the cliff, the barracks' to its gallery, the tipple's to the road */
export const WORKS_FLIGHTS: Flight[] = [
  { top: [-2004.4, 12.88, -542.1], foot: [-2009.7, 8.7, -542.1], w: 1.3, stuff: 'plank', rail: 'right' },
  { top: [-2002.4, 8.98, -530], foot: [-2009.5, 3.3, -530], w: 1.3, stuff: 'plank', rail: 'right' },
  { top: [-2002.4, 3.58, -518.7], foot: [-2004.95, 1.58, -518.7], w: 1.3, stuff: 'plank', rail: 'right' },
  { top: [-1999.9, 3.58, -518.7], foot: [-1994.2, -0.9, -518.7], w: 1.3, stuff: 'plank', rail: 'left' },
  { top: [-1989.3, 16.38, -542.3], foot: [-1994.7, 12.1, -542.3], w: 1.2, stuff: 'plank', rail: 'left' },
  { top: [-2050, 14.2, -395.6], foot: [-2042.6, 8.3, -395.6], w: 1.4, stuff: 'plank', rail: 'right' },
  { top: [-2041.2, 8.3, -395.6], foot: [-2033.8, 2.1, -395.6], w: 1.4, stuff: 'plank', rail: 'right' },
];
/** the floors of boards by its doors and stairs: x0, x1, z0, z1, height */
export const WORKS_DECKS: [number, number, number, number, number][] = [
  [-2004.4, -2002, -543.5, -541.4, 12.88], [-2002.4, -1999.9, -531.5, -529.3, 8.98], [-2002.4, -1999.9, -519.5, -517.9, 3.58], [-2007.4, -2004.95, -519.4, -515.8, 1.58],
  [-2051.7, -2050, -396.5, -394.8, 14.2], [-2042.6, -2041.2, -396.4, -394.8, 8.3],
];

/** between the works' houses, where the way down is a passage no wider than its stair: nothing is thrown out there (a pair of bins stood in it) */
export const inPassages = (x: number, z: number) => x > -2020 && x < -1998 && z > -555 && z < -511;

/** how high the floor of a bench, or of the boards by a door, is at a spot, where there is one: the net's own ground lies lower for the stride and a half behind a bench's wall */
export function benchAt(x: number, z: number) {
  let y = -Infinity;
  for (const [x0, x1, z0, z1, h] of WORKS_DECKS) if (x > x0 - 0.1 && x < x1 + 0.1 && z > z0 - 0.1 && z < z1 + 0.1) y = Math.max(y, h);
  if (x < -2004 || x > -1902 || z < -408 || z > -375) return y;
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

/** a line of rings that covers a long deck */
const rings = (x0: number, z0: number, x1: number, z1: number, r: number): [number, number, number][] => {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / r));
  return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, r]);
};
/** where a body may stand on something of the works: x, z and how far round it, metres (server/world.ts asks) */
export const rudnikStands = (): [number, number, number][] => [
  ...BENCHES.flatMap((b) => b.edge.slice(1).map((p, i): [number, number, number] => [(p[0] + b.edge[i][0]) / 2, (p[1] + b.edge[i][1]) / 2, Math.hypot(p[0] - b.edge[i][0], p[1] - b.edge[i][1]) / 2 + 5])),
  ...[...FLIGHTS, ...WORKS_FLIGHTS].map((f): [number, number, number] => [(f.top[0] + f.foot[0]) / 2, (f.top[2] + f.foot[2]) / 2, 5]),
  ...WORKS_DECKS.map(([x0, x1, z0, z1]): [number, number, number] => [(x0 + x1) / 2, (z0 + z1) / 2, 4]),
  ...rings(TRESTLE.x, TRESTLE.z0 - 2, TRESTLE.x, TRESTLE.z1 + 2, 5), ...rings(TIPPLE.x0, -400, TIPPLE.x1, -400, 7), ...rings(BRIDGE.x, BRIDGE.z0 - 2, BRIDGE.x, BRIDGE.z1 + 2, 4), ...rings(INCLINE.x, INCLINE.z0, INCLINE.x, INCLINE.z1, 5),
  [HEAD.x, HEAD.z, 10], ...rings(-2032, -546.5, -2016, -546.5, 4), [-1997, -573, 6], ...rings(ADIT.x, ADIT.z0, ADIT.x, HEAD.z, 6), ...ADIT.side.flatMap((s) => rings(ADIT.x, s.z, ADIT.x + s.way * s.long, s.z, 6)),
];
