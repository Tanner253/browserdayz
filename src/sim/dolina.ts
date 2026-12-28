// ZELENAYA DOLINA'S YARDS (2026-12-28; the owner: "we should update all the towns and make them more dynamic, this grid
// cell formation can get boring quickly"). Its streets bend and its houses stand each its own way since the same day
// (VILLAGE_STREETS, src/world/worldgen/layout.ts); here is what people had about them: orchards gone wild, kitchen
// gardens dug behind the houses, wood stacked by a door, trees left standing by a gate. Laid as a part of the village,
// the last of the map's towns, so that nothing before it is renumbered. World's measure, but for what stands by a house,
// which is given from that house's middle, across it and back from it.

import type { Town } from './towns';
import type { TownThing } from './zavod';

type P = [number, number];
const AT = { x: 30, z: 10 };
export const DOLINA_YARDS: Town = { name: 'DolinaYards', x: AT.x, z: AT.z, pad: [2, 2], rot: 0, asIs: true, part: 'Zelenaya Dolina' };

/** the houses things are laid by, as the village's plan stands them: middle, turn, half its depth */
const HOUSE: Record<string, [number, number, number, number]> = {
  small1: [-77.2, 10.7, 2.68, 3.25], brick2: [-58.2, 11.7, 2.95, 3.75], small3: [-48, -10.4, -0.14, 3.25], small5: [5.8, 27.9, 3.27, 3.25], brick7: [66.2, 3.6, -0.29, 3.75], small8: [74.4, 38, 2.76, 3.25], small11: [112.3, 43.2, 2.88, 3.25],
  two67: [-10.2, 20.1, 3.13, 3.5], two68: [-27, 22.9, 2.9, 3.5], brick131: [-31, -13.5, -0.27, 3.75], two132: [95.7, 13.7, -0.37, 3.5], brick133: [128.6, 56.1, 2.59, 3.75], small135: [-65.2, 47.2, 1.19, 3.25], two136: [-54.3, 76.6, 3.04, 3.5], two138: [81.3, -33.9, -2.05, 3.5],
};
/** a spot by a house: so far across it (to the right of who looks out of its door is less), so far back from its back wall */
const by = (h: string, across: number, back: number): P => {
  const [x, z, r, d] = HOUSE[h], c = Math.cos(r), s = Math.sin(r), lz = -d - back;
  return [x + across * c + lz * s, z - across * s + lz * c];
};
const die = (a: number, b = 0) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return s - Math.floor(s); };

/** the kitchen gardens: by which house, how far across, how far back its middle is; how wide, how deep; what is left growing in it */
const BEDS: [string, number, number, number, number, 'cabbage' | 'pumpkin'][] = [
  ['small1', -1, 4.4, 5, 4, 'pumpkin'], ['small3', 0.6, 4.6, 5, 4.6, 'cabbage'], ['small5', -0.8, 4.4, 5, 4, 'cabbage'], ['small8', 1, 4.2, 5, 4, 'pumpkin'], ['small11', 0, 4.8, 5.4, 4.6, 'cabbage'],
  ['two67', 1.2, 4.6, 5, 4.4, 'pumpkin'], ['brick131', -1.6, 5, 6, 4.6, 'cabbage'], ['small135', 0, 4.4, 5, 4, 'cabbage'], ['two136', 1, 5, 5.4, 5, 'pumpkin'],
];
/** the same as the ground is painted by: middle, turn, half its width and its depth */
export const GARDENS = BEDS.map(([h, a, b, w, d]) => ({ at: by(h, a, b), rot: HOUSE[h][2], w: w / 2, d: d / 2 }));

/** the orchards: a corner, which way its rows run, rows and trees in a row, how far apart; some long dead and gone */
const ORCHARDS: { at: P; rot: number; rows: number; row: number; apart: number }[] = [
  { at: [-13, 41.5], rot: -0.22, rows: 4, row: 5, apart: 5.6 }, { at: [-15, -40], rot: 0.16, rows: 3, row: 5, apart: 5.8 }, { at: [98, -21], rot: 0.3, rows: 3, row: 4, apart: 5.7 }, { at: [79, 52], rot: -0.12, rows: 3, row: 5, apart: 5.5 },
];
const orchard = ({ at, rot, rows, row, apart }: (typeof ORCHARDS)[number], n: number): [string, number, number, number][] => {
  const out: [string, number, number, number][] = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < rows; i++) for (let k = 0; k < row; k++) {
    const a = die(i * 7 + k, n);
    if (a < 0.2) continue;
    const u = k * apart + 1.5 * (die(k, i + n) - 0.5) + (i % 2) * 1.2, v = i * apart + 1.5 * (die(i + 3, k + n) - 0.5);
    out.push([a < 0.32 ? 'bush_a' : 'oak_a', at[0] + u * c + v * s, at[1] - u * s + v * c, a < 0.32 ? 1 : 0.31 + 0.13 * die(k + 11, i + n)]);
  }
  return out;
};
/** and the trees by the houses and along the lanes: planted by a gate, or come up by themselves where nobody cuts */
const STRAY: [string, number, number, number][] = [
  ['birch_a', -40.6, -4.6, 0.8], ['birch_b', 17.6, -9.4, 0.85], ['ash_a', -0.4, 14.9, 0.5], ['birch_a', 55.4, 22.6, 0.75], ['oak_a', 87.1, 29.4, 0.62], ['birch_b', 108.6, 17.6, 0.8], ['ash_a', -67.6, 2.6, 0.55],
  ['birch_a', -45.4, 24, 0.85], ['birch_b', -34, 48.4, 0.8], ['ash_a', 37.2, 33.8, 0.5], ['birch_a', 40.8, 62.6, 0.75], ['birch_b', 62.6, 50.6, 0.9], ['birch_a', 64, -47.6, 0.85], ['birch_b', 88.6, -47, 0.9], ['ash_a', 57, -56, 0.6], ['birch_a', 84, -66, 0.9], ['birch_b', -71.4, 62, 0.85], ['oak_a', -22, 66.4, 0.55], ['birch_a', 4.6, 73, 0.8], ['birch_b', 72, 66.4, 0.8],
  ['bush_a', -43, 11.6, 1.1], ['bush_b', -17.1, 12.9, 1.2], ['bush_a', 15.6, 20.6, 1], ['bush_b', 53.4, 21.6, 1.1], ['bush_a', 90, 5.2, 1.1], ['bush_b', 103.6, 33.4, 1.2], ['bush_a', 44.4, -13, 1.1], ['bush_b', 62.4, -30.2, 1.2], ['bush_a', -58.8, 57.2, 1.2], ['bush_b', -44.6, 67.4, 1.2], ['bush_a', 9.6, 64.6, 1.1], ['bush_b', 31, 58.4, 1], ['bush_a', -22.4, -24, 1.2], ['bush_b', 32, -25.4, 1.1],
];
export const DOLINA_TREES: [string, number, number, number][] = [...ORCHARDS.flatMap(orchard), ...STRAY].map(([kind, x, z, k]) => [kind, x - AT.x, z - AT.z, k]);

const put = (kind: string, [x, z]: P, rot: number, up?: number): TownThing => ({ kind, x: x - AT.x, z: z - AT.z, rot, ...(up ? { up } : {}) });
/** by a house, turned as it is */
const near = (h: string, kind: string, across: number, back: number, rot = 0) => put(kind, by(h, across, back), HOUSE[h][2] + rot);
export const DOLINA_THINGS: TownThing[] = [
  // (what still grows in the gardens: rows gone patchy)
  ...BEDS.flatMap(([h, a, b, w, d, kind], n) => {
    const out: TownThing[] = [];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) if (die(i * 5 + k, n) > 0.34) out.push(near(h, kind, a - w / 2 + 0.8 + ((w - 1.6) * k) / 3 + 0.3 * (die(k, i + n) - 0.5), b - d / 2 + 0.8 + ((d - 1.6) * i) / 2 + 0.2 * (die(i, k) - 0.5), k * 1.7 + i));
    return out;
  }),
  // (wood by the wall, water under the eaves, what was never cleared away)
  near('small3', 'firewood_stack', -2.6, 0.9, 0.04), near('two67', 'firewood_stack', 2.4, 0.9, -0.05), near('brick131', 'firewood_stack', 3, 0.95, 0.03), near('two136', 'firewood_stack', -2.6, 0.9, 0.06), near('two132', 'firewood_stack', 2.4, 0.9, 0),
  near('small5', 'barrel_03', 4.6, -0.5), near('small8', 'barrel_03', -4.6, -0.4), near('small11', 'barrel_03', 4.6, -0.6), near('small135', 'barrel_03', -4.6, -0.5), near('small1', 'barrel_03', 4.6, -0.6),
  near('brick2', 'timber_stack', 1.4, 2.6, 0.2), near('two138', 'timber_stack', -1, 2.75, -0.1), near('brick7', 'planks', 2, 2.2, 0.4), near('small135', 'planks', 3, 2, 1.2), near('two68', 'old_tyre', -3.4, 1.4), near('brick133', 'old_tyre', 3.6, 1.2), near('brick133', 'junk_heap', -2, 4.4, 0.5),
  // (in the orchards: a ladder left lying, crates for the last crop, a trunk come down)
  put('wooden_crate_01', [-4.6, 46.8], 0.4), put('wooden_crate_01', [-3.4, 47.6], 1.2), put('dead_tree_trunk_02', [3.6, 55.6], 0.7), put('wooden_crate_01', [90.6, 56.4], 0.9), put('dead_tree_trunk', [-9, -32.6], 0.5), put('wooden_crate_01', [106, -12.6], 0.2),
  // (a tractor that got no further than the back lane)
  put('tractor_wreck', [-12.6, 74.4], 1.3),
];
