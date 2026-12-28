// THE EMPTY VALLEY, between Lipki and the west road (2026-12-28; the owner's note in the game: "would be nice to add more
// map features less open space around here like cabin in the woods etc a cave in the mountain etc... we should add some
// character to the world here"; their yes on the plan, marketing/zona-plan-new-places.jpg). Six places, each with a
// reason of its own to go: an old mine driven into the scarp, the crop duster that came down in the meadow, the hut in
// the thick of the wood, the fire tower on the rim, the waterfall and its ponds, the ruined chapel. One foot path winds
// between them, off the road and down.
//
// Where they are, and what stands there (src/sim/outposts.ts lays them as it lays its own); their ground is cut by
// src/world/worldgen/valley.ts, and what no model is (the mine's rock, the fall, the tower, the crosses) built by
// src/world/valley/. Pure numbers, the same for the game and the server. In the world's own measure: x east, z south.

import type { Town, TownSpot } from './towns';
import type { TownThing } from './zavod';
import { CAVE_MARGIN, caveAt, caveDark, caveMouths, galleries, type Pass } from './pass';

export type P = [number, number];
const PI = Math.PI, Q = PI / 2;

// ---- THE FALL: the gully's lip high in the scarp, a ledge half way, the plunge pool in its bowl; the brook off it
export const FALL = {
  name: 'Vodopad',
  /** the plunge pool's middle, how far its water reaches, its height; the ledge the water lands on; the lip it comes over */
  x: -721, z: 446, r: 7, pool: 31, ledge: 42.5, lip: 60.6,
  /**
   * where each of its two leaps leaves the rock, and the strands it comes down in between the noses of rock at its lip:
   * how far off the middle each, how wide, how fast it leaves; and the scramble up the bowl's west side to the ledge */
  leaps: [{ z: 464.6, y: 60.6, strands: [[-0.35, 2.7, 2.1], [2.55, 1.3, 1.75], [-3, 0.95, 1.6]] }, { z: 458.2, y: 42.85, strands: [[0.6, 3.1, 1.9], [-2.75, 1.8, 1.65], [3.5, 0.9, 1.5]] }] as { z: number; y: number; strands: [number, number, number][] }[], climb: [[-732.5, 440.5], [-732, 446], [-730.4, 451], [-727.4, 457]] as P[],
};
export const GULLY: { line: P[]; width: [number, number] } = { line: [[-711.6, 508], [-713, 502], [-710, 492], [-713, 482], [-718, 473], [-720.5, 468.5], [-721, 465.4]], width: [3, 7.4] };
export const POND = { at: [-770, 377] as P, level: 8, deep: 2.6 };
export const MERE = { at: [-960, 405] as P, level: 0.1, deep: 1.9 };
export const BROOK: { line: P[]; width: [number, number] } = { line: [[-721, 441], [-725, 433], [-732, 426], [-735, 417], [-742, 410], [-751, 405], [-757, 398], [-763, 392], [-767, 385]], width: [3.2, 3.8] };
export const OUTLET: { line: P[]; width: [number, number] } = { line: [[-778, 385], [-786, 390], [-797, 389], [-812, 386], [-824, 390], [-838, 398], [-852, 399], [-866, 399], [-880, 393], [-893, 390], [-906, 393], [-917, 389], [-932, 391], [-944, 398], [-953, 403]], width: [3, 3.6] };

// ---- THE MINE, in the scarp's foot, looking north over the valley
export const ADIT = {
  name: "Shtol'nya", x: -790, y: 18.4,
  /** the upright face it is driven into; the yard cut before it, its half width */
  face: 437, yard: { z0: 425, half: 5.4 },
  /** the tip the waste was run out onto, from the yard to its nose, half its width, how far it bends (east) */
  tip: { z1: 409, half: 2.6, bend: 5 },
};

// ---- THE CROP DUSTER: down out of the north-west, through the tops of the wood, along the meadow
export const CRASH = {
  name: 'Kukuruznik',
  /** the furrow, from where it touched to where it lies */
  scar: [[-657, 351], [-648, 363], [-638, 376.5], [-629, 388], [-622, 396]] as P[], long: 57.6,
  /** where it lies, and which way its nose came round to */
  at: { x: -619.5, z: 398.5, rot: 0.28 },
  /** what it cleared of trees on its way: each a round of the wood */
  clear: [[-619, 398, 11], [-664, 341, 5], [-671, 331, 4.5], [-679, 319, 4], [-687, 307, 3.5], [-652, 330, 5]] as [number, number, number][],
};

export const CABIN = {
  name: "Zimov'ye", level: { x: -735, z: 327, rx: 6.5, rz: 5.5, y: 15.2, out: 7, rot: 0.15 },
  worn: [[-735.5, 331.5, 4.5, 1], [-742, 331, 3.4, 1], [-729, 331, 3, 1]] as [number, number, number, number][],
};
export const CHAPEL = {
  name: 'Chasovnya', level: { x: -801, z: 281, rx: 6, rz: 4.6, y: 10.4, out: 9, rot: 0.2 },
  worn: [[-807.5, 282, 3, 1]] as [number, number, number, number][],
  /** the graves: where, their turn, how high the cross on each stands and how far it leans (0: none left) */
  graves: [[-796.4, 288.4, 0.15, 1.5, 0.1], [-793.6, 285.9, 0.05, 1.25, -0.16], [-791.6, 288.2, 0.3, 1.6, 0.05], [-789.8, 283.6, -0.1, 1.1, 0.24], [-792.8, 281.4, 0.12, 1.45, -0.06], [-789.4, 279.2, 0.2, 0, 0], [-793, 276.8, -0.05, 1.3, 0.2], [-799.4, 290.4, 0.1, 0, 0], [-803.6, 290.2, 0.25, 1.4, -0.22], [-806.6, 291.4, 0, 1.2, 0.08], [-790.2, 291.4, -0.12, 1.35, 0.32], [-797.2, 274.2, 0.1, 1.5, -0.1]] as [x: number, z: number, rot: number, tall: number, lean: number][],
};
export const TOWER = {
  name: 'Vyshka', level: { x: -694, z: 517, rx: 4.2, rz: 4.2, y: 115.2, out: 7, rot: 0 },
  worn: [[-694, 517, 5.5, 3]] as [number, number, number, number][],
};

/** the foot paths, each from one place to the next (their lines found on the ground itself, the easiest way there) */
export const WAYS: { line: P[] }[] = [
  // (off the road's end over the pasture to the plane, round its tail, and down through the wood to the cabin)
  { line: [[-512, 478], [-527, 477], [-548, 463], [-571, 442], [-585.5, 419], [-594, 409], [-604, 406.5], [-611, 412], [-622, 412.5], [-634, 404], [-641, 392], [-647, 381], [-661, 371.5], [-677.5, 353.5], [-692, 334.5], [-704, 331.5], [-713.5, 337], [-722, 338], [-729, 333.5]] },
  // (on past the cabin to the chapel, and out west to the hunting tower)
  { line: [[-738, 333], [-747, 323.5], [-759, 308], [-773, 295.5], [-785, 289], [-794, 287.5], [-802, 288], [-811, 285], [-825.5, 289], [-849, 290], [-858.5, 295], [-868, 302]] },
  // (from the cabin's fire south to the foot bridge, and round under the scarp to the mine)
  { line: [[-735, 335], [-739.5, 354], [-731.5, 378.5], [-733.5, 390], [-740.5, 401], [-747, 407], [-756, 413.5], [-766, 420], [-776, 426], [-784, 429]] },
  // (off it up the brook to the fall)
  { line: [[-750, 409.5], [-746, 418], [-741, 428], [-734, 435], [-729, 439.5]] },
  // (down off the mine's tip, over the fallen trunk at the pond's outlet, and up the hollow to the chapel)
  { line: [[-780, 424], [-777, 414], [-780, 403], [-787.5, 395], [-789, 389.5], [-789.5, 383], [-784, 366], [-781, 348], [-782, 335], [-790.5, 301], [-794, 288.5]] },
  // (and from the plane up the ridge to the fire tower)
  { line: [[-598, 408], [-597, 433.5], [-582, 456.5], [-576.5, 467.5], [-573.5, 482], [-577.5, 497], [-587, 516], [-594, 534], [-596, 549], [-604.5, 551.5], [-620, 553], [-632, 551], [-645, 553.5], [-650, 550], [-656, 538.5], [-663, 531], [-676, 524], [-686, 521.5]] },
];
/** metres either side of a path's middle that stay clear of trunks */
export const waySide = 1.5;
/** where the paths cross the water: the plank bridge over the brook, the trunk over the outlet; each its two ends */
export const CROSSINGS: { kind: 'planks' | 'trunk'; a: P; b: P }[] = [{ kind: 'planks', a: [-744.5, 405.1], b: [-750.8, 410] }, { kind: 'trunk', a: [-788.4, 394.6], b: [-789.2, 385.4] }];

// ---- what is under the mine: one cave, and a side chamber off it, carved as the pass's are (src/sim/pass.ts)
const S0 = -700, T0 = 430, node = (x: number, z: number, y: number, w: number, h: number) => ({ s: S0 - x, t: z - T0, y, w, h });
/** the line its plan is laid along, running west: a node is (s metres west of it, t south of it), its height the world's own */
export const MINE_PASS: Pass = {
  line: [[S0, T0], [-900, T0]], floor: () => 0,
  caves: [{
    name: ADIT.name, what: 'an adit in under the scarp: a bend, the stope they worked out, the cold camp at the end of it; a side way to where they kept the powder',
    nodes: [node(-790, 437, 18.4, 3.2, 3), node(-790, 449, 18.2, 3.1, 3), node(-797, 460, 17.8, 3.2, 3.1), node(-799, 469, 17.6, 9, 5.5), node(-795, 477, 17.2, 3.2, 3), node(-789, 483, 17, 6, 3.6)],
    branches: [{ from: 2, nodes: [node(-806, 455.5, 17.9, 2.5, 2.6), node(-813.5, 457.5, 18, 6.5, 3.6)] }],
    mouths: ['first'], loot: [],
  }],
};
export const MINE_MOUTH = caveMouths(MINE_PASS);
const runs = galleries(MINE_PASS);
/** whether a point is in the mine: under the ground by right (`more`: as src/sim/pass.ts CAVE_MARGIN) */
export const inShtolnya = (x: number, y: number, z: number, more = CAVE_MARGIN) => x > -835 && x < -770 && z > 430 && z < 500 && !!caveAt(MINE_PASS, x, y, z, runs, more);
export const shtolnyaDark = (x: number, y: number, z: number) => (x > -835 && x < -770 && z > 430 && z < 500 ? caveDark(MINE_PASS, x, y, z, runs) : 0);
/** what stands in it: its timbers, its rails out to the end of the tip, what the last people in it left */
export function shtolnyaThings(): { kind: string; x: number; y: number; z: number; rot: number; scale?: number }[] {
  const out: { kind: string; x: number; y: number; z: number; rot: number; scale?: number }[] = [], N = MINE_PASS.caves![0].nodes, at = (k: number) => [S0 - N[k].s, N[k].y, T0 + N[k].t] as const;
  const sets = (a: readonly [number, number, number], b: readonly [number, number, number], from: number, every: number, k: number) => {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), rot = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    for (let d = from; d < L - 0.8; d += every) out.push({ kind: 'mine_timber', x: a[0] + ((b[0] - a[0]) * d) / L, y: a[1] + ((b[1] - a[1]) * d) / L - 0.12, z: a[2] + ((b[2] - a[2]) * d) / L, rot: rot + 0.05 * Math.sin(d * 5 + k), scale: 0.93 });
  };
  // (the mouth's own, bigger: open, where the model of a mine's front has its doors shut: src/world/valley/plain.ts lays the boards over them)
  for (const [z, scale, turn] of [[435.3, 1.3, 0.03], [436.7, 1.27, -0.02], [438.5, 1.08, 0.02]]) out.push({ kind: 'mine_timber', x: ADIT.x, y: ADIT.y - 0.12, z, rot: Q + turn, scale });
  sets(at(0), at(1), 3.4, 3.1, 0);
  sets(at(1), at(2), 2.2, 3.3, 1);
  sets(at(3), at(4), 5.4, 3, 2);
  // (the rails: in from the tip's end, round the bend, to the stope's edge)
  const way: [number, number, number][] = [[ADIT.x + ADIT.tip.bend * 0.42, ADIT.y - 0.1, 415.6], [ADIT.x + 0.5, ADIT.y - 0.06, 424.5], [ADIT.x, ADIT.y - 0.02, 436], [-790, 18.24, 447.6], [-795.6, 17.9, 457.4], [-798, 17.66, 465.2]];
  for (let k = 0; k + 1 < way.length; k++) {
    const [ax, ay, az] = way[k], [bx, by, bz] = way[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 5.9)), rot = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; out.push({ kind: 'mine_rail', x: ax + (bx - ax) * u, y: ay + (by - ay) * u, z: az + (bz - az) * u, rot }); }
  }
  const put = (kind: string, x: number, y: number, z: number, rot: number) => out.push({ kind, x, y, z, rot });
  put('ore_cart', -798.4, 17.78, 466.6, 1.9);
  // (the stope: tools and props left where the work stopped)
  put('timber_stack', -802.2, 17.6, 470.5, 0.35); put('Barrel_01', -795.3, 17.6, 466.2, 0.4); put('barrel_03', -794.9, 17.6, 467.2, 1.2); put('wooden_crate_01', -801.6, 17.6, 466.6, 0.7);
  // (the end room: somebody lived here a while)
  put('bed_cot', -787.2, 17, 484, 0.15); put('campfire_ring_cold', -790, 17, 482.6, 0.4); put('painted_wooden_stool', -790.6, 17, 484, 0.8); put('wooden_crate_01', -788, 17, 481.3, 1.9); put('field_bag', -786.4, 17, 482.2, 2.4); put('bone_pile', -791.6, 17, 482, 1.1);
  // (the powder store, and what is in it now)
  put('weapons_case', -815, 18, 457.6, Q + 0.12); put('wooden_military_crate', -814.4, 18, 459.4, 0.2); put('wooden_crate_01', -812.6, 18, 459.7, -0.5); put('wooden_crate_01', -812.7, 18.3, 459.6, -0.2);
  return out;
}

// ---- THE PLACES as src/sim/outposts.ts has its own: their middles, buildings, things
const PAD: [number, number] = [2, 2];
export const VALLEY: Town[] = [
  { name: ADIT.name, x: ADIT.x, z: 431, pad: PAD, rot: 0, asIs: true },
  { name: CRASH.name, x: CRASH.at.x, z: CRASH.at.z, pad: PAD, rot: 0, asIs: true },
  { name: CABIN.name, x: CABIN.level.x, z: CABIN.level.z, pad: PAD, rot: CABIN.level.rot, asIs: true },
  { name: TOWER.name, x: TOWER.level.x, z: TOWER.level.z, pad: PAD, rot: 0, asIs: true },
  { name: FALL.name, x: FALL.x, z: FALL.z, pad: PAD, rot: 0, asIs: true },
  { name: CHAPEL.name, x: CHAPEL.level.x, z: CHAPEL.level.z, pad: PAD, rot: CHAPEL.level.rot, asIs: true },
];
export const VALLEY_TIERS: Record<string, 1 | 2 | 4> = Object.fromEntries(VALLEY.map((t) => [t.name, 2 as const]));
const on = (x0: number, z0: number) => (kind: string, x: number, z: number, rot: number, up?: number): TownThing => ({ kind, x: x - x0, z: z - z0, rot, ...(up ? { up } : {}) });
const mine = on(ADIT.x, 431), crash = on(CRASH.at.x, CRASH.at.z);
/** the pasture's fence, a run of panels, with the ones the plane took out of it left out */
const fence = (a: P, b: P, gone: number[]): TownThing[] => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.96), rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  return Array.from({ length: n }, (_, k) => k).filter((k) => !gone.includes(k)).map((k) => crash('fence_grey', a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, rot));
};
export const VALLEY_BUILDINGS: Record<string, TownSpot[]> = {
  [ADIT.name]: [], [CRASH.name]: [], [TOWER.name]: [], [FALL.name]: [], [CHAPEL.name]: [],
  [CABIN.name]: [{ type: 'cabin', x: 0, z: -1.6, rot: 0, under: 0.9 }],
};
export const VALLEY_THINGS: Record<string, TownThing[]> = {
  // (the yard before the mine: its timber stacked to dry, a bench, the odds and ends of a yard nobody has worked in for years)
  [ADIT.name]: [
    mine('timber_stack', -794.1, 429.8, Q + 0.05), mine('Barrel_01', -785.6, 434.6, 0.4), mine('old_tyre', -785.8, 432.9, 0.9), mine('wooden_crate_01', -794.2, 434.4, 0.3), mine('wooden_crate_01', -794.2, 434.4, 0.5, 0.31),
    mine('junk_heap', -784.6, 428.4, 0.8), mine('barrel_03', -786.6, 426.6, 2.1), mine('tree_stump_01', -797.6, 421.8, 0.7),
  ],
  // (what it was carrying, thrown out ahead of it and along the furrow; the pasture's fence it went through)
  [CRASH.name]: [
    crash('wooden_military_crate', -615.4, 404.8, 0.7), crash('old_military_crate', -622.6, 404.2, 2.1), crash('wooden_military_crate', -626.2, 399.8, -0.5), crash('cardboard_box_01', -624.4, 402.6, 0.9), crash('cardboard_box_01', -617.2, 406.6, 2.4), crash('cardboard_box_01', -618, 406, 0.2, 0.28),
    crash('vintage_suitcase', -627.4, 395.4, 1.3), crash('vintage_suitcase', -631.6, 394.6, -0.6), crash('cardboard_box_01', -636.4, 383.2, 1.7), crash('wooden_crate_01', -640.6, 379.8, 0.4), crash('cardboard_box_01', -625.4, 404.8, 0.1), crash('metal_jerrycan_green', -623.8, 397.2, 1.2),
    crash('Barrel_01', -614.2, 409, 0.3), crash('field_bag', -621, 406.8, 0.8),
    ...fence([-662, 386], [-617, 353.6], [8, 9, 10, 11, 12, 13]),
  ],
  // (in its own frame: its front looks along +z, to the fire)
  [CABIN.name]: [
    { kind: 'firewood_stack', x: 4.1, z: -1.8, rot: 0 }, { kind: 'firewood_stack', x: -4, z: -2.6, rot: PI }, { kind: 'tree_stump_01', x: 6.6, z: 2.4, rot: 0.6 }, { kind: 'firewood', x: 5.6, z: 3.1, rot: 0.8 }, { kind: 'firewood', x: 5.9, z: 1.6, rot: 2.1 }, { kind: 'firewood', x: 7.3, z: 3.4, rot: 1.2 }, { kind: 'firewood', x: 6.3, z: 3.6, rot: 2.8 },
    { kind: 'campfire_ring_cold', x: 0.4, z: 6, rot: 0.3 }, { kind: 'dead_tree_trunk', x: 0.2, z: 8, rot: 0.1 }, { kind: 'painted_wooden_stool', x: 2.4, z: 6.4, rot: 0.7 }, { kind: 'bone_pile', x: -1.9, z: 7, rot: 1.4 },
    { kind: 'Barrel_01', x: 3.6, z: 1.6, rot: 0.2 }, { kind: 'wooden_crate_01', x: -2.4, z: 1.6, rot: 0.1 }, { kind: 'painted_wooden_bench', x: 1.9, z: 1.6, rot: 0 }, { kind: 'mop_bucket', x: -3.5, z: 1.9, rot: 0.9 },
  ],
  [TOWER.name]: [],
  [FALL.name]: [{ kind: 'weapons_case', x: 5.6, z: 13, rot: 0.35, y: FALL.ledge + 0.25 }],
  [CHAPEL.name]: [
    { kind: 'painted_wooden_bench', x: -2.4, z: -2.2, rot: 0 }, { kind: 'painted_wooden_bench', x: -1, z: -2.15, rot: 0.1 }, { kind: 'painted_wooden_bench', x: -2.5, z: 2.1, rot: PI + 0.2 }, { kind: 'painted_wooden_cabinet', x: 3.3, z: -2.15, rot: 0.05 }, { kind: 'dry_branches_medium_01', x: 2.9, z: 1.9, rot: 0.6 },
    { kind: 'dead_tree_trunk_02', x: 3.6, z: 6.6, rot: 0.5 }, { kind: 'wooden_crate_01', x: -3.6, z: -2.1, rot: 0.2 },
  ],
};

/** places for things out of doors and under the ground, which no building's plan has: after every other place on the map */
export function valleyPlaces(): { x: number; y: number | null; z: number; usage: ('Industrial' | 'Military' | 'Hunting' | 'Medic' | 'Village')[]; at: string; tier: 2 | 3 }[] {
  const out: ReturnType<typeof valleyPlaces> = [], add = (at: string, usage: (typeof out)[number]['usage'], tier: 2 | 3, list: [number, number, number | null][]) => { for (const [x, z, y] of list) out.push({ x, y, z, usage, at: `${at.toLowerCase()}_0`, tier }); };
  add(ADIT.name, ['Industrial', 'Hunting'], 3, [[-796.4, 467.4, 17.62], [-801.8, 468.4, 17.62], [-800.6, 472, 17.62], [-797.2, 472.6, 17.62], [-790.9, 484.8, 17.02], [-787.6, 482.6, 17.02], [-788.6, 485, 17.02]]);
  add(ADIT.name, ['Military', 'Industrial'], 3, [[-812.2, 455.6, 18.02], [-815.4, 456, 18.02], [-811.6, 458.4, 18.02]]);
  add(CRASH.name, ['Medic', 'Village'], 2, [[-616.4, 403.4, null], [-624.8, 405.8, null], [-627.6, 401.4, null], [-629.8, 392, null], [-634.6, 385.4, null], [-613.6, 406.4, null], [-619.6, 408.2, null]]);
  const T = TOWER.level, top = T.y + LOOKOUT.deck + 0.03;
  add(TOWER.name, ['Military', 'Hunting'], 3, [[T.x + 2.05, T.z - 1.3, top + 0.5], [T.x + 2.1, T.z + 0.6, top], [T.x + 0.4, T.z + 2.1, top], [T.x, T.z - 0.6, top]]);
  add(FALL.name, ['Hunting', 'Military'], 3, [[FALL.x + 7, FALL.z + 12.4, null], [FALL.x + 4.6, FALL.z + 12, null]]);
  add(CHAPEL.name, ['Village', 'Hunting'], 2, [[-792.4, 279.6, null], [-798.4, 288.8, null], [-803.4, 281.9, null], [-801.2, 280.2, null], [-797.6, 280, null], [-798.4, 282.6, null], [-804, 279.9, null]]);
  add(CABIN.name, ['Hunting'], 2, [[-728.6, 330.4, null], [-741.8, 322.4, null]]);
  return out;
}

/** the infected of each place, by its name on the map: how many, and how far about */
export const VALLEY_HOMES: Record<string, [n: number, r: number]> = { [CRASH.name]: [3, 26], [CHAPEL.name]: [3, 18], [CABIN.name]: [1, 16], [ADIT.name]: [1, 12] };
/** and the ones in the mine's dark, each at its own spot */
export const SHTOLNYA_SPOTS: [number, number, number][] = [[-799.6, 17.6, 469.4], [-790.4, 17, 481.6], [-811, 18, 457]];

// ---- THE FIRE TOWER: four battered legs, a square stair up inside them, a cab on top (its timbers: src/world/valley/tower.ts)
export const LOOKOUT = {
  /** its deck over the ground; half the deck; half the square its stair climbs round; half the stair's width */
  deck: 14.4, half: 2.7, stair: 1.5, tread: 0.42, flights: 8,
  /** half the square its legs stand on, at the ground and at the deck */
  foot: 3.3, head: 2.2, roof: 2.35,
};
/** whatever of the valley's a body may stand up on: for the server, rings of ground (x, z, metres) */
export const valleyPerches = (): [number, number, number][] => [
  [TOWER.level.x, TOWER.level.z, 5], [CRASH.at.x, CRASH.at.z, 9], [FALL.x, FALL.z + 6, 18], [CHAPEL.level.x, CHAPEL.level.z, 6], ...CROSSINGS.map(({ a, b }): [number, number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 6]),
];
