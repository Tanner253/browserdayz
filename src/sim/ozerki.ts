// Ozerki, the fishing village on a lake in the north woods (2026-10-16, new): where its houses, piers and what lies
// about them stand. Pure numbers, the same for the game and the server; in Ozerki's own frame (x east, z south of its
// middle): the lake to the north, its shore along z = SHORE, a lane along z = LANE with the houses scattered between
// the two and one across the lane, their yards running down to the water.
//
// How it is meant to be fought: the boathouse at the end of the long pier is the rich room with one way out (thirty
// metres of bare boards), the two short piers the only cover along an open shore; the watch tower on the hill
// behind the lane covers all three; the houses are quiet looting for whoever came in from the woods.

import type { Town, TownGround, TownSpot } from './towns';
import type { TownThing } from './zavod';
import { SECTION, type WalkRun } from './walkways';

const PI = Math.PI;

/**
 * Where it is planned (plan v5, as the world's lane put it): on the main road between the trader and the loop, its
 * lake (about 220 by 140 m, its water 0.7 m under the bank) north of its shore line, between the road and the river
 * valley's south rim.
 */
export const OZERKI: Town = { name: 'Ozerki', x: -1250, z: -120, pad: [70, 60], rot: 0 };

/** the water's edge and the lane, along z */
export const SHORE = -10;
const LANE = 30;
/**
 * How high the piers' decks stand over the pad (the bank where they leave it): a step up from it, no more (at 0.9 m
 * nobody could climb on). On the lake, the water should lie about 0.7 m under the bank and a metre under the decks.
 */
export const DECK = 0.35;
/** the piers: where along the shore each leaves it, how many 3 m sections it runs out, and whether the boathouse stands at its end */
export const PIERS: { x: number; n: number; house?: boolean }[] = [{ x: -38, n: 5 }, { x: 0, n: 10, house: true }, { x: 34, n: 4 }];
/**
 * The houses: they stood in one row along the lane, all square to it. Since 2026-12-28 each where its people wanted it (the
 * owner, of the towns: "make them more dynamic, this grid cell formation can get boring quickly"): by the lane, down
 * by the water, one across the road at the foot of the hill.
 */
const HOUSES: ['izba' | 'izba_two', number, number, number][] = [
  ['izba', -53, 12, 0.42], ['izba_two', -25, 17, -0.14], ['izba', -17, 42.4, PI + 0.26], ['izba', 12.6, 10.4, -0.36], ['izba_two', 46, 17.6, 0.24],
];
export function ozerkiBuildings(): TownSpot[] {
  const long = PIERS.find((p) => p.house)!, end = SHORE - long.n * SECTION.step;
  return [
    ...HOUSES.map(([type, x, z, rot]): TownSpot => ({ type, x, z, rot })),
    // the smokehouse down by the water, its door to the east pier
    { type: 'smokehouse', x: 24, z: SHORE + 5, rot: PI / 2 },
    // the boathouse over the lake at the end of the long pier, its front (its door) to the pier
    { type: 'boathouse', x: long.x, z: end - 3, rot: 0, up: DECK },
    // the watch tower on the hill behind the lane
    { type: 'tower', x: -6, z: 54, rot: PI },
  ];
}

/** the piers as runs of the pier kit's walkway (src/sim/walkways.ts): each from the shore out north over the water, through a gateway, old posts in the water beside it */
export const OZERKI_WALKS: WalkRun[] = PIERS.map((p) => ({ a: [p.x, SHORE], b: [p.x, SHORE - p.n * SECTION.step], deck: DECK, gate: true, posts: true }));

export function ozerkiThings(): TownThing[] {
  const out: TownThing[] = [];
  // the yards behind the houses, down to the water: what a fisherman leaves about
  for (const [x, z, rot] of [[-48.8, -3.5, 0], [-27.4, 2.6, 0.7], [-4.6, -3, 0.2], [19.4, -1.6, 0.9], [44, 4.4, 0.4]]) out.push({ kind: 'Barrel_01', x, z, rot: 0 }, { kind: 'wooden_crate_01', x: x - 3.6 - rot, z: z - 1.4 + 2 * rot, rot: 0.3 + rot });
  // (their boats drawn up on the bank, bottom up or not; the wood for the winter; a net's ropes)
  out.push(
    { kind: 'old_tyre', x: -30.6, z: -5.4, rot: 0.2 }, { kind: 'rowing_boat', x: -31, z: -6.4, rot: 0.3 }, { kind: 'rowing_boat', x: 9, z: -5.4, rot: -0.5 }, { kind: 'rowing_boat', x: 44.6, z: -5.8, rot: 0.14 }, { kind: 'rope_coil_hemp', x: 6.4, z: -4, rot: 0.6 },
    { kind: 'firewood_stack', x: -54.7, z: 8.2, rot: 0.42 }, { kind: 'firewood_stack', x: -24.3, z: 12, rot: -0.14 }, { kind: 'firewood_stack', x: 14.1, z: 6.5, rot: -0.36 }, { kind: 'dead_tree_trunk', x: 56, z: -1, rot: 1.2 },
  );
  // on the piers' decks
  out.push(
    { kind: 'wooden_crate_01', x: 0.6, z: SHORE - 9, rot: 0.2, up: DECK }, { kind: 'Barrel_01', x: -0.5, z: SHORE - 20, rot: 0, up: DECK },
    { kind: 'wooden_crate_01', x: -37.4, z: SHORE - 12, rot: 1.4, up: DECK },
    { kind: 'covered_car', x: 58, z: LANE + 1, rot: PI / 2 - 0.1 },
  );
  return out;
}

/** the lane, the shore's shingle, the paths down to the piers */
export const OZERKI_GROUND: TownGround = {
  yards: [[-66, SHORE - 2, 66, SHORE + 2.5]],
  lanes: [
    { line: [[-80, LANE], [80, LANE]], w: 5 },
    // (down to each pier by the houses near it, up to the watch tower by the one across the road; and along the water)
    { line: [[-42, LANE - 2], [-44, 18], [-40.6, 4], [PIERS[0].x, SHORE]], w: 2.2 }, { line: [[-4, LANE - 2], [2, 17], [-2, 4], [PIERS[1].x, SHORE]], w: 2.2 }, { line: [[36, LANE - 2], [33.6, 16], [37, 2], [PIERS[2].x, SHORE]], w: 2.2 },
    { line: [[-10, LANE + 2], [-9, 41], [-6, 50]], w: 2 }, { line: [[-52, 1], [-40, 3], [-20, -1], [-2, 3], [16, 0], [36, 3]], w: 1.6, dark: true }, { line: [[2, 17], [9, 14.6]], w: 1.6, dark: true },
  ],
};

/** birches and bushes left by the houses, down to the water: kind, where, how big */
export const OZERKI_TREES: [string, number, number, number][] = [
  ['birch_a', -62, 20, 0.95], ['birch_b', -60, 3, 0.85], ['birch_a', -34, 10, 0.8], ['ash_a', -9, 21.6, 0.5], ['birch_b', 22, 20, 0.9], ['birch_a', 30, 8, 0.75], ['birch_b', 58, 12, 0.95], ['birch_a', -28, 44, 0.9], ['birch_b', 8, 44, 0.85], ['oak_a', 28, 42, 0.6], ['birch_a', 44, 48, 0.95],
  ['bush_a', -46, 22, 1.1], ['bush_b', -14, 5, 1.2], ['bush_a', 25, 3.4, 1.1], ['bush_b', 54, 23, 1.1], ['bush_a', -25, 36.6, 1], ['bush_b', 3, 37.4, 1.1],
];
