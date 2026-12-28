// THE INCLINE (уклон) from the river to the north rim, by which props, sleepers and men went up and down on a rope: a
// ramp of timber that leaves the cliff's edge by its notch and stands on bents over the foot, with a skip half way up it
// where the winch stopped, and another that got away. And the narrow track that ties the foot of the works together:
// into the adit, under the bins, to the incline's foot; and the rim's own, from the trestle to the crusher and out to the heaps.

import { ADIT, INCLINE, TRESTLE } from '../../sim/rudnik-works';
import { CUTTINGS } from '../../sim/rudnogorsk';
import { hang } from './signs';
import { mix, type Kit, type P3 } from './timber';
import { postDown } from './trestle';

type Ground = (x: number, z: number) => number;

/** a mine car of plate on four wheels about `c` (on the rails' tops), running along `d`, tipped by `over` radians to its side; `ore`: heaped */
export function skip(k: Kit, c: P3, d: P3, o: { ore?: boolean; over?: number } = {}) {
  const l = Math.hypot(...d), f: P3 = [d[0] / l, d[1] / l, d[2] / l], h = Math.hypot(f[0], f[2]) || 1, s0: P3 = [f[2] / h, 0, -f[0] / h], u0: P3 = [f[1] * s0[2] - f[2] * s0[1], f[2] * s0[0] - f[0] * s0[2], f[0] * s0[1] - f[1] * s0[0]];
  const co = Math.cos(o.over ?? 0), si = Math.sin(o.over ?? 0), s: P3 = [s0[0] * co + u0[0] * si, s0[1] * co + u0[1] * si, s0[2] * co + u0[2] * si], u: P3 = [u0[0] * co - s0[0] * si, u0[1] * co - s0[1] * si, u0[2] * co - s0[2] * si];
  const T = (a: number, y: number, b: number): P3 => [c[0] + f[0] * a + u[0] * y + s[0] * b, c[1] + f[1] * a + u[1] * y + s[1] * b, c[2] + f[2] * a + u[2] * y + s[2] * b];
  // (the tub: wider at its lip than at its floor)
  const lo: P3[] = [T(-0.72, 0.42, -0.36), T(0.72, 0.42, -0.36), T(0.72, 0.42, 0.36), T(-0.72, 0.42, 0.36)], hi: P3[] = [T(-0.92, 1.2, -0.56), T(0.92, 1.2, -0.56), T(0.92, 1.2, 0.56), T(-0.92, 1.2, 0.56)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face('rust', lo[i], hi[i], hi[j], lo[j], { both: true }); k.beam('rust', hi[i], hi[j], 0.07, 0.07, { up: u }); k.beam('rust', lo[i], hi[i], 0.05, 0.05); }
  k.face('rust', lo[0], lo[1], lo[2], lo[3], { both: true });
  if (o.ore) { const top = T(0.05, 1.42, 0.04), rim = hi.map((p) => mix(p, T(0, 1.1, 0), 0.06)); for (let i = 0; i < 4; i++) k.face('rock', rim[i], top, top, rim[(i + 1) % 4], { both: true }); }
  for (const b of [-0.3, 0.3]) k.beam('timber', T(-0.95, 0.34, b), T(0.95, 0.34, b), 0.12, 0.14, { up: u });
  for (const a of [-0.45, 0.45]) { k.rod('rail', T(a, 0.19, -0.42), T(a, 0.19, 0.42), 0.03, 5); for (const b of [-0.36, 0.36]) k.wheel('rail', T(a, 0.19, b), s, 0.17, { spokes: 5, rim: 0.05, deep: 0.05 }); }
  k.solid('metal', T(-0.9, 0.75, 0), T(0.9, 0.75, 0), 1.02, 0.95, u);
}

/** track laid on the ground along a few points: rounded at them, the ground's height under every length of it */
export function groundTrack(k: Kit, ground: Ground, pts: [number, number, number?][]) {
  const line: P3[] = [], at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
    for (let j = 0; j < n + (i + 2 === pts.length ? 1 : 0); j++) {
      const t = j / n, c = (w: 0 | 1) => 0.5 * (2 * a[w] + (b[w] - p[w]) * t + (2 * p[w] - 5 * a[w] + 4 * b[w] - q[w]) * t * t + (3 * a[w] - p[w] - 3 * b[w] + q[w]) * t ** 3);
      const x = c(0), z = c(1), said = a[2] !== undefined && b[2] !== undefined ? a[2] + (b[2] - a[2]) * t : null;
      line.push([x, said ?? Math.max(ground(x, z), ground(x + 0.4, z + 0.4) - 0.05, ground(x - 0.4, z - 0.4) - 0.05) + 0.02, z]);
    }
  }
  k.track(line);
  return line;
}

/** the stop at a track's end: two raking posts and a beam of oak */
export function buffer(k: Kit, x: number, y: number, z: number, dx: number, dz: number) {
  const s: [number, number] = [dz, -dx];
  for (const o of [-0.4, 0.4]) k.beam('timber', [x + s[0] * o - dx * 0.1, y - 0.3, z + s[1] * o - dz * 0.1], [x + s[0] * o, y + 0.95, z + s[1] * o], 0.18, 0.18).beam('timber', [x + s[0] * o + dx * 0.9, y - 0.1, z + s[1] * o + dz * 0.9], [x + s[0] * o, y + 0.72, z + s[1] * o], 0.14, 0.14);
  k.beam('timber', [x - s[0] * 0.75, y + 0.66, z - s[1] * 0.75], [x + s[0] * 0.75, y + 0.66, z + s[1] * 0.75], 0.24, 0.28, { solid: true });
}

export function buildIncline(k: Kit, ground: Ground) {
  const N = INCLINE, { x } = N, L = N.z1 - N.z0, at = (t: number, dx = 0, up = 0): P3 => [x + dx, N.y0 + (N.y1 - N.y0) * t + up, N.z0 + L * t], slope: P3 = [0, N.y1 - N.y0, L];
  k.part = 'incline';
  let n = 0;
  for (let i = 0; i < 5; i++) k.deck(at(i / 5), at((i + 1) / 5), N.half * 2, { bearers: false, gone: () => { n = n > 0 ? n - 1 : k.roll() < 0.02 ? 8 : 0; return n === 8; } });
  for (const o of [-1.35, -0.2, 1.35]) k.beam('timber', at(-0.01, o, -0.36), at(1.005, o, -0.3), 0.22, 0.34);
  // the bents, where it is off the ground; the braces between them
  const zs = [-535.2, -531, -526.8, -522.6, -518.4, -514.2, -511];
  let was: [P3, P3] | null = null;
  for (const z of zs) {
    const t = (z - N.z0) / L, [, y] = at(t), g = ground(x, z);
    if (y - g < 0.75) { was = null; continue; }
    k.beam('timber', [x - 1.9, y - 0.62, z], [x + 1.9, y - 0.62, z], 0.28, 0.28);
    const feet = [-1.5, 1.5].map((o) => postDown(k, ground, x + o, y - 0.75, z, 0.26, o * 0.08)) as [P3, P3];
    if (y - g > 2.2) k.beam('timber', [feet[0][0], feet[0][1] + 0.4, z + 0.18], [x + 1.45, y - 1.0, z + 0.18], 0.08, 0.2).beam('timber', [feet[1][0], feet[1][1] + 0.4, z - 0.18], [x - 1.45, y - 1.0, z - 0.18], 0.08, 0.2);
    if (was && y - g > 1.6) for (const s of [0, 1] as const) k.beam('timber', [was[s][0] + (s ? 0.2 : -0.2), was[s][1] + 0.5, was[s][2]], [x + (s ? 1.72 : -1.72), y - 0.9, z], 0.08, 0.2);
    was = feet;
  }
  // the rails, the rope over its rollers, cleats to walk by on the east side of it, a rail to hold
  k.track([at(0, N.rail - x), at(1, N.rail - x)]);
  k.small(() => { for (let t = 0.012; t < 0.99; t += 0.0135) k.beam('timber', at(t, 0.35, 0.02), at(t, 1.45, 0.02), 0.07, 0.05); for (let t = 0.06; t < 1; t += 0.14) k.rod('rust', at(t, N.rail - x - 0.16, 0.1), at(t, N.rail - x + 0.16, 0.1), 0.05, 7); });
  for (const s of [-1, 1]) k.rail([at(0.02, s * (N.half + 0.02)), at(0.985, s * (N.half + 0.02))], { every: 2 });
  // THE CARS: one stopped a third of the way down, props on the next, the rope taut to both
  skip(k, at(0.34, N.rail - x, 0.18), slope, { ore: true });
  skip(k, at(0.40, N.rail - x, 0.18), slope, { ore: true });
  k.beam('rail', at(0.363, N.rail - x, 0.5), at(0.377, N.rail - x, 0.5), 0.05, 0.05);
  const win: P3 = [N.rail, 15.72, -546.6], sheave = at(-0.03, N.rail - x, 1.05);
  k.rod('rail', win, sheave, 0.02, 5).rod('rail', sheave, at(0.318, N.rail - x, 0.62), 0.02, 5).wheel('rust', [sheave[0], sheave[1] - 0.24, sheave[2]], [1, 0, 0], 0.24, { spokes: 5, rim: 0.05 });
  for (const s of [-0.5, 0.5]) k.beam('timber', [N.rail + s, ground(N.rail, sheave[2]) - 0.3, sheave[2]], [N.rail + s, sheave[1] + 0.1, sheave[2]], 0.16, 0.16, { solid: true });
  k.beam('timber', [N.rail - 0.6, sheave[1] - 0.24, sheave[2]], [N.rail + 0.6, sheave[1] - 0.24, sheave[2]], 0.12, 0.12);
  // (and the one that got away, on its side at the foot, its load out of it)
  const g = ground(-1951.8, -504.2);
  skip(k, [-1951.8, g + 0.5, -504.2], [0.7, 0.05, 0.6], { over: 1.75 });
  for (let i = 0; i < 9; i++) { const a = k.roll() * 6.28, r = 0.4 + k.roll() * 1.3, X = -1952.6 + Math.cos(a) * r, Z = -503.6 + Math.sin(a) * r, q = 0.1 + k.roll() * 0.16; k.beam('rock', [X - q, ground(X, Z) + q * 0.3, Z], [X + q, ground(X, Z) + q * 0.5, Z + k.jog(0.2)], q * 1.6, q * 1.4); }
  groundTrack(k, ground, [[N.rail, -546, 14.66], [N.rail, -543.6, 14.62], [N.rail, N.z0, N.y0]]);
  buffer(k, N.rail, ground(N.rail, -502), -502.2, 0, 1);
  hang(k, 'load', [x - 0.1, N.y0 + 2.55, N.z0 - 0.2], Math.PI, 2.1);
  hang(k, 'load', [x - 0.1, N.y1 + 2.75, N.z1 + 0.1], 0, 2.1);
  for (const [y, z] of [[N.y0, N.z0 - 0.2], [N.y1, N.z1 + 0.05]]) { for (const s of [-1.75, 1.75]) k.beam('timber', [x + s, y - 0.6, z], [x + s, y + 3, z], 0.17, 0.17, { solid: true }); k.beam('timber', [x - 1.95, y + 3.05, z], [x + 1.95, y + 3.05, z], 0.2, 0.2); }
}

/** the narrow track of the river's floor and of the rim */
export function buildTracks(k: Kit, ground: Ground) {
  k.part = 'track';
  const A = ADIT;
  groundTrack(k, ground, [[INCLINE.rail, INCLINE.z1, INCLINE.y1], [INCLINE.rail, -505.6, ground(INCLINE.rail, -505.6) + 0.02], [INCLINE.rail, -503, ground(INCLINE.rail, -503) + 0.02]]);
  groundTrack(k, ground, [[INCLINE.rail, -506.4], [-1957.8, -503.4], [-1963, -502.6], [-1974, -504.8], [-1986, -506.6], [-2003, -506.6], [-2019.6, -506.4]]);
  groundTrack(k, ground, [[-1996, -506.6], [-2002, -503.6], [-2007, -499], [-2012.6, -494.4], [-2022, -492.4], [-2030, -493.6], [-2034.8, -497.6], [A.x, -502.4], [A.x, A.z0 + 0.4]]);
  buffer(k, -2020, ground(-2020, -506.4), -506.4, -1, 0);
  // the rim: off the trestle, across the yard, a loop through the headframe's foot, into the crusher
  const ore = CUTTINGS[4].line.map((p): [number, number] => [p[0], p[2]]), rail = TRESTLE.rail - TRESTLE.x;
  k.track([[TRESTLE.rail, TRESTLE.y, TRESTLE.z1 + 0.6], [TRESTLE.rail, TRESTLE.y, TRESTLE.z0 - 0.8]]);
  groundTrack(k, ground, [[TRESTLE.rail, TRESTLE.z0 - 0.8, TRESTLE.y], [TRESTLE.rail, -494, ground(TRESTLE.rail, -494) + 0.03]]);
  groundTrack(k, ground, [[TRESTLE.rail, -494], [TRESTLE.rail, -515], [ore[1][0] + rail, ore[1][1]], ...ore.slice(2, -1), [-2017.2, -551]]);
  // the tailings' to the heap's edge, a car left there tipped
  const waste = CUTTINGS[5].line.map((p): [number, number] => [p[0], p[2]]), end = waste[waste.length - 1];
  groundTrack(k, ground, [[-2020, -551], ...waste, [-1924.4, -541]]);
  buffer(k, -1923.6, ground(-1924, -540) + 0.1, -539.2, 0.42, 0.9);
  skip(k, [end[0] + 1.4, ground(end[0] + 1.4, end[1] + 2.4) + 0.2, end[1] + 2.4], [0.5, 0, 0.86], { ore: true });
}
