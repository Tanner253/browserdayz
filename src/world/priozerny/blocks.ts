// PRIOZERNY's blocks of flats (2026-12-28): the brick five-storey ones, of two stairs or three, one with shops along its
// foot; and the nine-storey tower on the hill, whole and half fallen. Each is told by its stairs: a stair, a passage to
// it from the yard, a flat either side on every floor; the flats' rooms and what is in them told by their own number, so
// that no two over one another are alike. Balconies stand out of the front, some glazed in, some gone.

import { type Deck, type Well } from '../buildings';
import { door, gap, win } from '../blueprints/types';
import { porch } from './public';
import { type Blueprint, type Box, type Fitting, type Level, type MatKey, type Opening, type WallDef, BEDROOM, Floor, KITCHEN, LIVING, across, along, clear, lamp, lengthways, pick, roll, stairHead } from './rooms';

const PAPERS: MatKey[] = ['paper_ochre', 'paper_green', 'paper_blue', 'paper_bare', 'paint_rose', 'paint_green'];
/** a storey of a block: its rooms' height; the floor over them is 0.2 */
export const ROOM = 2.7;

/** a balcony: its slab, the panel before it, and (glazed) the frames its owners closed it in with. From the building's own floor up; it stands out of the face at `z`, to +z or -z */
export function balcony(x0: number, x1: number, z: number, out: 1 | -1, kind: 'panel' | 'glazed' | 'bars', key: MatKey, deep = 1.1): Fitting[] {
  const f: Fitting[] = [], b = (k: MatKey, xa: number, xb: number, y0: number, y1: number, a: number, c: number, more: Partial<Fitting> = {}) => f.push({ key: k, x0: xa, x1: xb, y0, y1, z0: Math.min(z + out * a, z + out * c), z1: Math.max(z + out * a, z + out * c), ...more });
  b('concrete', x0, x1, -0.18, -0.02, -0.02, deep);
  if (kind === 'bars') {
    b('steel', x0, x1, 0.98, 1.03, deep - 0.05, deep, {});
    b('steel', x0, x1, 0.06, 0.09, deep - 0.04, deep - 0.01, { soft: true });
    for (let x = x0 + 0.02; x < x1; x += 0.14) b('steel', x - 0.008, x + 0.008, 0.06, 0.98, deep - 0.035, deep - 0.015, { soft: true });
    for (const x of [x0, x1 - 0.05]) { b('steel', x, x + 0.05, -0.02, 1.03, deep - 0.05, deep); b('steel', x + 0.01, x + 0.04, 0.98, 1.03, 0, deep - 0.05); }
    b(key, x0 + 0.1, x1 - 0.4, 0.2, 0.92, deep - 0.012, deep + 0.004, { soft: true });
  } else {
    b(key, x0, x1, -0.02, 1.02, deep - 0.07, deep);
    b(key, x0, x0 + 0.07, -0.02, 1.02, 0, deep - 0.07);
    b(key, x1 - 0.07, x1, -0.02, 1.02, 0, deep - 0.07);
    b('concrete', x0 - 0.02, x1 + 0.02, 1.02, 1.06, deep - 0.1, deep + 0.03, { soft: true });
  }
  if (kind === 'glazed') {
    const top = ROOM - 0.35, n = Math.max(2, Math.round((x1 - x0) / 0.85));
    for (let k = 0; k <= n; k++) { const x = x0 + 0.03 + ((x1 - x0 - 0.06) * k) / n; b('frame_white', x - 0.03, x + 0.03, 1.06, top, deep - 0.08, deep - 0.02, { soft: true }); }
    b('frame_white', x0, x1, top, top + 0.07, deep - 0.09, deep - 0.01, { soft: true });
    b('glass', x0 + 0.06, x1 - 0.06, 1.06, top, deep - 0.055, deep - 0.045, { glass: true });
    for (const x of [x0 + 0.03, x1 - 0.03]) b('glass', x - 0.005, x + 0.005, 1.06, top, 0.04, deep - 0.09, { glass: true });
    b('roof_iron', x0 - 0.05, x1 + 0.05, top + 0.07, top + 0.1, 0, deep + 0.12, { soft: true });
  }
  return f;
}

/** what is left where a balcony fell: the root of its slab, broken off uneven, its iron sticking out of it */
function stub(x0: number, x1: number, z: number, seed: number): Fitting[] {
  const f: Fitting[] = [], n = 6;
  for (let k = 0; k < n; k++) {
    const a = x0 + ((x1 - x0) * k) / n, b = x0 + ((x1 - x0) * (k + 1)) / n, out = 0.12 + 0.34 * roll(seed, k + 60);
    f.push({ key: 'concrete', x0: a, x1: b, y0: -0.18, y1: -0.02 - 0.03 * roll(seed, k + 70), z0: z - 0.02, z1: z + out, soft: true });
    for (const o of [0.3, 0.7]) if (roll(seed, k * 2 + o) < 0.8) { const x = a + (b - a) * o; f.push({ key: 'steel', x0: x - 0.007, x1: x + 0.007, y0: -0.11, y1: -0.096, z0: z + out - 0.05, z1: z + out + 0.2 + 0.5 * roll(seed, k + o + 9), soft: true }); }
  }
  return f;
}

interface FlatOf { /** the passage's wall (its face to the flat) and the flat's far wall */ hall: number; far: number; z0: number; z1: number; seed: number; floor: Floor; walls: WallDef[] }
/**
 * A flat through the house from front to back: the big room on the front with the balcony, the wash room and the way in
 * in the middle, the kitchen on the back. Some have had a wall knocked out; some have burnt or been emptied.
 */
function flat(o: FlatOf) {
  const { hall, far, z0, z1, seed, floor: f, walls } = o, s = Math.sign(far - hall), x0 = Math.min(hall, far), x1 = Math.max(hall, far), wide = x1 - x0;
  const zA = z1 - 3.95, zB = z0 + 4.15, paper = pick(PAPERS, seed, 1), other = pick(PAPERS, seed, 2);
  const open = roll(seed, 3) < 0.28, bare = roll(seed, 4) < 0.16, wash = hall + s * (wide - 1.75);
  /** a stretch measured from the passage's wall */
  const from = (a: number, b: number): [number, number] => (s > 0 ? [hall + a, hall + b] : [hall - b, hall - a]);
  const w1 = from(0.5, 1.4), w2 = from(0.45, 1.3);
  walls.push(across(zA, x0, x1, [open ? gap(...from(0.3, 2.3), 2.35) : door(...w1)], paper, other));
  walls.push(across(zB, x0, x1, [gap(...w2)], other, 'tile_wall'));
  walls.push(s > 0 ? lengthways(wash, zB + 0.1, zA - 0.1, [roll(seed, 5) < 0.5 ? door(zB + 0.5, zB + 1.25, 2.0) : gap(zB + 0.5, zB + 1.25, 2.0)], other, 'tile_wall') : lengthways(wash, zB + 0.1, zA - 0.1, [roll(seed, 5) < 0.5 ? door(zB + 0.5, zB + 1.25, 2.0) : gap(zB + 0.5, zB + 1.25, 2.0)], 'tile_wall', other));
  const hw: 'w' | 'e' = s > 0 ? 'w' : 'e', fw: 'w' | 'e' = s > 0 ? 'e' : 'w';
  const big: Box = { x0, x1, z0: zA + 0.1, z1 }, cook: Box = { x0, x1, z0, z1: zB - 0.1 }, bath: Box = { x0: s > 0 ? wash + 0.1 : x0, x1: s > 0 ? x1 : wash - 0.1, z0: zB + 0.1, z1: zA - 0.1 };
  if (bare) { f.floor([(x0 + x1) / 2, z1 - 1.8]).put('cardboard_box_01', hall + s * 1.2, z0 + 1.1, roll(seed, 7) * 6); if (roll(seed, 8) < 0.5) along(f, big, [[fw, big.z0, big.z1]], ['old_bed_frame', 'vintage_suitcase'], seed, 80); return; }
  along(f, big, [[fw, big.z0 + 0.1, big.z1 - 0.2], ['n', ...from(open ? 2.5 : 1.6, wide - 0.4)], [hw, big.z0 + 0.6, big.z1 - 0.2]], roll(seed, 9) < 0.3 ? pick(BEDROOM, seed, 10) : pick(LIVING, seed, 10), seed, 34);
  along(f, cook, [[fw, cook.z0 + 0.1, cook.z1 - 0.1], [hw, cook.z0 + 0.1, cook.z1 - 1.1], ['s', ...from(1.5, wide - 0.6)]], pick(KITCHEN, seed, 11), seed + 0.5, 30);
  // (on the wall across from its door: beside it they stood in the doorway, and nobody could go in)
  along(f, bath, [[fw, bath.z0 + 0.5, bath.z1 - 0.1]], ['med_sink', 'mop_bucket'], seed + 0.7);
  if (roll(seed, 12) < 0.35) f.floor([hall + s * (wide * 0.45), z1 - 1.5]);
  if (roll(seed, 13) < 0.3) f.floor([hall + s * 1.2, z0 + 1.4]);
}

/** where a flat's openings in the front and the back are, measured from the passage's wall outward: the big window, the balcony's door, the kitchen's window */
const FRONT = { win: [1.95, 3.7] as const, bal: [0.75, 1.5] as const, slab: [0.45, 4.05] as const }, BACK = [1.5, 2.9] as const;

export interface BlockOf { stairs: number; section: number; deep: number; floors: number; ext: MatKey; trim: MatKey; rail: MatKey; seed: number; shops?: { text: string; sub: string } }

/** a brick block of so many stairs: its passages' doors on the front, its balconies over them, its stairs along the back */
export function blockPlan(o: BlockOf): Blueprint {
  const W = o.stairs * o.section, hw = W / 2, hd = o.deep / 2, z0 = -hd + 0.2, z1 = hd - 0.2, P = 1.6;
  const mid = (k: number) => -hw + o.section * (k + 0.5), wells: Well[] = [], fits: { level: number; list: Fitting[] }[] = [], levels: Level[] = [];
  let ground: { walls: WallDef[]; f: Floor } | null = null;
  for (let k = 0; k < o.stairs; k++) wells.push({ x0: mid(k) - 1.4, x1: mid(k) + 1.4, land: z0 + 4.15, far: z0 });
  for (let n = 0; n < o.floors; n++) {
    const f = new Floor(), walls: WallDef[] = [], front: Opening[] = [], back: Opening[] = [], list: Fitting[] = [], shop = n === 0 && !!o.shops;
    for (let k = 0; k < o.stairs; k++) {
      const c = mid(k), seed = o.seed + n * 17 + k * 5;
      // the passage and its stair
      front.push(n === 0 ? door(c - 0.62, c + 0.62, 2.15) : win(c - 0.6, c + 0.6, 0.9, 2.05));
      if (n === 0) list.push(...porch(c, hd, 2.6, 2.42, 1.5));
      back.push(win(c - 0.55, c + 0.55, 1.85, 2.55));
      const ways: Record<number, Opening[]> = { [-1]: [], 1: [] };
      for (const s of [-1, 1] as const) {
        const hall = c + s * (P + 0.1), edge = c + (s * o.section) / 2, last = Math.abs(Math.abs(edge) - hw) < 0.01, far = last ? edge - s * 0.2 : edge - s * 0.1;
        const on = (a: number, b: number): [number, number] => (s > 0 ? [hall + a, hall + b] : [hall - b, hall - a]);
        const id = seed + (s > 0 ? 0.31 : 0.13) * 10;
        if (!shop) {
          ways[s].push(door(z0 + 4.5, z0 + 5.4));
          flat({ hall, far, z0, z1, seed: id, floor: f, walls });
          front.push({ ...win(...on(...FRONT.win), 0.85, 2.2), ...(roll(id, 20) < 0.2 ? { boards: true } : {}) });
          back.push({ ...win(...on(...BACK), 0.9, 2.15), ...(roll(id, 21) < 0.2 ? { boards: true } : {}) });
          if (o.section > 13) front.push(win(...on(4.35, 5.4), 0.85, 2.2)), back.push(win(...on(4, 5.1), 0.9, 2.15));
          if (n > 0) {
            // (some balconies have come down: their doors are nailed up)
            const gone = roll(id, 22) < 0.14;
            if (gone) front.push({ ...win(...on(...FRONT.bal), 0.15, 2.2), boards: true }), list.push(...stub(...on(...FRONT.slab), hd, id));
            else front.push(door(...on(...FRONT.bal), 2.2)), list.push(...balcony(...on(...FRONT.slab), hd, 1, roll(id, 23) < 0.3 ? 'glazed' : roll(id, 24) < 0.5 ? 'bars' : 'panel', pick([o.rail, o.rail, o.rail, 'boards_pale', 'cell_dado', 'boards_green', 'roof_iron'], id, 25)));
          } else front.push(win(...on(...FRONT.bal), 0.85, 2.2));
        } else if (last) {
          // (an end shop: its door and its window on the street, a store behind)
          ways[s].push(door(z0 + 4.5, z0 + 5.4));
          front.push(door(...on(0.7, 1.7)), win(...on(2.1, o.section / 2 - 2.6), 0.5, 2.35));
          back.push({ ...win(...on(...BACK), 1.2, 2.1), bars: true });
          const x0 = Math.min(hall, far), x1 = Math.max(hall, far), fw = s > 0 ? 'e' : 'w', hwall = s > 0 ? 'w' : 'e';
          walls.push(across(z0 + 3.9, x0, x1, [door(...on(0.6, 1.5))], 'office_wall', 'int_plaster'));
          along(f, { x0, x1, z0: z0 + 4.0, z1 }, [[fw, z0 + 4.2, z1 - 0.2], ['n', ...on(1.8, o.section / 2 - 2)]], ['steel_frame_shelves_01', 'steel_frame_shelves_01', 'steel_frame_shelves_01', 'steel_frame_shelves_01', 'steel_frame_shelves_01'], id, 70);
          f.top('lab_counter', hall + s * 2.4, z0 + 6.4, 0, 0.9, 1).floor([hall + s * 1.2, z1 - 1.8]);
          along(f, { x0, x1, z0, z1: z0 + 3.8 }, [['n', x0 + 0.1, x1 - 0.1, true], [hwall, z0 + 0.6, z0 + 2.7], [fw, z0 + 0.2, z0 + 3.4]], ['cardboard_box_01', 'crate_big', 'steel_frame_shelves_01', 'rack_wide', 'cardboard_box_01'], id + 3, 60);
        }
      }
      // (a flat's way in on each side of the passage; the foot of the stair left clear)
      for (const s of [-1, 1] as const) walls.push(s < 0 ? lengthways(c - P, z0, z1, ways[-1], shop ? 'office_wall' : pick(PAPERS, seed + 1.3, 2), 'int_painted') : lengthways(c + P, z0, z1, ways[1], 'int_painted', shop ? 'office_wall' : pick(PAPERS, seed + 3.1, 2)));
      if (k > 0) {
        const x = mid(k) - o.section / 2;
        if (!shop) {
          const through = roll(seed, 30) < 0.3;
          walls.push(lengthways(x, z0, z1, through ? [{ ...gap(z0 + 1.2, z0 + 2.3, 1.9) }] : [], 'int_plaster', 'int_plaster'));
          if (through) clear(f, x, z0 + 1.75, 0.9, 0.4);
        }
        else {
          // the food shop between the two stairs: a counter down the hall, shelves in rows, its store behind
          const a = mid(k - 1) + P + 0.1, b = mid(k) - P - 0.1, m = (a + b) / 2;
          front.push(win(a + 0.6, a + 3.4, 0.5, 2.4), door(m - 0.9, m + 0.9, 2.3), win(b - 3.4, b - 0.6, 0.5, 2.4));
          back.push(door(m + 1.2, m + 2.3), { ...win(a + 1, a + 2.4, 1.2, 2.1), bars: true });
          walls.push(across(z0 + 3.4, a, b, [door(b - 2.2, b - 1.2)], 'tile_wall', 'int_plaster'));
          for (const x of [m - 3.2, m, m + 3.2]) for (const z of [z0 + 5.6, z0 + 7.2]) f.shelves(x, z, 0, roll(seed, x + z) < 0.5 ? [0, 2] : [1]).shelves(x + 1.1, z, 0, roll(seed, x) < 0.4 ? [1] : []);
          f.top('lab_counter', a + 1.5, z1 - 2.4, 0.1, 0.9, 1).put('steel_locker', a + 0.32, z0 + 1.4, Math.PI / 2).floor([m, z1 - 1.2], [m - 1.6, z0 + 6.4], [b - 1.4, z0 + 1.4]);
          along(f, { x0: a, x1: b, z0, z1: z0 + 3.3 }, [['w', z0 + 2.2, z0 + 3.2], ['e', z0 + 0.2, z0 + 3], ['s', a + 0.4, b - 2.6]], ['crate_big', 'rack_wide', 'rack_wide', 'cardboard_box_01', 'crate_big'], seed + 9, 50);
        }
      }
      list.push(lamp(ROOM, c, 0.9));
    }
    walls.push({ side: 'front', ext: o.ext, int: shop ? 'office_wall' : 'int_plaster', openings: front }, { side: 'back', ext: o.ext, int: 'int_plaster', openings: back });
    for (const side of ['left', 'right'] as const) walls.push({ side, ext: o.ext, int: 'int_plaster', openings: n > 0 && roll(o.seed + n, side === 'left' ? 1 : 2) < 0.75 ? [win(1.9, 3.1, 0.9, 2.1)] : [] });
    fits.push({ level: n, list });
    if (n === 0) ground = { walls, f };
    else levels.push({ h: ROOM, int: 'int_plaster', floor: n % 2 ? 'floor_wood' : 'floor_lino', walls, furniture: f.furniture, loot: f.loot, usage: ['Town'] });
  }
  const parapet = 0.7, heads = wells.map((w) => stairHead(w, -hd, parapet, o.ext)), r = new Floor();
  for (let k = 0; k < o.stairs; k++) if (roll(o.seed, 50 + k) < 0.6) r.floor([mid(k) + 3.4, 1.4]);
  const deck: Deck = {
    parapet, h: heads[0].h, walls: heads.flatMap((q) => q.walls), roofs: heads.flatMap((q) => q.roofs),
    boxes: [
      ...heads.flatMap((q) => q.boxes),
      // (the kitchens' and wash rooms' vents, in a row down the ridge of the flats)
      ...Array.from({ length: o.stairs * 2 }, (_, k) => mid(k >> 1) + (k % 2 ? 3.6 : -3.6)).flatMap((x) => [{ key: o.ext, x0: x - 0.7, x1: x + 0.7, y0: 0, y1: 0.95, z0: -0.95, z1: -0.45 }, { key: 'concrete' as MatKey, x0: x - 0.8, x1: x + 0.8, y0: 0.95, y1: 1.03, z0: -1.05, z1: -0.35, soft: true }]),
    ],
    furniture: r.furniture, loot: r.loot, usage: ['Town'],
  };
  return {
    w: W, d: o.deep, h: ROOM, ext: o.ext, int: 'int_plaster', floor: o.shops ? 'floor_quarry' : 'floor_lino', roof: 'bitumen', roofType: 'flat',
    walls: ground!.walls, furniture: ground!.f.furniture, loot: ground!.f.loot, levels, wells, deck, fittings: fits,
    dress: { plinth: { h: 0.6, key: 'plinth' }, trim: o.trim, bands: o.trim, dado: { int_painted: 'office_dado', tile_wall: 'tile_dado' } },
    ...(o.shops ? { sign: { x: 0, y: 2.67, out: 0.02, ...o.shops } } : {}),
    usage: o.shops ? ['Shop'] : ['Town'],
  };
}
