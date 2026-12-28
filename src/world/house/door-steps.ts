// The stone steps down from a door the ground has fallen away from: straight out from it where there is room, else a
// landing at the door and the flight along the house's own wall. The owner, 2026-12-28, of the wooden house on the wall in
// Kamenka, whose steps ran into the next house: "the stairs end right at the building with no space between them".

import { T } from '../blueprints/types';

/** a step's height and its depth */
export const RISE = 0.24, TREAD = 0.3;
/** the free ground there must be past the last step, metres, and how wide a flight along the wall is, out from it */
const FREE = 1.5, WIDE = 1.15;
/** the first step's top under the door's own */
const FIRST = -0.25;

export interface WayDown {
  /** straight out from the door, or along the wall to the one side or the other */
  way: 'out' | 1 | -1;
  /** how many steps */
  n: number;
  /** is the ground past its foot free */
  free: boolean;
}

/**
 * Which way the steps go, all in the wall's frame: x along it, y from the floor, z out of it.
 * @param a..b the doorway along the wall
 * @param foot how low the ground is right before it
 * @param ground how high the ground is at a spot
 * @param taken does something stand there (another house, a wall)
 */
export function wayDown(a: number, b: number, foot: number, ground: (x: number, z: number) => number, taken: (x: number, z: number) => boolean): WayDown {
  const clear = (x0: number, x1: number, z0: number, z1: number) => {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 0.4)), nz = Math.max(1, Math.ceil((z1 - z0) / 0.4));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (taken(x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz)) return false;
    return true;
  };
  const n = Math.max(1, Math.ceil((FIRST - foot) / RISE)), out = T / 2 + 0.72, x0 = a - 0.22, x1 = b + 0.22;
  if (clear(x0, x1, out, out + n * TREAD + FREE)) return { way: 'out', n, free: true };
  const z0 = T / 2 + 0.15, z1 = T / 2 + WIDE;
  const along = ([1, -1] as const).map((way) => {
    const from = way > 0 ? x1 : x0;
    let k = 0;
    // (as many as it takes to the ground where it ends, which is not the ground before the door)
    for (; k < 40 && FIRST - k * RISE > ground(from + way * (k + 0.5) * TREAD, (z0 + z1) / 2) + 0.05; k++);
    const end = from + way * (k * TREAD + FREE);
    return { way, n: k, free: clear(Math.min(from, end), Math.max(from, end), z0, z1) };
  }).filter((w) => w.free).sort((p, q) => p.n - q.n);
  return along[0] ?? { way: 'out', n, free: false };
}

type Box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => void;
type Rail = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => void;

/** the flight along the wall as stones, each down to the ground, and an iron rail on its open side */
export function alongWall(a: number, b: number, w: WayDown, foot: number, ground: (x: number, z: number) => number, box: Box, rail: Rail) {
  const way = w.way as 1 | -1, x0 = a - 0.22, x1 = b + 0.22, z0 = T / 2 - 0.03, z1 = T / 2 + WIDE, from = way > 0 ? x1 : x0, back = way > 0 ? x0 : x1;
  const low = (x: number) => Math.min(ground(x, z0 + 0.1), ground(x, z1)) - 0.12;
  box(x0, x1, Math.min(foot, low(x0), low(x1)), -0.012, z0, z1);
  for (let k = 0; k < w.n; k++) {
    const p = from + way * k * TREAD, q = p + way * TREAD, top = FIRST - k * RISE;
    box(Math.min(p, q), Math.max(p, q), Math.min(low(p), low(q), top - 0.2), top, z0, z1);
  }
  const zr = z1 - 0.06, end = from + way * (w.n - 0.5) * TREAD;
  rail(back + way * 0.06, z0 + 0.12, back + way * 0.06, zr, 0, 0);
  rail(back + way * 0.06, zr, from, zr, 0, 0);
  if (w.n > 1) rail(from, zr, end, zr, FIRST + RISE * 0.5, FIRST - (w.n - 1) * RISE);
}
