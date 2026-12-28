// PRIOZERNY at work and on its way (2026-12-28): the machine works under its chimney, its boiler house, the garages
// under the cliff, the market hall, the bus station, the boat station on the embankment.

import type { Deck } from '../buildings';
import { door, gap, win } from '../blueprints/types';
import { STOREY, facadeOpenings, facadeSize, type FacadeSpec } from '../facade';
import { type Blueprint, type Fitting, type MatKey, type Opening, type WallDef, Floor, PI, Q, across, along, clear, lamp, lengthways, roll, shift } from './rooms';
import { porch, steps } from './public';

const T = 0.2;
const box = (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, more: Partial<Fitting> = {}): Fitting => ({ key, x0, x1, y0, y1, z0, z1, ...more });
/** a straight flight of steel treads from (x, y0) up to y1, running along x by `dir`, `z0` to `z1` wide: solid, each a step a body takes */
export const treads = (x: number, dir: 1 | -1, y0: number, y1: number, z0: number, z1: number, key: MatKey = 'steel'): Fitting[] => {
  const n = Math.ceil((y1 - y0) / 0.21), rise = (y1 - y0) / n, run = 0.27, end = x + dir * n * run;
  return [
    ...Array.from({ length: n }, (_, k) => box(key, Math.min(x + dir * k * run, x + dir * (k + 1) * run + dir * 0.02), Math.max(x + dir * k * run, x + dir * (k + 1) * run + dir * 0.02), y0 + rise * (k + 1) - 0.05, y0 + rise * (k + 1), z0, z1)),
    // (its rail: a post every so many steps, a bar over each run between two)
    ...Array.from({ length: Math.floor(n / 4) + 1 }, (_, k) => { const q = Math.min(n - 1, k * 4), px = x + dir * (q + 0.5) * run; return box(key, px - 0.02, px + 0.02, y0 + rise * (q + 1), y0 + rise * (q + 1) + 1.0, z1 - 0.05, z1 - 0.01, { soft: true }); }),
    ...Array.from({ length: n }, (_, k) => { const a = x + dir * k * run, b = x + dir * (k + 1) * run; return box(key, Math.min(a, b), Math.max(a, b), y0 + rise * (k + 1) + 0.96, y0 + rise * (k + 1) + 1.0 + rise, z1 - 0.05, z1 - 0.01, { soft: true }); }),
    box(key, Math.min(x, end), Math.max(x, end), y0 - 0.02, y0 + 0.001, z0, z0 + 0.001, { soft: true }),
  ];
};

// ------------------------------------------------------------------------------------------------ the works

/** the works' hall: thirty-nine metres of brick two kit storeys high and one room inside, with a gallery down its back */
export const PLANT: FacadeSpec = {
  kit: 'factory_kit', bays: [13, 6], floors: 2, parapet: 1.0,
  sides: {
    front: ['ttH--ttDttG-t', 'nnwwwnnwnnwwn'],
    back: ['t.tt.tt.ttDtt', 'n.nn.nn.nnwnn'],
    left: ['tG-tDt', 'nwwnwn'],
    // (its first bay plain wall, from the ground to the roof: the ladder goes up it, by the chimney's)
    right: ['.tDttt', '.nwnnn'],
  },
  // (the stair up the back came out against this wall, drawn whole across the way left in it: nobody found it, 2026-12-28)
  gaps: { back: [7], right: [0] },
};
const plantWalls = (ext: MatKey, int: MatKey): WallDef[] => (['front', 'back', 'left', 'right'] as const).map((side) => ({
  side, ext, int, openings: [...facadeOpenings(PLANT, side, 0), ...facadeOpenings(PLANT, side, 1).map((o) => ({ ...o, bottom: o.bottom + STOREY, top: o.top + STOREY }))],
}));

export function plantPlan(): Blueprint {
  const [W, D] = facadeSize(PLANT), X = W / 2 - T, Z = D / 2 - T, H = 5.8, g = new Floor(), up = 2.9;
  for (const [x, z] of [[-10.5, 2.6], [-10.5, -1.6], [-3.5, -1.6], [3.5, -1.6], [10.5, 2.4], [10.5, -1.6]] as const) g.put(x > 0 && z > 0 ? 'bunker_machine' : 'works_lathe', x, z, x > 0 ? 0 : PI);
  // (the fitters' benches and racks under the gallery, where tools are kept)
  g.top('steel_table', -13.2, -7.9, Q, 0.8, 1).top('steel_table', -6.6, -7.9, Q, 0.8, 1).top('steel_table', 2.4, -7.9, Q, 0.8, 1).top('lab_counter', 7.6, -8.4, 0, 0.9, 1);
  g.put('rack_wide', -14.0, -5.7, 0).put('rack_wide', -9.4, -6.54, PI);
  for (const x of [-2.3, 5.4]) g.put('rack_wide', x, -8.45, 0);
  g.put('crate_big', -14.6, 6.4, 0.2).put('crate_big', -13.4, 6.7, 0).put('crate_big', -14.2, 6.6, 0.4, 1.0).put('Barrel_01', 7.2, 7.6).put('barrel_03', 8.0, 7.9).put('old_tyre', 15.8, 6.6, 0.3).put('steel_locker', X - 0.3, -4.6, -Q).put('steel_locker', X - 0.3, -3.4, -Q).put('metal_office_desk', 16.6, -6.6, 0);
  g.floor([-7.0, 0.8], [0.2, 3.6], [7.0, 1.0], [-16.0, 1.6], [14.6, 4.6], [-2.4, -6.0]);
  g.loot.push([-12, up + 0.02, -7.2], [-1, up + 0.02, -7.4], [11.6, up + 0.02, -7.2]);
  g.put('wooden_military_crate', -1.6, -8.1, 0.1, up).put('metal_office_desk', 11.6, -8.2, 0, up).put('SchoolChair_01', 11.6, -7.3, PI, up).put('steel_locker', 14.4, -8.4, 0, up);
  // the hall's two ends, which were bare floor: the fitters' corner by the west door, the gas and the crates; engines waiting at the east
  const pile = (x: number, z: number, n: number) => { for (let k = 0; k < n; k++) g.put('plastic_crate_02', x + 0.03 * (roll(k, x) - 0.5), z + 0.03 * (roll(k, z) - 0.5), Q + 0.14 * (roll(k, x + z) - 0.5), k * 0.248); };
  g.put('bb_workbench', -18.85, 1.4, 0).put('painted_wooden_stool', -18.0, 1.9, 0.4).put('metal_toolbox', -18.1, 0.5, 1.1).put('barrel_stove', -18.75, 2.85, 0.5).put('oxygen_bottles', -18.95, 6.0, Q).put('portable_welding_cart', -18.65, 7.05, Q + 0.2).put('engine_stand', -13.9, 3.2, 0.5).put('tool_cart', -13.0, 0.6, 0.35);
  g.put('engine_stand', 17.0, -1.3, 2.3).put('tool_cart', 15.2, -2.7, 1.3).put('painted_wooden_stool', 16.2, -2.2, 0.9).put('trashbag', 18.7, 7.4, 0.4).put('trashbag', 18.2, 8.2, 2.2);
  pile(-18.9, 8.35, 5); pile(-18.35, 8.38, 2); pile(18.95, 3.5, 6); pile(18.93, 4.05, 3); pile(18.96, 5.2, 4);
  const list: Fitting[] = [
    box('steel', -18.81, -18.69, 0.85, H - 0.01, 2.79, 2.91, { soft: true }),
    // the gallery along the back wall, on its posts, with its rail; a stair to it at the west end
    box('steel', -14.2, X, up - 0.1, up, -Z, -6.0), ...[-14, -9.4, -4.7, 0, 4.7, 9.4, 14, 18.6].flatMap((x) => [box('steel', x - 0.08, x + 0.08, 0, up - 0.1, -6.2, -6.04), box('steel', x - 0.02, x + 0.02, up, up + 1.05, -6.06, -6.02, { soft: true })]),
    box('steel', -14.2, X, up + 1.0, up + 1.05, -6.07, -6.01), box('steel', -14.2, X, up + 0.5, up + 0.53, -6.05, -6.03, { soft: true }),
    ...treads(-14.2 - Math.ceil(up / 0.21) * 0.27, 1, 0, up, -Z + 0.05, -Z + 1.25),
    // the crane: two rails down the hall on brackets, the bridge between, its hook
    box('steel', -X, X, 4.55, 4.85, 5.6, 5.85), box('steel', -X, X, 4.55, 4.85, -4.6, -4.35), ...[-18, -12, -6, 0, 6, 12, 18].flatMap((x) => [box('steel', x - 0.12, x + 0.12, 0, 4.55, 5.62, 5.84), box('steel', x - 0.12, x + 0.12, 0, 4.55, -4.58, -4.36)]),
    box('roof_iron_red', 5.2, 5.9, 4.85, 5.35, -4.7, 5.95), box('steel', 5.5, 5.56, 2.9, 4.85, 0.6, 0.66, { soft: true }), box('roof_iron_red', 5.38, 5.68, 2.6, 2.95, 0.45, 0.81),
    ...[-14, -7, 0, 7, 14].flatMap((x) => [lamp(H, x, 2), lamp(H, x, -3)]),
  ];
  return {
    w: W, d: D, h: H, ext: 'brick_red', int: 'int_plaster', floor: 'floor_garage', roof: 'concrete', roofType: 'flat', walls: plantWalls('brick_red', 'int_plaster'), furniture: g.furniture, loot: g.loot, levels: [], wells: [],
    fittings: [{ level: 0, list: [...list, ...treads(6, -1, -0.32, H + 0.2, -D / 2 - 1.3, -D / 2 - 0.12)] }],
    deck: {
      parapet: 1.0, h: 2.4, walls: [], roofs: [], furniture: [], loot: [[-8, 0.05, 2], [9, 0.05, -4]], usage: ['Industrial'], open: [{ side: 'back', a: -3.1, b: -1.5 }, { side: 'right', a: 7.0, b: 8.0 }],
      // (its lantern: glass down the middle of the roof, that lights the hall)
      boxes: [box('steel', -14, 14, 0, 0.5, -1.5, 1.5), box('roof_iron', -14.2, 14.2, 1.7, 1.8, -1.8, 1.8), ...[-14, -10, -6, -2, 2, 6, 10, 13.9].map((x) => box('steel', x, x + 0.1, 0.5, 1.7, -1.45, 1.45)), box('frame_white', -13.9, 13.9, 0.5, 1.7, -1.3, 1.3)] as Deck['boxes'],
    },
    ladders: [{ side: 'right', at: 7.5, out: 0.3 }],
    sign: { x: -4.5, y: 6.35, size: 1.9, text: 'ПРИОЗЕРНЫЙ МЕХЗАВОД', sub: 'MACHINE WORKS', board: '#6d2420', ink: '#efe7d2', out: 0.12 },
    usage: ['Industrial'],
  };
}

/** the boiler house: one tall room, two boilers, the pipes that go out of its wall to warm the town */
export function boilerPlan(): Blueprint {
  const X = 5.8, H = 4.4, ext: MatKey = 'brick_rough', g = new Floor();
  g.put('utility_box_01', X - 0.25, 2.2, -Q).put('Barrel_01', 4.6, 3.6).put('metal_jerrycan_green', 3.9, 3.8, 0.6).top('steel_table', -4.4, 3.4, Q, 0.8, 1).put('rack_wide', -5.4, 0.6, Q).floor([-2.4, 2.4], [0.2, 3.0], [4.6, -0.4]);
  for (const x of [-3, 2.6]) g.put('works_boiler', x, -2.05, 0);
  return {
    w: 12, d: 9, h: H, ext, int: 'int_plaster', floor: 'floor_garage', roof: 'concrete', roofType: 'flat', levels: [], wells: [],
    walls: [
      { side: 'front', ext, int: 'int_plaster', openings: [win(-4.8, -3.2, 1.2, 3.4), gap(-1.4, 1.4, 2.8), win(3.2, 4.8, 1.2, 3.4)] }, { side: 'back', ext, int: 'int_plaster', openings: [win(-0.5, 0.5, 2.6, 3.7)] },
      { side: 'left', ext, int: 'int_plaster', openings: [win(-2.6, -1.0, 1.2, 3.4)] }, { side: 'right', ext, int: 'int_plaster', openings: [door(0.4, 1.5)] },
    ],
    furniture: g.furniture, loot: g.loot, fittings: [{ level: 0, list: [lamp(H, 0, 1.6)] }],
    deck: { parapet: 0.45, h: 2, walls: [], roofs: [], furniture: [], loot: [], boxes: [-3, 2.6].map((x) => box('steel', x - 0.17, x + 0.17, 0, 2.6, -4.02, -3.68)) as Deck['boxes'] },
    dress: { plinth: { h: 0.6, key: 'plinth' }, trim: 'trim', bands: 'trim' }, usage: ['Industrial'],
  };
}

/** eight garages in a row, as every such town has behind its houses: some shut, some with their doors hanging, a wall between knocked through */
export function garagesPlan(): Blueprint {
  const HW = 12, HD = 3.2, Z = HD - T, H = 2.6, ext: MatKey = 'brick_rough', g = new Floor(), walls: WallDef[] = [], front: Opening[] = [], fits: Fitting[] = [], paint: MatKey[] = ['boards_green', 'boards_blue', 'trim', 'boards_green', 'boards_pale', 'trim', 'boards_blue', 'boards_green'];
  for (let k = 0; k < 8; k++) {
    const x = -HW + 3 * k, m = x + 1.5, a = roll(k, 91);
    if (k) walls.push(lengthways(x, -Z, Z, k === 3 || k === 6 ? [gap(-1.6, -0.6, 1.9)] : [], 'int_plaster', 'int_plaster'));
    if (a < 0.62) {
      front.push(gap(m - 1.15, m + 1.15, 2.3));
      // (the leaves, folded back against the wall outside)
      for (const s of [-1, 1]) fits.push(box(paint[k], m + s * 1.2 - (s < 0 ? 0.06 : 0), m + s * 1.2 + (s > 0 ? 0.06 : 0), -0.1, 2.28, HD + 0.02, HD + 1.1));
      if (k === 1) g.put('old_tyre', m - 0.9, -2.4, 0.3).put('old_tyre', m - 0.8, -2.3, 0.9, 0.2);
      if (k === 4) g.put('covered_car', m, -0.4, 0);
      else along(g, { x0: x + (k ? 0.1 : 0.2), x1: x + 2.9, z0: -Z, z1: Z }, [['n', x + 0.2, x + 2.8], ['w', -2.2, 1.6]], [['rack_wide', 'cardboard_box_01', 'Barrel_01'], ['steel_frame_shelves_01', 'crate_big', 'wooden_crate_01', 'old_tyre'], ['WoodenTable_01', 'Shelf_01', 'barrel_03']][k % 3], 700 + k, 60);
      g.floor([m + 0.4, 0.6]);
    } else fits.push(box(paint[k], m - 1.15, m - 0.01, 0.02, 2.3, HD + 0.004, HD + 0.05), box(paint[k], m + 0.01, m + 1.15, 0.02, 2.3, HD + 0.004, HD + 0.05), box('steel', m - 0.2, m + 0.2, 1.0, 1.08, HD + 0.05, HD + 0.08, { soft: true }));
  }
  for (const x of [-3, 6]) clear(g, x, -1.1, 0.8, 0.35);
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'int_plaster', floor: 'floor_garage', roof: 'bitumen', roofType: 'shed',
    walls: [{ side: 'front', ext, int: 'int_plaster', openings: front }, { side: 'back', ext, int: 'int_plaster', openings: [door(8.0, 8.9, 2.0)] }, { side: 'left', ext, int: 'int_plaster', openings: [] }, { side: 'right', ext, int: 'int_plaster', openings: [] }, ...walls],
    furniture: g.furniture, loot: g.loot, fittings: [{ level: 0, list: fits }], usage: ['Industrial', 'Farm'],
  };
}

// ------------------------------------------------------------------------------------------------ the market

/** where the market's counters stand: a gap in a row here and there, one in seven pushed out of line */
export function stalls() {
  const out: { x: number; z: number; rot: number; k: number }[] = [];
  for (const [z, from, to] of [[4.2, -9, -3], [4.2, 3, 9], [0.6, -9, -2.4], [0.6, 2.4, 9]] as const) for (let x = from; x <= to + 0.01; x += 2.2) {
    const k = Math.round(x * 3 + z * 7), off = roll(k, 2) < 0.15;
    if (roll(k, 1) >= 0.12) out.push({ x, z: z + (off ? 0.5 : 0), rot: off ? 0.4 : 0, k });
  }
  return out;
}

/** the market hall: one long room under an iron roof, its counters in rows, wide doors in every side; the butchers' and the store down the back */
export function marketPlan(): Blueprint {
  const HW = 13, HD = 7.5, X = HW - T, Z = HD - T, H = 4.4, ext: MatKey = 'plaster_yellow', g = new Floor(), list: Fitting[] = [];
  const tall = (x: number): Opening => win(x - 0.9, x + 0.9, 1.0, 3.4);
  for (const { x, z: zz, rot, k } of stalls()) {
    const z = zz > 2.4 ? 4.2 : 0.6;
    g.put('lab_counter', x, zz, rot);
    if (roll(k, 3) < 0.3) g.loot.push([x, 0.9, z]);
    if (roll(k, 4) < 0.35) g.put(['wooden_crate_01', 'cardboard_box_01', 'Barrel_01'][Math.floor(roll(k, 5) * 3)], x + 0.4, z - 1.0, roll(k, 6) * 3);
  }
  for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const z of [2.4]) list.push(box('trim_white', x - 0.16, x + 0.16, 0, H - 0.02, z - 0.16, z + 0.16));
  g.floor([0, 2.4], [-6, 2.2], [6.4, 6.2]);
  along(g, { x0: -X, x1: -2.1, z0: -Z, z1: -2.6 }, [['n', -X + 0.4, -2.4, true], ['w', -6.6, -4.6]], ['steel_table', 'med_sink', 'lab_counter', 'lab_counter', 'crate_big'], 81, 60);
  along(g, { x0: 2.1, x1: X, z0: -Z, z1: -2.6 }, [['n', 2.4, X - 0.4, true], ['e', -6.6, -4.6], ['w', -7, -4.8]], ['crate_big', 'rack_wide', 'rack_wide', 'crate_big', 'wooden_crate_01', 'rack_wide', 'cardboard_box_01'], 83, 70);
  shift(g, [12.45, -5.56], [9.4, -2.95, PI]);
  shift(g, [2.45, -5.94], [2.45, -5.34]);
  // what the sellers left: after everything that keeps a place, whose numbers it does not touch. The awnings, the cloths
  // and the banner are src/world/public-rooms/market.ts
  const pile = (x: number, z: number, n: number, rot: number) => { for (let k = 0; k < n; k++) g.put('plastic_crate_02', x + 0.03 * (roll(k, x) - 0.5), z + 0.03 * (roll(k, z) - 0.5), rot + 0.16 * (roll(k, x + z) - 0.5), k * 0.248); };
  pile(-12.45, 6.95, 5, 0.05); pile(-11.85, 6.98, 3, -0.1); pile(-12.4, 6.45, 2, 1.5); pile(12.45, 5.3, 6, Q); pile(12.4, 4.7, 2, Q + 0.2); pile(-3.4, -2.1, 4, 0.06); pile(-4.0, -2.12, 2, -0.2); pile(10.2, -2.1, 5, 0); pile(10.8, -2.08, 3, 0.15); pile(-11.6, 4.5, 3, 0.4);
  g.furniture.push({ id: 'plastic_crate_02', x: 4.3, z: 2.35, rot: 0.7, tip: [Q, 0] }, { id: 'plastic_crate_02', x: -5.6, z: 5.9, rot: 2.1, tip: [0, Q] }, { id: 'painted_wooden_stool', x: 6.3, z: 5.8, rot: 0.4, tip: [Q, 0] }, { id: 'wicker_basket_01', x: 3.4, z: 5.75, rot: 1.2, tip: [Q, 0] });
  for (const { x, z, k } of stalls()) {
    const of = roll(k, 7);
    if (of < 0.4) g.put('shop_scales', x + 0.55, z - 0.02, PI * (roll(k, 8) < 0.5 ? 1 : 0) + 0.2 * (roll(k, 9) - 0.5), 0.89); else if (of < 0.7) g.put('plastic_crate_02', x - 0.62, z - 0.03, 0.2 * roll(k, 8), 0.89); else g.put('wicker_basket_01', x + 0.6, z, roll(k, 8) * 3, 0.89);
    if (roll(k, 10) < 0.45) g.put('painted_wooden_stool', x - 0.5, z - 0.75, roll(k, 11) * 3);
  }
  g.put('standing_chalkboard_01', 2.95, 6.5, 0.35).put('trashbag', -12.4, -1.95, 0.3).put('trashbag', -11.85, -2.05, 1.7).put('trashbag', 12.35, -1.9, 2.4);
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'tile_wall', floor: 'floor_quarry', roof: 'roof_iron_green', roofType: 'gable',
    walls: [
      { side: 'front', ext, int: 'tile_wall', openings: [tall(-11), tall(-8.2), tall(-5.4), gap(-2.0, 2.0, 3.0), tall(5.4), tall(8.2), tall(11)] }, { side: 'back', ext, int: 'tile_wall', openings: [tall(-9.6), tall(-5.4), door(-0.6, 0.6, 2.3), tall(5.4), tall(9.6)] },
      { side: 'left', ext, int: 'tile_wall', openings: [gap(0.8, 3.4, 2.8), win(-6, -4.6, 1.0, 3.0)] }, { side: 'right', ext, int: 'tile_wall', openings: [gap(0.8, 3.4, 2.8), win(-6, -4.6, 1.0, 3.0)] },
      across(-2.5, -X, X, [door(-7.6, -6.5, 2.3), gap(-1.2, 1.2, 2.6), door(6.5, 7.6, 2.3)], 'tile_wall', 'tile_wall'), lengthways(-2.0, -Z, -2.6, [door(-4.4, -3.4)], 'tile_wall', 'int_plaster'), lengthways(2.0, -Z, -2.6, [door(-4.4, -3.4)], 'int_plaster', 'tile_wall'),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [...list, ...porch(0, HD, 6, 3.2, 2.0), ...[-9, -3, 3, 9].flatMap((x) => [lamp(H, x, 2.4), lamp(H, x, -5)])] }],
    // (its board stands on the roof's edge: under the eaves there is no room for one)
    sign: { x: 0, y: 5.16, size: 2.0, out: 0.14, text: 'РЫНОК', sub: 'MARKET', board: '#2f4a33', ink: '#efe7d2' },
    dress: { plinth: { h: 0.7, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white', piers: { front: [-12.7, -9.6, -6.8, -3.6, 3.6, 6.8, 9.6, 12.7], back: [-12.7, -3, 3, 12.7], w: 0.4, key: 'trim_white' }, dado: { tile_wall: 'tile_dado' } },
    usage: ['Shop'],
  };
}

// ------------------------------------------------------------------------------------------------ the bus station

/** the bus station: a glass hall on the main road under a long flat canopy; the waiting room, the tickets, the café, the drivers' room */
export function busPlan(): Blueprint {
  const HW = 11, HD = 4.5, X = HW - T, Z = HD - T, H = 3.6, ext: MatKey = 'plaster_grey', g = new Floor(), glass = (a: number, b: number): Opening => win(a, b, 0.35, 3.0);
  for (const x of [-5.4, -2.6, 0.2]) g.top('hospital_bench', x, 1.4, 0, 0.46).put('hospital_bench', x, 0.7, PI);
  g.top('hospital_desk', -8.6, -1.2, PI, 0.78, 1).put('hospital_pc', -8.2, -1.25, 0, 0.76).put('SchoolChair_01', -6.55, -0.9, -1.1).put('water_cooler', 3.4, -0.2, -Q).floor([-4.0, 2.8], [1.6, 3.0], [-9.6, 2.2]);
  g.top('WoodenTable_01', 6.2, 2.8, 0, 0.57).top('WoodenTable_01', 9.0, 1.2, Q, 0.57).put('painted_wooden_chair_01', 6.0, 1.9, 0.2).put('painted_wooden_chair_01', 8.0, 1.4, Q).top('lab_counter', 6.4, -0.6, 0, 0.9, 2).put('electric_stove', 9.9, -1.2, -Q);
  along(g, { x0: -X, x1: 3.6, z0: -Z, z1: -2.6 }, [['n', -6.4, -4.1, true], ['n', -2.1, 3.2, true]], ['steel_locker', 'metal_office_desk', 'sofa_02', 'steel_locker', 'filing_cabinet'], 71, 65);
  along(g, { x0: 3.8, x1: X, z0: -Z, z1: -1.6 }, [['n', 4.2, X - 2, true]], ['crate_big', 'steel_frame_shelves_01', 'cardboard_box_01', 'steel_frame_shelves_01'], 73, 70);
  clear(g, -5.15, -2.5, 0.4, 0.7);
  // the luggage nobody came back for, on the shelves behind the counter and before it; more seats, one of them over
  // (their two boards are src/world/public-rooms/station.ts: on the wall, as there is only a man's width between it and the counter)
  for (const [x, y, turn] of [[-10.1, 1.34, 0], [-8.95, 1.34, PI], [-7.3, 1.34, 0.04], [-9.6, 1.9, PI], [-7.9, 1.9, 0]]) g.furniture.push({ id: 'vintage_suitcase', x, z: -2.21, rot: turn, y, scale: 0.62 });
  g.furniture.push({ id: 'vintage_suitcase', x: -9.3, z: -0.42, rot: 0.08 }, { id: 'vintage_suitcase', x: -7.2, z: 0.35, rot: 2.3, tip: [-Q, 0] }, { id: 'vintage_suitcase', x: -2.6, z: 2.35, rot: 0.3, scale: 0.85 }, { id: 'hospital_bench', x: -9.0, z: 3.3, rot: 2.75, tip: [-Q, 0] }, { id: 'painted_wooden_chair_01', x: 7.4, z: 3.3, rot: 0.9, tip: [Q, 0] });
  g.put('hospital_bench', -2.8, 3.88, PI).put('hospital_bench', -0.6, 3.9, PI).put('trashbag', 3.2, 3.8, 0.4).put('trashbag', 3.25, -2.0, 1.9).put('standing_chalkboard_01', 4.6, 3.4, 0.5).put('coat_stand', 10.3, 3.8, 0.3);
  return {
    w: HW * 2, d: HD * 2, h: H, ext, int: 'office_wall', floor: 'floor_terrazzo', roof: 'bitumen', roofType: 'flat', levels: [], wells: [],
    walls: [
      { side: 'front', ext, int: 'office_wall', openings: [glass(-10.5, -8.5), glass(-8.2, -6.2), door(-5.7, -4.3, 2.5), glass(-3.8, -1.8), glass(-1.5, 0.5), door(1.0, 2.4, 2.5), glass(4.2, 6.2), glass(6.5, 8.5), door(9.0, 10.1, 2.4)] },
      { side: 'back', ext, int: 'office_wall', openings: [win(-9, -7.8, 1.6, 2.6), door(-3.6, -2.6), win(-1, 0.2, 1.6, 2.6), { ...win(6, 7.2, 1.6, 2.6), bars: true }] }, { side: 'left', ext, int: 'office_wall', openings: [glass(0.4, 2.6)] }, { side: 'right', ext, int: 'office_wall', openings: [glass(0.4, 2.6), door(-3.4, -2.4)] },
      lengthways(3.7, -Z, Z, [gap(1.4, 2.8, 2.4)], 'office_wall', 'tile_wall'), across(-2.5, -X, 3.6, [door(-5.6, -4.7), door(1.6, 2.5)], 'office_wall', 'int_plaster'), across(-1.5, 3.8, X, [door(4.2, 5.1)], 'tile_wall', 'int_plaster'), lengthways(-6.8, -Z, -2.6, [], 'int_plaster', 'int_plaster'),
    ],
    furniture: g.furniture, loot: g.loot,
    fittings: [{ level: 0, list: [
      // the canopy over the stands, carried out past both ends
      box('concrete', -13.4, 13.4, 3.15, 3.37, HD - 0.02, HD + 3.6), box('trim_white', -13.45, 13.45, 3.1, 3.42, HD + 3.6, HD + 3.68, { soft: true }), ...[-12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6].map((x) => box('trim_white', x - 0.11, x + 0.11, -1.4, 3.15, HD + 2.9, HD + 3.12)),
      box('concrete', -13.4, 13.4, -1.4, -0.045, HD, HD + 3.5), ...steps(-13.4, 13.4, HD + 3.5, 1, 'concrete', -0.09),
      // (its floor carried back along the end wall to the foot of the steps from the market: there was a pit a pace long between them)
      box('concrete', -13.4, -HW, -1.4, -0.062, 3.2, HD), ...[-7, 0, 7].flatMap((x) => [lamp(H, x, 2), lamp(H, x, -3.4)]),
    ] }],
<<<<<<< HEAD
    ladders: [{ side: 'back', at: 5.2 }],
    deck: { parapet: 0.5, h: 2, walls: [], roofs: [], furniture: [], open: [{ side: 'back', a: 4.7, b: 5.7 }], loot: [[3, 0.05, 0]], boxes: [box('steel', -6, -4.6, 0, 1, -2.6, -1.4), box('steel', 6, 7.4, 0, 1, -2.6, -1.4)] as Deck['boxes'] },
    sign: { x: 0, y: 3.96, out: 0.02, size: 2.1, text: 'АВТОВОКЗАЛ', sub: 'BUS STATION', board: '#23365c', ink: '#efe7d2' },
=======
    deck: { parapet: 0.5, h: 2, walls: [], roofs: [], furniture: [], loot: [[3, 0.05, 0]], boxes: [box('steel', -6, -4.6, 0, 1, -2.6, -1.4), box('steel', 6, 7.4, 0, 1, -2.6, -1.4)] as Deck['boxes'] },
    sign: { x: -1.4, y: 3.91, out: 0.075, size: 1.45, text: 'АВТОВОКЗАЛ', sub: 'BUS STATION', board: '#23365c', ink: '#efe7d2' },
>>>>>>> lane/faces
    dress: { plinth: { h: 0.35, key: 'plinth' }, bands: 'trim_white' }, usage: ['Shop'],
  };
}

// ------------------------------------------------------------------------------------------------ the boat station

/** the boat station: tickets and oars below, a glazed room over it that looks down the whole lake, with a balcony round two sides */
export function boatPlan(): Blueprint {
  const HW = 6, HD = 4, X = HW - T, Z = HD - T, ext: MatKey = 'planks_blue', g = new Floor(), u = new Floor(), well = { x0: X - 2.7, x1: X, land: 0.35, far: -Z };
  g.top('lab_counter', -3.6, 1.6, 0, 0.9, 1).put('Shelf_01', -X + 0.16, -1.4, Q).put('rack_wide', -5.46, -2.9, Q).put('old_tyre', -1.4, -3.2, 0.4).put('wooden_crate_01', 0.6, -3.3, 0.3).put('metal_jerrycan_green', 1.4, -3.4, 0.9).floor([-1.4, 0.4], [1.2, 2.6], [-4.4, -2.0]);
  u.top('WoodenTable_01', -3.2, 1.8, 0, 0.57).put('painted_wooden_chair_01', -3.0, 1.0, 0.2).put('bed_cot', -5.2, -2.4, 0).put('Shelf_01', -1.4, -3.65, 0).put('sofa_02', 0.4, -3.2, 0).floor([-2.4, 0], [1.6, 2.2]).put('GreenChair_01', 1.0, 2.5, PI + 0.4);
  const list: Fitting[] = [], y = -0.03;
  // (the balcony before the glass, on posts from the ground)
  list.push(box('planks', -HW - 1.5, HW, y - 0.12, y, HD, HD + 1.6), box('planks', -HW - 1.5, -HW, y - 0.12, y, -HD, HD));
  for (const x of [-7.4, -5.5, -2.7, -0.3, 2.6, 5.9]) list.push(box('planks', x - 0.07, x + 0.07, -5.2, y + 1.0, HD + 1.45, HD + 1.57));
  for (const z of [-3.9, -0.6, 2.6]) list.push(box('planks', -HW - 1.46, -HW - 1.34, -5.2, y + 1.0, z - 0.07, z + 0.07));
  list.push(box('planks', -HW - 1.5, HW, y + 0.94, y + 1.02, HD + 1.46, HD + 1.56), box('planks', -HW - 1.45, -HW - 1.35, y + 0.94, y + 1.02, -HD, HD + 1.5), box('planks', -HW - 1.5, HW, y + 0.45, y + 0.52, HD + 1.49, HD + 1.53), box('planks', -HW - 1.42, -HW - 1.38, y + 0.45, y + 0.52, -HD, HD + 1.5));
  return {
    w: HW * 2, d: HD * 2, h: 2.6, ext, int: 'planks', floor: 'floor_wood', roof: 'roof_iron_green', roofType: 'gable',
    walls: [
      { side: 'front', ext, int: 'planks', openings: [win(-5.2, -3.8), door(-2.2, -0.9), win(0.6, 2.0)] }, { side: 'back', ext, int: 'planks', openings: [win(-4.6, -3.2, 1.2, 2.1), win(-1, 0.4, 1.2, 2.1)] }, { side: 'left', ext, int: 'planks', openings: [gap(0.2, 2.2, 2.2)] }, { side: 'right', ext, int: 'planks', openings: [door(1.4, 2.3)] },
      lengthways(X - 2.8, -Z, 0.35, [], 'planks', 'planks'), across(-0.6, -X, -2.0, [gap(-3.4, -2.5)], 'planks', 'planks'),
    ],
    furniture: g.furniture, loot: g.loot, wells: [{ ...well, upTo: 1 }],
    levels: [{ h: 2.5, int: 'planks', floor: 'floor_wood', furniture: u.furniture, loot: u.loot, walls: [
      { side: 'front', ext, int: 'planks', openings: [win(-5.4, -3.6, 0.7, 2.2), win(-3.3, -1.5, 0.7, 2.2), door(-1.2, -0.3), win(0, 1.8, 0.7, 2.2), win(2.4, 4.2, 0.7, 2.2)] }, { side: 'back', ext, int: 'planks', openings: [win(-3.4, -2.0)] },
      { side: 'left', ext, int: 'planks', openings: [win(-2.8, -1.0, 0.7, 2.2), win(0.2, 2.0, 0.7, 2.2)] }, { side: 'right', ext, int: 'planks', openings: [win(1.2, 2.6)] },
    ] }],
    fittings: [{ level: 1, list }], sign: { x: -1.5, y: 5.94, out: 0.04, size: 1.4, text: 'ЛОДОЧНАЯ СТАНЦИЯ', sub: 'BOAT STATION', board: '#e8e4d8', ink: '#23466e' }, usage: ['Town', 'Village'],
  };
}
