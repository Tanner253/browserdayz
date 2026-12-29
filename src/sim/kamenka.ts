// KAMENKA'S HOUSES (2026-12-28): where each stands on its two streets (src/sim/kamenka-ground.ts), in rows wall to wall, as
// the streets bend. Numbers only, the same for the game and the server. What each is inside: src/world/kamenka/.
//
// The first of them stand in the list where the old town's twenty-six stood (`IN_PLACE`), so that no building, place or
// door elsewhere on the map has another number; the rest come after every building there is.

import { KAM_SIZE, type KamType } from './kamenka-sizes';
import { KAM, SQUARE_Y, TERRACE, kamGround, kamToWorld, type P2 } from './kamenka-ground';

export interface KamPlot {
  type: string;
  /** its middle, in the town's measure, and its turn there (its front toward (sin, cos)) */
  u: number; v: number; turn: number;
  /** its floor over the town's old one */
  floor: number;
  /** how far its foundation goes down */
  under: number;
  arms?: number;
  w: number; d: number;
}

/** a storey of these houses with the floor over it: two of them are the height between the yards and the square */
export const STOREY = SQUARE_Y / 2;

/**
 * A row of houses wall to wall: from where its first front begins, the way it runs (nought is straight down the street),
 * and which side of the street it is on. Each house: which, how far its front stands back, and how much is left before it.
 */
interface Row { from: P2; head: number; side: 'w' | 'e'; houses: [KamType, number?, number?][]; /** floors of the street are so many storeys up in them: their own lowest is in the yard */ down?: number; floor?: number }
const JOINT = 0.05;
const ROWS: Row[] = [
  // the road, its west side
  { from: [-1.6, -50.4], head: 0.05, side: 'w', houses: [['kam_tailor'], ['kam_lodging', 0.5]] },
  { from: [-0.3, -30.2], head: -0.12, side: 'w', houses: [['kam_baker']] },
  { from: [-2.4, -15.2], head: -0.215, side: 'w', houses: [['kam_grocer'], ['kam_arch', 0.25]] },
  { from: [-7.4, 7.0], head: -0.16, side: 'w', houses: [['kam_yellow', 0.2], ['kam_flat']] },
  { from: [-11.2, 37.6], head: 0.05, side: 'w', houses: [['kam_teacher'], ['kam_burnt', 0.6]] },
  // and its east
  { from: [7.6, -63], head: 0.15, side: 'e', houses: [['kam_works', 3.6], ['kam_smith']] },
  { from: [10.4, -37.2], head: -0.08, side: 'e', houses: [['kam_brick']] },
  { from: [10.0, -27.2], head: -0.18, side: 'e', houses: [['kam_chemist'], ['kam_corner', 0.3]] },
  { from: [4.5, 3.8], head: -0.2, side: 'e', houses: [['kam_photo'], ['kam_canteen', 0.4]] },
  { from: [-0.6, 37.8], head: 0.06, side: 'e', houses: [['kam_police', 2.4], ['kam_long', 0.7, 0.4]] },
  // the upper street: the four with their feet in the yards, either side of the alley down
  { from: [-29.8, -15.5], head: 0, side: 'e', down: 2, floor: 0.25, houses: [['kam_step_a'], ['kam_step_b']] },
  { from: [-29.8, 8.9], head: 0, side: 'e', down: 2, floor: 0.25, houses: [['kam_step_c'], ['kam_step_d']] },
  { from: [-22.9, -39.4], head: -0.37, side: 'e', houses: [['kam_wedge']] },
  { from: [-29.4, -46.6], head: -0.36, side: 'w', houses: [['kam_miner'], ['kam_widow', 0.7]] },
  { from: [-36.9, 34.6], head: 0.3, side: 'w', houses: [['kam_reading', 0.8]] },
];

const plots: KamPlot[] = [];
/** the ground at a house's door and the lowest under it: its floor a hand over the one, its foundation past the other */
function seated(type: string, w: number, d: number, u: number, v: number, turn: number, o: { floor?: number; arms?: number; step?: number } = {}): KamPlot {
  const c = Math.cos(turn), s = Math.sin(turn), at = (x: number, z: number) => kamGround(u + x * c + z * s, v - x * s + z * c, 0);
  const floor = o.floor ?? Math.max(at(0, d / 2 + 0.8), at(-w * 0.4, d / 2 + 0.8) - 0.1, at(w * 0.4, d / 2 + 0.8) - 0.1) + (o.step ?? 0.2);
  let low = 1e9;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) low = Math.min(low, at((i / 4) * (w / 2 + 0.6), (j / 4) * (d / 2 + 0.6)));
  return { type, u, v, turn, floor, under: Math.max(0.9, floor - low + 0.6), w, d, ...(o.arms ? { arms: o.arms } : {}) };
}
for (const r of ROWS) {
  const along: P2 = [Math.sin(r.head), Math.cos(r.head)], front: P2 = r.side === 'w' ? [Math.cos(r.head), -Math.sin(r.head)] : [-Math.cos(r.head), Math.sin(r.head)], turn = r.head + (r.side === 'w' ? Math.PI / 2 : -Math.PI / 2);
  let t = 0;
  for (const [type, set = 0, before = 0] of r.houses) {
    const [w, d] = KAM_SIZE[type];
    t += before;
    const u = r.from[0] + along[0] * (t + w / 2) - front[0] * (d / 2 + set), v = r.from[1] + along[1] * (t + w / 2) - front[1] * (d / 2 + set);
    plots.push(seated(type, w, d, u, v, turn, { floor: r.floor, ...(type === 'kam_police' ? { arms: 1 } : {}) }));
    t += w + JOINT;
  }
}
/** and those that stand by themselves: the gate over the road, the square's, the church and its belfry */
const LONE: [KamType, number, number, number, { floor?: number }?][] = [
  // (its floor is the road's own bed: the road runs through it)
  ['kam_gate', -5.7, 32.2, 0.1, { floor: -0.14 }],
  ['kam_hotel', -49.2, -21.4, 0], ['kam_hall', -48.4, 23.2, Math.PI],
  ['kam_belfry', -69.6, 0, Math.PI / 2, { floor: TERRACE.y + 0.25 }], ['kam_nave', -78.65, 0, 0, { floor: TERRACE.y + 0.25 }],
];
for (const [type, u, v, turn, o] of LONE) plots.push(seated(type, KAM_SIZE[type][0], KAM_SIZE[type][1], u, v, turn, o));
/** and the timber houses at the town's edges, of the kinds the other towns' are */
const OLD: [string, number, number, number, number, number, number?][] = [
  ['izba', 8, 6.5, -13.4, -79.6, Math.PI / 2 - 0.1], ['izba_two', 9, 8, 14.6, -79, -Math.PI / 2 + 0.05], ['izba', 8, 6.5, 15.5, 74.5, -Math.PI / 2 + 0.2],
  ['izba_two', 9, 8, -49.2, 48.4, Math.PI / 2 + 0.35, 0.06], ['izba', 8, 6.5, -38.5, 65.5, Math.PI / 2 + 0.6],
  // (and out in the gardens behind the road's east side)
  ['izba', 8, 6.5, 33, -57, 0.15], ['izba_two', 9, 8, 31, 58, Math.PI - 0.2],
];
for (const [type, w, d, u, v, turn, step] of OLD) plots.push(seated(type, w, d, u, v, turn, { step }));

/** the hospital's sheds and barn, which were of the old town's buildings, stay where they were in the list */
export const STAYS = ['shed_113', 'shed_114', 'barn_115'];
/** how many of the old town's plots are filled by the new one's: all but those three */
export const IN_PLACE = 23;
export const KAM_PLOTS: readonly KamPlot[] = plots;
export const kamPlot = (type: string) => plots.find((p) => p.type === type)!;

/**
 * Boards laid from one house to the next over what is between them, each from (u, v, height) to (u, v, height), so wide: from
 * the upper street through a house, over the roofs and the gate to the canteen and the police; and over the yard to the
 * roofs of the grocer's. `of`: whose roofs, for the gap in the wall round each (src/world/kamenka/plans.ts).
 * A straight board cannot lie flat on the higher of two roofs: its low end lies on the one, and it rests on the other's outer
 * edge and reaches a foot past it, a little up in the air. They ran down through the higher roof and out of the wall under it
 * (the owner's note 43, 2026-12-28: "planks clip through floors").
 */
export interface Plank { a: [number, number, number]; b: [number, number, number]; w: number; of: KamType[] }
export const PLANKS: Plank[] = [
  { a: [-20.75, 22.6, 5.885], b: [-18.89, 22.6, 6.378], w: 0.85, of: ['kam_flat'] },
  { a: [-11.95, 26.3, 6.285], b: [-9.127, 28.993, 7.504], w: 0.8, of: ['kam_flat', 'kam_gate'] },
  { a: [0.678, 28.054, 7.522], b: [1.997, 24.757, 6.235], w: 0.8, of: ['kam_gate', 'kam_canteen'] },
  { a: [1.826, 34.921, 7.514], b: [2.9, 38.5, 6.245], w: 0.8, of: ['kam_gate', 'kam_police'] },
  { a: [-20.75, 0.32, 5.885], b: [-14.86, 0.109, 6.417], w: 0.95, of: ['kam_arch'] },
  { a: [-7.6, -6.6, 6.135], b: [-7.801, -5.123, 6.462], w: 1, of: ['kam_grocer', 'kam_arch'] },
];
/** where the wall round a house's roof is open for them: which side, from and to along it */
export function openings(type: KamType) {
  const p = kamPlot(type), out: { side: 'front' | 'back' | 'left' | 'right'; a: number; b: number }[] = [], c = Math.cos(p.turn), s = Math.sin(p.turn);
  const local = (u: number, v: number): P2 => [(u - p.u) * c - (v - p.v) * s, (u - p.u) * s + (v - p.v) * c], hw = p.w / 2, hd = p.d / 2, inside = ([x, z]: P2) => Math.abs(x) < hw && Math.abs(z) < hd;
  for (const q of PLANKS) if (q.of.includes(type)) {
    // (along it from the end that is over the house to where it leaves it)
    const A = local(q.a[0], q.a[1]), B = local(q.b[0], q.b[1]), [i, o] = inside(A) ? [A, B] : [B, A], dx = o[0] - i[0], dz = o[1] - i[1];
    const tx = dx > 0 ? (hw - i[0]) / dx : dx < 0 ? (-hw - i[0]) / dx : 9, tz = dz > 0 ? (hd - i[1]) / dz : dz < 0 ? (-hd - i[1]) / dz : 9, L = Math.hypot(dx, dz);
    const across = tx < tz, m = across ? i[1] + dz * tx : i[0] + dx * tz, half = (q.w / 2) * (L / Math.abs(across ? dx : dz)) + 0.22;
    out.push({ side: across ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'front' : 'back', a: m - half, b: m + half });
  }
  return out;
}

/** a plot as the world has it: `floorY` the height of the town's old floor */
export function placedPlot(p: KamPlot, n: number, floorY: number) {
  const [x, z] = kamToWorld(p.u, p.v);
  return { id: `${p.type}_${n}`, type: p.type, x, z, rot: KAM.rot + p.turn, floorY: floorY + p.floor, seed: 7300 + n * 41, under: p.under, ...(p.arms ? { arms: p.arms } : {}) };
}
/** how far outside a house's walls a spot of the town is (under nought: in it), and which house */
export function houseAt(u: number, v: number): { off: number; p: KamPlot } {
  let off = 1e9, at = plots[0];
  for (const p of plots) {
    const du = u - p.u, dv = v - p.v, c = Math.cos(p.turn), s = Math.sin(p.turn), o = Math.max(Math.abs(du * c - dv * s) - p.w / 2, Math.abs(du * s + dv * c) - p.d / 2);
    if (o < off) off = o, (at = p);
  }
  return { off, p: at };
}
