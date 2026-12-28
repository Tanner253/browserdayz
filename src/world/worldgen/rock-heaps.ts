// HEAPS OF ROCK on the open sand of the desert (2026-12-27, the owner's pictures of what the desert should be: "we want
// the game to look as good or ideally better than this"): where a bed of the canyon's rock comes up through the sand it
// lies broken, a dozen boulders in a line, great ones in the middle and small ones run out from the ends. Between the
// buttes there was nothing but sand for a quarter of a kilometre: nothing for the eye, and nothing to lie behind.
// By hashes of its own and after everything else, so that nothing laid before it is moved or renumbered.

import { hash2 } from '../../core/noise';
import type { Instance } from './types';

const KINDS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05'];
/** one square of so many metres a side has a heap in so many of a hundred */
const EVERY = 88, SHARE = 0.62;

export interface HeapGround {
  /** the box of the desert: west, east, north, south */
  box: [number, number, number, number];
  height(x: number, z: number): number;
  slope(x: number, z: number): number;
  /** open sand, with nothing of anybody's within so many metres */
  open(x: number, z: number, pad: number): boolean;
}

export function rockHeaps(seed: number, g: HeapGround): Instance[] {
  const out: Instance[] = [], [x0, x1, z0, z1] = g.box;
  for (let gz = z0; gz < z1; gz += EVERY) for (let gx = x0; gx < x1; gx += EVERY) {
    const h = (k: number) => hash2(Math.round(gx) + k * 7, Math.round(gz) - k * 13, seed + 211);
    const x = gx + (0.15 + 0.7 * h(1)) * EVERY, z = gz + (0.15 + 0.7 * h(2)) * EVERY;
    if (h(0) > SHARE || !g.open(x, z, 16) || g.slope(x, z) > 0.4) continue;
    const way = h(3) * Math.PI, c = Math.cos(way), s = Math.sin(way), long = 3.5 + 8 * h(4) ** 2, big = 1.15 + 1.1 * h(5), many = 6 + Math.floor(9 * h(6));
    for (let k = 0; k < many; k++) {
      const r = (n: number) => hash2(Math.round(gx * 3) + k * 31 + n, Math.round(gz * 3) - k * 17, seed + 223);
      // (thick in the middle: two throws added, and the far ends the small ones')
      const t = r(1) + r(2) - 1, u = (r(3) + r(4) - 1) * (1 - 0.6 * Math.abs(t));
      const px = x + (t * c - u * 0.42 * s) * long, pz = z + (t * s + u * 0.42 * c) * long;
      if (!g.open(px, pz, 4) || g.slope(px, pz) > 0.7) continue;
      const size = Math.max(0.32, big * (1 - 0.72 * Math.min(1, Math.hypot(t, u * 0.6) * 1.35)) * (0.7 + 0.55 * r(5)));
      // (set down into the sand by a seventh of itself, more on a slope: they came up through it)
      const y = g.height(px, pz) - size * (0.16 + 0.5 * g.slope(px, pz));
      out.push({ kind: KINDS[Math.floor(r(6) * 3.999)], x: px, y, z: pz, rot: r(7) * Math.PI * 2, scale: size });
    }
  }
  return out;
}
