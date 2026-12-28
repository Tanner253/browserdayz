// KAMENKA's houses that are no house of a row (2026-12-28): the gate over the road, the town hall and what the garrison made
// of it, the hotel, the workshop, the church and its belfry, and the house that burned.

import { door, gap, grille, win } from '../blueprints/types';
import type { Usage } from '../buildings';
import { balcony, boxOf, frameOf, headRoom } from './row';
import { type Blueprint, type Box, type Deck, type Fitting, LISTS, type Level, type MatKey, type Opening, Q, PI, Storey, pick, roll } from './rooms';

const ARMY: Usage[] = ['Military', 'Hunting'];
const levelOf = (st: Storey, h: number, floor: MatKey, usage?: Usage[]): Level => ({ h, int: 'int_plaster', floor, walls: st.walls, furniture: st.f.furniture, loot: st.f.loot, ...(usage ? { usage } : {}) });

/**
 * The gate: a house over the road, a room of it on either side and one long room across the top, which the army held. The
 * road runs through it on the ground, over its own floor; the rooms beside it have floors of their own a hand higher.
 */
export function gatePlan(w: number, d: number): Blueprint {
  const hw = w / 2, hd = d / 2, z0 = -hd + 0.2, z1 = hd - 0.2, P = 3.5, H0 = 4.5, H1 = 2.6, UP = 0.24, well = { x0: -hw + 0.2, x1: -hw + 3.0, land: z0 + 4.9, far: z0, upTo: 2 };
  const ext: MatKey = 'brick_rough', g = new Storey(w, d), u = new Storey(w, d);
  const ends = (n: number): Opening[] => (n ? [win(-6.9, -5.9, 0.8, 2.1), win(-2.9, -1.7, 0.8, 2.1), win(-0.6, 0.6, 0.8, 2.1), win(1.7, 2.9, 0.8, 2.1), win(5.6, 6.8, 0.8, 2.1)] : [gap(-P, P, H0 - 0.45), { ...win(5.3, 6.4, 1.3, 2.3), bars: true }]);
  g.outer('front', ext, [...ends(0), win(-6.6, -5.6, 1.5, 2.4)], 'int_painted').outer('back', ext, [...ends(0), win(-7.05, -6.15, 2.85, 3.7)], 'int_painted').outer('left', ext, [], 'int_painted').outer('right', ext, [win(-0.6, 0.5, 1.3, 2.3)], 'int_painted');
  g.along(-P - 0.1, z0, z1, [door(z1 - 1.75, z1 - 0.75, 2.4)], 'int_painted', 'brick_rough').along(P + 0.1, z0, z1, [door(-0.5, 0.5, 2.4)], 'brick_rough', 'int_painted');
  const east: Box = { x0: P + 0.2, x1: hw - 0.2, z0, z1 };
  g.room(east, ['steel_locker', 'wooden_military_crate', 'metal_office_desk', 'bed_cot', 'cardboard_box_01'], 3, 80);
  for (const q of g.f.furniture) q.y = (q.y ?? 0) + UP;
  for (const q of g.f.loot) q[1] += UP;
  g.list.push(
    { key: 'floor_concrete', x0: P + 0.2, x1: hw - 0.2, y0: -0.02, y1: UP, z0, z1 }, { key: 'floor_concrete', x0: -hw + 0.2, x1: -P - 0.2, y0: -0.02, y1: UP, z0: well.land + 0.02, z1 }, { key: 'floor_concrete', x0: well.x1 + 0.02, x1: -P - 0.2, y0: -0.02, y1: UP, z0, z1: well.land + 0.02 },
    // (the arch's stones: a ring of them round the way through, on both its faces, and two wheel guards at each foot)
    ...[hd, -hd].flatMap((z) => { const o = Math.sign(z), a = Math.min(z, z + o * 0.07), b = Math.max(z, z + o * 0.07); return [
      { key: 'kam_ash' as MatKey, x0: -P - 0.42, x1: -P, y0: 0, y1: H0 - 0.45, z0: a, z1: b, soft: true }, { key: 'kam_ash' as MatKey, x0: P, x1: P + 0.42, y0: 0, y1: H0 - 0.45, z0: a, z1: b, soft: true }, { key: 'kam_ash' as MatKey, x0: -P - 0.5, x1: P + 0.5, y0: H0 - 0.45, y1: H0 - 0.05, z0: a, z1: Math.max(a, b), soft: true },
      { key: 'concrete' as MatKey, x0: -P - 0.02, x1: -P + 0.2, y0: -0.05, y1: 0.75, z0: Math.min(z - o * 0.3, z + o * 0.12), z1: Math.max(z - o * 0.3, z + o * 0.12) }, { key: 'concrete' as MatKey, x0: P - 0.2, x1: P + 0.02, y0: -0.05, y1: 0.75, z0: Math.min(z - o * 0.3, z + o * 0.12), z1: Math.max(z - o * 0.3, z + o * 0.12) },
    ]; }),
  );
  // over the road: the stair's head, then the one room from end to end, a wall with a wide way in it across the middle
  u.keep({ x0: well.x0, x1: well.x1, z0, z1: well.land + 1 });
  u.outer('front', ext, ends(1), 'int_painted').outer('back', ext, [win(-7.05, -6.15, 1.85, 2.5), ...ends(1).slice(1)], 'int_painted').outer('left', ext, [win(1.9, 2.9, 0.8, 2.1)], 'int_painted').outer('right', ext, [win(-0.6, 0.6, 0.8, 2.1)], 'int_painted');
  u.along(well.x1 + 0.1, z0, z1, [door(z1 - 1.5, z1 - 0.55)], 'int_painted', 'int_painted').along(3.25, z0, z1, [gap(-0.8, 0.9, 2.2)], 'int_painted', 'int_painted');
  u.room({ x0: well.x1 + 0.2, x1: 3.15, z0, z1 }, ['gun_rack', 'wooden_military_crate', 'steel_table', 'weapons_case', 'painted_wooden_bench', 'wooden_military_crate'], 5, 90).room({ x0: 3.35, x1: hw - 0.2, z0, z1 }, LISTS.army[2], 7, 100);
  u.floor([-3.4, 1.2], [-1.2, -1.4], [1.4, 0.8], [4.4, 1.9], [5.6, -0.6]);
  const p = 1.0, f = frameOf(w, d, -1, 4.9), head = headRoom(f, -1, p, ext), r = new Storey(w, d).floor([5.8, 1.6], [0.6, -2.2]);
  const deck: Deck = {
    parapet: p, ...head,
    boxes: [...head.boxes, { key: 'brick_rough', x0: 2.9, x1: 3.8, y0: 0, y1: 1.9, z0: -2.6, z1: -1.9 }, { key: 'concrete', x0: 2.8, x1: 3.9, y0: 1.9, y1: 1.98, z0: -2.7, z1: -1.8, soft: true }],
    furniture: r.f.furniture, loot: r.f.loot, usage: ARMY,
  };
  return {
    w, d, h: H0, ext, int: 'int_painted', floor: 'floor_concrete', roof: 'bitumen', roofType: 'flat', walls: g.walls, furniture: g.f.furniture, loot: g.f.loot,
    levels: [levelOf(u, H1, 'planks', ARMY)], wells: [well], deck, fittings: [{ level: 0, list: g.list }, { level: 1, list: u.list }],
    dress: { trim: 'kam_ash', bands: 'kam_ash' }, usage: ARMY,
  };
}

/** The town hall: a hall with a stair, the council's room, the clerks'; the garrison's over it, its armoury and its maps, and a balcony on the columns to speak from. */
export function hallPlan(w: number, d: number): Blueprint {
  const hw = w / 2, hd = d / 2, z0 = -hd + 0.2, z1 = hd - 0.2, H0 = 3.5, H1 = 3.2, ext: MatKey = 'church_ochre', well = { x0: -1.6, x1: 1.6, land: z0 + 4.4, far: z0, upTo: 1 };
  // (the corridor from end to end: between the stair and the rooms on the square)
  const CB = -1.6, CF = 0.35, V = 2.8, bays = [-9.0, -6.4, -3.9, 3.9, 6.4, 9.0];
  const windows = (n: number, seed: number) => bays.map((x, k) => ({ ...win(x - 0.62, x + 0.62, n ? 0.75 : 0.95, n ? 2.55 : 2.75), ...(roll(seed, k) < 0.2 ? { boards: true } : {}) }));
  const g = new Storey(w, d), u = new Storey(w, d);
  for (const [st, n] of [[g, 0], [u, 1]] as const) {
    st.keep({ x0: well.x0, x1: well.x1, z0, z1: well.land + 1 });
    st.outer('front', ext, [...windows(n, 21 + n), n ? door(-0.7, 0.7, 2.6) : door(-0.9, 0.9, 2.7)], 'office_wall')
      .outer('back', ext, [...windows(n, 31 + n).filter((_, k) => k !== 5 || n), ...(n ? [win(-0.6, 0.6, 0.9, 2.3)] : [win(-0.6, 0.6, 2.35, 3.3), door(8.6, 9.6)])], 'office_wall')
      .outer('left', ext, [win(-0.9, -0.1 + 0.0, 0.9, 2.5), win(2.4, 3.6, 0.9, 2.5)], 'office_wall').outer('right', ext, [win(-0.9, -0.1, 0.9, 2.5), win(2.4, 3.6, 0.9, 2.5)], 'office_wall');
    st.along(-V, CF + 0.1, z1, [n ? door(3.6, 4.5) : gap(1.6, 3.4, 2.5)], 'office_wall', 'office_wall').along(V, CF + 0.1, z1, [door(3.6, 4.5)], 'office_wall', 'office_wall');
    st.along(well.x0 - 0.1, z0, CB - 0.1, [], 'office_wall', 'office_wall').along(well.x1 + 0.1, z0, CB - 0.1, [], 'office_wall', 'office_wall');
    st.across(CF, -hw + 0.2, -V, [door(-9.4, -8.4), ...(n ? [door(-4.6, -3.7)] : [])], 'office_wall', 'office_wall').across(CF, V, hw - 0.2, [door(6.6, 7.6)], 'office_wall', 'office_wall');
    st.across(CB, -hw + 0.2, well.x0 - 0.2, [door(-8.0, -7.0), door(-3.4, -2.5)], 'office_wall', 'office_wall').across(CB, well.x1 + 0.2, hw - 0.2, [door(3.0, 3.9), door(8.6, 9.6)], 'office_wall', 'office_wall');
  }
  // the ground: the council's room with its benches, two offices, the archive, the way through to the back
  for (const [x, z] of [[-8.4, 3.2], [-6.9, 3.2], [-5.4, 3.2], [-8.4, 4.4], [-6.9, 4.4], [-5.4, 4.4]] as const) g.put('painted_wooden_bench', x, z, PI);
  g.top('painted_wooden_table', -6.9, 1.5, 0, 2).put('painted_wooden_chair_01', -7.4, 0.86).put('painted_wooden_chair_01', -6.3, 0.86, 0.2).floor([-3.9, 5.0]);
  g.along(5.15, CF + 0.1, z1, [gap(1.2, 2.2, 2.3)], 'office_wall', 'office_wall');
  g.room({ x0: V + 0.1, x1: 5.05, z0: CF + 0.1, z1 }, LISTS.office[1], 41, 80).room({ x0: 5.25, x1: hw - 0.2, z0: CF + 0.1, z1 }, ['bed_cot', 'steel_locker', 'wooden_military_crate', 'bed_cot', 'filing_cabinet'], 42, 90);
  g.along(-5.2, z0, CB - 0.1, [door(-3.6, -2.7)], 'office_wall', 'office_wall').along(7.7, z0, CB - 0.1, [], 'office_wall', 'office_wall');
  g.room({ x0: -hw + 0.2, x1: -5.3, z0, z1: CB - 0.1 }, ['wooden_bookshelf_worn', 'filing_cabinet', 'filing_cabinet', 'wooden_bookshelf_worn', 'cardboard_box_01', 'metal_office_desk'], 43, 80).room({ x0: -5.1, x1: well.x0 - 0.2, z0, z1: CB - 0.1 }, ['mop_bucket', 'steel_frame_shelves_01', 'cardboard_box_01'], 44, 70);
  g.room({ x0: well.x1 + 0.2, x1: 7.6, z0, z1: CB - 0.1 }, ['wooden_military_crate', 'crate_big', 'steel_locker', 'steel_table'], 45, 90).room({ x0: 7.8, x1: hw - 0.2, z0, z1: CB - 0.1 }, ['wooden_crate_01', 'crate_big', 'cardboard_box_01'], 46, 80);
  // (the hall inside the door: who waited to be seen sat here)
  g.room({ x0: -V + 0.1, x1: V - 0.1, z0: CF + 0.1, z1 }, ['painted_wooden_bench', 'filing_cabinet', 'painted_wooden_bench', 'water_cooler', 'painted_wooden_bench'], 47, 0);
  g.floor([0, 3.4], [-9.8, -0.6], [9.6, -0.6], [4.4, 3.6], [8.2, 2.6]).lamp(H0, 0, 3).lamp(H0, -6.9, 3).lamp(H0, 6.4, -0.6);
  // over it: the map room on the square, the men's, the armoury behind bars, the commandant's
  u.top('painted_wooden_table', -6.6, 3.2, 0.06, 2).top('steel_table', -8.9, 3.4, 0, 1).put('SchoolChair_01', -6.2, 4.3, 0.4 + PI).put('SchoolChair_01', -7.4, 2.1, -0.2);
  u.room({ x0: -hw + 0.2, x1: -V - 0.1, z0: CF + 0.1, z1 }, ['filing_cabinet', 'wooden_military_crate', 'weapons_case', 'wooden_bookshelf_worn'], 51, 100);
  u.room({ x0: V + 0.1, x1: hw - 0.2, z0: CF + 0.1, z1 }, ['bed_cot', 'bed_cot', 'steel_locker', 'bed_cot', 'wooden_military_crate', 'bed_cot', 'steel_locker', 'bed_cot'], 52, 100);
  u.along(-5.2, z0, CB - 0.1, [grille(z0 + 0.5, CB - 0.5, 0.15, 2.4)], 'office_wall', 'office_wall');
  u.room({ x0: -hw + 0.2, x1: -5.3, z0, z1: CB - 0.1 }, ['gun_rack', 'gun_rack', 'weapons_case', 'steel_locker', 'wooden_military_crate', 'weapons_case'], 53, 100);
  u.rack('rack_wide', -2.14, -4.85, -Q, [1, 2]);
  u.along(7.7, z0, CB - 0.1, [door(-3.4, -2.5)], 'office_wall', 'office_wall');
  u.room({ x0: well.x1 + 0.2, x1: 7.6, z0, z1: CB - 0.1 }, ['metal_office_desk', 'filing_cabinet', 'sofa_02', 'wooden_bookshelf_worn'], 54, 100).room({ x0: 7.8, x1: hw - 0.2, z0, z1: CB - 0.1 }, ['bed_wood', 'steel_locker', 'painted_wooden_nightstand', 'weapons_case'], 55, 100);
  u.floor([0, 2.6], [-1.6, 4.6], [-9.6, 1.4], [-3.6, 4.6], [-7.6, -3.6], [-6.2, -2.6], [4.4, -3.4], [8.4, -3.6], [6.4, 3.2], [9.4, -0.6], [-9.7, -0.6]).lamp(H1, 0, 3).lamp(H1, -6.9, 3);
  // the porch: four square columns under the balcony, three steps before them
  const c: Fitting[] = [], porch = 2.3, col = (x: number) => { c.push({ key: 'trim_white', x0: x - 0.23, x1: x + 0.23, y0: -0.3, y1: H0 - 0.35, z0: hd + porch - 0.55, z1: hd + porch - 0.09 }, { key: 'trim_white', x0: x - 0.31, x1: x + 0.31, y0: -0.3, y1: 0.3, z0: hd + porch - 0.63, z1: hd + porch - 0.01, soft: true }, { key: 'trim_white', x0: x - 0.3, x1: x + 0.3, y0: H0 - 0.55, y1: H0 - 0.35, z0: hd + porch - 0.62, z1: hd + porch - 0.02, soft: true }); };
  for (const x of [-3.0, -1.45, 1.45, 3.0]) col(x);
  c.push({ key: 'concrete', x0: -3.6, x1: 3.6, y0: -0.9, y1: -0.02, z0: hd + 0.06, z1: hd + porch + 0.15 }, { key: 'concrete', x0: -3.9, x1: 3.9, y0: -0.9, y1: -0.16, z0: hd + porch + 0.15, z1: hd + porch + 0.5 });
  c.push({ key: 'trim_white', x0: -3.45, x1: 3.45, y0: H0 - 0.35, y1: H0 + 0.15, z0: hd + 0.02, z1: hd + porch + 0.05 });
  const rail: Fitting[] = [];
  for (const [xa, xb, za, zb] of [[-3.4, 3.4, porch - 0.2, porch - 0.04], [-3.4, -3.24, 0.06, porch - 0.2], [3.24, 3.4, 0.06, porch - 0.2]] as const) rail.push({ key: 'trim_white', x0: xa, x1: xb, y0: -0.05, y1: 0.14, z0: hd + za, z1: hd + zb, soft: true }, { key: 'trim_white', x0: xa - 0.03, x1: xb + 0.03, y0: 0.84, y1: 0.98, z0: hd + za - 0.02, z1: hd + zb + 0.02 });
  for (let x = -3.28; x < 3.4; x += 0.41) rail.push({ key: 'trim_white', x0: x - 0.06, x1: x + 0.06, y0: 0.14, y1: 0.84, z0: hd + porch - 0.18, z1: hd + porch - 0.06, soft: true });
  // (and a step of wall over the middle of the front, that carried the town's arms and carries its clock)
  const over: Fitting[] = [{ key: ext, x0: -3.0, x1: 3.0, y0: H1 - 0.1, y1: H1 + 1.9, z0: hd - 0.5, z1: hd + 0.1, soft: true }, { key: 'trim_white', x0: -3.12, x1: 3.12, y0: H1 + 1.9, y1: H1 + 2.05, z0: hd - 0.62, z1: hd + 0.22, soft: true }, { key: ext, x0: -1.7, x1: 1.7, y0: H1 + 2.05, y1: H1 + 2.85, z0: hd - 0.45, z1: hd + 0.05, soft: true }, { key: 'trim_white', x0: -1.82, x1: 1.82, y0: H1 + 2.85, y1: H1 + 2.98, z0: hd - 0.57, z1: hd + 0.17, soft: true }];
  return {
    w, d, h: H0, ext, int: 'office_wall', floor: 'floor_terrazzo', roof: 'roof_green_paint', roofType: 'gable', walls: g.walls, furniture: g.f.furniture, loot: g.f.loot,
    levels: [levelOf(u, H1, 'floor_wood', ARMY)], wells: [well], fittings: [{ level: 0, list: [...g.list, ...c] }, { level: 1, list: [...u.list, ...rail, ...over] }],
    dress: { plinth: { h: 0.7, key: 'plinth' }, trim: 'trim_white', bands: 'trim_white', piers: { front: [-10.2, -7.7, -5.15, 5.15, 7.7, 10.2], back: [-10.2, -5.15, 5.15, 10.2], w: 0.5, key: 'trim_white' }, dado: { office_wall: 'office_dado' } },
    sign: { x: 0, y: H0 + 0.2 + H1 + 0.65, text: 'ГОРСОВЕТ', sub: 'TOWN HALL', board: '#5a1f1c', ink: '#e8dcc0', out: 0.1, size: 1.5 }, usage: ARMY,
  };
}

/** The hotel on the square: its lobby and its buffet, a corridor of rooms on each floor; on the top one the rooms the last of the soldiers slept in. */
export function hotelPlan(w: number, d: number): Blueprint {
  const hw = w / 2, hd = d / 2, z0 = -hd + 0.2, z1 = hd - 0.2, H = 2.8, ext: MatKey = 'kam_rose', well = { x0: -1.4, x1: 1.4, land: z0 + 4, far: z0, upTo: 2 }, CB = -1.1, CF = 0.7;
  const cols = [-7.84, -3.92, 0, 3.92, 7.84], half = 1.96, floors: Storey[] = [], shutters = (seed: number, k: number) => (roll(seed, k) < 0.16 ? { boards: true } : {});
  for (let n = 0; n < 3; n++) {
    const st = new Storey(w, d), seed = 60 + n * 7;
    st.keep({ x0: well.x0, x1: well.x1, z0, z1: well.land + 0.9 });
    const front: Opening[] = [], back: Opening[] = [n < 2 ? win(-0.55, 0.55, 1.95, 2.7) : win(-0.55, 0.55, 0.9, 2.1)];
    cols.forEach((x, k) => {
      if (n === 0) front.push(k === 2 ? door(x - 0.85, x + 0.85, 2.4) : win(x - 1.0, x + 1.0, 0.8, 2.35));
      else if (k === 2 || (n === 2 && k % 4 === 0)) { front.push(door(x - 0.5, x + 0.5, 2.25)); st.list.push(...balcony(x, k === 2 && n === 1 ? 1.7 : 1.15, hd, 1, 'iron')); } else front.push({ ...win(x - 0.65, x + 0.65, 0.75, 2.2), ...shutters(seed, k) });
    });
    for (const x of [-7.6, -3.7, 3.7, 7.6]) back.push(n === 0 && x > 7 ? door(x - 0.5, x + 0.5) : { ...win(x - 0.6, x + 0.6, 0.85, 2.1), ...shutters(seed, x + 20) });
    st.outer('front', ext, front).outer('back', ext, back).outer('left', ext, [win(-0.65, 0.25, 0.9, 2.1)]).outer('right', ext, [win(-0.65, 0.25, 0.9, 2.1)]);
    st.along(well.x0 - 0.1, z0, CB - 0.1, [], 'int_painted', 'int_painted').along(well.x1 + 0.1, z0, CB - 0.1, [], 'int_painted', 'int_painted');
    if (n === 0) {
      // the lobby in the middle, the buffet to one side of it from front to back, the office and the kitchens to the other
      st.along(-5.88, z0, z1, [gap(1.4, 3.6, 2.4), door(-0.65, 0.25)], 'paper_green', 'int_painted').along(5.88, CF, z1, [door(1.9, 2.8)], 'int_painted', 'office_wall').across(CF, 5.98, hw - 0.2, [door(7.4, 8.3)], 'office_wall', 'int_painted');
      st.across(CB, -5.78, well.x0 - 0.2, [door(-3.1, -2.2)], 'int_painted', 'int_plaster').across(CB, well.x1 + 0.2, hw - 0.2, [door(3.0, 3.9), door(7.0, 8.0)], 'int_painted', 'tile_wall').along(5.4, z0, CB - 0.1, [gap(-3.4, -2.4, 2.1)], 'tile_wall', 'int_plaster');
      st.put('hospital_desk', 2.6, 2.6, Q).put('sofa_02', -2.3, 4.4, PI).put('sofa_02', -4.7, 4.4, PI);
      // (what the last guests left on their way to the buses; the rack, the runner and the boards are src/world/public-rooms/lobby.ts)
      st.list.push({ key: 'planks', x0: 5.37, x1: 5.77, y0: 0, y1: 0.85, z0: 3.0, z1: 4.9 });
      st.left('vintage_suitcase', 1.55, 1.5, -Q + 0.12).left('vintage_suitcase', -3.6, 0.35, 0.5, { tip: [-Q, 0] }).left('coat_stand', 1.6, 4.62, 0.6).left('vintage_grandfather_clock_01', 2.25, -0.76, 0);
      st.left('GreenChair_01', -2.0, 2.75, 2.7, { tip: [-Q, 0] }).left('GreenChair_01', -3.6, 3.15, 0.5).left('GreenChair_01', 3.75, 2.2, -1.9).left('trashbag', -5.35, 0.75, 0.4);
      for (const [x, z] of [[-8.7, 3.4], [-8.7, -1.3]] as const) st.top('WoodenTable_01', x, z, 0.1 * x, roll(x, 1) < 0.6 ? 1 : 0).put('painted_wooden_chair_01', x, z + 0.75, PI + 0.2).put('painted_wooden_chair_01', x + 0.3, z - 0.75, 0.1);
      st.top('lab_counter', -8.4, -3.6, 0, 1).room({ x0: -hw + 0.2, x1: -5.98, z0, z1 }, ['wooden_bookshelf_worn', 'painted_wooden_cabinet', 'med_sink'], 61, 60);
      st.room({ x0: 5.98, x1: hw - 0.2, z0: CF + 0.1, z1 }, LISTS.office[0], 62, 60).room({ x0: well.x1 + 0.2, x1: 5.3, z0, z1: CB - 0.1 }, LISTS.kitchen[0], 63, 60).room({ x0: 5.5, x1: hw - 0.2, z0, z1: CB - 0.1 }, LISTS.store[1], 64, 60).room({ x0: -5.78, x1: well.x0 - 0.2, z0, z1: CB - 0.1 }, ['mop_bucket', 'cardboard_box_01'], 65);
      st.floor([0, 3.6], [6.2, 3.0]).lamp(H, 0, 3).lamp(H, -7, 1);
    } else {
      // a corridor from end to end, five rooms on the square and four behind; a wall between two of them is down here and there
      st.across(CF, -hw + 0.2, hw - 0.2, cols.filter((_, k) => k !== (n === 1 ? 3 : 1)).map((x, k) => { const o = roll(seed, 20 + k) < 0.5 ? -1.45 : 0.55; return door(x + o, x + o + 0.9); }), pick(['paper_ochre', 'paper_blue'] as MatKey[], seed), 'int_painted');
      st.across(CB, -hw + 0.2, well.x0 - 0.2, [door(-8.9, -8.0), door(-3.0, -2.1)], 'int_painted', 'paper_green').across(CB, well.x1 + 0.2, hw - 0.2, [door(2.1, 3.0), door(8.0, 8.9)], 'int_painted', 'paper_green');
      cols.slice(0, 4).forEach((x, k) => st.along(x + half, CF + 0.1, z1, k === (n === 1 ? 2 : 0) ? [gap(2.0, 3.6, 2.2)] : [], 'int_plaster', 'int_plaster'));
      for (const x of [-5.6, 5.6]) st.along(x, z0, CB - 0.1, [], 'int_plaster', 'int_plaster');
      cols.forEach((x, k) => st.room({ x0: k ? x - half + 0.1 : -hw + 0.2, x1: k < 4 ? x + half - 0.1 : hw - 0.2, z0: CF + 0.1, z1 }, n === 2 && k > 1 ? LISTS.army[k % 3].slice(0, 3) : pick(LISTS.bed, seed, k), seed + k, n === 2 ? 70 : 34));
      for (const [k, a, b] of [[0, -hw + 0.2, -5.7], [1, -5.5, well.x0 - 0.2], [2, well.x1 + 0.2, 5.5], [3, 5.7, hw - 0.2]] as const) st.room({ x0: a, x1: b, z0, z1: CB - 0.1 }, k === 1 ? ['med_sink', 'mop_bucket', 'med_sink'] : n === 2 ? LISTS.army[k % 3].slice(0, 3) : pick(LISTS.bed, seed, 30 + k), seed + 9 + k, n === 2 ? 70 : 34);
      st.floor([n === 1 ? 7.4 : 3.6, 2.6]);
      if (n === 2) st.floor([0.8, 3.4], [-7.4, 3.0], [7.0, -3.2]);
      st.lamp(H, 4, -0.2);
    }
    floors.push(st);
  }
  return {
    w, d, h: H, ext, int: 'int_plaster', floor: 'floor_terrazzo', roof: 'roof_iron_red', roofType: 'gable', walls: floors[0].walls, furniture: floors[0].f.furniture, loot: floors[0].f.loot,
    levels: [levelOf(floors[1], H, 'floor_wood'), levelOf(floors[2], H, 'floor_wood', ARMY)], wells: [well], fittings: floors.map((q, level) => ({ level, list: q.list })),
    dress: { plinth: { h: 0.6, key: 'plinth' }, trim: 'kam_dust', bands: 'kam_dust', piers: { front: [-9.75, -5.88, 5.88, 9.75], w: 0.42, key: 'kam_dust' } },
    sign: { x: -4.6, y: 5.75, text: 'ГОСТИНИЦА «ГОРНЯК»', sub: 'HOTEL «THE MINER»', board: '#20303a', ink: '#e6dcc4', out: 0.08, size: 1.5 }, usage: ['Town'],
  };
}

/** The workshop: a high shed of two bays on the road, one shutter up and one down, its store and its office at the side. */
export function worksPlan(w: number, d: number): Blueprint {
  const hw = w / 2, hd = d / 2, z0 = -hd + 0.2, z1 = hd - 0.2, H = 3.9, ext: MatKey = 'brick_white', st = new Storey(w, d), X = 2.6;
  st.outer('front', ext, [gap(-5.7, -2.3, 3.1), door(3.9, 4.9)], 'int_painted').outer('back', ext, [win(-5.2, -3.4, 1.7, 2.7), win(-2.4, -0.6, 1.7, 2.7), door(0.7, 1.7), { ...win(3.8, 4.8, 1.5, 2.3), bars: true }], 'int_painted').outer('left', ext, [win(-1.6, 0.4, 1.7, 2.7)], 'int_painted').outer('right', ext, [win(1.2, 2.4, 1.0, 2.2)], 'int_painted');
  st.along(X, z0, z1, [door(2.2, 3.1), gap(-3.2, -2.0, 2.3)], 'int_painted', 'office_wall').across(-0.2, X + 0.1, hw - 0.2, [door(3.4, 4.3)], 'office_wall', 'int_painted');
  st.put('covered_car', -4.0, 0.4, 0.06).keep({ x0: -5.4, x1: -2.6, z0: -2.4, z1: hd });
  st.room({ x0: -hw + 0.2, x1: X - 0.1, z0, z1 }, ['bb_workbench', 'steel_table', 'steel_frame_shelves_01', 'Barrel_01', 'steel_table', 'steel_frame_shelves_01', 'crate_big', 'Barrel_01', 'steel_locker'], 71, 95);
  st.rack('rack_wide', 0.4, z0 + 2.9, Q, [0, 1, 2]);
  st.room({ x0: X + 0.1, x1: hw - 0.2, z0: -0.1, z1 }, ['metal_office_desk', 'filing_cabinet', 'steel_locker'], 72, 90).room({ x0: X + 0.1, x1: hw - 0.2, z0, z1: -0.3 }, ['steel_frame_shelves_01', 'crate_big', 'steel_frame_shelves_01', 'cardboard_box_01'], 73, 90).floor([-0.6, 2.6], [1.4, -1.2], [-5.2, -3.4]);
  // the second bay's shutter, down, in its frame; and the lintel over both
  const s: Fitting[] = [{ key: 'steel', x0: -1.5, x1: 1.9, y0: 0, y1: 3.1, z0: hd - 0.02, z1: hd + 0.055, soft: true }, { key: 'concrete', x0: -5.95, x1: 2.15, y0: 3.1, y1: 3.4, z0: hd - 0.02, z1: hd + 0.09, soft: true }, { key: 'steel', x0: -5.7, x1: -2.3, y0: 2.8, y1: 3.1, z0: hd - 0.42, z1: hd - 0.12, soft: true }];
  for (let y = 0.14; y < 3.05; y += 0.16) s.push({ key: 'steel', x0: -1.48, x1: 1.88, y0: y, y1: y + 0.03, z0: hd + 0.04, z1: hd + 0.07, soft: true });
  for (const x of [-5.82, -2.3, -1.62, 1.9]) s.push({ key: 'steel', x0: x, x1: x + 0.12, y0: 0, y1: 3.1, z0: hd - 0.01, z1: hd + 0.095, soft: true });
  return {
    w, d, h: H, ext, int: 'int_painted', floor: 'floor_garage', roof: 'roof_iron', roofType: 'shed', walls: st.walls, furniture: st.f.furniture, loot: st.f.loot, fittings: [{ level: 0, list: [...s, ...st.list] }],
    sign: { x: 4.4, y: 3.1, text: 'АВТОРЕМОНТ', sub: 'CAR REPAIRS', board: '#28414a', ink: '#e4e0d0', size: 1.2 }, usage: ['Industrial'],
  };
}

/** The police: its duty desk on the street, a cell behind bars, the men's lockers and the guns over it, a roof with a wall to lie behind. */
export function policePlan(w: number, d: number): Blueprint {
  const f = frameOf(w, d, 1), { hw, z0, z1, land, X, span } = f, H = 2.8, ext: MatKey = 'ochre_ext', well = { x0: span(0.2, 2.8)[0], x1: span(0.2, 2.8)[1], land, far: z0, upTo: 2 }, wx = X(2.9), CZ = 0.9;
  const g = new Storey(w, d), u = new Storey(w, d);
  for (const st of [g, u]) st.keep(boxOf(f, 0.2, 2.8, z0, land + 1));
  const bars = (o: Opening): Opening => ({ ...o, bars: true });
  g.outer('front', ext, [door(-1.0, 0.2, 2.25), bars(win(-5.6, -4.2, 0.95, 2.1)), bars(win(-3.5, -2.1, 0.95, 2.1)), bars(win(1.0, 2.2, 0.95, 2.1)), bars(win(4.4, 5.4, 0.95, 2.1))], 'office_wall').outer('back', ext, [win(...span(1.05, 1.95), 1.95, 2.68), bars(win(-5.4, -4.6, 1.75, 2.35)), bars(win(-2.6, -1.8, 1.75, 2.35)), door(1.2, 2.2)], 'cell_wall').outer('left', ext, [bars(win(2.2, 3.4, 0.95, 2.1))], 'office_wall').outer('right', ext, [], 'office_wall');
  g.along(wx, z0, z1, [door(land + 0.6, land + 1.5)], 'office_wall', 'int_painted').across(CZ, -hw + 0.2, wx - 0.1, [door(0.6, 1.5)], 'office_wall', 'cell_wall');
  // (two cells, their fronts bars, and the passage before them to the back door)
  g.along(-3.8, z0, -1.6, [], 'cell_wall', 'cell_wall').along(-0.9, z0, -1.6, [], 'cell_wall', 'cell_wall').across(-1.5, -hw + 0.2, -0.8, [door(-6.0, -5.1, 2.2), grille(-5.0, -3.9, 0.15, 2.3), door(-3.6, -2.7, 2.2), grille(-2.6, -1.0, 0.15, 2.3)], 'cell_wall', 'cell_wall');
  g.put('hospital_desk', -1.9, 2.35, Q * 2).put('SchoolChair_01', -2.0, 1.55, 0).put('bed_cot', -5.75, -3.55).put('bed_cot', -1.5, -3.55).floor([-4.6, -2.6], [-2.6, -3.2]);
  g.room({ x0: -hw + 0.2, x1: wx - 0.1, z0: CZ + 0.1, z1 }, ['hospital_bench', 'filing_cabinet', 'steel_locker', 'metal_office_desk', 'filing_cabinet'], 81, 100).floor([-0.4, 3.2], [2.2, 3.4]).room({ x0: -0.8, x1: wx - 0.1, z0, z1: CZ - 0.1 }, ['steel_locker', 'wooden_military_crate', 'crate_big'], 82, 100);
  u.outer('front', ext, [-4.9, -2.8, -0.4, 1.6, 4.9].map((x) => win(x - 0.6, x + 0.6, 0.85, 2.1)), 'office_wall').outer('back', ext, [win(...span(1.05, 1.95), 1.95, 2.68), win(-5.2, -4.0, 0.95, 2.1), bars(win(-0.4, 0.8, 0.95, 2.1))], 'office_wall').outer('left', ext, [win(1.6, 2.8, 0.9, 2.1)], 'office_wall').outer('right', ext, [win(2.6, 3.6, 0.9, 2.1)], 'office_wall');
  u.along(wx, z0, z1, [door(land + 0.6, land + 1.5)], 'office_wall', 'int_painted').across(CZ, -hw + 0.2, wx - 0.1, [door(-4.0, -3.1), door(1.2, 2.1)], 'office_wall', 'office_wall').along(-1.4, z0, CZ - 0.1, [], 'office_wall', 'office_wall').along(-1.9, CZ + 0.1, z1, [door(2.2, 3.1)], 'office_wall', 'office_wall');
  u.room({ x0: -hw + 0.2, x1: -2.0, z0: CZ + 0.1, z1 }, LISTS.office[1], 83, 100).room({ x0: -1.8, x1: wx - 0.1, z0: CZ + 0.1, z1 }, ['metal_office_desk', 'sofa_02', 'wooden_bookshelf_worn', 'filing_cabinet'], 84, 100).room({ x0: -hw + 0.2, x1: -1.5, z0, z1: CZ - 0.1 }, ['steel_locker', 'steel_locker', 'painted_wooden_bench', 'steel_locker', 'med_sink'], 85, 100).room({ x0: -1.3, x1: wx - 0.1, z0, z1: CZ - 0.1 }, ['gun_rack', 'weapons_case', 'gun_rack', 'wooden_military_crate'], 86, 100).rack('rack_small', wx - 0.45, -2.5, -Q, [1, 2]).floor([0.6, -2.4], [1.6, -1.6], [-3.4, 3.2], [-4.4, -1.8], [0.4, 3.4]);
  const p = 0.95, head = headRoom(f, 1, p, ext), r = new Storey(w, d).floor([-4.6, 2.6], [1.2, 3.0]);
  return {
    w, d, h: H, ext, int: 'office_wall', floor: 'floor_quarry', roof: 'bitumen', roofType: 'flat', walls: g.walls, furniture: g.f.furniture, loot: g.f.loot, levels: [levelOf(u, H, 'floor_lino')], wells: [well], fittings: [{ level: 0, list: g.list }, { level: 1, list: u.list }],
    deck: { parapet: p, ...head, boxes: [...head.boxes, { key: 'steel', x0: -5.2, x1: -4.0, y0: 0, y1: 0.9, z0: -3.6, z1: -2.4 }, { key: 'steel', x0: -2.03, x1: -1.97, y0: 0, y1: 5.2, z0: -3.03, z1: -2.97 }, { key: 'steel', x0: -2.6, x1: -1.4, y0: 4.6, y1: 4.63, z0: -3.02, z1: -2.98, soft: true }, { key: 'steel', x0: -2.45, x1: -1.55, y0: 4.1, y1: 4.13, z0: -3.02, z1: -2.98, soft: true }], furniture: r.f.furniture, loot: r.f.loot },
    dress: { plinth: { h: 0.65, key: 'plinth' }, trim: 'kam_dust', bands: 'kam_dust', dado: { office_wall: 'office_dado', cell_wall: 'cell_dado' } },
    sign: { x: -0.4, y: 2.72, text: 'ПОЛИЦИЯ', sub: 'POLICE', board: '#1f2f4a', ink: '#e8ebf0', out: 0.08, size: 1.3 }, usage: ['Police'],
  };
}

/** The church: a nave of white walls and tall windows, benches for the old, the screen before its east end's opposite, candles. The way in is through its belfry. */
export function navePlan(w: number, d: number): Blueprint {
  const hd = d / 2, ext: MatKey = 'lime_brick', st = new Storey(w, d), tall = (x: number) => win(x - 0.45, x + 0.45, 1.8, 4.6);
  const lime: MatKey = 'kam_cream';
  st.outer('front', ext, [tall(-4.4), tall(-1.6), tall(1.4), tall(4.2)], lime).outer('back', ext, [tall(-4.4), tall(-1.6), tall(1.4), tall(4.2)], lime).outer('left', ext, [win(-0.5, 0.5, 2.2, 4.4)], lime).outer('right', ext, [{ ...door(-2.15, -0.65, 2.6), join: true }], lime);
  st.along(-3.2, -hd + 0.2, hd - 0.2, [gap(-0.7, 0.7, 2.5), gap(-3.3, -2.4, 2.1), gap(2.4, 3.3, 2.1)], 'planks', 'planks');
  // (the benches as whoever slept here left them: two rows stand, two are pushed up against the wall, two lie on their backs)
  const PEW = 'painted_wooden_bench';
  for (const [x, z, r] of [[-0.6, 3.4, -Q], [1.0, 3.4, -Q], [2.6, 3.4, -Q + 0.04], [-0.6, 2.1, -Q - 0.05], [2.6, 2.1, -Q], [-0.7, -3.4, -Q], [1.1, -2.5, -Q + 0.5], [2.9, -4.35, 0.03], [4.4, -4.4, -0.04]] as const) st.put(PEW, x, z, r);
  st.left(PEW, 1.25, 1.75, -Q + 0.35, { tip: [-Q, 0] }).left(PEW, -0.25, -1.9, -Q - 0.4, { tip: [Q, 0] }).left(PEW, 4.75, 3.2, 0.5, { tip: [-Q, 0] });
  st.top('WoodenTable_01', -4.9, 0, Q, 1).put('wooden_candlestick', -4.9, -0.5, 0, 0.55).put('wooden_candlestick', -4.9, 0.5, 0, 0.55).top('painted_wooden_cabinet', -5.6, 3.4, Q, 1).put('painted_wooden_nightstand', -2.35, 1.5, Q).put('wooden_candlestick', -2.35, 1.5, 0, 0.62);
  st.left('candle_stand', -2.62, -1.55, 0.4).left('candle_stand', -2.25, 3.95, 1.9).left('candle_stand', -1.35, 0.95, 0.7, { tip: [0, Q] });
  st.floor([-4.6, -3.2], [3.8, 0.2], [0.2, -4.2], [5.2, 4.0]);
  // tie beams under the ceiling, and the chain the lamp hangs on
  for (const x of [-4.7, -1.6, 0.95, 3.5]) st.list.push({ key: 'planks_ext', x0: x - 0.11, x1: x + 0.11, y0: 5.32, y1: 5.59, z0: -hd + 0.2, z1: hd - 0.2, soft: true });
  st.list.push({ key: 'steel', x0: 0.94, x1: 0.96, y0: 4.4, y1: 5.33, z0: -0.01, z1: 0.01, soft: true });
  st.left('Chandelier_03', 0.95, 0, 0.3, { y: 2.95, scale: 1.45 });
  return { w, d, h: 5.6, ext, int: lime, floor: 'floor_wood', roof: 'roof_green_paint', roofType: 'gable', walls: st.walls, furniture: st.f.furniture, loot: st.f.loot, fittings: [{ level: 0, list: st.list }], dress: { plinth: { h: 0.6, key: 'plinth' }, dado: { kam_cream: 'kam_blue' }, bands: 'trim_white', trim: 'trim_white', piers: { front: [-6, -3, 0, 2.8, 5.9], back: [-6, -3, 0, 2.8, 5.9], w: 0.4, key: 'trim_white' } }, usage: ['Town'] };
}
// (the way from it into the church is an open one: the door is in the church's own wall, and there were two in one doorway)
export function belfryPlan(w: number): Blueprint {
  const hw = w / 2, z0 = -hw + 0.2, H = 2.9, ext: MatKey = 'lime_brick', well = { x0: -hw + 0.2, x1: -hw + 2.9, land: z0 + 3.7, far: z0, upTo: 4 }, levels: Level[] = [], slit = win(-0.35, 0.35, 0.95, 2.1);
  const g = new Storey(w, w).outer('front', ext, [door(-0.75, 0.75, 2.5)]).outer('back', ext, [{ ...gap(-0.75 + 1.4, 0.75 + 1.4, 2.6), join: true }]).outer('left', ext, []).outer('right', ext, [slit]).floor([1.9, 1.8]);
  // (each slit clear of the stair in its corner, and none where the nave's roof stands against it)
  const slits = (n: number) => ({ front: [slit], right: [slit], left: [win(1.55, 2.25, 0.95, 2.1)], back: n > 2 ? [win(1.05, 1.75, 0.95, 2.1)] : [] });
  for (let n = 1; n <= 4; n++) {
    const st = new Storey(w, w), top = n === 4;
    for (const side of ['front', 'back', 'left', 'right'] as const) st.outer(side, ext, top ? [gap(-1.35, 1.35, 2.6).kind === 'gap' ? { a: -1.35, b: 1.35, bottom: 0.95, top: 2.75, kind: 'gap' } : slit] : slits(n)[side]);
    st.floor(...((n % 2 ? [[1.9, -1.5]] : top ? [[1.9, 1.6], [1.8, -1.6]] : [[1.9, 1.7]]) as [number, number][]));
    if (n === 2) st.put('painted_wooden_bench', 2.3, 0.4, -Q);
    levels.push({ ...levelOf(st, top ? 3.1 : H, 'planks') });
  }
  return { w, d: w, h: H, ext, int: 'int_plaster', floor: 'floor_concrete', roof: 'bitumen', roofType: 'flat', walls: g.walls, furniture: g.f.furniture, loot: g.f.loot, levels, wells: [well], dress: { plinth: { h: 0.6, key: 'plinth' }, bands: 'trim_white', trim: 'trim_white' }, usage: ['Town'] };
}

/** The house that burned: its ground floor black and full of what fell, its stair up into walls with no roof on them. */
export function burntPlan(w: number, d: number): Blueprint {
  const f = frameOf(w, d, 1), { hw, hd, z0, z1, land, X, span } = f, H = 2.7, ext: MatKey = 'brick_ext', well = { x0: span(0.2, 2.8)[0], x1: span(0.2, 2.8)[1], land, far: z0, upTo: 1 }, st = new Storey(w, d), wx = X(2.9);
  st.keep(boxOf(f, 0.2, 2.8, z0, land + 1));
  st.outer('front', ext, [door(...span(1.05, 2.05), 2.15), gap(-3.6, -2.2, 2.1), { a: -1.2, b: 0.4, bottom: 0.7, top: 2.2, kind: 'gap' }], 'brick_rough').outer('back', ext, [door(-3.4, -2.4), { a: -1.0, b: 0.2, bottom: 0.9, top: 2.1, kind: 'gap' }, { a: span(1.05, 1.95)[0], b: span(1.05, 1.95)[1], bottom: 1.85, top: 2.55, kind: 'gap' }], 'brick_rough').outer('left', ext, [], 'brick_rough').outer('right', ext, [], 'brick_rough');
  st.along(wx, z0, z1, [gap(land + 1.0, land + 2.1, 2.2)], 'brick_rough', 'brick_rough').across(-0.4, -hw + 0.2, -0.6, [gap(-3.0, -1.8, 2.1)], 'brick_rough', 'brick_rough');
  st.put('old_bed_frame', 0.45, 0.42, Q).put('electric_stove', 1.0, -3.4).put('crate_big', -3.7, -1.3, 0.2).floor([-1.2, 2.2], [0.6, -1.8], [-2.4, -2.4]);
  const r = new Storey(w, d).floor([-2.6, 0.8], [0.4, -2.4]), wall = (from: [number, number], to: [number, number], openings: Opening[] = []) => ({ side: 'inner' as const, from, to, ext, int: 'brick_rough' as MatKey, openings });
  const hole = (a: number, b: number): Opening => ({ a, b, bottom: 0.8, top: 2.05, kind: 'gap' }), beams: Deck['boxes'] = [];
  // (what is left of the floor over: two ends of wall higher than the rest, a chimney that stands by itself, joists fallen across)
  for (const [x, z, l] of [[-2.0, -1.2, 3.1], [-0.9, 0.9, 2.6], [-3.3, 1.9, 1.7]] as const) beams.push({ key: 'trim', x0: x - 0.09, x1: x + 0.09, y0: 0.02, y1: 0.2, z0: z - l / 2, z1: z + l / 2, soft: true }, { key: 'trim', x0: x - l / 2, x1: x + l / 2, y0: 0.2, y1: 0.36, z0: z - 0.08, z1: z + 0.08, soft: true });
  beams.push({ key: 'brick_red', x0: -0.6, x1: 0.3, y0: 0, y1: 4.1, z0: -hd + 0.25, z1: -hd + 0.95 }, { key: 'brick_rough', x0: -hw + 0.3, x1: -hw + 1.5, y0: 0, y1: 0.3, z0: -hd + 0.3, z1: -hd + 1.4 }, { key: 'brick_rough', x0: -hw + 0.4, x1: -hw + 1.0, y0: 0.3, y1: 0.5, z0: -hd + 0.4, z1: -hd + 1.0 });
  return {
    w, d, h: H, ext, int: 'brick_rough', floor: 'floor_concrete', roof: 'bitumen', roofType: 'flat', walls: st.walls, furniture: st.f.furniture, loot: st.f.loot, levels: [], wells: [well], fittings: [],
    deck: {
      parapet: 0.55, h: 2.6, roofs: [], boxes: beams, furniture: r.f.furniture, loot: r.f.loot,
      walls: [wall([-hw, hd - 0.1], [1.2, hd - 0.1], [hole(-3.4, -2.4), hole(-0.9, 0.1)]), wall([-hw + 0.1, 0.4], [-hw + 0.1, hd - 0.2], [hole(1.4, 2.4)]), wall([hw - 0.1, -hd + 0.2], [hw - 0.1, 0.2], [hole(-2.4, -1.4)]), wall([1.0, -hd + 0.1], [hw, -hd + 0.1], [hole(2.3, 3.3)])],
      open: [{ side: 'front', a: -hw, b: 1.2 }, { side: 'left', a: 0.4, b: hd - 0.2 }, { side: 'right', a: -hd + 0.2, b: 0.2 }, { side: 'back', a: 1.0, b: hw }],
    },
    usage: ['Town'],
  };
}
