// The buildings of the ore works on the canyon's north rim (Rudnik, the mine under Rudnogorsk: src/sim/rudnogorsk.ts
// says where each stands). The ore goes downhill through them as it did in the real ones: up the shaft, by rail to the
// crusher at the cliff's edge, down through the mill on its bench in the cliff, into the bins at its foot. Each is a
// building of its own with a door at either end, so whoever comes up from the river can come up through the works.
// The great wheels, drums and hoppers in them are not boxes, and are made in src/world/rudnik/machines.ts.
// Plans as the others (src/world/rudnik/home-plans.ts): x along the front, +z out of the front door.

import { Floor, PI, Q, door, gap, inner, win } from '../big-buildings';
import type { Blueprint, Fitting, MatKey, Opening, WallDef } from '../blueprints/types';

const round = (ext: MatKey, int: MatKey, o: { front?: Opening[]; back?: Opening[]; left?: Opening[]; right?: Opening[] }): WallDef[] =>
  (['front', 'back', 'left', 'right'] as const).map((side) => ({ side, ext, int, openings: o[side] ?? [] }));
/** the frame of a shed of sheets on timber, seen indoors: posts up the walls every few metres and a beam across each pair */
const frame = (_HW: number, HD: number, h: number, xs: number[]): Fitting[] => xs.flatMap((x) => [
  { key: 'trim' as const, x0: x - 0.11, x1: x + 0.11, y0: 0, y1: h, z0: -HD + 0.205, z1: -HD + 0.42 }, { key: 'trim' as const, x0: x - 0.11, x1: x + 0.11, y0: 0, y1: h, z0: HD - 0.42, z1: HD - 0.205 },
  { key: 'trim' as const, x0: x - 0.1, x1: x + 0.1, y0: h - 0.3, y1: h - 0.02, z0: -HD + 0.42, z1: HD - 0.42, soft: true },
]);

/** The winding house: brick, tall, round the drum that lowered the cages; the ropes went out by the slot high in its front to the wheels on the headframe. */
export function worksWindingPlan(): Blueprint {
  const HW = 5.5, HD = 4, g = new Floor();
  // (the drum and its motor in the middle: machines.ts. The driver's stand and the store along the walls)
  g.top('metal_office_desk', 3.9, 2.7, PI, 0.8).put('SchoolChair_01', 3.9, 3.4, PI).put('steel_locker', 5.0, 1.0, -Q).put('steel_locker', 5.0, 0.1, -Q).put('rack_wide', -5.0, 1.8, Q).put('rack_wide', -5.0, -0.4, Q).put('bb_workbench', 3.8, -3.4, Q)
    .put('Barrel_01', -4.7, -3.3).put('Barrel_01', -4.05, -3.45).put('gun_rack', -2.4, -3.72, 0).floor([-3.6, 2.6], [0.4, 3.2], [2.6, -3.0]);
  const ext = 'brick_red' as const, I = 'brick_white' as const;
  return {
    w: HW * 2, d: HD * 2, h: 5.6, ext, int: I, floor: 'floor_concrete', roof: 'roof_tin', roofType: 'gable',
    dress: { plinth: { h: 0.6, key: 'plinth' }, trim: 'trim_white', bands: 'brick_red', piers: { front: [-5.38, -1.75, 1.75, 5.38], back: [-5.38, -1.75, 1.75, 5.38], left: [-2.2, 2.2], right: [-2.2, 2.2], w: 0.36, key: 'brick_red' } },
    walls: round(ext, I, { front: [win(-4.6, -2.6, 1.2, 4.2), { a: -0.9, b: 0.9, bottom: 3.2, top: 4.6, kind: 'gap' }, door(2.4, 3.6, 2.5)], back: [win(-4.4, -2.9, 1.6, 4.2), door(-1.0, 0.2, 2.4), win(2.6, 4.4, 1.6, 4.2)], left: [win(-1.0, 1.0, 1.4, 4.2)], right: [win(-1.0, 1.0, 1.4, 4.2)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 5.6, [-3.6, 3.6]).filter((f) => f.soft) }],
    sign: { x: 0, y: 2.6, text: 'РУДНИК', sub: 'ШАХТА № 1', size: 1.6 },
    usage: ['Industrial'],
  };
}

/** The crusher house on the cliff's edge, the tallest of the works: the ore carts run in at its side over the bars of the hopper; a floor of boards round the jaws; out at the front to the stair down the cliff. */
export function worksCrusherPlan(): Blueprint {
  const HW = 7, HD = 5, g = new Floor();
  g.put('rack_wide', 6.45, -3.4, -Q).put('rack_wide', 6.45, -1.4, -Q).put('Barrel_01', -6.3, 4.4).put('Barrel_01', -5.6, 4.5).put('crate_big', -3.2, 4.3, 0.1).shelves(-6.5, 1.6, Q, [1, 2]).put('scrap_pile', -4.4, 3.4, 0.4).put('bb_workbench', 6.4, 1.6, 0)
    .floor([5.0, 2.4], [-4.6, 1.8], [4.4, -1.0], [5.2, -3.6]);
  const ext = 'boards_red' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 7.4, ext, int: I, floor: 'planks', roof: 'roof_tin', roofType: 'gable', dress: { trim: 'trim_white' },
    walls: round(ext, I, { front: [door(5.2, 6.3, 2.3), win(-5.6, -4.0, 1.2, 2.6), win(-2.6, -1.0, 1.2, 2.6), win(0.8, 2.4, 1.2, 2.6), win(-5.6, -4.0, 4.4, 5.8), win(-2.6, -1.0, 4.4, 5.8), win(0.8, 2.4, 4.4, 5.8), win(4.2, 5.8, 4.4, 5.8)], back: [win(-4.6, -3.0, 4.2, 5.6), win(-0.8, 0.8, 4.2, 5.6), win(3.0, 4.6, 4.2, 5.6)],
      left: [gap(-4.1, -0.9, 3.1), door(2.6, 3.7, 2.3), { a: 0.95, b: 3.05, bottom: 4.5, top: 6.75, kind: 'gap' }], right: [win(-3.0, -1.4, 1.2, 2.6), win(1.0, 2.6, 4.4, 5.8)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 6.2, [-3.6, 0, 3.6]).filter((f) => f.soft || f.z0 > 0) }],
    usage: ['Industrial'],
  };
}

/** The washing plant under it: the settling tanks in a row (machines.ts), the walk between them, light from both long sides. */
export function worksWashPlan(): Blueprint {
  const HW = 9, HD = 4.5, g = new Floor();
  g.put('steel_locker', 8.6, -3.4, -Q).put('steel_locker', 8.6, -2.5, -Q).put('rack_small', 8.4, 0.4, -Q).top('steel_table', 6.2, -3.9, Q, 0.8, 2).put('Barrel_01', -8.4, 3.9).put('Barrel_01', -7.7, 4.0).put('wooden_military_crate', 4.2, -4.0, 0).put('crate_big', -8.3, 1.4, 0.08)
    .floor([7.4, 1.2], [-7.2, 0.4], [5.0, -2.6]);
  const ext = 'boards_red' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 4.2, ext, int: I, floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable', dress: { trim: 'trim_white' },
    walls: round(ext, I, { front: [win(-8.2, -6.6, 1.0, 2.8), win(-5.4, -3.8, 1.0, 2.8), win(-2.6, -1.0, 1.0, 2.8), win(0.2, 1.8, 1.0, 2.8), win(3.0, 4.6, 1.0, 2.8), door(7.2, 8.3, 2.3)], back: [door(-8.3, -7.2, 2.3), win(-4.0, -2.4, 2.6, 3.6), win(1.0, 2.6, 2.6, 3.6)], left: [win(-1.8, -0.2, 1.2, 2.6)], right: [win(-0.8, 0.8, 1.2, 2.6)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 4.0, [-5.6, -1.8, 2.4, 6.0]).filter((f) => f.soft) }],
    usage: ['Industrial'],
  };
}

/** The mill on its bench over the river: the two long drums that ground the ore on their cradles, the sorting tables, windows over the water. In from the stair behind, out by the stair before. */
export function worksMillPlan(): Blueprint {
  const HW = 9, HD = 4.5, g = new Floor();
  g.top('steel_table', -7.2, 3.6, Q, 0.8, 2).put('steel_locker', 8.6, -3.4, -Q).put('steel_locker', 8.6, -2.5, -Q).put('rack_wide', 8.45, 0.2, -Q).put('Barrel_01', -8.4, 0.4).put('Barrel_01', -8.35, -0.4).put('wooden_military_crate', 6.2, -4.0, 0)
    .put('crate_big', -5.6, -3.95, 0.08).put('portable_generator', 5.4, 3.7, 0.2).put('gun_rack', 3.4, -4.22, 0).floor([7.2, -2.2], [-6.8, 1.6], [0.2, 0.2], [6.8, 2.0]);
  const ext = 'boards_red' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 4.4, ext, int: I, floor: 'floor_concrete', roof: 'roof_tin', roofType: 'gable', dress: { trim: 'trim_white' },
    walls: round(ext, I, { front: [win(-8.2, -6.6, 1.0, 3.0), win(-5.4, -3.8, 1.0, 3.0), win(-2.6, -1.0, 1.0, 3.0), win(0.2, 1.8, 1.0, 3.0), win(3.0, 4.6, 1.0, 3.0), door(7.2, 8.3, 2.3)], back: [door(-8.3, -7.2, 2.3)], left: [win(-1.8, -0.2, 1.2, 2.6)], right: [win(-1.4, 0.2, 1.2, 2.6)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 4.2, [-5.6, -1.8, 2.4, 6.0]).filter((f) => f.soft) }],
    usage: ['Industrial'],
  };
}

/** The bins at the cliff's foot: stone below, with three mouths the carts were run under to be filled; above, the floor the ore came down to, and the stair from the mill. */
export function worksBinsPlan(): Blueprint {
  const HW = 9, HD = 3.8, g = new Floor(), u = new Floor();
  g.put('Barrel_01', 8.3, -3.0).put('rack_wide', 5.4, -3.3, 0).put('scrap_pile', -4.2, -2.8, 0.2).put('wooden_crate_01', 0.4, -3.2, 0.1).put('Barrel_01', -8.2, -3.1).floor([5.6, 1.4], [0.4, 1.2], [-6.2, -2.2], [-3.8, 1.8]);
  u.put('rack_wide', -8.45, 0.8, Q).put('bb_workbench', -5.4, 3.2, Q).put('steel_locker', 1.4, 3.3, PI).put('steel_locker', 2.3, 3.3, PI).put('crate_big', -7.8, -3.0, 0.1).put('wood_stove', 0.6, -3.2, 0).put('painted_wooden_bench', -2.4, -3.2, 0).bed(-4.6, -2.6, 0).floor([-5.6, 0.4], [1.2, 0.8]);
  // (the hoppers, the cars and the curtain on the floor over the bins are src/world/rudnik/bins-loft.ts)
  u.put('painted_wooden_table', 5.6, -2.95, 0).put('painted_wooden_chair_01', 5.0, -2.1, PI + 0.3).put('painted_wooden_stool', -3.9, -1.75, 0.4).put('trashbag', -5.9, -3.2, 0.6).put('bunker_pipes', 6.4, 3.42, PI).put('mop_bucket', 4.35, -3.25, 0.5).put('plastic_crate_02', -6.7, -3.25, 0.2).put('plastic_crate_02', -6.68, -3.24, 0.1, 0.248);
  u.furniture.push({ id: 'painted_wooden_chair_01', x: 6.3, z: -1.75, rot: 1.1, tip: [Q, 0] });
  const S = 'stone_ext' as const, P = 'boards_red' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.7, ext: P, int: I, floor: 'floor_concrete', roof: 'roof_sage', roofType: 'gable', dress: { trim: 'trim_white' },
    walls: round(S, 'wall_concrete', { front: [gap(-7.8, -5.0, 2.9), gap(-3.2, -0.4, 2.9), gap(1.4, 4.2, 2.9), win(6.4, 7.4, 1.2, 2.2)], right: [win(-1.2, 0.0, 1.4, 2.4)], left: [door(1.4, 2.4)] }),
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: 7.35, x1: 8.6, foot: 2.6, top: -2.6 }, fittings: [{ level: 1, list: frame(HW, HD, 2.8, [-4.1, 0.55, 5.1]) }],
    upper: {
      h: 2.8, int: I, floor: 'planks', furniture: u.furniture, loot: u.loot,
      walls: round(P, I, { front: [win(-7.6, -6.2), win(-4.8, -3.4), win(-2.0, -0.6), win(3.4, 4.8)], back: [door(2.6, 3.7, 2.2), win(-1.4, -0.4)], left: [win(-1.6, -0.4)], right: [win(0.6, 1.8)] }),
    },
    usage: ['Industrial'],
  };
}

/** The garage at the truck stop: three bays open to the yard, the pit in the middle one, the dispatcher's room at the end with its own door. */
export function worksGaragePlan(): Blueprint {
  const HW = 8.5, HD = 4.5, g = new Floor();
  g.put('bb_workbench', -8.0, -1.4, 0).put('bb_workbench', -8.0, -3.2, 0).put('rack_wide', -5.6, -4.1, 0).put('rack_wide', -3.2, -4.1, 0).put('old_tyre', -1.6, -3.9, 0.2).put('old_tyre', -0.9, -3.8, 1.2).put('Barrel_01', 0.6, -4.0).put('Barrel_01', 1.3, -4.05).shelves(3.4, -4.15, 0, [1, 2])
    .put('portable_generator', -7.8, 2.6, Q).put('metal_jerrycan_green', 2.6, -3.9, 0.4).floor([-5.4, 0.4], [2.6, -1.4], [-2.2, 1.6]);
  g.top('metal_office_desk', 7.4, -1.6, -Q, 0.8).put('SchoolChair_01', 8.05, -1.6, -Q).bed(6.0, -2.9, 0).put('steel_locker', 8.1, 1.2, -Q).put('wood_stove', 5.6, 3.9, PI).floor([6.6, 1.0]);
  // the shop as the last shift left it: an engine off its truck under the hoist, the gas, the tools, tyres at every pier.
  // (The pit's boards, the tool board and the rules are src/world/public-rooms/garage.ts)
  // (a tyre is turned over about its foot: its middle is brought back over the pile)
  const tyres = (x: number, z: number, n: number) => { for (let k = 0; k < n; k++) { const r = k * 2.1; g.furniture.push({ id: 'old_tyre', x: x + 0.03 * Math.sin(k * 7 + x) - 0.3 * Math.sin(r), z: z + 0.03 * Math.cos(k * 5 + z) - 0.3 * Math.cos(r), rot: r, y: k * 0.158, tip: [Q, 0] }); } };
  tyres(3.5, 3.75, 5); tyres(-4.45, 3.85, 4); tyres(-0.55, 3.85, 2); tyres(-6.9, -3.75, 3);
  g.put('engine_stand', -3.3, -2.35, 0.5).put('tool_cart', -5.3, -2.5, Q + 0.25).put('metal_toolbox', -4.4, -1.5, 0.7).put('portable_welding_cart', 3.35, -1.6, -Q + 0.15).put('oxygen_bottles', 3.55, -2.65, -Q).put('barrel_stove', -7.7, 0.2, 0.6).put('painted_wooden_stool', -7.0, 0.55, 0.3).put('trashbag', 3.55, 2.0, 0.5).put('extinguisher_box', 3.87, -0.2, -Q, 1.05);
  g.furniture.push({ id: 'overhead_crane', x: -2.3, z: -2.15, rot: 0, y: 0.285, scale: 0.72 }, { id: 'old_tyre', x: -1.0, z: -2.2, rot: 0.6, tip: [Q, 0] });
  const hoist: Fitting[] = [-6.68, 2.08].flatMap((x) => [-3.35, -0.95].map((z) => ({ key: 'steel' as const, x0: x - 0.04, x1: x + 0.04, y0: 3.0, y1: 3.99, z0: z - 0.04, z1: z + 0.04, soft: true })));
  const flue: Fitting[] = [{ key: 'steel', x0: -7.76, x1: -7.64, y0: 0.85, y1: 3.99, z0: 0.14, z1: 0.26, soft: true }];
  const ext = 'brick_white' as const, I = 'brick_white' as const;
  return {
    w: HW * 2, d: HD * 2, h: 4.0, ext, int: I, floor: 'floor_concrete', roof: 'bitumen', roofType: 'flat', dress: { plinth: { h: 0.4, key: 'plinth' }, trim: 'steel', bands: 'brick_red', piers: { front: [-8.35, -4.45, -0.5, 3.45, 8.35], w: 0.4, key: 'brick_red' } },
    walls: [
      ...round(ext, I, { front: [gap(-8.0, -4.8, 3.3), gap(-4.1, -0.9, 3.3), gap(-0.2, 3.1, 3.3), door(6.6, 7.6, 2.3), win(4.4, 5.9, 1.0, 2.4)], back: [win(-7.4, -5.8, 2.2, 3.2), win(-3.2, -1.6, 2.2, 3.2), win(1.0, 2.6, 2.2, 3.2), win(5.6, 6.8, 1.2, 2.4)], right: [win(-0.6, 0.8, 1.0, 2.4)], left: [door(1.4, 2.4, 2.3)] }),
      inner([4.0, -HD + 0.2], [4.0, HD - 0.2], [door(0.4, 1.4)], I, 'int_painted'),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [...hoist, ...flue] }],
    sign: { x: -0.5, y: 3.68, text: 'АВТОБАЗА № 4', sub: 'РЕМОНТ  МАСЛО  ШИНЫ', size: 1.7 },
    usage: ['Industrial', 'Farm'],
  };
}

/** The mine's office at the head of the yard: the hatch where the lamps and tallies were given out, the shift boss's room, and the armed guard's behind its own door. */
export function worksOfficePlan(): Blueprint {
  const HW = 6, HD = 3.5, g = new Floor();
  g.shelves(-5.45, 0.0, Q).shelves(-5.45, 1.4, Q).put('steel_locker', -3.4, -2.95, 0).put('steel_locker', -2.5, -2.95, 0).put('steel_locker', -4.3, -2.95, 0).put('painted_wooden_bench', -0.6, 3.0, PI).floor([-4.2, -1.2], [-0.8, 0.4]);
  g.top('metal_office_desk', 3.6, 1.0, PI, 0.8).put('SchoolChair_01', 3.6, 1.8, PI + 0.2).case('wooden_bookshelf_worn', 5.55, 2.2, -Q, [0.67, 1.28]).put('vintage_radio_transceiver', 4.2, 1.05, PI, 0.8).put('wood_stove', 1.5, 2.95, PI).floor([2.4, 2.4]);
  g.put('gun_rack', 3.0, -3.22, 0).put('wooden_military_crate', 5.2, -2.6, Q).put('old_military_crate', 5.2, -1.2, Q).top('steel_table', 1.7, -2.4, 0, 0.8).floor([3.6, -1.8]);
  const ext = 'plaster_green' as const, I = 'office_wall' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext, int: I, floor: 'floor_lino', roof: 'roof_shifer', roofType: 'gable', dress: { plinth: { h: 0.5, key: 'plinth' }, trim: 'trim_white', dado: { office_wall: 'office_dado' } },
    walls: [
      ...round(ext, I, { front: [door(-1.4, -0.4, 2.3), win(-4.8, -3.4), win(2.6, 4.2)], back: [win(-3.0, -2.0, 1.2, 2.0), { ...win(3.6, 4.4, 1.3, 2.0), bars: true }, door(-0.6, 0.3)], left: [win(-1.4, -0.4)], right: [win(0.6, 1.6)] }),
      inner([0.9, -HD + 0.2], [0.9, HD - 0.2], [door(0.2, 1.1), door(-1.7, -0.8)], I, I), inner([1.0, -0.4], [HW - 0.2, -0.4], [], I, I),
      // (the lamp room's hatch)
      inner([-2.2, -HD + 0.2], [-2.2, HD - 0.2], [{ a: 0.6, b: 2.2, bottom: 1.0, top: 2.0, kind: 'gap' }, door(-2.0, -1.1)], I, I),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [{ key: 'planks', x0: -2.6, x1: -1.8, y0: 0.94, y1: 1.0, z0: 0.62, z1: 2.18, soft: true }] }],
    sign: { x: -0.9, y: 2.6, text: 'КОНТОРА', sub: 'ЛАМПОВАЯ', size: 1.3 },
    usage: ['Military', 'Industrial'],
  };
}

/** Where the powder was kept, off by itself behind a bank of earth: thick stone, no window, an air slot, one door. */
export function powderStorePlan(): Blueprint {
  const HW = 2.9, HD = 2.4, g = new Floor();
  g.put('wooden_military_crate', -1.9, -1.8, 0).put('wooden_military_crate', -1.75, -1.65, 0.05, 0.4648).put('old_military_crate', 0.0, -1.85, 0).put('rack_small', 2.3, -0.6, -Q).put('crate_big', -2.1, 0.4, 0.06).put('fire_extinguisher', 2.4, 1.9, 0).floor([0.4, 0.6]);
  return {
    w: HW * 2, d: HD * 2, h: 2.4, ext: 'stone_ext', int: 'wall_concrete', floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable', dress: { trim: 'trim' },
    walls: round('stone_ext', 'wall_concrete', { front: [door(-0.5, 0.5)], back: [{ a: -0.3, b: 0.3, bottom: 1.9, top: 2.1, kind: 'gap' }] }),
    furniture: g.furniture, loot: g.loot,
    sign: { x: 0, y: 2.24, text: 'ВЗРЫВЧАТКА', sub: 'НЕ КУРИТЬ', board: '#a83224', ink: '#efe6d2', size: 0.9 },
    usage: ['Military'],
  };
}

/** The winch at the head of the incline: a hut of boards open toward the slope, so that whoever wound the skip could see it. */
export function winchHousePlan(): Blueprint {
  const HW = 2.8, HD = 2.4, g = new Floor();
  g.put('rope_coil_hemp', -2.2, 1.6, 0.2).put('Barrel_01', 2.3, -1.9).put('bb_workbench', -2.35, -0.8, 0).put('painted_wooden_stool', 1.9, 1.2, 0.3).floor([1.8, -0.6]);
  return {
    w: HW * 2, d: HD * 2, h: 2.7, ext: 'planks_ext', int: 'planks', floor: 'planks', roof: 'roof_iron', roofType: 'shed',
    walls: round('planks_ext', 'planks', { front: [gap(-1.5, 1.5, 2.3)], back: [door(1.2, 2.1), win(-1.4, -0.6)], left: [win(0.2, 1.0)], right: [win(-0.2, 0.6)] }),
    furniture: g.furniture, loot: g.loot,
    usage: ['Industrial'],
  };
}
