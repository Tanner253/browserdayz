// what is found in the ruins, what burns there and who walks there
// (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import type { Place } from '../bunker';
import { KEEP_LOOT, KEEP_STOOD } from '../ruins-keep';
import { frame, hash, ruinAt, ruinLocal, type Piece, type V3 } from './shapes';
import { ALCAZAR, CURTAIN, GATE, HONEYCOMB, NORTH, SILL, SPUR, houses } from './pieces';
import { ruinGround } from './ground';

// ------------------------------------------------------------------ what is found there, what burns, who walks

/**
 * WHAT IS KEPT HERE, AND ON WHICH STEP OF THE MAP (the owner: "refer to dayz and use common sense"; the rules are
 * the long comment over TYPES in src/sim/economy.ts).
 *
 * Nobody has lived in the town for eight hundred years, so nothing here is a house, a shop, a clinic or a police
 * station, and nothing of theirs lies here. Two sorts of people have been: the ones who dug it (a shed's worth:
 * spades, lamps, gloves, sacks, a stash kit, which is `Farm` and `Industrial`), and the ones who camp in it now
 * because it is a wall with a view (a hunter's leavings, `Hunting`: a knife, a compass, a flask, tins, rifle
 * rounds). DayZ's castles are just that: hunting and farm loot, no barracks, and worth going to for the walls. A
 * ruin there is never a military place, and here only the three high posts are: the keep, the south tower and the
 * block's roof are a rifleman's nests, with what a soldier who held one left (`Military`).
 *
 * The step: a place's step is where it lies on the map, which is the map's to say. What is proposed is 3 for the
 * town (as far out as Kamenka and as dangerous to cross), and 4 for the palace, as the fort on the mountain is: a
 * long walk, one covered way in, and seen from everywhere. On 4 a thing lies wherever it will (the economy leaves
 * kinds out up there), so the kinds matter for the town and are only good sense for the palace.
 */
// (Kalat on the second step, the first town east of the coast: the owner, 2026-10-18: "kalat should be tier 2 loot zavo tier 2, the pass tier 3 pipki tier 3 mokroye tier 3 zalena tier 3 and kamenka tier 4 orlanoy tier 5 (not as dense as bunker, but still top tier loot, player should still want to go to bunker)")
export const RUIN_TIER: Record<Piece, 2 | 3 | 4> = { alcazar: 2, curtain: 2, gate: 2, honeycomb: 2, spur: 2, north: 2, stubA: 2, stubB: 2, stump: 2, keep: 2 };

export type RuinUsage = 'Hunting' | 'Farm' | 'Industrial' | 'Military';

export interface RuinLoot {
  x: number;
  y: number;
  z: number;
  usage: RuinUsage[];
  building: string;
  floor: boolean;
  tier: 2 | 3 | 4;
  /** kept stocked with something to fight with: a gun in the nests, anything in a camp */
  arms?: 'guns' | 'any';
}

const DIG: RuinUsage[] = ['Farm', 'Industrial'], CAMP: RuinUsage[] = ['Hunting'], NEST: RuinUsage[] = ['Military', 'Hunting'];

/** where things lie, in a piece's own measure: [x, z, y, what kind of place, kept armed] */
type Spot = [number, number, number | null, RuinUsage[], ('guns' | 'any')?];

function lootSpots(piece: Piece): Spot[] {
  const A = ALCAZAR, U = A.upper, M = A.middle;
  if (piece === 'alcazar') {
    const S = frame(0, A.south.z, A.south.turn), s = (x: number, z: number, y: number, u: RuinUsage[], arms?: 'guns' | 'any'): Spot => [...S(x, z), y, u, arms];
    return [
      // the nests: the keep's top and its rooms, the block's hall and roof, the south tower
      [3.6, -1.4, 13.1, NEST, 'guns'], [3.9, 2, 13.1, NEST], [2.5, -0.6, 10.6, NEST], [3, 0.4, 7.1, NEST], [3.4, -1, 3.6, NEST], [3, 0.5, SILL, CAMP],
      [3.2, 6.5, SILL, NEST], [4.6, 11, SILL, NEST], [3, 15.4, SILL, CAMP], [3.4, 9, 7.1, NEST, 'guns'], [5.2, 6, 7.1, NEST],
      [3, 52, SILL, CAMP], [3.6, 53, 4.6, NEST], [2.6, 51.4, 9.1, NEST, 'guns'],
      // the walks and the terrace
      [1.3, 30.4, A.walk.west, NEST], [1.2, 45.6, A.walk.west, CAMP], [4.2, 31, SILL, CAMP], [4.4, 44, SILL, DIG],
      s(30, -0.2, A.walk.south, CAMP), s(55, -0.2, A.walk.south, NEST), [A.C[0] + 1.6, A.C[1] + 0.8, SILL, NEST], [A.D[0] + 1.2, A.D[1] - 0.4, SILL, NEST],
      // the church: the camp in it, the gallery, the round end
      s(23.4, -8.5, U + 3.3, CAMP, 'any'), s(22.6, -6, U + 3.3, CAMP), s(30, -7, U, CAMP), s(35, -10.8, U, DIG), s(42, -6.4, U, CAMP), s(46.6, -8.5, U, CAMP), s(18, -8.5, U, DIG),
      // the courts and their rooms
      [12, 24.5, U, DIG], [24, 26, U, CAMP], [42.5, 23.5, U, DIG], [16, 30, U, DIG], [48.6, 26.2, U, CAMP],
      [18.8, 6.2, M, DIG], [33.8, 6.4, M, CAMP], [39.4, 6.2, M, DIG], [47.4, 9.4, M, CAMP], [24, 13, M, DIG], [58.8, 33, M, CAMP], [64, 32.4, M, DIG], [68, 26, M, CAMP],
      // down the cisterns
      [12.2, 9.5, M - 3.5, DIG], [34.5, 21.6, U - 3.5, CAMP], [62.6, 26.2, M - 3.5, DIG],
      // the lower ward: a camp under the wall
      [14, -2, null, CAMP, 'any'], [22, -8, null, CAMP], [30, -4, null, DIG], [36, -1, null, CAMP],
    ];
  }
  if (piece === 'curtain') {
    const C = CURTAIN, W = C.walk;
    return [[17.4, 3, SILL, CAMP, 'any'], [16.2, 2, W, NEST], [53.7, 3, SILL, CAMP], [58.4, -0.2, W, NEST], [28, 0, W, CAMP], [39.6, 0, W, CAMP], [62, 0, W, NEST], [37, 6, SILL, DIG], [36, 10.5, SILL, CAMP], [10, -3, null, DIG], [40, -3, null, DIG], [76, -5, null, DIG]];
  }
  if (piece === 'gate') return [[0, -2, SILL, CAMP, 'any'], [8, -4, SILL, DIG], [12.5, 4, SILL, CAMP], [-18, 2, SILL, DIG], [-4, 5.4, GATE.floor.low + (GATE.floor.turn - GATE.floor.low) * (7 / 14), DIG], [6.5, 5.5, GATE.floor.low, CAMP], [-13, 5, GATE.floor.turn, DIG], [6, 18, GATE.causeway.y, DIG]];
  if (piece === 'honeycomb') {
    // a place in the middle of two rooms in five (not the ones that are full of fallen stone): a spade's work, mostly, and somebody's bed here and there
    return houses().rooms.flatMap(([x0, z0, x1, z1], k): Spot[] => (hash(k, 21, HONEYCOMB.seed) < 0.12 || hash(k, 23, HONEYCOMB.seed) > 0.42 ? [] : [[(x0 + x1) / 2 + 0.3, (z0 + z1) / 2 - 0.2, null, hash(k, 24, HONEYCOMB.seed) < 0.6 ? DIG : CAMP]]));
  }
  if (piece === 'spur') {
    const P = SPUR;
    return [[P.turrets[0], 4, P.top, CAMP], [P.turrets[1], 4, P.top, NEST], [P.turrets[2], 4, P.top, CAMP], [75, 0.4, P.top, NEST, 'any'], [74.6, 0.6, P.plain + SILL, CAMP], [50, 0, P.top, DIG]];
  }
  if (piece === 'north') return [...NORTH.towers.map((x, k): Spot => [x, 2.6, null, k % 2 ? CAMP : DIG]), [90, -2, null, DIG], [118, -2, null, DIG]];
  if (piece === 'keep') return KEEP_LOOT.map(([x, z, y, kind, arms]): Spot => [x, z, y, kind === 'dig' ? DIG : kind === 'camp' ? CAMP : NEST, arms]);
  return [[0, piece === 'stump' ? 0 : 1.6, null, piece === 'stump' ? CAMP : DIG]];
}

/** the height of the ground at a spot of the world, for whoever stands a thing on it: the world's own, where there is one; else what the piece assumes */
export type GroundAt = (wx: number, wz: number) => number;

const assumed = (piece: Piece, p: Place): GroundAt => (wx, wz) => {
  const [x, z] = ruinLocal(p, wx, 0, wz);
  return p.y + ruinGround(piece, x, z).y;
};

/**
 * Every place a thing can lie in a piece, as places in the world. The same on the server and in every game: it is
 * all in the plan. A place on a floor of the piece lies on that floor; one on the ground lies on the ground as it
 * is (`ground`), wherever the map has put it.
 */
export function ruinLoot(piece: Piece, p: Place, ground: GroundAt = assumed(piece, p)): RuinLoot[] {
  return lootSpots(piece).map(([lx, lz, ly, usage, arms]) => {
    const [x, , z] = ruinAt(p, lx, lz), y = ly === null ? ground(x, z) : p.y + ly;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return { x: r(x), y: r(y + 0.02), z: r(z), usage, building: `ruins_${piece}`, floor: true, tier: RUIN_TIER[piece], ...(arms ? { arms } : {}) };
  });
}

/**
 * what stands in a piece off the shelf: [what, x, z, y (null: on the ground as it is), which way it is turned]. (Out of
 * the ways through and off the flights, 2026-10-19: a case stood before the keep's door, a crate before the end
 * tower's inside it and one under the curtain's stair, a big crate across the block's door, the shovel in a wall.)
 */
function stood(piece: Piece): [string, number, number, number | null, number][] {
  const A = ALCAZAR, U = A.upper, M = A.middle;
  if (piece === 'alcazar') {
    const S = frame(0, A.south.z, A.south.turn);
    return [
      // the hall of the block: what was carried in and stacked
      ['wooden_military_crate', 5.7, 5.6, SILL, 0], ['wooden_crate_01', 4.2, 5.3, SILL, 0.3], ['crate_big', 6.0, 16.2, SILL, 1.5],
      // the block's roof and the keep's top: something to kneel behind
      ['wooden_crate_01', 2.6, 8, 7.1, 1.3], ['old_military_crate', 5, 12, 7.1, 0.2], ['weapons_case', 3.2, -1.9, 13.1, 0.4], ['wooden_crate_01', 2.2, -0.6, 13.1, 0.9],
      // the camp in the church, out of the wind, and the one under the wall of the lower ward
      ['stone_fire_pit', ...S(31.5, -8.2), U + 0.19, 0], ['wooden_crate_01', ...S(29.4, -6.6), U, 0.8], ['wooden_crate_01', ...S(23, -10), U + 3.3, 0.4],
      ['stone_fire_pit', 15.5, -4, null, 0], ['wooden_crate_01', 13, -6.4, null, 1.1], ['shovel', 29, -3, null, 0.6],
      // the courts: the diggers' boxes
      ['wooden_crate_01', 11.5, 26, U, 0.2], ['crate_big', 43, 21.6, U, 0], ['wooden_crate_01', 34, 5.2, M, 1.4], ['wooden_crate_01', 59, 34.4, M, 0.5], ['stone_fire_pit', 66, 23, M + 0.19, 0],
      ['old_military_crate', 3, 53.2, 4.6, 0.3], ['wooden_crate_01', 4.6, 40, SILL, 1.6],
    ];
  }
  if (piece === 'curtain') return [['stone_fire_pit', 30, -5.5, null, 0], ['wooden_crate_01', 17.6, 3.3, SILL, 0.3], ['wooden_crate_01', 38.6, 8, SILL, 1], ['wooden_crate_01', 40.4, 0.1, CURTAIN.walk, 0.1]];
  if (piece === 'gate') return [['stone_fire_pit', 2, -3.5, SILL + 0.19, 0], ['wooden_crate_01', -1, -4.6, SILL, 0.6], ['wooden_crate_01', 9, 6, GATE.floor.low, 0.7], ['crate_big', -18, -3, SILL, 0.2]];
  if (piece === 'honeycomb') return [['stone_fire_pit', 9, 9.4, null, 0], ['wooden_crate_01', 26, 22, null, 0.4], ['shovel', 12.5, 23.8, null, 1.2], ['wooden_crate_01', 30.5, 5.5, null, 1.2], ['wooden_crate_01', 6, 27, null, 2.1]];
  if (piece === 'spur') return [['wooden_crate_01', 43, 4.2, SPUR.top, 0.3], ['wooden_crate_01', 73.6, 1.4, SPUR.plain + SILL, 0.5], ['stone_fire_pit', 75, -0.2, SPUR.top + 0.19, 0]];
  if (piece === 'north') return [['stone_fire_pit', 42, 2.8, null, 0], ['wooden_crate_01', 22, 2.6, null, 0.3]];
  if (piece === 'keep') return KEEP_STOOD;
  return [];
}

/** What stands in a piece off the shelf, as the world's own list of such things has them: crates and cases are searched, a fire pit can be lit. */
export function ruinProps(piece: Piece, p: Place, ground: GroundAt = assumed(piece, p)): { kind: string; x: number; y: number; z: number; rot: number; scale: number; far?: number }[] {
  return stood(piece).map(([kind, lx, lz, ly, rot]) => {
    const [x, y, z] = ruinAt(p, lx, lz, ly ?? 0);
    return { kind, x, y: ly === null ? ground(x, z) + (kind === 'stone_fire_pit' ? 0.19 : 0) : y, z, rot: p.rot + rot, scale: 1, far: kind === 'stone_fire_pit' ? 140 : 90 };
  });
}

/** Where a piece's fires are, as places in the world: what lights it at night, when somebody has lit them. */
export function ruinFires(piece: Piece, p: Place, ground: GroundAt = assumed(piece, p)): V3[] {
  return ruinProps(piece, p, ground).filter((q) => q.kind === 'stone_fire_pit').map((q) => [q.x, q.y, q.z]);
}

/**
 * Where the infected of a piece live. They have the open ground and the low places: the houses, the foot of the
 * north wall, the lower ward, the east court, the moat under the gate. They do not have the towers, the walks or
 * the church: those are for whoever holds the place and whoever comes to take it.
 */
export function ruinHomes(piece: Piece, p: Place): { x: number; z: number; r: number; n: number; inside?: V3[] }[] {
  const at = (x: number, z: number, r: number, n: number, pts?: V3[]) => ({ x: ruinAt(p, x, z)[0], z: ruinAt(p, x, z)[2], r, n, ...(pts ? { inside: pts.map(([a, b, c]) => ruinAt(p, a, c, b)) } : {}) });
  const A = ALCAZAR;
  if (piece === 'alcazar') return [at(24, -8, 12, 3), at(30, 10, 10, 3, [[22, A.middle, 12], [28, A.middle, 8], [42, A.middle, 14], [36, A.middle, 12]]), at(62, 24, 8, 2, [[58, A.middle, 22], [66, A.middle, 28], [60, A.middle, 36]])];
  if (piece === 'honeycomb') return [at(HONEYCOMB.w / 2, HONEYCOMB.d / 2, 18, 5)];
  if (piece === 'gate') return [at(6, 16, 9, 2)];
  if (piece === 'north') return [at(34, -6, 20, 3)];
  if (piece === 'curtain') return [at(40, -14, 16, 2)];
  if (piece === 'spur') return [at(48, -9, 14, 2)];
  return [];
}
