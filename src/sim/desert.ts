// The desert's places for whoever starts on the coast (2026-10-18), the owner: "we need to add more residential tier 1
// buildings on the road out of the desert to the pass for basics, simple backpacks, melee weapons etc.. flashlights food
// water etc... add a store buildings", and "new t1 and t2 buildings with roads attached in the desert that makes sense.
// we want the most of the desert to be baren but we need a middle ground". Three, each on a road, the rest left bare:
//   Peski     a hamlet by the beach where the main road comes off the coast, with a store: the first step
//   Karavan   a roadhouse halfway to the pass, with a store and a garage: the first step
//   Blokpost  the army's post on the track down to Kalat: the second step
//   Bereg     fishermen's houses on the north coast, up the coast track: the first step
//   Mys       a farmstead on the south coast, where the road round Kalat comes to the beach: the first step
// Pure numbers, the same for the game and the server; each in its own frame (x east, z south of its middle), as the
// towns of src/sim/towns.ts are. Not places apart (src/sim/apart.ts): they are the map's own first and second steps.

import type { SlabRun, Town, TownGround, TownSpot } from './towns';
import type { TownThing } from './zavod';

const PI = Math.PI;

/** by the beach, south of the main road where it leaves the coast; its street a dry wash, the road in from the north at x -10 and on south from the east end */
export const PESKI: Town = { name: 'Peski', x: -3470, z: 70, pad: [62, 42], rot: 0 };
/** north of the main road halfway from Kalat's track to the pass; a walled yard about a well, the road in at its gate from the south at x 0 */
export const KARAVAN: Town = { name: 'Karavan', x: -2905, z: -175, pad: [52, 34], rot: 0 };
/** east of the track down to Kalat; its lane in from the track at the west */
export const BLOKPOST: Town = { name: 'Blokpost', x: -2930, z: 110, pad: [40, 32], rot: 0 };
/** on the north coast at the end of the coast track; a string of houses along the shore, the track in from the south at x -20 */
export const BEREG: Town = { name: 'Bereg', x: -3520, z: -380, pad: [56, 40], rot: 0 };
/** on the south coast at the end of the road round Kalat; houses up a hillock, the road in to its foot from the north at x 20 */
export const MYS: Town = { name: 'Mys', x: -3520, z: 500, pad: [56, 40], rot: 0 };

/**
 * The dig camp of the archaeologists who dug Kalat, on the flat south-west of it by the road round it (2026-10-23, the
 * owner of the desert's plan: "Everything looks good"): the site office, the tents, the finds' and the tools' stores,
 * the generator, the tables the finds are sorted on, and the trench. Its yard in from that road at the south.
 */
export const LAGER: Town = { name: 'Lager', x: -3285, z: 392, pad: [38, 26], rot: -0.1 };

export const DESERT_TOWNS: Town[] = [PESKI, KARAVAN, BLOKPOST, BEREG, MYS];
/**
 * The desert's places since the map was numbered: laid after every other (src/sim/towns.ts LATER_TOWNS), and stocked
 * apart, on top of the map, as Kalat that it dug is (src/sim/apart.ts): of the step, it would take the others' things.
 */
export const DESERT_LATER: Town[] = [LAGER];
/** their loot steps (see westTier) */
export const DESERT_TIERS: Record<string, 1 | 2> = { Peski: 1, Karavan: 1, Blokpost: 2, Bereg: 1, Mys: 1, Lager: 2 };

// (a building north of a lane faces south, rot 0; south of it, north, rot PI)
// (2026-12-28: the four hamlets were one straight lane with square houses down both its sides, four times over. The
// owner: "this grid cell formation can get boring quickly". Each has a plan of its own now, about the roads that come to it.)
const N = 0, S = PI;

const BUILDINGS: Record<string, TownSpot[]> = {
  // (a street that is a dry wash: the houses along its banks, none in line, the store where the road comes down to it)
  Peski: [
    { type: 'store', x: -31, z: -10, rot: N + 0.16 },
    { type: 'house_small', x: 8, z: -5, rot: N - 0.14 },
    { type: 'house_small', x: 28, z: -4, rot: N + 0.24 },
    { type: 'shed', x: 40, z: -14, rot: N - 0.6 },
    { type: 'shanty', x: -39, z: 27, rot: S + 0.28 },
    { type: 'house_small', x: -12, z: 32, rot: S + 0.12 },
    { type: 'hut', x: 11, z: 28, rot: S - 0.1 },
    { type: 'house_small', x: 32, z: 33.5, rot: S - 0.3 },
  ],
  // (a yard walled in against the sand, as such an inn has it: the roadhouse at its head, a well in its middle)
  Karavan: [
    { type: 'tavern', x: -6, z: -20, rot: N + 0.05 },
    { type: 'store', x: -23, z: -5, rot: PI / 2 - 0.08 },
    { type: 'garage', x: 20.5, z: -7, rot: -PI / 2 + 0.12 },
    { type: 'house_small', x: -19, z: 13.5, rot: S - 0.55 },
    { type: 'cabin', x: 16, z: 14, rot: S + 0.5 },
    { type: 'shed', x: 13.5, z: -21.5, rot: N - 0.5 },
  ],
  // (a string along the shore: the houses on the land side, looking over the track to the sea; the net lofts and the boats across from them)
  Bereg: [
    { type: 'shanty', x: -43, z: -15, rot: PI / 2 - 0.16 },
    { type: 'house_small', x: -6, z: -25, rot: -PI / 2 + 0.24 },
    { type: 'house_small', x: -9.5, z: -6, rot: -PI / 2 - 0.1 },
    { type: 'shed', x: -33, z: 5, rot: PI / 2 + 0.3 },
    { type: 'house_small', x: -6, z: 32, rot: -PI / 2 - 0.26 },
    { type: 'hut', x: -11, z: 13, rot: -PI / 2 + 0.08 },
    { type: 'shanty', x: -44, z: 23, rot: PI / 2 + 0.2 },
    { type: 'shed', x: 5, z: -15, rot: -PI / 2 + 0.5 },
  ],
  // (houses up a hillock in two steps, the oldest on its top; the farm's shed and a cabin at its foot, by the road's end)
  Mys: [
    { type: 'house_small', x: -29, z: -4.6, rot: N + 0.35 },
    { type: 'cabin', x: -21, z: 4.4, rot: N - 0.5 },
    { type: 'house_small', x: -16, z: 25.8, rot: S + 0.2 },
    { type: 'shed', x: -21, z: -25.4, rot: N + 0.2 },
    { type: 'shanty', x: 24, z: 23, rot: S + 0.3 },
    { type: 'house_small', x: -2.6, z: -3, rot: PI / 2 - 0.1 },
    { type: 'cabin', x: 38, z: -11, rot: -PI / 2 + 0.4 },
  ],
  Lager: [
    // (the site office to the west, the tents the dig sleeps in about the yard, each pitched where its people liked,
    // 2026-12-28: they stood in a row; the trench to the south-east)
    { type: 'hut', x: -24, z: -13.5, rot: N },
    { type: 'tent', x: -9.4, z: -12.6, rot: N + 0.24 },
    { type: 'tent', x: 2.4, z: -17.2, rot: N - 0.1 },
    { type: 'tent', x: 14.8, z: -11.4, rot: N - 0.52 },
    { type: 'tent', x: 29.4, z: -6.4, rot: -PI / 2 + 0.36 },
  ],
  Blokpost: [
    { type: 'guardpost', x: -30, z: -6, rot: N },
    { type: 'barracks', x: -4, z: -7.5, rot: N },
    { type: 'tower', x: 26, z: -12, rot: N },
    { type: 'garage', x: 8, z: 8.5, rot: S },
  ],
};

const THINGS: Record<string, TownThing[]> = {
  Peski: [
    { kind: 'Barrel_01', x: -24.4, z: -12, rot: 0 }, { kind: 'wooden_crate_01', x: -38, z: -14, rot: 0.4 }, { kind: 'old_tyre', x: 16, z: -8, rot: 0.2 },
    { kind: 'wooden_crate_01', x: -30, z: 34, rot: 1.1 }, { kind: 'Barrel_01', x: 20.4, z: 27, rot: 0 }, { kind: 'covered_car', x: 48, z: -13, rot: PI / 2 - 0.3 },
    // (what the last flood left in the wash, and who drove down it; a plank put over the worst of it)
    { kind: 'dead_tree_trunk', x: -26, z: 12.6, rot: 0.9 }, { kind: 'dead_tree_trunk_02', x: 21.4, z: 12.4, rot: 2.2 }, { kind: 'pirozhok_wreck', x: 4.6, z: 14.8, rot: 1.9 }, { kind: 'old_tyre', x: 9.4, z: 12.4, rot: 1 },
    { kind: 'junk_heap', x: -52, z: 26, rot: 0.7 }, { kind: 'firewood_stack', x: 8.7, z: -9.2, rot: -0.14 }, { kind: 'barrel_03', x: -6.8, z: 33.8, rot: 0 }, { kind: 'planks', x: 24.8, z: 25.4, rot: 0.6 },
  ],
  Karavan: [
    { kind: 'Barrel_01', x: 22, z: 0.6, rot: 0 }, { kind: 'Barrel_01', x: 23.3, z: 1.4, rot: 0 }, { kind: 'old_tyre', x: 14.4, z: -12.6, rot: 0.6 },
    { kind: 'covered_car', x: 10, z: 4.6, rot: 0.4 }, { kind: 'wooden_crate_01', x: -17.6, z: -12, rot: 0.3 }, { kind: 'cardboard_box_01', x: 3, z: -13, rot: 0.2 },
    { kind: 'barrel_03', x: -4.4, z: -4.8, rot: 0 }, { kind: 'pirozhok_wreck', x: 34, z: 4, rot: 0.3 }, { kind: 'old_tyre', x: 14.2, z: -13.8, rot: 1.4 }, { kind: 'junk_heap', x: 21, z: -23, rot: 0.4 }, { kind: 'firewood_stack', x: -16.4, z: -21.6, rot: 0.05 }, { kind: 'wooden_crate_01', x: -36, z: 9, rot: 0.8 },
  ],
  Bereg: [
    { kind: 'Barrel_01', x: -37, z: -23, rot: 0 }, { kind: 'wooden_crate_01', x: -1.6, z: -19.6, rot: 0.6 }, { kind: 'old_tyre', x: -36, z: 32, rot: 0.3 }, { kind: 'wooden_crate_01', x: -34, z: 15.6, rot: 1.2 },
    { kind: 'rowing_boat', x: -47, z: -2, rot: 1.3 }, { kind: 'rowing_boat', x: -45.6, z: 10, rot: 1.8 }, { kind: 'rope_coil_hemp', x: -42.6, z: 6.4, rot: 0.4 }, { kind: 'wooden_crate_01', x: -41.4, z: 5.2, rot: 0.9 }, { kind: 'firewood_stack', x: -5.1, z: -6.4, rot: PI / 2 - 0.1 }, { kind: 'barrel_03', x: -8.4, z: 22, rot: 0 }, { kind: 'dead_tree_trunk', x: -52, z: 5, rot: 0.3 },
  ],
  Mys: [
    { kind: 'Barrel_01', x: 33, z: 19, rot: 0 }, { kind: 'wooden_crate_01', x: 42, z: -6, rot: 0.2 }, { kind: 'cardboard_box_01', x: 15.4, z: 19, rot: 0.9 }, { kind: 'covered_car', x: 45, z: 6, rot: PI / 2 - 0.4 },
    { kind: 'tractor_wreck', x: 38, z: 30, rot: 2.3 }, { kind: 'firewood_stack', x: -30.6, z: -9, rot: 0.35 }, { kind: 'timber_stack', x: 41, z: 18, rot: 0.5 }, { kind: 'barrel_03', x: -21.8, z: 24, rot: 0 }, { kind: 'wooden_crate_01', x: -24.6, z: 7.6, rot: 0.7 },
  ],
  Lager: [
    // the finds' store and the tools' store, end to end with the yard
    { kind: 'container_shell@0', x: -30, z: 7.5, rot: PI / 2 + 0.05 }, { kind: 'container_shell@1', x: -29.6, z: 14, rot: PI / 2 - 0.04 },
    // the generator and its gas by the office, the drums of fuel
    { kind: 'portable_generator', x: -19.5, z: -6.5, rot: 0.3 }, { kind: 'propane_tank', x: -21.2, z: -6.9, rot: 0 }, { kind: 'propane_tank', x: -21.8, z: -5.8, rot: 0 },
    { kind: 'Barrel_01', x: -21, z: 6.5, rot: 0 }, { kind: 'Barrel_01', x: -19.9, z: 7.4, rot: 0 },
    // the tables the finds are sorted on, and what they came up in
    { kind: 'WoodenTable_01', x: 3, z: 1.5, rot: 0.04 }, { kind: 'WoodenTable_01', x: 6.2, z: 1.7, rot: -0.03 },
    { kind: 'cardboard_box_01', x: 0.3, z: 2.4, rot: 0.5 }, { kind: 'wooden_crate_01', x: 9.6, z: 1.2, rot: 0.2 }, { kind: 'wooden_crate_01', x: 9.9, z: 2.6, rot: 1.3 },
    // the fire they eat round
    { kind: 'stone_fire_pit', x: -7, z: 5.5, rot: 0 }, { kind: 'wooden_crate_01', x: -9.4, z: 6.8, rot: 0.7 },
    // the trench's rim: a spade left in the spoil, the ladder down into it, the buckets the spoil goes up in, the
    // crates the day's finds go in; the truck by the tents
    { kind: 'shovel', x: 13.2, z: 11.6, rot: 0.6 }, { kind: 'wooden_crate_01', x: 26.6, z: 9.8, rot: 0.3 },
    { kind: 'wooden_ladder', x: 14.2, z: 15, rot: Math.PI / 2 }, { kind: 'mop_bucket', x: 14.6, z: 10.4, rot: 0.2 }, { kind: 'mop_bucket', x: 24.2, z: 9.4, rot: 1.9 },
    { kind: 'wooden_crate_01', x: 11.4, z: 2.4, rot: 0.8 }, { kind: 'painted_wooden_stool', x: 3.6, z: 3.2, rot: 0.3 }, { kind: 'painted_wooden_stool', x: 6.6, z: 0.2, rot: 2.6 },
    { kind: 'covered_car', x: 31, z: 6, rot: PI / 2 },
    // (the fifth tent came down in a storm: src/sim/camps.ts; its cots carried out, logs by the fire, planks for the trench's walls)
    { kind: 'bed_cot', x: 17.6, z: -18.6, rot: 0.5 }, { kind: 'camping_backpack', x: 19, z: -15.4, rot: 1.4 }, { kind: 'dead_tree_trunk', x: -5, z: 7.4, rot: 0.6 }, { kind: 'dead_tree_trunk_02', x: -8.8, z: 3.6, rot: 1.8 }, { kind: 'planks', x: 28.6, z: 14.4, rot: 1.3 }, { kind: 'WoodenTable_01', x: -15.6, z: 1.8, rot: 0.7 },
  ],
  Blokpost: [
    { kind: 'wooden_military_crate', x: 6, z: -14, rot: 0 }, { kind: 'old_military_crate@0', x: -14, z: -14, rot: 0.1 }, { kind: 'Barrel_01', x: 18, z: 12, rot: 0 },
  ],
};

/** a strip of ground along a line, so far to either side of it at each of its points, as a terrace's outline */
const band = (line: [number, number][], half: number[]): [number, number][] => {
  const side = (s: number) => line.map(([x, z], k): [number, number] => {
    const [ax, az] = line[Math.max(0, k - 1)], [bx, bz] = line[Math.min(line.length - 1, k + 1)], L = Math.hypot(bx - ax, bz - az);
    return [x - (s * half[k] * (bz - az)) / L, z + (s * half[k] * (bx - ax)) / L];
  });
  return [...side(1), ...side(-1).reverse()];
};
/** the dry wash that is Peski's street */
const WASH: [number, number][] = [[-84, -10], [-58, -3], [-38, 5.4], [-20, 14.6], [-2, 16.6], [14, 13], [27, 14], [40, 19.6], [58, 25.6], [80, 27]];
/** the wall about Karavan's yard: some of its slabs carried off, some fallen; its gate where the road comes in */
export const KARAVAN_WALL: SlabRun[] = [
  { a: [-6, 22.4], b: [-30, 22], gone: [2] }, { a: [-30, 22], b: [-29, -27], gone: [5, 6, 7], down: [5] }, { a: [-29, -27], b: [26, -28], gone: [15, 16], down: [16] }, { a: [26, -28], b: [27, 20], gone: [10], down: [10] }, { a: [27, 20], b: [5.6, 22.8] },
];
/** the well in the middle of it (src/sim/wells.ts) */
export const KARAVAN_WELL = { x: -1.4, z: -3, rot: 0.3 };

const GROUND: Record<string, TownGround> = {
  // (each lane through the end of the roads that come to it: src/world/worldgen/west-plan.ts)
  // (Peski's wash comes off the land and goes on to the sea past both ends of its street; where the road south fords it, it is shallower)
  Peski: {
    yards: [], lanes: [{ line: [[-60, -16], [-42, -2], [-24, -1], [-10, 0], [8, 2.6], [26, 3.4], [40, 1.4], [52, 0]], w: 4.2 }, { line: WASH, w: 3, dark: true }, { line: [[-8, 1], [-7, 14], [-11, 27]], w: 1.8, dark: true }, { line: [[27, 4], [23, 13], [31, 28]], w: 1.8, dark: true }, { line: [[-28, 0], [-31, 10], [-37, 18]], w: 1.8, dark: true }],
    terraces: [{ poly: band(WASH.slice(0, 7), [4, 3, 4.6, 3.6, 5, 3.4, 4]), h: -1.7, out: 4.4 }, { poly: band(WASH.slice(6), [4, 4, 3.4, 4]), h: -0.36, out: 4.4 }],
  },
  Karavan: { yards: [], lanes: [{ line: [[0, 10], [0, 36]], w: 5 }, { line: [[0, 10], [-1, 0], [-3, -9]], w: 15, dark: true }, { line: [[-10, 3], [-20, 4.4], [-30, 4], [-50, 9]], w: 2.4, dark: true }, { line: [[8, 4], [17, 2.6]], w: 4, dark: true }], mounds: [[-42, -20, 13, 1.2, 2], [42, -22, 14, 1.3, 2]] },
  Blokpost: { yards: [[-20, -16, 14, 16]], lanes: [{ line: [[-46, 0], [32, 0]], w: 4 }] },
  Bereg: {
    yards: [], lanes: [{ line: [[-24, 44], [-22.4, 20], [-20, 0], [-19.4, -14], [-23, -28], [-32, -40]], w: 4 }, { line: [[-20, -5], [-13, -6]], w: 1.8, dark: true }, { line: [[-22, -24], [-10, -24.4]], w: 1.8, dark: true }, { line: [[-23, 31], [-10, 31]], w: 1.8, dark: true }, { line: [[-21, 0], [-38, 1], [-60, -2]], w: 2.4, dark: true }, { line: [[-23, 20], [-35, 21]], w: 2, dark: true }],
    mounds: [[20, 8, 15, 1.7, 3], [34, -20, 17, 2, 3], [16, 34, 11, 1.2, 2], [46, 24, 13, 1.4, 2]],
  },
  // (the hillock in two steps, each level enough to stand a house on; one path winds up it, another goes straight up its east side)
  Mys: {
    yards: [], lanes: [{ line: [[20, 0], [32, 4], [44, -2], [56, 2]], w: 4.2 }, { line: [[20, 0], [11, 9], [3, 17], [-6, 19.6], [-26, 21.6], [-42, 14], [-45.6, 0], [-41, -4], [-33, 1.6], [-26, 0]], w: 2.4, dark: true }, { line: [[19, 0], [8, -1.6], [2, -2.6]], w: 1.8, dark: true }, { line: [[23, 2], [23, 14]], w: 3, dark: true }, { line: [[-45, -4], [-38, -20], [-24, -22.6]], w: 1.6, dark: true }],
    terraces: [{ poly: [[-50, -22], [-30, -31], [-8, -27], [2, -10], [3, 12], [-8, 30], [-30, 32.6], [-49, 18]], h: 1.7, out: 5 }, { poly: [[-36, -9], [-27, -14], [-17, -10], [-14, 2], [-18, 10], [-28, 13], [-36, 6]], h: 3.4, out: 6.5 }],
    mounds: [[46, 30, 10, 0.9, 2]],
  },
  // (the yard; the track in to it trodden down the bank from the road round Kalat, the ground as it is, no road's bed:
  // the road is 4 m over the camp's flat and 30 m off, too steep for one; lamps down it, as each town has; the trench,
  // a hollow a man's height deep, and the spoil dug out of it heaped beside it)
  Lager: {
    yards: [], lanes: [{ line: [[-6, 56], [-4, 26], [-3, 6]], w: 4 }, { line: [[-3, 8], [-9, 2.6], [-16, -1], [-22, -6]], w: 4.6, dark: true }, { line: [[-7, 5], [2, 1], [9, 1.6], [13, 6]], w: 6, dark: true }, { line: [[-24, 8], [-14, 4], [-3, 6]], w: 3.6, dark: true }, { line: [[2, 0], [1.6, -6], [2.2, -12]], w: 2, dark: true }, { line: [[8, 0], [17, -3.4], [25, -4.6]], w: 2.6, dark: true }], mounds: [[31.5, 19.5, 4.5, 0.9, 1], [30, 11.5, 3.5, 0.6, 0.6]],
    // (the trench: dug square, a man's chest deep, its walls straight)
    terraces: [{ poly: [[13, 11], [26, 10.4], [26.6, 20.6], [13.6, 21.2]], h: -1.5, out: 0.9 }],
  },
};

export const desertBuildings = (t: Town): TownSpot[] => BUILDINGS[t.name] ?? [];
export const desertThings = (t: Town): TownThing[] => THINGS[t.name] ?? [];
export const desertGround = (t: Town): TownGround | null => GROUND[t.name] ?? null;
