// What stands about KAMENKA's streets and yards (2026-12-28): trees, wrecks, barricades, woodpiles, bins, benches, lamps. In the
// town's own measure (src/sim/kamenka-ground.ts); numbers only, the same for the game and the server. What is no model (the
// miners' stone, the stalls, the washing) is made by src/world/kamenka/yard.ts where this says.

import { LOWER, UPPER, type P2, type P3 } from './kamenka-ground';
import { kamPlot } from './kamenka';

export interface KamThing { kind: string; u: number; v: number; turn: number; /** its height over the town's old floor, where it does not stand on the ground */ y?: number; up?: number; far?: number; scale?: number }
const PI = Math.PI, Q = PI / 2;

/** the middle of the square: a coal cart on a stone, to the miners */
export const STONE = { u: -47.3, v: 0.6, base: 0.36, top: 2.46 };
/** the market along the church's wall: each stall's middle, its front toward the square, its cloth */
export const STALLS: { u: number; v: number; cloth: number }[] = [{ u: -60.3, v: 6.6, cloth: 0 }, { u: -60.3, v: 10.1, cloth: 1 }, { u: -60.3, v: -6.1, cloth: 2 }];
/** washing from wall to wall over the yard: how far down it, how high at its west end and its east */
export const LINES: [v: number, west: number, east: number][] = [[-12.4, 4.2, 3.9], [-7.2, 5.1, 4.4], [3.4, 4.0, 4.3], [12.2, 5.0, 4.7], [18.6, 3.9, 4.3], [25.4, 4.8, 4.9]];
/** and from post to post in the gardens */
export const POSTS: [P2, P2][] = [[[21.6, -41], [21.2, -34.8]], [[-22, 41.4], [-21.4, 47]], [[13.4, 62.6], [18.6, 63.4]], [[-46, -29.6], [-46.8, -36]]];
/** the square's four limes, in kerbed beds */
export const LIMES: P2[] = [[-55, 13], [-41.4, 13.2], [-54.4, -12.9], [-42.4, -12.7]];

/** [kind, u, v, how big] */
export const KAM_TREES: [string, number, number, number][] = [
  ...LIMES.map(([u, v], k): [string, number, number, number] => ['ash_a', u, v, 0.5 + 0.05 * k]),
  // the yards' and the gardens'
  ['birch_a', 23.4, -44.6, 0.85], ['birch_b', 22.8, -12.6, 0.8], ['ash_a', 22.6, 30.4, 0.62], ['birch_b', 23.2, 73.6, 0.9], ['birch_a', -24.6, 50.4, 0.75], ['ash_a', -29.4, 62.6, 0.6], ['birch_b', -14.4, -52.2, 0.8],
  ['birch_a', -50.6, -36.4, 0.85], ['birch_b', -47.6, -47, 0.9], ['ash_a', -53, 38.4, 0.65], ['birch_a', -74.6, 13.8, 0.8], ['birch_b', -72.4, -14.4, 0.85], ['ash_a', 36.6, -52.4, 0.55], ['birch_a', 38.4, 61, 0.8],
  ['bush_a', 19.8, -39.4, 1], ['bush_b', 20.6, -27.6, 0.9], ['bush_a', 17.4, 0.8, 0.9], ['bush_b', 15.4, 27.6, 1], ['bush_a', 24.8, 47.6, 0.9], ['bush_a', -21.6, 37, 0.9], ['bush_b', -20.8, 56.6, 1], ['bush_a', -13.6, -31, 0.8],
  ['bush_b', -44.8, -27.6, 0.9], ['bush_a', -63, 22.6, 1], ['bush_b', -62.8, -18.8, 1], ['bush_a', -55.4, 44, 0.9], ['bush_a', 24.6, 6.4, 0.8],
];
/**
 * What of the old town's street is told by how many of its kind come before it on the map: three drums, a fire's ring and
 * two containers. As many of each are laid at the same step of the making of the map (DRESSING in src/world/buildings.ts), in
 * the same order, where the new town has a place for them.
 */
export const KAM_COUNTED: [string, number, number, number?][] = [
  ['Barrel_01', 24.2, -57.4], ['Barrel_01', 15, 41.5], ['container_shell@0', 27, 80, 0.15], ['container_shell@1', 24, -74, Math.PI / 2], ['stone_fire_pit', -51.5, -7.5], ['Barrel_01', -23.4, 44.5],
];

const die = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
/** a spot by a street: so far down it (`v`), so far off its middle (over nought: east), and which way it runs there */
export function beside(line: P3[], v: number, d: number): { u: number; v: number; along: number } {
  let i = 0;
  while (i + 2 < line.length && line[i + 1][1] < v) i++;
  const [a, b] = [line[i], line[i + 1]], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv) || 1, t = (v - a[1]) / (dv || 1);
  return { u: a[0] + du * t + (dv / L) * d, v: v - (du / L) * d, along: Math.atan2(du, dv) };
}

export function kamThings(): KamThing[] {
  const out: KamThing[] = [], put = (kind: string, u: number, v: number, turn = 0, more: Partial<KamThing> = {}) => { out.push({ kind, u, v, turn, ...more }); };
  /** by a house: so far to its right and out from its middle toward its front, turned as it is and `turn` more */
  const by = (type: string, right: number, ahead: number, kind: string, turn = 0, more: Partial<KamThing> = {}) => { const p = kamPlot(type), c = Math.cos(p.turn), s = Math.sin(p.turn); put(kind, p.u + right * c + ahead * s, p.v - right * s + ahead * c, p.turn + turn, more); };
  const junk = (u: number, v: number, n: number) => { const K = ['trashbag', 'cardboard_box_01', 'trashbag', 'old_tyre', 'cardboard_box_01', 'trashbag']; for (let k = 0; k < n; k++) put(K[Math.floor(die(u + k, v) * 5.99)], u + (die(k, u) - 0.5) * 1.9, v + (die(v, k) - 0.5) * 1.9, die(k + u, k + v) * 6.28); };
  const fence = (kind: string, a: P2, b: P2, gone: number[] = []) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.98)), turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let k = 0; k < n; k++) if (!gone.includes(k)) put(kind, a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, turn + (die(k, a[0]) - 0.5) * 0.05); };

  // ---- the square: the cart on its stone, benches, lamps, the market, the van that did not get away
  put('ore_cart', STONE.u, STONE.v, Q, { up: STONE.top + 0.1, scale: 1.15 });
  put('painted_wooden_bench', -47.3, -5, 0, { up: 0.05 }); put('painted_wooden_bench', -47.5, 6.4, PI + 0.05, { up: 0.05 }); put('painted_wooden_bench', -41.8, -2.2, -Q, { up: 0.05 }); put('painted_wooden_bench', -41.6, 3.5, -Q + 0.12, { up: 0.05 });
  for (const [u, v] of [[-58.4, -14], [-58.4, 14.6], [-37.9, -13.6], [-37.9, 14.4]] as P2[]) put('street_lamp_01', u, v, u < -50 ? 0 : PI, { up: 0.03 });
  put('trade_kiosk', -60.4, -11, 0);
  for (const { u, v } of STALLS) { put('painted_wooden_table', u + 0.35, v, Q); put('cardboard_box_01', u - 0.7, v + 0.7, 0.4); put('cardboard_box_01', u + 0.3, v - 0.75, 0.2, { up: 0.99 }); }
  for (const [u, v] of [[-60, 6.9], [-59.75, 7.3], [-60.05, -5.8]] as P2[]) put('pumpkin', u, v, u * 3, { up: 0.98 });
  put('pirozhok_wreck', -42.4, 8.6, 0.55, { up: 0.04 }); put('old_tyre', -44.6, 9.8, 0.3, { up: 0.05 });
  junk(-38.6, -11.2, 4); by('kam_hall', -9.2, 6.8, 'metal_trash_can', 0, { up: 0.03 }); by('kam_hotel', 6.6, 5.9, 'painted_wooden_bench'); by('kam_hotel', -6.6, 5.9, 'painted_wooden_bench');

  // ---- the barricade over the upper street where it leaves the square: the works' lorry run across it, a way left along the houses
  put('zil_wreck', -34.45, 26.7, 0.06, { up: 0.04 });
  put('sandbag_wall', -36.2, 24.4, 0.1, { up: 0.05 }); put('fire_drum', -33.6, 24.2, 0, { up: 0.06 }); put('concrete_road_barrier', -33.2, 29.7, 0.12, { up: 0.05 }); put('concrete_road_barrier', -35.4, 30.2, -0.2, { up: 0.05 });
  put('old_tyre', -32, 24.7, 1, { up: 0.06 }); put('old_tyre', -36.6, 29.2, 2, { up: 0.05 }); put('cardboard_box_01', -34.8, 23.6, 0.7, { up: 0.06 });
  // and what was begun of another at the foot of the climb, a car's width of it open
  for (const [v, d, t] of [[-52.5, -2.1, 0.1], [-51.2, -0.7, -0.3]] as const) { const b = beside(UPPER, v, d); put('concrete_road_barrier', b.u, b.v, b.along + t, { up: 0.06 }); }
  { const b = beside(UPPER, -50.6, 2.2); put('sandbag_wall', b.u, b.v, b.along + 0.1, { up: 0.04 }); }

  // ---- the road: the poles and their wires down its west side as far as the gate, on its east from there
  for (const [v, d] of [[-76, -4.7], [-53.6, -4.2], [-20, -3.75], [5.4, -3.75]] as P2[]) { const b = beside(LOWER, v, d); put('lamp_pole', b.u, b.v, b.along - Q); }
  for (const [v, d] of [[40, 4.4], [64.4, 4.6], [87, 4.7]] as P2[]) { const b = beside(LOWER, v, d); put('lamp_pole', b.u, b.v, b.along + Q); }
  for (const v of [-9, 11.2, 20.4]) put('street_lamp_01', -30.95, v, PI, { up: 0.1 });
  for (const v of [-38, 40]) { const b = beside(UPPER, v, v < 0 ? 3.3 : -3.3); put('street_lamp_01', b.u, b.v, v < 0 ? PI : 0); }
  // on its pavements: benches, bins, what was carried out and left
  const RISE = { up: 0.15 };
  by('kam_lodging', 1.8, 5.35, 'painted_wooden_bench', 0, RISE); by('kam_long', 0.6, 4.8, 'painted_wooden_bench', 0, RISE); by('kam_teacher', -2.4, 4.6, 'painted_wooden_bench', 0, RISE);
  by('kam_grocer', 4.4, 5.2, 'cardboard_box_01', 0.4, RISE); by('kam_canteen', -5.4, 5.4, 'metal_trash_can', 0, RISE); by('kam_corner', 0.2, 5, 'cardboard_box_01', 0.9, RISE);
  by('kam_yellow', -0.6, 4.9, 'trashbag', 0.3, RISE); by('kam_yellow', -1.1, 5, 'trashbag', 1.7, RISE); by('kam_brick', -1.2, 5, 'old_bed_frame', 1.3, RISE);
  by('kam_chemist', 0.6, 5.3, 'utility_box_01', 0, RISE);
  // the gate: whoever held it had sandbags at the foot of it and on its roof
  for (const [r, a, t] of [[-5.6, 5.1, 0.1], [5.7, 5.2, -0.15], [-5.4, -5, 0]] as const) by('kam_gate', r, a, 'sandbag_wall', t);
  { const y = 7.38; by('kam_gate', 5.3, 2.2, 'sandbag_wall', 0, { y }); by('kam_gate', 1.2, -2.3, 'sandbag_wall', 0, { y }); by('kam_gate', 1.6, 1.4, 'painted_wooden_chair_01', 2.4, { y }); by('kam_gate', 0.4, 0.8, 'fire_drum', 0, { y }); }
  // the police's forecourt
  by('kam_police', 4.4, 6.6, 'concrete_road_barrier', 0.1, { up: 0.02 }); by('kam_police', -4.6, 6.4, 'sandbag_wall', 0); by('kam_police', 2.5, 6.6, 'concrete_road_barrier', -0.15);
  // the works': cars, a tractor nobody mended, iron
  by('kam_works', -4.4, 7, 'covered_car', 0.2); by('kam_works', -9.6, 1.5, 'tractor_wreck', 1.9); by('kam_works', 5.1, 5.5, 'old_tyre', 0); by('kam_works', 5.2, 6.2, 'old_tyre', 1); by('kam_works', -4, -6.6, 'timber_stack', Q); by('kam_works', 3.4, -6.2, 'junk_heap', Q);

  // ---- the yards behind the west row, up to the feet of the upper street's houses
  put('firewood_stack', -20.05, 15.6, 0); by('kam_grocer', 3.2, -5.2, 'metal_trash_can', 0); by('kam_arch', -4.6, -5, 'barrel_03', 0); by('kam_arch', -4.0, -5.1, 'barrel_03', 1);
  put('junk_heap', -17.2, -13, 0.4); put('painted_wooden_bench', -20.35, -1.6, Q); put('painted_wooden_table', -18.6, 9.4, 0.1); put('painted_wooden_stool', -19.4, 10.6, 0); junk(-16.4, 29.3, 4); put('wooden_ladder', -20.3, 27, Q);
  by('kam_tailor', -1.4, -5.3, 'firewood_stack', Q); by('kam_lodging', -2.7, -5.9, 'covered_car', Q + 0.1); by('kam_baker', 1.4, -5.3, 'firewood_stack', Q); by('kam_baker', -3.4, -5, 'metal_trash_can', 0);
  by('kam_teacher', 1.2, -5, 'firewood_stack', Q); by('kam_burnt', 2, -5.6, 'junk_heap', 1.2); by('kam_teacher', -3.6, -5.6, 'Television_01', 2);
  // ---- behind the east one, to the hospital's fence
  by('kam_smith', 0.4, -5.6, 'timber_stack', Q); by('kam_brick', 1.2, -5.2, 'firewood_stack', Q); by('kam_chemist', 3, -6.4, 'covered_car', 0.1); by('kam_chemist', -3.6, -5.2, 'metal_trash_can', 0); by('kam_corner', 1, -5.4, 'junk_heap', Q);
  by('kam_photo', -3.4, -5.2, 'firewood_stack', Q); by('kam_canteen', 2.6, -5.5, 'metal_trash_can', 0); by('kam_canteen', 0.3, -5.6, 'metal_trash_can', 0.06); by('kam_canteen', -4.2, -7.4, 'covered_car', 1.2); by('kam_police', 3, -5.9, 'steel_locker', PI); by('kam_long', 0.8, -5, 'firewood_stack', Q);
  fence('fence_grey', [19.2, -30.2], [26.2, -30.6], [2]); fence('fence_white', [19.2, -15.4], [26.2, -15.6], [1]); fence('fence_grey', [12.6, 28.6], [26, 30.6], [3, 4]); fence('fence_grey', [19.6, -41.8], [27, -42.4], [1]);
  // ---- the hill's houses, and the timber ones in their gardens
  by('kam_miner', 1.6, -5.2, 'firewood_stack', Q); by('kam_widow', -2.6, -4.9, 'firewood_stack', Q); by('kam_reading', 2.8, -5.3, 'metal_trash_can', 0); by('kam_wedge', -2.8, -4.9, 'barrel_03', 0); by('kam_miner', -3.8, 5.2, 'painted_wooden_bench', 0);
  fence('fence_white', [-7.7, -84.6], [-7.3, -74.6], [2]); fence('fence_grey', [-7.7, -84.6], [-20, -86], [3]); fence('fence_white', [8.3, -84.6], [8.7, -73.4], [3]); fence('fence_grey', [8.3, -84.6], [21, -85.2], [4]);
  fence('fence_white', [9.2, 69.4], [8.2, 80.4], [2]); fence('fence_grey', [8.2, 80.4], [20, 82.2], [4]);
  fence('fence_grey', [27, -63.4], [40, -61.6], [2]); fence('fence_grey', [40, -61.6], [38.6, -49.6]); fence('fence_white', [38.6, -49.6], [26.6, -51.4], [3]); fence('fence_grey', [25.4, 52.4], [25, 64.6], [1]); fence('fence_white', [25, 64.6], [38, 66.6], [3]); fence('fence_grey', [38, 66.6], [39, 54]);
  put('firewood_stack', 38.1, -56.6, 0.15); put('firewood_stack', 36.8, 57.4, 0.1); put('firewood_stack', -19.4, -79.4, 0.1); put('firewood_stack', 21, 75.4, 0.2); put('firewood_stack', -54.6, 47.8, -0.35); put('firewood_stack', -44.4, 68, -0.6);
  for (let k = 0; k < 9; k++) put('pumpkin', 29.6 + (k % 3) * 1.4, -62.7 + Math.floor(k / 3) * 0.7 + die(k, 4) * 0.3, k);
  put('Barrel_01', 24.4, -62.6, 0); put('covered_car', -44.2, 57.6, -0.4); put('timber_stack', 24.4, 39.4, 0.1); put('log_pile', 24.4, 70.6, 1.2);
  return out;
}
