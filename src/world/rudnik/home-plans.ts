// The houses and public rooms of Rudnogorsk, the mining town on the canyon's two rims (src/sim/rudnogorsk.ts says where
// each stands). Drawn up for it, as every new town's are: "lot of building reuse here would be nice to work in some new
// building layouts" (the owner's note on the older towns). Walls, floors, stairs and roofs are the game's own building
// system (src/world/buildings.ts); a kind's name begins with the word the finish goes by (house_, merchant, tavern,
// barn, barracks), so frames, eaves and mouldings come as they do on every house of that sort.
// In a plan's own frame: x along the front, +z out of the front door. Its dice are its own.

import { Floor, PI, Q, door, gap, inner, win } from '../big-buildings';
import type { Blueprint, Fitting, MatKey, Opening, WallDef } from '../blueprints/types';

/** the four outside walls of one storey */
const round = (ext: MatKey, int: MatKey, o: { front?: Opening[]; back?: Opening[]; left?: Opening[]; right?: Opening[] }): WallDef[] =>
  (['front', 'back', 'left', 'right'] as const).map((side) => ({ side, ext, int, openings: o[side] ?? [] }));

/**
 * A porch or a balcony of boards along a wall: its deck, its posts down to `foot`, its rail with the ways through it
 * left open (`ways`, along x), and a lean-to of iron over it where `roof` says how high. `z0` is the wall, `z1` its edge.
 */
export function gallery(x0: number, x1: number, z0: number, z1: number, o: { foot: number; roof?: number; ways?: [number, number][]; posts: number[]; ends?: 'both' | 'left' | 'right' | 'none' }): Fitting[] {
  const s = Math.sign(z1 - z0), out: Fitting[] = [], span = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];
  const [d0, d1] = span(z0 + s * 0.004, z1), [e0, e1] = span(z1 - s * 0.1, z1 - s * 0.02), [b0, b1] = span(z1 - s * 0.16, z1 - s * 0.02);
  out.push({ key: 'planks', x0, x1, y0: -0.09, y1: -0.02, z0: d0, z1: d1 }, { key: 'trim', x0, x1, y0: -0.27, y1: -0.092, z0: b0, z1: b1 });
  for (const x of o.posts) out.push({ key: 'trim', x0: x - 0.07, x1: x + 0.07, y0: o.foot, y1: o.roof ?? 1.02, z0: b0, z1: b1 });
  // (two rails and no more: a body does not climb through, a shot goes over and under)
  const ways = [...(o.ways ?? [])].sort((p, q) => p[0] - q[0]);
  let from = x0;
  for (const [a, b] of [...ways, [x1, x1] as [number, number]]) {
    if (a - from > 0.2) for (const y of [0.42, 0.92]) out.push({ key: 'trim', x0: from, x1: a, y0: y, y1: y + 0.07, z0: e0, z1: e1 });
    from = b;
  }
  for (const [side, x] of [['left', x0], ['right', x1]] as const) if (o.ends === undefined || o.ends === 'both' || o.ends === side) {
    const [g0, g1] = side === 'left' ? [x + 0.02, x + 0.1] : [x - 0.1, x - 0.02], [r0, r1] = span(z0 + s * 0.02, z1 - s * 0.16);
    for (const y of [0.42, 0.92]) out.push({ key: 'trim', x0: g0, x1: g1, y0: y, y1: y + 0.07, z0: r0, z1: r1 });
  }
  if (o.roof !== undefined) {
    const [r0, r1] = span(z0 + s * 0.004, z1 + s * 0.22);
    out.push({ key: 'roof_iron', x0: x0 - 0.18, x1: x1 + 0.18, y0: o.roof, y1: o.roof + 0.045, z0: r0, z1: r1 });
  }
  return out;
}

const B = 'planks' as const;

/** The miner's house on the rim: a deep porch along its whole front, the kitchen the porch opens into, two rooms behind. */
export function housePlankPlan(): Blueprint {
  const HW = 5, HD = 4, g = new Floor();
  g.put('wood_stove', 4.45, -0.5, -Q).top('WoodenTable_01', 2.6, 2.2, 0, 0.57).put('painted_wooden_chair_01', 2.2, 1.4, 0.1).put('painted_wooden_chair_01', 3.1, 3.0, PI - 0.2).case('Shelf_01', 4.6, 2.4, -Q, [0.66, 1.22])
    .put('painted_wooden_bench', -0.2, 3.45, PI).floor([0.6, 1.2]);
  g.bed(-4.1, 2.3, 0).top('painted_wooden_cabinet', -2.4, 0.35, 0, 1.2).put('painted_wooden_nightstand', -3.3, 3.5, PI).floor([-2.6, 2.6]);
  g.bed(-4.1, -2.6, 0).case('wooden_bookshelf_worn', -1.5, -3.6, 0, [0.67, 1.28]).put('painted_wooden_stool', -2.9, -1.0, 0.4).floor([-2.4, -2.2]);
  g.shelves(0.9, -3.55, 0, [1, 2]).top('electric_stove', 4.5, -2.6, -Q, 0.88).put('barrel_03', 4.4, -3.5, 0.3).floor([2.6, -2.4]);
  return {
    w: HW * 2, d: HD * 2, h: 2.6, ext: 'planks_ext', int: B, floor: 'floor_wood', roof: 'roof_iron', roofType: 'gable',
    walls: [
      ...round('planks_ext', B, { front: [door(0.2, 1.2), win(2.2, 3.4), win(-3.6, -2.4)], back: [win(-3.2, -2.2), door(1.9, 2.8)], left: [win(-2.4, -1.4)], right: [win(0.9, 1.9)] }),
      inner([-0.9, -HD + 0.2], [-0.9, HD - 0.2], [door(1.0, 1.9), door(-2.4, -1.5)], B, B), inner([-HW + 0.2, -0.1], [-1.0, -0.1], [], B, B), inner([-0.8, -1.3], [HW - 0.2, -1.3], [gap(1.2, 2.3)], B, B),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: gallery(-HW, HW, HD, HD + 1.9, { foot: -1.3, roof: 2.34, ways: [[-0.1, 1.5]], posts: [-4.92, -2.4, -0.1, 1.5, 4.92] }) }],
    usage: ['Village'],
  };
}

/** The foreman's house: rough stone under a lean-to of iron, one long room to live in, the store room dug in behind it. */
export function houseStonePlan(): Blueprint {
  const HW = 4.5, HD = 3.5, g = new Floor();
  g.put('scandinavian_masonry_heater', 1.3, -0.2, PI).top('WoodenTable_01', -2.4, 1.7, Q, 0.57).put('painted_wooden_bench', -1.55, 1.7, -Q).put('painted_wooden_chair_01', -3.3, 1.9, Q).bed(3.75, 1.4, PI).top('painted_wooden_cabinet', -4.05, 0.05, Q, 1.2)
    .floor([0.6, 1.9]);
  g.case('Shelf_01', -4.05, -2.2, Q, [0.66, 1.22, 1.75]).put('wooden_crate_01', -1.6, -2.95, 0.2).put('barrel_03', 3.9, -2.9, 0).put('barrel_03', 3.3, -2.95, 0.6).shelves(1.4, -3.05, 0, [1, 2]).floor([-2.4, -2.2], [2.6, -1.8]);
  return {
    w: HW * 2, d: HD * 2, h: 2.8, ext: 'stone_ext', int: 'int_plaster', floor: 'floor_wood', roof: 'roof_tiles', roofType: 'gable',
    walls: [
      ...round('stone_ext', 'int_plaster', { front: [door(-0.4, 0.6), win(-3.2, -2.2), win(2.0, 3.1)], back: [win(-0.5, 0.2, 1.5, 2.1)], left: [win(1.2, 2.1)], right: [door(-2.5, -1.6)] }),
      inner([-HW + 0.2, -0.75], [HW - 0.2, -0.75], [door(-2.6, -1.7)], 'int_plaster', 'int_plaster'),
    ],
    furniture: g.furniture, loot: g.loot,
    usage: ['Village'],
  };
}

/**
 * The house on the bank, two floors of it, its back in the hillside: in at the top floor from the hill, by the bridge
 * of boards from the bank, and out at the bottom one a storey lower toward the river. The stair joins the two, so
 * the way down the bank goes through the house; and over the lower door a balcony that looks across the canyon.
 * The bottom storey is the hill's own stone, the top one boards.
 */
export function houseBankPlan(): Blueprint {
  const HW = 4.5, HD = 3.5, g = new Floor(), u = new Floor();
  g.put('bb_workbench', -4.1, -0.6, 0).shelves(-2.6, 3.05, PI, [1, 2]).put('barrel_03', -4.0, 2.9, 0).put('Barrel_01', 2.4, 2.8).top('steel_table', -0.4, 2.2, Q, 0.8).put('wooden_crate_01', 1.4, 3.0, 0.2).put('old_tyre', -3.9, 1.6, 0.4)
    .floor([-2.2, 0.6], [1.2, 0.4]);
  u.bed(-3.8, 2.2, 0).top('painted_wooden_cabinet', -1.5, 3.0, PI, 1.2).case('Shelf_01', -4.1, -2.2, Q, [0.66, 1.22]).floor([-2.2, -1.6]);
  u.put('wood_stove', 0.0, 2.95, PI).top('WoodenTable_01', 1.9, -1.6, 0, 0.57).put('painted_wooden_chair_01', 1.5, -0.8, PI).put('painted_wooden_stool', 2.5, -2.3, 0).floor([0.6, 0.6]);
  const S = 'stone_ext' as const, P = 'planks_ext' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext: P, int: B, floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable',
    walls: round(S, 'int_plaster', { back: [door(-0.4, 0.6), win(-3.4, -2.4, 1.0, 2.0), win(2.0, 2.8, 1.2, 2.0)], left: [win(-1.6, -0.8, 1.3, 2.0)] }),
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: 3.05, x1: 4.2, foot: -2.4, top: 2.1 },
    upper: {
      h: 2.5, int: B, floor: 'floor_wood', furniture: u.furniture, loot: u.loot,
      walls: [
        ...round(P, B, { front: [door(1.5, 2.5), win(-3.2, -2.2)], back: [door(0.0, 0.9), win(-3.4, -2.2), win(1.9, 2.7)], left: [win(-0.6, 0.3)], right: [win(-1.2, -0.3)] }),
        inner([-0.7, -HD + 0.2], [-0.7, HD - 0.2], [door(-0.9, 0.0)], B, B),
      ],
    },
    fittings: [{ level: 1, list: gallery(-HW, 1.6, -HD, -HD - 1.7, { foot: -5.2, posts: [-4.4, -1.6, 1.5] }) }],
    usage: ['Village'],
  };
}

/** Its neighbour, wider and lower: a cart shed with an open mouth below, rooms above across it, the stair at its other end. */
export function houseBankCartPlan(): Blueprint {
  const HW = 5, HD = 3.6, g = new Floor(), u = new Floor();
  g.put('crate_big', 0.4, 2.7, 0.1).put('crate_big', 1.6, 2.75, -0.1).put('Barrel_01', 4.2, 2.8).put('Barrel_01', 3.5, 2.95).put('old_tyre', 4.3, -0.4, 0.2).put('rack_wide', 1.26, -3.4, -Q).put('firewood', -1.2, 2.8, 0.5).floor([2.2, 0.8], [-0.8, 0.2]);
  u.bed(4.2, -2.3, 0).top('painted_wooden_cabinet', 2.5, -3.05, 0, 1.2).put('sofa_02', 4.35, 1.6, -Q).case('wooden_bookshelf_worn', 1.6, 3.2, PI, [0.67, 1.28]).floor([2.6, 0.4]);
  u.top('WoodenTable_01', -1.2, -2.3, 0, 0.57).put('painted_wooden_chair_01', -1.9, -2.2, Q).top('electric_stove', 0.4, -3.15, 0, 0.88).put('painted_wooden_bench', -1.6, 3.2, PI).floor([-1.0, 0.8]);
  const S = 'brick_rough' as const, P = 'planks_ext' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext: P, int: B, floor: 'floor_earth', roof: 'bitumen', roofType: 'gable',
    walls: round(S, 'int_plaster', { back: [gap(-1.0, 1.6, 2.5), win(2.8, 3.8, 1.1, 2.0)], right: [win(-1.4, -0.6, 1.3, 2.0)] }),
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: -4.7, x1: -3.55, foot: -2.5, top: 2.1 },
    upper: {
      h: 2.5, int: B, floor: 'floor_wood', furniture: u.furniture, loot: u.loot,
      walls: [
        ...round(P, B, { front: [door(-2.8, -1.8), win(1.8, 3.0)], back: [win(-2.0, -0.8), door(2.0, 2.9), win(3.5, 4.3)], left: [win(-1.0, -0.1)], right: [win(-0.6, 0.4)] }),
        inner([1.0, -HD + 0.2], [1.0, HD - 0.2], [door(0.4, 1.3)], B, B),
      ],
    },
    fittings: [{ level: 1, list: gallery(-0.2, HW, -HD, -HD - 1.5, { foot: -5.2, posts: [-0.1, 2.4, 4.9] }) }],
    usage: ['Village'],
  };
}

/** The company shop: a tall front of boards with its name across it, the counter and its shelves, the store room and the keeper's own behind. */
export function merchantMinePlan(): Blueprint {
  const HW = 6, HD = 4, K = -0.9, g = new Floor();
  g.put('rack_wide', -5.46, 0.6, Q).put('rack_wide', -5.46, 2.7, Q).case('Shelf_01', -3.2, K + 0.45, 0, [0.66, 1.22, 1.75]).case('Shelf_01', -1.7, K + 0.45, 0, [0.66, 1.22, 1.75]).case('Shelf_01', -0.2, K + 0.45, 0, [0.66, 1.22, 1.75])
    .put('wooden_crate_01', 2.0, 3.3, 0.2).put('barrel_03', 5.4, 3.3, 0).put('barrel_03', 4.8, 3.45, 0.4).put('painted_wooden_bench', 3.4, K + 0.5, 0).floor([1.0, 2.2], [4.0, 1.2]);
  g.shelves(-5.45, -2.6, Q).put('wooden_military_crate', -3.0, -3.4, 0).put('crate_big', -1.6, -3.2, 0.1).put('Barrel_01', -0.5, -3.4).floor([-2.6, -1.8]);
  g.bed(5.35, -2.9, 0).put('wood_stove', 1.2, -3.55, 0).top('WoodenTable_01', 3.0, -2.6, 0, 0.57).put('painted_wooden_chair_01', 2.6, -1.8, PI).floor([4.2, -1.6]);
  const ext = 'boards_pale' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext, int: 'int_painted', floor: 'floor_wood', roof: 'roof_shifer', roofType: 'gable', dress: { trim: 'trim' },
    walls: [
      ...round(ext, 'int_painted', { front: [win(-4.8, -2.4, 0.8, 2.2), door(-0.6, 0.6, 2.2), win(2.4, 4.8, 0.8, 2.2)], back: [door(-4.6, -3.6), win(-1.8, -1.0), win(2.4, 3.3)], left: [win(1.2, 2.2, 1.95, 2.45)], right: [door(1.6, 2.5), win(-2.6, -1.8)] }),
      inner([-HW + 0.2, K], [HW - 0.2, K], [door(1.6, 2.5)], 'int_painted', 'int_plaster'), inner([0.6, -HD + 0.2], [0.6, K - 0.1], [door(-1.95, -1.1)], 'int_plaster', 'int_painted'),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [
      { key: 'planks', x0: -4.0, x1: 0.8, y0: 0, y1: 0.98, z0: 0.9, z1: 1.45 }, { key: 'trim', x0: -4.1, x1: 0.9, y0: 0.98, y1: 1.03, z0: 0.8, z1: 1.55, soft: true },
      // (the tall front: boards on the wall's face up over the eave, a rail along its top)
      { key: 'boards_pale', x0: -5.9, x1: 5.9, y0: 2.62, y1: 4.5, z0: HD + 0.5, z1: HD + 0.58 }, { key: 'trim', x0: -6.0, x1: 6.0, y0: 4.5, y1: 4.62, z0: HD + 0.42, z1: HD + 0.66 }, { key: 'trim', x0: -6.0, x1: -5.86, y0: 2.6, y1: 4.5, z0: HD + 0.44, z1: HD + 0.62 },
      { key: 'trim', x0: 5.86, x1: 6.0, y0: 2.6, y1: 4.5, z0: HD + 0.44, z1: HD + 0.62 },
      ...gallery(-HW, HW, HD, HD + 2.0, { foot: -1.2, roof: 2.5, ways: [[-1.4, 1.4], [HW - 1.2, HW]], posts: [-5.92, -3.6, -1.4, 1.4, 3.6, 5.92], ends: 'left' }),
    ] }],
    sign: { x: 0, y: 3.55, text: 'ГОРНЯК', sub: 'ПРОДУКТЫ', out: 0.57, size: 1.7 },
    usage: ['Shop'],
  };
}

/** The miners' club: a foyer between two small rooms, the hall with its benches and its stage, the stage's own door to the yard. */
export function clubMinePlan(): Blueprint {
  const HW = 8, HD = 5, F = -4.2, S = 5.0, UP = 0.62, g = new Floor();
  // (long along x, as a gable runs: the foyer at its left end, the stage at its right)
  for (const x of [-2.6, -1.2, 0.2, 1.6, 3.0]) for (const z of [-2.9, -1.7, 1.7, 2.9]) if (!(x === 1.6 && z === 1.7) && !(x === -2.6 && z === -2.9)) g.put('painted_wooden_bench', x, z, -Q + ((x * 7 + z * 3) % 3) * 0.05);
  g.put('painted_wooden_bench', 1.9, 0.5, 0.7).put('scandinavian_masonry_heater', -3.7, -4.35, 0).put('rack_wide', -0.9, 4.46, PI).floor([-0.4, 0.2], [2.2, -0.4], [4.2, 3.6]);
  // (what is on the stage stands on its boards)
  g.put('gun_rack', 6.6, -4.5, 0, UP).put('wooden_military_crate', 7.2, 3.6, Q, UP).put('crate_big', 6.4, 4.3, 0.1, UP).put('steel_table', 6.4, 0, 0, UP);
  g.loot.push([6.4, UP + 0.78, 0], [7.0, UP + 0.02, -2.0]);
  g.top('metal_office_desk', -6.6, 3.4, PI, 0.8).put('SchoolChair_01', -6.6, 4.3, PI).case('Shelf_01', -7.55, 2.4, Q, [0.66, 1.22]).put('steel_locker', -4.8, 4.5, PI).floor([-5.4, 2.6]);
  g.case('wooden_bookshelf_worn', -7.5, -3.75, Q, [0.67, 1.28]).case('wooden_bookshelf_worn', -7.5, -2.35, Q, [0.67, 1.28]).top('WoodenTable_01', -5.6, -3.4, 0, 0.57).put('painted_wooden_chair_01', -5.2, -2.7, PI).floor([-6.4, -2.2]);
  const ext = 'plaster_yellow' as const, I = 'int_painted' as const;
  return {
    w: HW * 2, d: HD * 2, h: 4.0, ext, int: I, floor: 'floor_wood', roof: 'roof_sage', roofType: 'gable',
    dress: { plinth: { h: 0.55, key: 'plinth' }, trim: 'trim_white', piers: { front: [-7.9, -4.2, -0.9, 2.4, 7.9], back: [-7.9, -4.2, -0.9, 2.4, 7.9], w: 0.42, key: 'trim_white' }, bands: 'trim_white' },
    walls: [
      ...round(ext, I, { front: [win(-6.8, -5.6, 1.0, 2.8), win(-3.3, -1.9, 1.0, 3.0), win(0.1, 1.5, 1.0, 3.0), door(3.2, 4.4, 2.5)], back: [win(-6.8, -5.6, 1.0, 2.8), win(-3.3, -1.9, 1.0, 3.0), win(0.1, 1.5, 1.0, 3.0), win(3.2, 4.2, 1.0, 3.0)], left: [door(-0.8, 0.8, 2.6)], right: [door(1.4, 2.4, 2.9)] }),
      inner([F, -HD + 0.2], [F, HD - 0.2], [door(-0.7, 0.7, 2.4)], I, I), inner([-HW + 0.2, 1.6], [F - 0.1, 1.6], [door(-5.6, -4.7)], I, I), inner([-HW + 0.2, -1.6], [F - 0.1, -1.6], [door(-5.6, -4.7)], I, I),
    ],
    furniture: g.furniture, loot: g.loot,
    // (the stage: knee high, its steps, the wings of its arch)
    fittings: [{ level: 0, list: [
      { key: 'floor_wood', x0: S, x1: HW - 0.21, y0: 0, y1: UP, z0: -HD + 0.21, z1: HD - 0.21 }, { key: 'trim', x0: S - 0.06, x1: S, y0: 0, y1: 0.66, z0: -HD + 0.21, z1: HD - 0.21 },
      { key: 'planks', x0: S - 0.42, x1: S - 0.06, y0: 0, y1: 0.4, z0: 3.4, z1: 4.6 }, { key: 'planks', x0: S - 0.78, x1: S - 0.42, y0: 0, y1: 0.2, z0: 3.4, z1: 4.6 },
      { key: 'trim_white', x0: S, x1: S + 0.22, y0: 0.62, y1: 3.98, z0: -HD + 0.21, z1: -3.1 }, { key: 'trim_white', x0: S, x1: S + 0.22, y0: 3.2, y1: 3.98, z0: -3.1, z1: 3.1 }, { key: 'trim_white', x0: S, x1: S + 0.22, y0: 0.62, y1: 3.98, z0: 3.1, z1: 3.3 },
    ] }],
    sign: { x: 3.8, y: 3.05, text: 'КЛУБ', sub: 'ШАХТЁР', out: 0.065, size: 1.5 },
    usage: ['Town'],
  };
}

/** The canteen at the truck stop: windows along the road, the hall with its counter, the kitchen and its back door, two beds let to drivers. */
export function tavernRoadPlan(): Blueprint {
  const HW = 6.5, HD = 3.5, K = -0.9, g = new Floor();
  for (const [x, z] of [[-4.6, 2.2], [-2.2, 2.3], [1.6, 2.2], [4.2, 2.3]] as [number, number][]) g.top('painted_wooden_table', x, z, 0, 0.78).put('painted_wooden_chair_01', x - 0.7, z + 0.1, Q).put('painted_wooden_chair_01', x + 0.75, z - 0.1, -Q);
  g.case('Shelf_01', -3.4, K + 0.42, 0, [0.66, 1.22, 1.75]).floor([5.6, 0.2], [-5.6, 0.6]);
  g.top('electric_stove', -5.9, -2.0, Q, 0.88).top('steel_table', -4.0, -3.1, Q, 0.8, 2).shelves(-2.3, -3.1, 0).put('barrel_03', -5.8, -3.1, 0).floor([-3.2, -1.8]);
  g.bed(1.0, -2.3, 0).bed(4.9, -2.3, 0).top('painted_wooden_cabinet', 2.6, -2.95, 0, 1.2).put('steel_locker', 5.95, -1.5, -Q).floor([3.6, -1.6]);
  const ext = 'brick_white' as const, I = 'int_painted' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext, int: I, floor: 'floor_quarry', roof: 'roof_tar', roofType: 'gable', dress: { plinth: { h: 0.45, key: 'plinth' }, trim: 'trim_white' },
    walls: [
      ...round(ext, I, { front: [win(-5.8, -3.6, 0.8, 2.2), win(-3.2, -1.2, 0.8, 2.2), door(-0.5, 0.6, 2.2), win(1.2, 3.2, 0.8, 2.2), win(3.6, 5.8, 0.8, 2.2)], back: [door(-3.3, -2.4), win(0.6, 1.4, 1.2, 2.0), win(4.4, 5.2, 1.2, 2.0)], left: [win(0.8, 2.2, 0.8, 2.2)], right: [door(0.6, 1.5)] }),
      inner([-HW + 0.2, K], [HW - 0.2, K], [door(-1.7, -0.8), door(3.1, 4.0)], I, I), inner([-0.2, -HD + 0.2], [-0.2, K - 0.1], [], I, I),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [{ key: 'tile_dado', x0: -5.4, x1: -2.2, y0: 0, y1: 1.0, z0: 0.5, z1: 1.0 }, { key: 'steel', x0: -5.5, x1: -2.1, y0: 1.0, y1: 1.04, z0: 0.42, z1: 1.08, soft: true }] }],
    sign: { x: 0, y: 3.62, text: 'СТОЛОВАЯ', sub: 'ГОРЯЧИЕ ОБЕДЫ', out: 0.03, size: 1.4 },
    usage: ['Shop'],
  };
}

/** The pit ponies' stable, the town's still: four stalls behind an open front, the tack room at one end, hay on the boards over them. */
export function barnStablePlan(): Blueprint {
  const HW = 5.5, HD = 3.2, g = new Floor();
  g.shelves(5.0, -2.2, -Q, [1, 2]).put('bb_workbench', 4.95, 0.6, PI).put('Barrel_01', 3.4, -2.7).put('rope_coil_hemp', 4.95, -0.4, 0, 0.0).floor([4.0, 1.8], [-3.6, 0.8]);
  g.put('firewood', 1.9, -2.5, 0.2).put('wooden_crate_01', -4.8, 2.5, 0.1).floor([0.4, 1.6]);
  const ext = 'planks_ext' as const, rail = (x: number): Fitting[] => [0.3, 0.75, 1.2].map((y) => ({ key: B, x0: x - 0.04, x1: x + 0.04, y0: y, y1: y + 0.22, z0: -HD + 0.21, z1: 0.4 }));
  return {
    w: HW * 2, d: HD * 2, h: 2.9, ext, int: B, floor: 'floor_earth', roof: 'roof_iron', roofType: 'shed',
    walls: [
      ...round(ext, B, { front: [gap(-5.0, -2.6, 2.5), gap(-2.0, 0.2, 2.5), gap(0.8, 2.4, 2.5), door(3.5, 4.5)], back: [win(-4.0, -3.4, 1.7, 2.2), win(-1.2, -0.6, 1.7, 2.2)], right: [win(-1.0, 0.0)] }),
      inner([2.8, -HD + 0.2], [2.8, HD - 0.2], [door(1.6, 2.5)], B, B),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [...rail(-3.2), ...rail(-1.1), ...rail(1.0), { key: 'trim', x0: -5.2, x1: 2.6, y0: 0.0, y1: 0.55, z0: -2.95, z1: -2.88 }, { key: B, x0: -5.28, x1: 2.68, y0: 2.3, y1: 2.36, z0: -2.98, z1: -0.9 }] }],
    usage: ['Farm'],
  };
}

/** The miners' barracks over the gorge: the canteen and the wash room below, three rooms of bunks above, and along its whole face a gallery every one of them opens onto. */
export function barracksMinePlan(): Blueprint {
  const HW = 9, HD = 4, g = new Floor(), u = new Floor();
  for (const [x, z] of [[-7.0, 1.9], [-4.4, 2.0], [-7.0, -0.4], [-4.4, -0.3]] as [number, number][]) g.top('WoodenTable_01', x, z, 0, 0.57).put('painted_wooden_bench', x, z + 0.8, PI).put('painted_wooden_bench', x, z - 0.8, 0);
  g.top('electric_stove', -2.0, -3.5, 0, 0.88).case('Shelf_01', -4.0, -3.6, 0, [0.66, 1.22, 1.75]).put('barrel_03', -7.8, -3.4, 0).floor([-5.8, -2.4], [-2.4, 0.8]);
  g.put('steel_locker', 0.5, -3.5, 0).put('steel_locker', 1.6, -3.5, 0).put('steel_locker', 2.7, -3.5, 0).put('painted_wooden_bench', 1.6, -1.6, 0).put('painted_wooden_bench', 3.6, 1.0, Q).put('wood_stove', 0.0, 3.4, PI).floor([2.4, 0.4], [4.6, -2.6], [5.4, 2.4]);
  for (const x0 of [-8.4, -3.6]) for (const [dx, z, r] of [[0, -2.8, 0], [1.5, -2.8, 0], [3.3, -2.8, 0], [0, 2.2, PI]] as [number, number, number][]) u.bed(x0 + dx, z, r, dx !== 1.5);
  u.top('WoodenTable_01', -5.6, 0.6, 0, 0.57).put('painted_wooden_stool', -6.3, 1.0, 0.3).top('WoodenTable_01', -1.2, 0.6, 0, 0.57).put('painted_wooden_stool', -0.6, 1.1, 0.3).floor([-7.2, 0.4], [-2.4, 1.8]);
  u.bed(2.0, -2.8, 0).bed(3.6, -2.8, 0).top('painted_wooden_cabinet', 5.0, -3.45, 0, 1.2).put('steel_locker', 5.4, 3.5, PI).floor([3.4, 0.6]);
  const ext = 'planks_ext' as const;
  return {
    w: HW * 2, d: HD * 2, h: 2.9, ext, int: B, floor: 'floor_wood', roof: 'roof_shifer', roofType: 'gable',
    walls: [
      ...round('stone_ext', B, { front: [win(-7.6, -6.6), door(-5.6, -4.6), win(-3.4, -2.4), win(0.6, 1.6), door(4.4, 5.4)], back: [win(-7.6, -6.6), win(-5.4, -4.4), door(3.9, 4.9), win(0.9, 1.5, 1.6, 2.1)], left: [win(-1.0, 0.2)], right: [win(-2.4, -1.6)] }),
      inner([-0.9, -HD + 0.2], [-0.9, HD - 0.2], [door(1.4, 2.4)], B, B),
    ],
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: 7.5, x1: 8.65, foot: 2.4, top: -2.3 },
    upper: {
      h: 2.5, int: B, floor: 'floor_wood', furniture: u.furniture, loot: u.loot,
      walls: [
        ...round(ext, B, { front: [win(-7.9, -7.0), door(-6.2, -5.3), win(-3.4, -2.5), door(-1.4, -0.5), win(1.4, 2.3), door(3.4, 4.3), win(7.0, 7.9)], back: [win(-7.2, -6.3), win(-2.4, -1.5), win(2.4, 3.3)], left: [win(-0.8, 0.2)], right: [win(-0.4, 0.4)] }),
        inner([-4.1, -HD + 0.2], [-4.1, HD - 0.2], [door(-0.6, 0.3)], B, B), inner([1.0, -HD + 0.2], [1.0, HD - 0.2], [door(-0.6, 0.3)], B, B), inner([6.2, -HD + 0.2], [6.2, HD - 0.2], [door(-0.6, 0.3)], B, B),
      ],
    },
    // (its foot at the left end is where the outside stair comes up: src/world/rudnik/ways.ts)
    fittings: [{ level: 1, list: gallery(-HW, HW, HD, HD + 1.8, { foot: -3.6, roof: 2.38, posts: [-8.92, -5.9, -2.95, 0, 2.95, 5.9, 8.92], ends: 'right' }) }],
    sign: { x: -0.4, y: 2.45, text: 'ОБЩЕЖИТИЕ', sub: '№ 2', out: 0.09 },
    usage: ['Town'],
  };
}

/** The bath house: undressing room, wash room, steam room behind the great stove; its water by the barrel at the door. */
export function houseBanyaPlan(): Blueprint {
  const HW = 4.5, HD = 3, g = new Floor();
  g.put('painted_wooden_bench', -3.9, -1.6, Q).put('painted_wooden_bench', -2.6, 2.45, PI).put('steel_locker', -4.0, 2.4, PI).case('Shelf_01', -1.75, -2.4, 0, [0.66, 1.22]).floor([-2.8, 0.2]);
  g.put('barrel_03', 1.3, -2.4, 0).put('barrel_03', 0.6, -2.5, 0.5).put('painted_wooden_bench', 1.2, 2.45, PI).put('wood_stove', 1.45, -0.4, -Q).floor([0.0, 1.0]);
  g.put('firewood', 2.6, 2.3, 0.3).floor([3.0, 0.6]);
  const S = 'stone_ext' as const;
  return {
    w: HW * 2, d: HD * 2, h: 2.4, ext: S, int: B, floor: 'floor_concrete', roof: 'roof_tar', roofType: 'gable', dress: { trim: 'trim' },
    walls: [
      ...round(S, B, { front: [door(-3.4, -2.4), win(0.2, 0.9, 1.2, 1.9)], back: [win(-0.2, 0.4, 1.4, 1.9)], left: [win(-0.4, 0.4, 1.2, 1.9)], right: [door(1.2, 2.1)] }),
      inner([-1.2, -HD + 0.2], [-1.2, HD - 0.2], [door(0.2, 1.1)], B, B), inner([2.0, -HD + 0.2], [2.0, HD - 0.2], [door(0.6, 1.4)], B, B),
    ],
    furniture: g.furniture, loot: g.loot,
    // (the shelves of the steam room, one over the other)
    fittings: [{ level: 0, list: [{ key: B, x0: 2.2, x1: 4.3, y0: 0.42, y1: 0.48, z0: -2.8, z1: -1.0 }, { key: B, x0: 2.2, x1: 4.3, y0: 0.9, y1: 0.96, z0: -2.8, z1: -1.9 }, { key: 'trim', x0: 2.2, x1: 4.3, y0: 0, y1: 0.42, z0: -1.08, z1: -1.0 }] }],
    sign: { x: -1.2, y: 1.76, text: 'БАНЯ', sub: 'ЖЕН. ВТ  МУЖ. СБ', size: 0.9, board: '#5b4a33' },
    usage: ['Village'],
  };
}

/** The town's office: the post's counter below, the stair behind it, the council's room above with its balcony over the street. */
export function officeMinePlan(): Blueprint {
  const HW = 5.5, HD = 4, g = new Floor(), u = new Floor();
  g.put('painted_wooden_bench', -4.8, 2.4, Q).case('Shelf_01', -4.9, -2.2, Q, [0.66, 1.22, 1.75]).case('Shelf_01', -4.9, -0.8, Q, [0.66, 1.22, 1.75]).top('metal_office_desk', -2.0, -2.6, 0, 0.8).put('SchoolChair_01', -2.0, -3.3, 0).put('steel_locker', 0.4, -3.5, 0)
    .put('steel_locker', 1.3, -3.5, 0).put('painted_wooden_bench', 2.4, 3.45, PI).floor([-1.4, 1.8], [-3.2, -1.2], [2.6, 0.6]);
  u.top('metal_office_desk', -3.2, -0.6, Q, 0.8).put('SchoolChair_01', -4.1, -0.6, Q).case('wooden_bookshelf_worn', -1.95, -3.6, 0, [0.67, 1.28]).case('wooden_bookshelf_worn', -0.55, -3.6, 0, [0.67, 1.28]).put('gun_rack', -4.2, -3.47, 0).put('sofa_02', -4.0, 3.2, PI).floor([-1.6, 1.4]);
  u.bed(1.9, 2.4, 0).put('steel_locker', 0.6, 3.5, PI).put('vintage_radio_transceiver', 1.8, -3.4, 0, 0.72).put('WoodenTable_01', 1.8, -3.35, 0).floor([1.8, 0.2]);
  const S = 'brick_white' as const, P = 'plaster_green' as const, I = 'office_wall' as const;
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext: P, int: I, floor: 'floor_lino', roof: 'roof_tin', roofType: 'gable',
    dress: { plinth: { h: 0.5, key: 'plinth' }, trim: 'trim_white', bands: 'trim_white', dado: { office_wall: 'office_dado' } },
    walls: [
      ...round(S, I, { front: [win(-4.4, -2.8), door(-0.6, 0.6, 2.3), win(2.2, 3.6)], back: [win(-3.0, -1.8), door(1.8, 2.7)], left: [win(0.4, 1.6)], right: [win(-0.6, 0.6, 1.3, 2.1)] }),
      inner([-HW + 0.2, 0.2], [0.8, 0.2], [{ a: -3.6, b: -1.4, bottom: 1.0, top: 2.1, kind: 'gap' }, door(-0.3, 0.6)], I, I),
    ],
    furniture: g.furniture, loot: g.loot,
    stairs: { x0: 4.05, x1: 5.25, foot: 2.6, top: -2.1 },
    upper: {
      h: 2.8, int: I, floor: 'floor_wood', furniture: u.furniture, loot: u.loot,
      walls: [
        ...round(P, I, { front: [win(-4.4, -2.8), door(-0.6, 0.6, 2.2), win(2.2, 3.6)], back: [win(-3.4, -2.2), win(1.0, 2.0)], left: [win(-0.8, 0.6)], right: [win(-0.4, 0.6)] }),
        inner([0.0, -HD + 0.2], [0.0, -0.4], [door(-2.0, -1.1)], I, I), inner([0.9, -0.3], [0.9, HD - 0.2], [door(0.4, 1.3)], I, I), inner([0.1, -0.35], [3.9, -0.35], [door(2.6, 3.5)], I, I),
      ],
    },
    fittings: [{ level: 1, list: gallery(-1.7, 1.7, HD, HD + 1.4, { foot: -3.4, posts: [-1.6, 1.6] }) }],
    sign: { x: 0, y: 2.57, text: 'ПОССОВЕТ', sub: 'ПОЧТА  ТЕЛЕГРАФ', size: 0.98 },
    usage: ['Town'],
  };
}
