// OUTCROPS on the open sand of the desert (2026-12-27, the owner's pictures of what the desert should be: "we want the
// game to look as good or ideally better than this"): where a bed of the canyon's rock comes up through the sand it lies
// broken, a ridge of boulders as long as a house or a barn, great ones piled along its back and small ones run out from
// its foot; and here and there a dozen by themselves. Between the buttes there was nothing but sand for a quarter of a
// kilometre: nothing for the eye, and nothing to lie behind.
// By hashes of its own and after everything else, so that nothing laid before it is moved or renumbered.

import { hash2 } from '../../core/noise';
import type { Instance } from './types';

/** the boulders, each with how high and how long one is at its own size, metres */
const KINDS: [id: string, high: number, long: number][] = [['namaqualand_boulder_03', 1.45, 3], ['namaqualand_boulder_04', 1.85, 2.5], ['namaqualand_boulder_02', 0.8, 2.5], ['namaqualand_boulder_05', 0.5, 1.35]];
/** one square of so many metres a side has a ridge in so many of a hundred, and a dozen by themselves in so many more */
const EVERY = 104, RIDGE = 0.3, DOZEN = 0.62;
/** how far inside the desert's box a boulder stays: the greatest are some eight metres long */
const EDGE = 4;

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
    const x = gx + (0.2 + 0.6 * h(1)) * EVERY, z = gz + (0.2 + 0.6 * h(2)) * EVERY, ridge = h(0) < RIDGE;
    if (h(0) > DOZEN || !g.open(x, z, ridge ? 22 : 14) || g.slope(x, z) > 0.4) continue;
    const way = h(3) * Math.PI, c = Math.cos(way), s = Math.sin(way);
    const long = ridge ? 9 + 9 * h(4) : 3 + 4 * h(4), wide = ridge ? 3.2 + 2 * h(5) : 2 + h(5), big = ridge ? 1.9 + 0.9 * h(6) : 0.9 + 0.7 * h(6);
    const put = (px: number, pz: number, size: number, kind: number, turn: number, up: number) => {
      // (the last row of squares runs over the desert's edge, which to the south is the world's: 140 boulders stood off it)
      if (px < x0 + EDGE || px > x1 - EDGE || pz < z0 + EDGE || pz > z1 - EDGE || !g.open(px, pz, 5) || g.slope(px, pz) > 0.7) return;
      // (set down into the sand by a share of itself, more on a slope: they came up through it. No deeper than 0.55 m here: past
      // 0.6 a rock is not laid to the slope as it is drawn, src/world/seat.ts, and fourteen hung with a foot in the air)
      out.push({ kind: KINDS[kind][0], x: px, y: g.height(px, pz) + up - Math.min(0.55, KINDS[kind][1] * size * (0.14 + 0.45 * g.slope(px, pz))), z: pz, rot: turn * Math.PI * 2, scale: size });
    };
    const r = (k: number, n: number) => hash2(Math.round(gx * 3) + k * 31 + n, Math.round(gz * 3) - k * 17, seed + 223);
    // its back: great ones set along it, shoulder to shoulder, each a pace or so off the line and turned its own way
    let t = -long;
    for (let k = 0; t < long && k < 24; k++) {
      const mid = 1 - (t / long) ** 2, size = big * (0.5 + 0.5 * mid) * (0.78 + 0.44 * r(k, 1)), kind = r(k, 2) < 0.55 ? 0 : 1, off = (r(k, 3) - 0.5) * wide * mid;
      put(x + t * c - off * s, z + t * s + off * c, size, kind, r(k, 4), 0);
      // (and in the thick of a ridge one lies on its shoulders, bedded down between it and the next: those are drawn a
      // third in the ground, and at 0.62 of their height one in ten lay on nothing)
      if (ridge && mid > 0.45 && r(k, 5) < 0.6) put(x + (t + size * 0.9) * c - off * 0.5 * s, z + (t + size * 0.9) * s + off * 0.5 * c, size * 0.72, 2, r(k, 6), KINDS[kind][1] * size * 0.48);
      t += KINDS[kind][2] * size * (0.52 + 0.25 * r(k, 7));
    }
    // its foot: what has come off it, large by the ridge and small further out
    const many = ridge ? 14 + Math.floor(10 * h(7)) : 5 + Math.floor(5 * h(7));
    for (let k = 40; k < 40 + many; k++) {
      const u = (r(k, 1) * 2 - 1) * 1.15, side = r(k, 2) < 0.5 ? -1 : 1, away = r(k, 3) ** 1.6, off = side * (wide * 0.55 * Math.sqrt(Math.max(0.1, 1 - u * u * 0.7)) + away * (ridge ? 9 : 5));
      put(x + u * long * c - off * s, z + u * long * s + off * c, Math.max(0.35, big * (0.62 - 0.5 * away) * (0.7 + 0.6 * r(k, 4))), r(k, 5) < 0.5 ? 2 : r(k, 5) < 0.8 ? 3 : 0, r(k, 6), 0);
    }
  }
  return out;
}
