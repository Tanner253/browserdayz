// What PRIOZERNY was for besides sleeping in (2026-12-28): the House of Culture on the square, the post office and the
// militia across it, the clinic and the school. Rooms, stairs, doors and what is kept in them; the faces' own parts
// (columns, pediment, canopies) stand out as fittings, so that a body and a shot stop on them.

import type { Deck, Well } from '../buildings';
import { door, gap, grille, win } from '../blueprints/types';
import { type Blueprint, type Fitting, type Level, type MatKey, type Opening, type WallDef, Floor, PI, Q, across, along, lamp, lengthways, roll, stairHead } from './rooms';

const T = 0.2;
const joins = (o: Opening): Opening => ({ ...o, join: true });
/** a box standing on the ground outside: from so far under the floor up */
const box = (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, more: Partial<Fitting> = {}): Fitting => ({ key, x0, x1, y0, y1, z0, z1, ...more });
/** broad steps down from a landing's edge at `z`, to +z: each a hand lower and a foot's length farther out */
export const steps = (x0: number, x1: number, z: number, n: number, key: MatKey = 'concrete', top = -0.05): Fitting[] => Array.from({ length: n }, (_, k) => box(key, x0, x1, -1.6, top - 0.16 * (k + 1), z + 0.32 * k, z + 0.32 * (k + 1)));
/** a canopy over a door: a slab out of the wall on two pipes */
export const porch = (x: number, z: number, wide: number, y: number, deep = 1.6, posts = true): Fitting[] => [
  box('concrete', x - wide / 2, x + wide / 2, y, y + 0.16, z, z + deep), box('roof_iron', x - wide / 2 - 0.04, x + wide / 2 + 0.04, y + 0.16, y + 0.2, z, z + deep + 0.05, { soft: true }),
  ...(posts ? [-1, 1].map((s) => box('steel', x + s * (wide / 2 - 0.12) - 0.045, x + s * (wide / 2 - 0.12) + 0.045, -1.2, y, z + deep - 0.2, z + deep - 0.11)) : []),
];
const row = (n: number, from: number, step: number, o: (x: number, k: number) => Opening) => Array.from({ length: n }, (_, k) => o(from + step * k, k));
const level = (h: number, int: MatKey, floor: MatKey, walls: WallDef[], f: Floor): Level => ({ h, int, floor, walls, furniture: f.furniture, loot: f.loot });

// ------------------------------------------------------------------------------------------------ the House of Culture

/**
 * Its front: a foyer the width of the house behind six columns, a stair at either end, the library over it with its
 * windows on the square, and the projector's room looking into the hall behind. The way to the hall is through it.
 */
export function culturePlan(): Blueprint {
  const HW = 17, HD = 5, X = HW - T, Z = HD - T, ext: MatKey = 'church_ochre', H = 3.8, U = 3.4;
  const wells: Well[] = [{ x0: -X, x1: -X + 3, land: -0.6, far: -Z }, { x0: X - 3, x1: X, land: -0.6, far: -Z }];
  const doors = [-3.7, 0, 3.7].map((x) => door(x - 0.85, x + 0.85, 2.7)), wide = (x: number): Opening => win(x - 0.8, x + 0.8, 0.55, 3.2);
  const g = new Floor();
  // the foyer: the cloakroom's counter to one side, the tickets to the other, benches along the wall, a barricade nobody came back to
  g.top('hospital_desk', 11.0, 1.9, -Q, 0.78, 2).put('SchoolChair_01', 12.1, 1.9, -Q).top('lab_counter', -10.1, 1.42, Q, 0.9, 2);
  for (const z of [0.74, 2.4, 4.0]) g.put('rack_wide', -12.3, z, 0);
  g.top('hospital_bench', -5.6, -4.45, 0, 0.46).top('hospital_bench', 5.6, -4.45, 0, 0.46).put('hospital_bench', 1.6, 3.2, 1.2).put('cardboard_box_01', 6.4, 3.6, 0.4).put('extinguisher_box', 7.6, -4.76, 0, 1.05);
  g.floor([-1.2, 1.0], [4.6, 1.4], [-13.4, 3.6], [13.6, 3.8]);
  const u = new Floor();
  // over it: the library (its cases in rows), the readers' tables on the windows, the director at the end
  for (const x of [-9.4, -7.6, -5.8]) for (const z of [-1.0, 1.0]) u.case('wooden_bookshelf_worn', x, z, Q, roll(x, z) < 0.5 ? [0.67] : [1.28]);
  for (const x of [-9, -5, 5]) u.top('WoodenTable_01', x, 3.4, 0, 0.57).put('painted_wooden_chair_01', x - 0.4, 2.6, 0.1).put('painted_wooden_chair_01', x + 0.5, 2.55, -0.2);
  u.top('metal_office_desk', 10.4, 2.8, -Q, 0.81).put('GreenChair_01', 11.4, 2.8, -Q).put('sofa_02', 11.0, -0.7, 0).put('filing_cabinet', 12.9, 4.3, PI);
  u.put('steel_table', 0, -3.2, 0).put('hospital_pc', 0.1, -3.4, PI, 0.8).put('SchoolChair_01', 1.2, -2.8, -Q).floor([-1.8, -2.2], [-11.6, 3.4], [6.2, 1.2], [2.2, 3.6]);
  const f0: Fitting[] = [
    // the portico: a floor on the square's level, its steps, the columns with their feet and heads, what lies over them
    // (the fascias and the columns' round selves: src/world/priozerny/culture.ts)
    box('concrete', -10.4, 10.4, -1.6, -0.035, HD, HD + 3.7), ...steps(-10.4, 10.4, HD + 3.7, 5),
    ...[-9.3, -5.6, -1.9, 1.9, 5.6, 9.3].flatMap((x) => [
      box('trim_white', x - 0.5, x + 0.5, -0.035, 0.22, HD + 2.55, HD + 3.55),
      box('trim_white', x - 0.36, x + 0.36, 0.22, 6.5, HD + 2.69, HD + 3.41, { bare: true }),
    ]),
    box('trim_white', -10.3, 10.3, 6.9, 7.75, HD, HD + 3.75), box('trim_white', -10.55, 10.55, 7.75, 7.95, HD, HD + 4.0),
    lamp(H, -8, 0.4), lamp(H, 0, 0.4), lamp(H, 8, 0.4),
  ];
  const levels = [level(U, 'office_wall', 'floor_wood', [
    { side: 'front', ext, int: 'office_wall', openings: row(9, -14.8, 3.7, (x) => win(x - 0.8, x + 0.8, 0.5, 2.85)) },
    { side: 'back', ext, int: 'office_wall', openings: [win(-15.8, -14.9, 1.9, 2.8), joins(gap(-1.6, -0.9, 1.6)), joins(gap(0.6, 1.3, 1.6)), win(14.9, 15.8, 1.9, 2.8)].map((o) => (o.kind === 'gap' ? { ...o, bottom: 1.05 } : o)), covered: [[-11, 11]] },
    { side: 'left', ext, int: 'office_wall', openings: [win(1.4, 2.8, 0.7, 2.6)] }, { side: 'right', ext, int: 'office_wall', openings: [win(1.4, 2.8, 0.7, 2.6)] },
    lengthways(-X + 3.1, -Z, Z, [door(1.2, 2.2)], 'int_painted', 'office_wall'), lengthways(X - 3.1, -Z, Z, [door(1.2, 2.2)], 'office_wall', 'int_painted'),
    lengthways(9.0, -Z, Z, [door(1.4, 2.3)], 'office_wall', 'office_wall'), across(-1.6, -3.0, 8.9, [door(4.4, 5.3)], 'office_wall', 'int_plaster'), lengthways(-3.1, -Z, -1.5, [], 'office_wall', 'int_plaster'),
  ], u)];
  const heads = wells.map((w) => stairHead(w, -HD, 0.9, ext));
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'paint_green', floor: 'floor_quarry', roof: 'bitumen', roofType: 'flat',
    walls: [
      { side: 'front', ext, int: 'paint_green', openings: [wide(-14.8), wide(-11.1), wide(-7.4), ...doors, wide(7.4), wide(11.1), wide(14.8)] },
      { side: 'back', ext, int: 'paint_green', openings: [win(-15.8, -14.9, 2.2, 3.1), joins(gap(-3.6, -1.6, 2.6)), joins(gap(1.6, 3.6, 2.6)), win(14.9, 15.8, 2.2, 3.1)], covered: [[-11, 11]] },
      { side: 'left', ext, int: 'int_painted', openings: [door(1.4, 2.5, 2.3)] }, { side: 'right', ext, int: 'int_painted', openings: [door(1.4, 2.5, 2.3)] },
      lengthways(-X + 3.1, -Z, Z, [gap(1.2, 2.6, 2.5)], 'int_painted', 'paint_green'), lengthways(X - 3.1, -Z, Z, [gap(1.2, 2.6, 2.5)], 'paint_green', 'int_painted'),
      lengthways(-8.7, 0.4, Z, [gap(1.0, 2.4, 2.4)], 'paint_green', 'paint_green'), across(0.3, -13.6, -8.6, [door(-11.4, -10.5)], 'paint_green', 'paint_green'),
    ],
    furniture: g.furniture, loot: g.loot, levels, wells,
    deck: { parapet: 0.9, h: heads[0].h, walls: heads.flatMap((q) => q.walls), roofs: heads.flatMap((q) => q.roofs), boxes: heads.flatMap((q) => q.boxes) as Deck['boxes'], furniture: [], loot: [[2, 0.05, 1.2]], open: [{ side: 'back', a: -1.2, b: 1.2 }] },
    fittings: [{ level: 0, list: f0 }, { level: 1, list: [lamp(U, -8, 0.4), lamp(U, 3, 0.4)] }],
    dress: { plinth: { h: 0.8, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white', piers: { front: [-16.6, -12.95, 12.95, 16.6], left: [-4.6, 4.6], right: [-4.6, 4.6], w: 0.5, key: 'trim_white' }, dado: { int_painted: 'office_dado', paint_green: 'ward_dado', office_wall: 'office_dado' } },
    usage: ['Town'],
  };
}

/** the hall behind it: the seats down to a stage, the curtain's beam, a door at the back of the stage and one each side under the balcony; high, dark, one great room */
export function cultureHallPlan(): Blueprint {
  const HW = 11, HD = 8, Z = HD - T, H = 7.4, ext: MatKey = 'church_ochre', g = new Floor(), st = -3.6;
  for (let r = 0; r < 5; r++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    // (rows of the same bench, some pushed aside, some burnt for a fire)
    const n = r * 7 + k + (s > 0 ? 40 : 0);
    if (roll(n, 3) < 0.2) continue;
    const askew = roll(n, 4) < 0.14;
    g.put('painted_wooden_bench', s * (1.6 + k * 1.75 + 0.6) + (askew ? 0.3 : 0), -0.6 + r * 1.25 + (askew ? 0.4 : 0), PI + (askew ? 0.7 : 0.03 * (roll(n, 5) - 0.5)));
  }
  g.floor([0, 2.2], [-7.6, 0.6], [6.9, 5.2]).put('cardboard_box_01', -9.6, 7.4, 0.3).put('old_bed_frame', 9.4, 4.6, 0.1);
  // on the stage: whoever slept here made a camp of it
  const up = 0.95;
  g.put('sofa_02', -3.2, -6.4, 0.3, up).put('WoodenTable_01', 0.6, -5.8, 0.2, up).put('wooden_military_crate', 4.4, -6.8, 0.5, up).put('crate_big', 6.0, -7.1, 0.1, up).put('crate_big', -6.6, -7.1, 0.2, up);
  g.loot.push([0.3, up + 0.58, -5.8], [4.4, up + 0.5, -6.8], [-3.4, up + 0.5, -6.4], [2.2, up + 0.02, -4.8]);
  const list: Fitting[] = [
    box('planks', -8.4, 8.4, 0, up, -Z, st), ...[-1, 1].flatMap((s) => Array.from({ length: 4 }, (_, k) => box('planks', s > 0 ? 6.6 : -7.8, s > 0 ? 7.8 : -6.6, 0, up - 0.19 * (k + 1), st + 0.3 * k, st + 0.3 * (k + 1)))),
    // the frame round the stage, and the curtain drawn back either side
    box('trim_white', -8.4, -7.6, up, 6.4, st - 0.5, st - 0.1), box('trim_white', 7.6, 8.4, up, 6.4, st - 0.5, st - 0.1), box('trim_white', -8.4, 8.4, 5.6, 6.4, st - 0.5, st - 0.1),
    // (the curtain itself: src/world/priozerny/culture-inside.ts)
    ...[-5, 0, 5].flatMap((x) => [lamp(H, x, 1), lamp(H, x, 5)]),
  ];
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'paint_rose', floor: 'floor_wood', roof: 'bitumen', roofType: 'flat', joined: ['front'], levels: [], wells: [],
    walls: [
      { side: 'back', ext, int: 'paint_rose', openings: [{ ...door(-9.9, -8.9, 2.2) }] },
      { side: 'left', ext, int: 'paint_rose', openings: [door(5.8, 6.8, 2.2), ...[-1.9, 1.1, 4.1].map((z) => win(z - 0.7, z + 0.7, 3.4, 5.8))] },
      { side: 'right', ext, int: 'paint_rose', openings: [door(5.8, 6.8, 2.2), ...[-1.9, 1.1, 4.1].map((z) => win(z - 0.7, z + 0.7, 3.4, 5.8))] },
    ],
    furniture: g.furniture, loot: g.loot, fittings: [{ level: 0, list }],
    deck: { parapet: 0.6, h: 2, walls: [], roofs: [], furniture: [], loot: [[-3, 0.05, 0]], boxes: [-6, 0, 6].flatMap((x): Deck['boxes'] => [{ key: 'steel', x0: x - 0.8, x1: x + 0.8, y0: 0, y1: 1.1, z0: -3, z1: -1.6 }, { key: 'roof_iron', x0: x - 0.95, x1: x + 0.95, y0: 1.1, y1: 1.17, z0: -3.15, z1: -1.45, soft: true }]) },
    dress: { plinth: { h: 0.8, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white', piers: { left: [-3.4, -0.4, 2.6, 5.4], right: [-3.4, -0.4, 2.6, 5.4], w: 0.5, key: 'trim_white' } },
    usage: ['Town'],
  };
}

// ------------------------------------------------------------------------------------------------ the post office

export function postPlan(): Blueprint {
  const HW = 9, HD = 5, X = HW - T, Z = HD - T, ext: MatKey = 'plaster_yellow', well: Well = { x0: X - 3, x1: X, land: -0.5, far: -Z };
  const w = (x: number): Opening => win(x - 0.8, x + 0.8, 0.8, 2.4), g = new Floor(), u = new Floor();
  g.top('lab_counter', -6.2, 0.6, 0, 0.9, 1).top('lab_counter', -4.1, 0.6, 0, 0.9, 1).top('lab_counter', -2.0, 0.6, 0, 0.9, 1).put('hospital_bench', -8.4, 2.9, Q).put('trashbag', 3.0, 4.0, 0.3).floor([0.8, 2.6], [-6.4, 3.4]);
  along(g, { x0: -X, x1: 1.0, z0: -Z, z1: -1.4 }, [['n', -X + 0.2, 0.8, true], ['w', -Z + 0.8, -1.6], ['e', -4.0, -2.4]], ['cardboard_box_01', 'metal_office_desk', 'cardboard_box_01', 'cardboard_box_01', 'steel_frame_shelves_01', 'steel_frame_shelves_01'], 31, 70);
  g.put('rack_wide', -5, -2.0, 0).put('rack_wide', -2.8, -2.0, 0).floor([-6.8, -3.0]);
  along(u, { x0: -X, x1: -0.1, z0: -Z, z1: Z }, [['w', -4.4, 4.4], ['n', -7.4, -0.3, true], ['s', -7.6, -0.4, true]], ['steel_locker', 'steel_locker', 'metal_office_desk', 'metal_office_desk', 'metal_office_desk', 'filing_cabinet', 'metal_office_desk'], 33, 45);
  along(u, { x0: 0.1, x1: 5.6, z0: 0.5, z1: Z }, [['w', 1.6, 4.6], ['s', 0.4, 5.4, true]], ['wooden_bookshelf_worn', 'metal_office_desk', 'filing_cabinet', 'sofa_02'], 35, 60);
  const head = stairHead(well, -HD, 0.8, ext);
  return {
    w: HW * 2, d: HD * 2, h: 3.0, ext, int: 'office_wall', floor: 'floor_terrazzo', roof: 'bitumen', roofType: 'flat',
    walls: [
      { side: 'front', ext, int: 'office_wall', openings: [w(-7), w(-4.4), w(-1.8), door(0.4, 2.0, 2.4), w(4.2), w(7)] }, { side: 'back', ext, int: 'int_plaster', openings: [w(-6.4), door(-3.2, -2.1), w(-0.4), win(6.9, 7.8, 1.9, 2.8)] },
      { side: 'left', ext, int: 'office_wall', openings: [win(1.8, 3.2, 0.8, 2.4)] }, { side: 'right', ext, int: 'int_painted', openings: [door(1.4, 2.4)] },
      across(-0.35, -X, -0.4, [door(-1.6, -0.7)], 'office_wall', 'int_plaster'), lengthways(-0.3, 0.1, 0.9, [], 'office_wall', 'office_wall'), lengthways(1.1, -Z, -0.45, [], 'int_plaster', 'int_painted'), lengthways(X - 3.1, -Z, -0.4, [], 'int_painted', 'int_painted'), across(-0.3, 1.0, X - 3, [door(2.6, 3.5)], 'office_wall', 'int_painted'),
    ],
    furniture: g.furniture, loot: g.loot, wells: [well],
    levels: [level(2.9, 'office_wall', 'floor_lino', [
      { side: 'front', ext, int: 'office_wall', openings: [-7, -4.4, -1.8, 1.2, 4.2, 7].map(w) }, { side: 'back', ext, int: 'office_wall', openings: [-6.4, -3.4, -0.4, 3].map(w).concat(win(6.9, 7.8, 1.9, 2.8)) },
      { side: 'left', ext, int: 'office_wall', openings: [w(0)] }, { side: 'right', ext, int: 'office_wall', openings: [win(1.8, 3.2, 0.8, 2.4)] },
      lengthways(0, -Z, Z, [door(-1.8, -0.9)], 'office_wall', 'office_wall'), across(0.4, 0.1, X, [door(6.2, 7.1), door(1.2, 2.1)], 'office_wall', 'int_painted'), lengthways(X - 3.1, -Z, -0.5, [], 'int_painted', 'int_painted'),
    ], u)],
    deck: { parapet: 0.8, h: head.h, walls: head.walls, roofs: head.roofs, boxes: [...head.boxes, { key: 'steel', x0: -5.04, x1: -4.96, y0: 0, y1: 7, z0: -0.04, z1: 0.04 }, { key: 'steel', x0: -5.7, x1: -4.3, y0: 5.2, y1: 5.24, z0: -0.02, z1: 0.02, soft: true }, { key: 'steel', x0: -5.5, x1: -4.5, y0: 6.2, y1: 6.24, z0: -0.02, z1: 0.02, soft: true }], furniture: [], loot: [[-2, 0.05, 1.5]] },
    fittings: [{ level: 0, list: [...porch(1.2, HD, 3.2, 2.75, 1.7), lamp(3, -4, 2.6), lamp(3, 2, 2.6), lamp(3, -4, -3)] }, { level: 1, list: [lamp(2.9, -4, 0), lamp(2.9, 3, 2.6)] }],
    sign: { x: -4.4, y: 3.05, out: 0.055, size: 1.25, text: 'ПОЧТА · ТЕЛЕГРАФ', sub: 'POST OFFICE', board: '#2b4a7c', ink: '#eef0f2' },
    dress: { plinth: { h: 0.6, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white', dado: { office_wall: 'office_dado', int_painted: 'office_dado' } },
    usage: ['Town'],
  };
}

// ------------------------------------------------------------------------------------------------ the militia post

export function militiaPlan(): Blueprint {
  const HW = 6, HD = 4.5, X = HW - T, Z = HD - T, ext: MatKey = 'brick_white', well: Well = { x0: -X, x1: -X + 2.8, land: -0.2, far: -Z };
  const b = (x: number): Opening => ({ ...win(x - 0.6, x + 0.6, 0.95, 2.2), bars: true }), g = new Floor(), u = new Floor();
  // the desk faces the door; two cells behind bars; the arms' room is upstairs, with one door
  g.top('metal_office_desk', -0.1, 1.5, PI, 0.81, 1).put('SchoolChair_01', -0.1, 0.65, 0).put('filing_cabinet', -2.6, 0.45, 0).top('hospital_bench', 2.2, 3.95, PI, 0.46).floor([0.8, 2.2]);
  g.put('bed_cot', 1.0, -3.2, 0).put('bed_cot', 4.9, -3.2, 0).floor([1.8, -3.0], [4.0, -2.6]);
  u.top('steel_table', 3.2, -2.2, Q, 0.8, 1).put('gun_rack', 5.45, -2.4, -Q).put('gun_rack', 1.6, -3.97, 0).put('steel_locker', 3.9, -4.0, 0).put('wooden_military_crate', 1.35, -2.3, 0.2).floor([4.4, -0.8], [2.2, -1.2]);
  along(u, { x0: -X, x1: X, z0: 0.3, z1: Z }, [['s', -5.4, 5.4, true], ['e', 0.6, 3.6]], ['metal_office_desk', 'metal_office_desk', 'steel_locker', 'filing_cabinet', 'metal_office_desk'], 41, 60);
  const head = stairHead(well, -HD, 0.9, ext);
  return {
    w: HW * 2, d: HD * 2, h: 2.8, ext, int: 'office_wall', floor: 'floor_terrazzo', roof: 'bitumen', roofType: 'flat',
    walls: [
      { side: 'front', ext, int: 'office_wall', openings: [b(-4.4), b(-1.9), door(0.2, 1.3, 2.2), b(3.6)] }, { side: 'back', ext, int: 'cell_wall', openings: [{ ...win(1.1, 1.9, 1.7, 2.2), bars: true }, { ...win(4.0, 4.8, 1.7, 2.2), bars: true }, win(-5.0, -4.1, 1.75, 2.5)] },
      { side: 'left', ext, int: 'office_wall', openings: [door(1.6, 2.6)] }, { side: 'right', ext, int: 'office_wall', openings: [b(2)] },
      across(-0.05, -2.9, X, [door(-2.2, -1.3), grille(0.9, 2.4), grille(3.4, 5.2)], 'office_wall', 'cell_wall'), lengthways(-2.9, -Z, -0.1, [], 'int_painted', 'cell_wall'), lengthways(-0.6, -Z, -0.15, [], 'cell_wall', 'cell_wall'), lengthways(2.85, -Z, -0.15, [gap(-1.2, -0.5, 2.0)], 'cell_wall', 'cell_wall'),
    ],
    furniture: g.furniture, loot: g.loot, wells: [well],
    levels: [level(2.8, 'office_wall', 'floor_lino', [
      { side: 'front', ext, int: 'office_wall', openings: [-4.4, -1.4, 1.4, 4.4].map((x) => win(x - 0.6, x + 0.6, 0.9, 2.2)) }, { side: 'back', ext, int: 'cell_wall', openings: [win(-5.0, -4.1, 1.75, 2.5), b(3)] },
      { side: 'left', ext, int: 'office_wall', openings: [] }, { side: 'right', ext, int: 'office_wall', openings: [win(1.4, 2.6, 0.9, 2.2)] },
      across(0.15, -2.9, X, [door(-1.2, -0.3)], 'office_wall', 'cell_wall'), lengthways(-2.9, -Z, 0.05, [], 'int_painted', 'cell_wall'), lengthways(0.6, -Z, 0.05, [{ ...door(-1.4, -0.5) }], 'cell_wall', 'cell_wall'),
    ], u)],
    deck: { parapet: 0.9, h: head.h, walls: head.walls, roofs: head.roofs, boxes: head.boxes, furniture: [], loot: [[2, 0.05, 1]], usage: ['Police'] },
    fittings: [{ level: 0, list: [...porch(0.75, HD, 2.6, 2.5, 1.4), lamp(2.8, 1.4, 2)] }, { level: 1, list: [lamp(2.8, 0, 2.2)] }],
    sign: { x: 3.6, y: 2.68, out: 0.025, size: 1.1, text: 'МИЛИЦИЯ', sub: 'MILITIA', board: '#23365c', ink: '#eef0f2' },
    dress: { plinth: { h: 0.6, key: 'plinth' }, bands: 'trim', trim: 'trim', dado: { office_wall: 'office_dado', cell_wall: 'cell_dado', int_painted: 'office_dado' } },
    usage: ['Police'],
  };
}

// ------------------------------------------------------------------------------------------------ the clinic

export function clinicPlan(): Blueprint {
  const HW = 12, HD = 5.5, X = HW - T, Z = HD - T, ext: MatKey = 'plaster_green', well: Well = { x0: X - 3, x1: X, land: -1.0, far: -Z };
  const w = (x: number, more: Partial<Opening> = {}): Opening => ({ ...win(x - 0.75, x + 0.75, 0.85, 2.3), ...more }), g = new Floor(), u = new Floor(), XS = [-10, -7.2, -4.4, -1.6, 1.6, 4.4, 7.2, 10];
  // below: the hall and its desk, the doctors' rooms on the corridor, the dispensary behind its hatch
  g.top('hospital_desk', 1.25, 0.1, 0, 0.78, 1).put('SchoolChair_01', 1.2, -0.62, 0).top('hospital_bench', -2.4, 4.9, PI, 0.46).top('hospital_bench', 2.6, 2.3, -Q, 0.46).put('water_cooler', -3.25, 1.4, Q).floor([-1.4, 3.0]);
  g.bed(-6.4, 3.9, PI).put('ward_curtain', -7.6, 4.2, Q).top('lab_counter', -6.1, 0.95, 0, 0.9, 1).put('med_sink', -7.7, 0.96, 0).floor([-6.0, 2.6]);
  g.bed(-11.2, 4.1, PI).put('surgical_trolley', -8.7, 2.5, 1.3).put('med_cabinet', -11.5, 1.6, Q).floor([-9.8, 3.4]);
  g.shelves(3.3, 2.0, Q).shelves(3.3, 3.3, Q).shelves(3.3, 4.6, Q, [0, 2]).shelves(5.4, 5.0, PI).top('lab_counter', 5.4, 0.95, 0, 0.9, 2).put('med_cabinet', 7.1, 4.0, -Q).floor([5.2, 2.8]);
  g.top('steel_table', -9.2, -3.4, Q, 0.8, 1).put('surgical_lamp', -9.2, -3.4, 0.2, 2.4).put('instrument_tray', -9.5, -3.4, 0, 0.82).put('med_cabinet', -4.6, -4.95, 0).put('metal_office_desk', -2.4, -4.8, 0).floor([-7.4, -2.8], [-3.2, -2.6], [2.2, -3.4]);
  g.bed(1.6, -4.2, 0).bed(4.2, -4.2, 0).put('ward_curtain', 2.9, -4.2, Q);
  // above: two wards and the staff's room
  for (const x of [-10.8, -8.8, -6.8, -4.6, -2.6]) u.bed(x, 4.2, PI, roll(x, 1) < 0.5);
  for (const x of [1.4, 3.6, 5.8]) u.bed(x, 4.2, PI, roll(x, 1) < 0.6);
  u.put('ward_curtain', -7.8, 4.2, Q).put('ventilator', -3.6, 4.7, PI).put('med_cabinet', 8.4, 4.95, PI).top('surgical_trolley', 6.7, 1.5, 0.4, 0.9).floor([-9.0, 1.8], [3.2, 1.9]);
  along(u, { x0: -X, x1: 8.6, z0: -Z, z1: -1.1 }, [['n', -X + 0.2, 8.4, true]], ['metal_office_desk', 'med_sink', 'sofa_02', 'metal_office_desk', 'lab_counter', 'bed_cot', 'bed_cot'], 51, 60);
  const head = stairHead(well, -HD, 0.8, ext);
  return {
    w: HW * 2, d: HD * 2, h: 2.9, ext, int: 'ward_wall', floor: 'floor_lino', roof: 'bitumen', roofType: 'flat',
    walls: [
      { side: 'front', ext, int: 'ward_wall', openings: [w(-10), w(-7.2), w(-4.6), door(-0.9, 0.9, 2.4), w(4.6, { bars: true }), w(7.6, { bars: true }), w(10)] }, { side: 'back', ext, int: 'ward_wall', openings: [w(-10), w(-6), w(-2.2), w(1.6), w(5), win(9.8, 10.7, 1.85, 2.7)] },
      { side: 'left', ext, int: 'ward_wall', openings: [door(-0.65, 0.35)] }, { side: 'right', ext, int: 'ward_wall', openings: [door(0.9, 1.9)] },
      across(0.55, -X, -3.5, [door(-10.2, -9.3), door(-4.9, -4.0)], 'ward_wall', 'ward_wall'), across(0.55, 2.9, 7.5, [{ ...gap(4.4, 6.2, 2.1), bottom: 1.05 }], 'tile_wall', 'ward_wall'), across(-0.95, -X, 8.6, [door(-7.6, -6.7), door(-1.2, -0.3), door(6.2, 7.1)], 'ward_wall', 'tile_wall'),
      lengthways(-8.2, 0.65, Z, [], 'ward_wall', 'ward_wall'), lengthways(-3.5, 0.45, Z, [gap(2.4, 3.4)], 'ward_wall', 'ward_wall'), lengthways(2.9, 0.65, Z, [], 'ward_wall', 'tile_wall'), lengthways(7.5, 0.45, Z, [door(1.6, 2.5)], 'tile_wall', 'ward_wall'),
      lengthways(-5.6, -Z, -1.05, [], 'tile_wall', 'ward_wall'), lengthways(0.2, -Z, -1.05, [door(-2.2, -1.3)], 'ward_wall', 'ward_wall'), lengthways(X - 3.1, -Z, -1.05, [], 'ward_wall', 'int_painted'),
    ],
    furniture: g.furniture, loot: g.loot, wells: [well],
    levels: [level(2.8, 'ward_wall', 'floor_lino', [
      { side: 'front', ext, int: 'ward_wall', openings: XS.map((x) => w(x)) }, { side: 'back', ext, int: 'ward_wall', openings: [w(-10), w(-6), w(-2.2), w(1.6), w(5), win(9.8, 10.7, 1.85, 2.7)] },
      { side: 'left', ext, int: 'ward_wall', openings: [w(0)] }, { side: 'right', ext, int: 'ward_wall', openings: [w(2.4)] },
      across(0.55, -X, X - 2.8, [door(-9.4, -8.5), gap(-3.2, -2.1), door(4.0, 4.9)], 'ward_wall', 'ward_wall'), across(-0.95, -X, 8.6, [door(-8.4, -7.5), door(0.8, 1.7), door(5.4, 6.3)], 'ward_wall', 'office_wall'),
      lengthways(-0.2, 0.65, Z, [], 'ward_wall', 'ward_wall'), lengthways(-3.8, -Z, -1.05, [], 'office_wall', 'office_wall'), lengthways(3.4, -Z, -1.05, [], 'office_wall', 'office_wall'), lengthways(X - 3.1, -Z, -1.05, [], 'office_wall', 'int_painted'),
    ], u)],
    deck: { parapet: 0.8, h: head.h, walls: head.walls, roofs: head.roofs, boxes: head.boxes, furniture: [], loot: [[-4, 0.05, 0.6]] },
    fittings: [{ level: 0, list: [...porch(0, HD, 4.4, 2.75, 2.6), ...XS.map((x) => lamp(2.9, x, -0.2))] }, { level: 1, list: XS.map((x) => lamp(2.8, x, -0.2)) }],
    sign: { x: -6, y: 3.0, out: 0.055, size: 1.3, text: 'ПОЛИКЛИНИКА', sub: 'CLINIC', board: '#e4e0d4', ink: '#8c1f1f' },
    dress: { plinth: { h: 0.6, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white', dado: { ward_wall: 'ward_dado', tile_wall: 'tile_dado', office_wall: 'office_dado', int_painted: 'office_dado' } },
    usage: ['Medic'],
  };
}

// ------------------------------------------------------------------------------------------------ the school

/** three floors: the corridor along the back with a stair at each end, the classrooms on the front; the gym a wing behind */
export function schoolPlan(): Blueprint {
  const HW = 18, HD = 6, X = HW - T, Z = HD - T, ext: MatKey = 'brick_white', H = 3.0;
  const wells: Well[] = [{ x0: -X, x1: -X + 3, land: -1.4, far: -Z }, { x0: X - 3, x1: X, land: -1.4, far: -Z }];
  // (the corridor's wall, and that of the end classes, set forward: the stairs come down into the hall before those, with the side door)
  const C = -2.2, E = 0.35, rooms = [-X, -8.9, 0, 8.9, X], big = (x: number): Opening => win(x - 1.05, x + 1.05, 0.85, 2.5);
  const floors = [0, 1, 2].map((n) => {
    const f = new Floor(), walls: WallDef[] = [], fits: Fitting[] = [], front: Opening[] = [], ways: Opening[] = [];
    for (let r = 0; r < 4; r++) {
      const x0 = rooms[r] + (r ? 0.1 : 0), x1 = rooms[r + 1] - (r < 3 ? 0.1 : 0), seed = 600 + n * 11 + r * 3, m = (x0 + x1) / 2, hall = n === 0 && r === 1, end = r === 0 || r === 3, zc = end ? E : C;
      if (r) walls.push(lengthways(rooms[r], C + 0.1, Z, n === 0 && r === 2 ? [gap(1.0, 3.2, 2.5)] : [], 'office_wall', 'office_wall'));
      if (hall) { front.push(win(-7.9, -6.4, 0.85, 2.5), door(-5.6, -3.6, 2.5), win(-2.8, -1.3, 0.85, 2.5)); ways.push(gap(-6.4, -2.6, 2.6)); f.top('hospital_bench', -8.4, 3.2, Q, 0.46).put('extinguisher_box', -0.11, 4.4, -Q, 1.05).floor([-3.2, 1.8]); continue; }
      front.push(...[-2.9, 0, 2.9].map((d) => big(m + d))); ways.push(door(x1 - 1.5, x1 - 0.5));
      if (n === 0 && r === 2) { // the canteen
        for (const x of [m - 2.6, m + 0.4]) for (const z of [0.4, 3.0]) f.top('WoodenTable_01', x, z, 0, 0.57, 1).put('painted_wooden_bench', x, z + 0.75, PI).put('painted_wooden_bench', x + 0.1, z - 0.8, 0);
        f.top('lab_counter', m - 1.4, C + 0.45, 0, 0.9, 1).put('electric_stove', m + 0.6, C + 0.45, 0).put('med_sink', m + 1.4, C + 0.5, 0); continue;
      }
      // (a class: the teacher's desk by the board, the pupils' in rows; shelves at the back)
      f.top('metal_office_desk', x0 + 1.3, end ? 2.4 : 1.4, Q, 0.81, roll(seed, 1) < 0.6 ? 1 : 0).put('SchoolChair_01', x0 + 0.55, end ? 2.4 : 1.4, Q);
      fits.push(box('boards_green', x0 + 0.004, x0 + 0.03, 0.9, 2.1, end ? 0.9 : -0.2, end ? 4.1 : 3.0, { soft: true }));
      for (let i = 0; i < 3; i++) for (let j = 0; j < (end ? 2 : 3); j++) if (roll(seed, 10 + i * 3 + j) < 0.8) { const dx = x0 + 3.2 + i * 1.75, dz = zc + 1.7 + j * 2.15, a = i < 2 && roll(seed, 30 + i * 3 + j) < 0.2 ? 0.5 : 0; f.furniture.push({ id: 'painted_wooden_table', x: dx, z: dz, rot: Q + a, scale: 0.86 }); f.put('SchoolChair_01', dx + 0.95, dz - 0.4, -Q + a).put('SchoolChair_01', dx + 0.95 + a, dz + 0.45, -Q - a); }
      if (roll(seed, 2) < 0.7) f.floor([m, zc + 0.6]);
      f.case('wooden_bookshelf_worn', x1 - 0.35, 3.2, -Q, roll(seed, 3) < 0.6 ? [0.67] : []);
    }
    for (const [z, a, b] of [[E, -X, rooms[1]], [C, rooms[1], rooms[3]], [E, rooms[3], X]] as const) walls.push(across(z, a, b, ways.filter((o) => o.a > a && o.b < b), 'office_wall', 'int_painted'));
    const back: Opening[] = [win(-16.8, -15.9, 1.9, 2.8), ...[-11.4, -7.6, -3.8, 0].map((x) => win(x - 0.9, x + 0.9, 0.9, 2.4)), win(15.9, 16.8, 1.9, 2.8)];
    if (n === 0) back.push(joins(gap(7.2, 8.8, 2.4)), { ...door(-14.4, -13.3, 2.2) });
    walls.push({ side: 'front', ext, int: 'office_wall', openings: front }, { side: 'back', ext, int: 'int_painted', openings: back, ...(n < 2 ? { covered: [[-2, 18]] as [number, number][] } : {}) }, { side: 'left', ext, int: 'office_wall', openings: n ? [] : [door(-0.9, 0.1)] }, { side: 'right', ext, int: 'office_wall', openings: n ? [win(-1.9, -0.9, 0.9, 2.2)] : [door(-1.2, -0.2)] });
    // (the corridor's end walls beside the stairs, lockers down it)
    walls.push(lengthways(-X + 3.1, -Z, -1.5, [], 'int_painted', 'int_painted'), lengthways(X - 3.1, -Z, -1.5, [], 'int_painted', 'int_painted'));
    for (const x of [-12.4, -6, 2.4, 3.6]) if (roll(n, x) < 0.7) f.put('steel_locker', x, (x < rooms[1] ? E : C) - 0.4, PI);
    f.floor([-5 + n * 4, -4.4]);
    fits.push(...[-12, -4, 4, 12].flatMap((x) => [lamp(H, x, -3.9), lamp(H, x, 1.8)]));
    return { f, walls, fits };
  });
  const heads = wells.map((w) => stairHead(w, -HD, 0.8, ext));
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'office_wall', floor: 'floor_terrazzo', roof: 'bitumen', roofType: 'flat',
    walls: floors[0].walls, furniture: floors[0].f.furniture, loot: floors[0].f.loot, levels: floors.slice(1).map((q) => level(H, 'office_wall', 'floor_wood', q.walls, q.f)), wells,
    deck: { parapet: 0.8, h: heads[0].h, walls: heads.flatMap((q) => q.walls), roofs: heads.flatMap((q) => q.roofs), boxes: heads.flatMap((q) => q.boxes), furniture: [], loot: [[0, 0.05, 2], [-8, 0.05, -2]] },
    fittings: floors.map((q, k) => ({ level: k, list: k ? q.fits : [...q.fits, ...porch(-4.6, HD, 5, 2.85, 2.2)] })),
    sign: { x: -3.9, y: 3.59, out: 0.055, size: 1.4, text: 'ШКОЛА № 2', sub: 'SCHOOL', board: '#7a2622', ink: '#f0ead8' },
    dress: { plinth: { h: 0.7, key: 'plinth' }, bands: 'trim', trim: 'trim', dado: { office_wall: 'office_dado', int_painted: 'office_dado' } },
    usage: ['Town'],
  };
}

export function gymPlan(): Blueprint {
  const HW = 10, HD = 6.5, X = HW - T, H = 6.2, ext: MatKey = 'brick_white', g = new Floor();
  // (beds in the gym: the town's last weeks)
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) if (roll(i, j) < 0.75) g.bed(-8 + i * 2.5, -4.6 + j * 3.2, roll(i, j + 9) < 0.15 ? 0.6 : 0, roll(i, j + 4) < 0.4);
  g.put('crate_big', 9.1, -5.5, 0.2).put('crate_big', 9.15, -4.2, 0.1).put('wooden_military_crate', 5.3, -5.7, 0.1).floor([7.4, -3.6], [4.8, 3.0]).top('metal_office_desk', 7.4, 4.8, PI, 0.81).put('painted_wooden_bench', -9.4, 5.2, Q);
  const hi = (x: number): Opening => win(x - 1.1, x + 1.1, 2.9, 5.2);
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'paint_green', floor: 'floor_wood', roof: 'bitumen', roofType: 'flat', joined: ['front'], levels: [], wells: [],
    walls: [{ side: 'back', ext, int: 'paint_green', openings: [...[-7.2, -3.6, 0, 3.6].map(hi), door(6.6, 8.0, 2.3)] }, { side: 'left', ext, int: 'paint_green', openings: [hi(-3.4), door(0.6, 1.8, 2.2)] }, { side: 'right', ext, int: 'paint_green', openings: [hi(-3.4), hi(0.6)] }],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [
      // the two baskets, their boards on the end walls
      ...[-1, 1].flatMap((s) => [box('trim_white', s > 0 ? X - 0.5 : -X + 0.42, s > 0 ? X - 0.42 : -X + 0.5, 2.9, 3.95, -0.9, 0.9), box('steel', s > 0 ? X - 0.95 : -X + 0.5, s > 0 ? X - 0.5 : -X + 0.95, 3.02, 3.05, -0.22, 0.22, { soft: true }), box('steel', s > 0 ? X - 0.42 : -X, s > 0 ? X : -X + 0.42, 3.4, 3.46, -0.03, 0.03, { soft: true })]),
      ...[-6, 0, 6].map((x) => lamp(H, x, 0)), box('planks', -X, -X + 0.14, 0, 2.4, 2.4, 5.6, { soft: true }),
    ] }],
    ladders: [{ side: 'right', at: 4.25 }],
    deck: { parapet: 0.5, h: 2, walls: [], roofs: [], boxes: [], furniture: [], open: [{ side: 'right', a: 3.75, b: 4.75 }], loot: [[0, 0.05, 0]] },
    dress: { plinth: { h: 0.7, key: 'plinth' }, bands: 'trim', trim: 'trim', piers: { back: [-9.7, -5.4, -1.8, 1.8, 5.4, 9.7], w: 0.44, key: 'brick_white' } }, usage: ['Town'],
  };
}
