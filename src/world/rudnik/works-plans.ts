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
    w: HW * 2, d: HD * 2, h: 5.6, ext, int: I, floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable',
    dress: { plinth: { h: 0.6, key: 'plinth' }, trim: 'trim_white', bands: 'brick_red', piers: { front: [-5.38, -1.75, 1.75, 5.38], back: [-5.38, -1.75, 1.75, 5.38], left: [-2.2, 2.2], right: [-2.2, 2.2], w: 0.36, key: 'brick_red' } },
    walls: round(ext, I, { front: [win(-4.6, -2.6, 1.2, 4.2), { a: -0.9, b: 0.9, bottom: 3.2, top: 4.6, kind: 'gap' }, door(2.4, 3.6, 2.5)], back: [win(-4.4, -2.9, 1.6, 4.2), door(-1.0, 0.2, 2.4), win(2.6, 4.4, 1.6, 4.2)], left: [win(-1.0, 1.0, 1.4, 4.2)], right: [win(-1.0, 1.0, 1.4, 4.2)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 5.6, [-3.6, 3.6]).filter((f) => f.soft) }],
    sign: { x: 0, y: 2.6, text: 'РУДНИК', sub: 'ШАХТА № 1', size: 1.6 },
    usage: ['Industrial'],
  };
}

/** The crusher house on the cliff's edge: the ore carts run in at its back over the bars of the hopper; a floor of boards round the jaws; out at the front to the stair down the cliff. */
export function worksCrusherPlan(): Blueprint {
  const HW = 6, HD = 4.5, g = new Floor();
  g.put('rack_wide', 5.45, -2.9, -Q).put('rack_wide', 5.45, -0.9, -Q).put('Barrel_01', -5.3, 3.9).put('Barrel_01', -4.6, 4.0).put('crate_big', -2.2, 3.85, 0.1).put('steel_frame_shelves_01', -5.5, 0.6, Q).put('scrap_pile', -3.6, 3.6, 0.4).floor([4.2, 1.8], [-3.8, 1.6], [2.6, 3.4], [-4.6, -2.2]);
  const ext = 'roof_iron' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 5.0, ext, int: I, floor: 'planks', roof: 'roof_iron', roofType: 'shed', dress: { trim: 'trim' },
    walls: round(ext, I, { front: [door(4.4, 5.5, 2.3), win(-4.6, -3.2, 1.0, 2.2), win(-1.8, -0.4, 1.0, 2.2), win(-4.6, -3.2, 3.2, 4.2), win(-1.8, -0.4, 3.2, 4.2), win(1.0, 2.4, 3.2, 4.2)], back: [gap(-1.6, 1.6, 3.0), win(3.0, 4.4, 3.0, 4.0), win(-4.6, -3.2, 3.0, 4.0)], left: [win(-2.6, -1.2, 1.0, 2.2), door(1.6, 2.6)], right: [win(1.0, 2.4, 1.0, 2.2), win(-3.6, -2.2, 3.0, 4.0)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 4.6, [-3.0, 0, 3.0]).filter((f) => f.soft || Math.abs(f.x0) > 1 || f.z0 > 0) }],
    usage: ['Industrial'],
  };
}

/** The mill on its bench half way down: the long drum that ground the ore on its cradles, the sorting tables, windows over the river. In from the stair behind, out by the stair before. */
export function worksMillPlan(): Blueprint {
  const HW = 6, HD = 4.5, g = new Floor();
  g.top('steel_table', -4.4, 3.2, 0, 0.8, 2).top('steel_table', -1.4, 3.5, Q, 0.8, 2).put('steel_locker', 5.6, -3.2, -Q).put('steel_locker', 5.6, -2.3, -Q).put('rack_small', 5.5, 1.6, -Q).put('Barrel_01', 5.35, 0.2).put('Barrel_01', 5.4, -0.6).put('wooden_military_crate', -2.4, -3.95, 0)
    .put('crate_big', -5.3, -1.3, 0.08).put('portable_generator', 2.2, 3.8, 0.2).floor([4.0, -3.4], [0.6, 2.6], [-3.0, -3.4]);
  const ext = 'planks_ext' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 4.4, ext, int: I, floor: 'floor_concrete', roof: 'roof_iron', roofType: 'shed', dress: { trim: 'trim' },
    walls: round(ext, I, { front: [win(-5.2, -3.8, 1.0, 2.6), win(-3.0, -1.6, 1.0, 2.6), win(-0.8, 0.6, 1.0, 2.6), win(1.4, 2.8, 1.0, 2.6), door(4.2, 5.3, 2.3)], back: [door(-5.3, -4.2, 2.3)], left: [door(0.8, 1.8), win(-2.6, -1.2, 1.2, 2.6)], right: [win(-1.0, 0.6, 1.2, 2.6)] }),
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: frame(HW, HD, 4.2, [-3.4, 0.1, 3.0]) }],
    usage: ['Industrial'],
  };
}

/** The bins at the cliff's foot: stone below, with two mouths the carts were run under to be filled; above, the floor the ore came down to, and the stair from the mill. */
export function worksBinsPlan(): Blueprint {
  const HW = 6, HD = 3.8, g = new Floor(), u = new Floor();
  g.put('Barrel_01', 5.3, -3.0).put('rack_small', 1.7, -3.2, 0).put('scrap_pile', -4.8, -2.8, 0.2).put('wooden_crate_01', 0.2, -3.2, 0.1).floor([4.6, 0.6], [0.0, 1.2], [-3.4, -2.4]);
  u.put('rack_wide', -5.45, 0.8, Q).put('bb_workbench', -2.8, 3.2, Q).put('steel_locker', 0.4, 3.3, PI).put('steel_locker', 1.3, 3.3, PI).put('crate_big', -2.6, -3.1, 0.1).put('wood_stove', 2.6, -3.2, 0).put('painted_wooden_bench', 0.2, -3.2, 0).floor([-3.6, 0.4], [1.2, 0.8]);
  const S = 'stone_ext' as const, P = 'roof_iron_clean' as const, I = 'planks' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.7, ext: P, int: I, floor: 'floor_concrete', roof: 'roof_iron', roofType: 'shed', dress: { trim: 'trim' },
    walls: round(S, 'wall_concrete', { front: [gap(-4.6, -2.0, 2.9), gap(0.4, 3.0, 2.9), win(4.1, 5.0, 1.2, 2.2)], right: [win(-1.2, 0.0, 1.4, 2.4)], left: [door(1.4, 2.4)] }),
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: 4.35, x1: 5.6, foot: 2.6, top: -2.6 },
    upper: {
      h: 2.6, int: I, floor: 'planks', furniture: u.furniture, loot: u.loot,
      walls: round(P, I, { front: [win(-4.4, -3.0), win(-1.8, -0.4), win(1.8, 3.2)], back: [door(-5.3, -4.2, 2.2), win(-1.4, -0.4)], left: [win(-1.6, -0.4)], right: [win(0.6, 1.8)] }),
    },
    usage: ['Industrial'],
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
    w: HW * 2, d: HD * 2, h: 3.0, ext, int: I, floor: 'floor_lino', roof: 'roof_slate', roofType: 'gable', dress: { plinth: { h: 0.5, key: 'plinth' }, trim: 'trim_white', dado: { office_wall: 'office_dado' } },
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
