// The two nine-storey towers on PRIOZERNY's hill (2026-12-28): one whole, with steel stairs down its end as a second way
// out; the other's western half down since the shelling, its stair still standing in what is left, its passages ending
// in the air, and the stump of the fallen half two floors high beside it. What fell lies on the hill below
// (src/world/priozerny/rubble.ts). High, seen from everywhere, one stair to hold: the risk and the reward of the city.

import type { Deck, Well } from '../buildings';
import { door, gap, win } from '../blueprints/types';
import { ROOM, balcony } from './blocks';
import { type Blueprint, type Fitting, type Level, type MatKey, type Opening, type WallDef, BEDROOM, Floor, KITCHEN, LIVING, across, along, clear, lamp, lengthways, pick, roll, stairHead } from './rooms';

const PAPERS: MatKey[] = ['paper_ochre', 'paper_green', 'paper_blue', 'paper_bare', 'paint_rose', 'paint_green'];
const EXT: MatKey = 'plaster_grey', RAIL: MatKey[] = ['boards_blue', 'boards_pale', 'boards_blue', 'trim_white'], HW = 10.5, HD = 7.5, X = HW - 0.2, Z = HD - 0.2;
export const TOWER_FLOORS = 9;

/** an opening mirrored with the flat it is in: `s` 1 as told, -1 the other way about the middle */
const mir = (s: 1 | -1, o: Opening): Opening => (s > 0 ? o : { ...o, a: -o.b, b: -o.a });
const span = (s: 1 | -1, a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);

/** a whole floor of the tower: four flats off a passage, the stair behind it; the passage's east end is the way to the stairs outside */
function floorOf(n: number, seed: number) {
  const f = new Floor(), walls: WallDef[] = [], front: Opening[] = [], back: Opening[] = [], fits: Fitting[] = [], left: Opening[] = [], right: Opening[] = [];
  const ways: Opening[] = [], behind: Record<number, Opening[]> = { [-1]: [], 1: [] }, ground = n === 0, near = ground ? 1.4 : 0.1;
  if (ground) front.push(door(-0.65, 0.65, 2.2)), ways.push(gap(-0.6, 0.6, 2.2));
  else walls.push(lengthways(0, 0.5, Z, roll(seed, 1) < 0.2 ? [gap(5.2, 6.2, 1.9)] : [], pick(PAPERS, seed, 2), pick(PAPERS, seed, 3)));
  if (ground) for (const s of [-1, 1] as const) walls.push(lengthways(s * 1.3, 0.5, Z, [], s < 0 ? 'int_plaster' : 'int_painted', s < 0 ? 'int_painted' : 'int_plaster'));
  for (const s of [-1, 1] as const) {
    const id = seed + s * 0.37 + 1, paper = pick(PAPERS, id, 1), other = pick(PAPERS, id, 2), west: 'w' | 'e' = s > 0 ? 'e' : 'w', east: 'w' | 'e' = s > 0 ? 'w' : 'e';
    const box = (a: number, b: number, z0: number, z1: number) => { const [x0, x1] = span(s, a, b); return { x0, x1, z0, z1 }; };
    // ---- the flat on the front: the way in, a wash room, a big room with the balcony, a bedroom on the corner
    ways.push(mir(s, door(4.0, 4.9)));
    walls.push(lengthways(s * 5.7, 0.5, Z, [door(1.0, 1.85)], s > 0 ? other : paper, s > 0 ? paper : other));
    walls.push(across(3.1, ...span(s, near, 5.6), [mir(s, roll(id, 5) < 0.35 ? gap(2.9, 5.3, 2.35) : gap(4.2, 5.1))], other, 'int_plaster'));
    walls.push(lengthways(s * 2.75, 0.5, 3.0, [roll(id, 6) < 0.5 ? door(1.2, 1.95, 2) : gap(1.2, 1.95, 2)], s > 0 ? 'tile_wall' : 'int_plaster', s > 0 ? 'int_plaster' : 'tile_wall'));
    front.push(mir(s, win(2.0, 3.6, 0.85, 2.2)), { ...mir(s, win(7.2, 8.9, 0.85, 2.2)), ...(roll(id, 7) < 0.14 ? { boards: true } : {}) });
    if (ground) front.push(mir(s, win(4.0, 4.8, 0.85, 2.2)));
    else front.push(mir(s, door(4.0, 4.8, 2.2))), fits.push(...balcony(...span(s, 1.75, 5.35), HD, 1, roll(id, 8) < 0.3 ? 'glazed' : roll(id, 9) < 0.35 ? 'bars' : 'panel', pick(RAIL, id, 10)));
    (s < 0 ? left : right).push(win(3.2, 4.6, 0.85, 2.2));
    along(f, box(near, 5.6, 3.2, Z), [[east, 3.4, Z - 0.3], ['n', ...span(s, near + 0.1, 2.8)], [west, 3.4, Z - 1]], pick(LIVING, id, 11), id, 40);
    along(f, box(5.8, X, 0.5, Z), [[west, 0.7, 3.1], ['n', ...span(s, 7, X - 0.2)], [west, 4.8, Z - 0.2], [east, 2.1, Z - 0.2]], pick(BEDROOM, id, 12), id + 2, 40);
    along(f, box(near, 2.65, 0.5, 3.0), [['n', ...span(s, near, 2.6)], ['s', ...span(s, near, 2.6)]], ['med_sink', 'mop_bucket'], id + 3);
    if (roll(id, 13) < 0.4) f.floor([s * 8, 5.2]);
    // ---- the flat behind: a kitchen that is lived in, a bedroom, the wash room at the passage's end (the east one's beside the stair)
    const id2 = id + 9, p2 = pick(PAPERS, id2, 1), q2 = pick(PAPERS, id2, 2);
    behind[s].push(mir(s, door(4.7, 5.6)));
    walls.push(lengthways(s * 6.1, -Z, -1.6, [door(-3.4, -2.5)], s > 0 ? q2 : p2, s > 0 ? p2 : q2));
    back.push(mir(s, win(3.4, 4.9, 0.9, 2.15)), { ...mir(s, win(7.3, 8.9, 0.85, 2.2)), ...(roll(id2, 7) < 0.14 ? { boards: true } : {}) });
    (s < 0 ? left : right).push(win(-5.4, -4.2, 0.85, 2.2));
    if (n > 0 && roll(id2, 6) < 0.8) back.push(mir(s, door(2.2, 2.95, 2.2))), fits.push(...balcony(...span(s, 1.8, 5.2), -HD, -1, roll(id2, 8) < 0.35 ? 'glazed' : 'panel', pick(RAIL, id2, 10)));
    along(f, box(1.6, 6.0, -Z, -1.6), [[west, -Z + 0.4, -3.6], ['s', ...span(s, 1.9, 4.4)], [east, -Z + 1, -4.2]], pick(KITCHEN, id2, 11), id2, 38);
    along(f, box(6.2, X, -Z, -1.6), [[west, -4.0, -1.8], ['s', ...span(s, 8.7, X - 0.1)], [west, -Z + 0.1, -5.5], [east, -Z + 0.1, -3.6]], pick(BEDROOM, id2, 12), id2 + 2, 40);
    if (s < 0) {
      behind[s].push(mir(s, door(7.6, 8.35)));
      walls.push(lengthways(-6.1, -1.4, 0.3, [], 'tile_wall', 'int_painted'));
      along(f, { x0: -X, x1: -6.2, z0: -1.4, z1: 0.3 }, [['s', -X, -6.4]], ['med_sink', 'mop_bucket'], id2 + 3);
    }
  }
  if (!ground && roll(seed, 1) < 0.2) clear(f, 0, 5.7, 0.9, 0.35);
  walls.push(across(0.4, -X, X, ways, 'int_plaster', 'int_painted'));
  walls.push(across(-1.5, -X, -1.6, behind[-1], 'int_painted', 'int_plaster'), across(-1.5, 1.6, X, behind[1], 'int_painted', 'int_plaster'));
  walls.push(lengthways(-1.5, -Z, -1.6, [], 'int_plaster', 'int_painted'), lengthways(1.5, -Z, -1.6, [], 'int_painted', 'int_plaster'));
  back.push(win(-0.55, 0.55, 1.85, 2.55));
  right.push(n === 0 ? win(-0.95, -0.15, 1.0, 2.0) : door(-1.0, -0.1));
  walls.push({ side: 'front', ext: EXT, int: pick(PAPERS, seed, 5), openings: front }, { side: 'back', ext: EXT, int: pick(PAPERS, seed, 6), openings: back }, { side: 'left', ext: EXT, int: 'int_plaster', openings: left }, { side: 'right', ext: EXT, int: 'int_plaster', openings: right });
  fits.push(lamp(ROOM, 0, -0.55), lamp(ROOM, 5.4, -0.55));
  return { f, walls, fits };
}

const level = (q: { f: Floor; walls: WallDef[] }, n: number): Level => ({ h: ROOM, int: 'int_plaster', floor: n % 3 === 1 ? 'floor_wood' : 'floor_lino', walls: q.walls, furniture: q.f.furniture, loot: q.f.loot });
const FACE = { plinth: { h: 0.7, key: 'plinth' as MatKey }, bands: 'trim' as MatKey, dado: { int_painted: 'office_dado' as MatKey, tile_wall: 'tile_dado' as MatKey } };
const whole = { d: HD * 2, h: ROOM, ext: EXT, int: 'int_plaster' as MatKey, floor: 'floor_terrazzo' as MatKey, roof: 'bitumen' as MatKey, roofType: 'flat' as const, dress: FACE, usage: ['Town' as const] };

export function towerPlan(): Blueprint {
  const floors = Array.from({ length: TOWER_FLOORS }, (_, n) => floorOf(n, 400 + n * 13)), well: Well = { x0: -1.4, x1: 1.4, land: -3.1, far: -Z }, parapet = 1.0, head = stairHead(well, -HD, parapet, EXT);
  const r = new Floor();
  // (the roof: the lift's machine room, tanks, a watcher's nest behind the wall on the corner that sees the square)
  r.put('wooden_military_crate', -8.6, 5.4, 0.3).put('concrete_road_barrier', -8.7, 6.7, 0).put('old_bed_frame', -6.6, 3.6, 0.2).floor([-8.0, 4.4], [6.4, -3.6], [2.6, 4.2]);
  const deck: Deck = {
    parapet, h: head.h, walls: head.walls, roofs: head.roofs, furniture: r.furniture, loot: r.loot, open: [{ side: 'right', a: -1.4, b: 0.3 }], usage: ['Military'],
    boxes: [
      ...head.boxes, { key: EXT, x0: 2.4, x1: 5.8, y0: 0, y1: 2.1, z0: 0.2, z1: 3.2 }, { key: 'concrete', x0: 2.2, x1: 6.0, y0: 2.1, y1: 2.24, z0: 0, z1: 3.4 },
      ...[-7.4, -4.6, 7.8].flatMap((x): Deck['boxes'] => [{ key: 'concrete', x0: x - 0.7, x1: x + 0.7, y0: 0, y1: 0.95, z0: -4.6, z1: -4.0 }, { key: 'roof_iron', x0: x - 0.8, x1: x + 0.8, y0: 0.95, y1: 1.02, z0: -4.75, z1: -3.85, soft: true }]),
    ],
  };
  return {
    ...whole, w: HW * 2, walls: floors[0].walls, furniture: floors[0].f.furniture, loot: floors[0].f.loot,
    levels: floors.slice(1).map((q, k) => level(q, k + 1)), wells: [well], deck, fittings: floors.map((q, k) => ({ level: k, list: q.fits })),
    escapes: [{ side: 'right', at: -0.55, dir: -1, floors: TOWER_FLOORS - 1, roof: true }],
  };
}

// ------------------------------------------------------------------------------------------------ the other, half down

const CW = 5.25, CX = CW - 0.2;
/** a slab's torn edge: broken lengths of it out over the drop, the iron still in them (`edge` the line it broke along, `out` which way it hangs) */
function torn(seed: number, edge: number, out: 1 | -1, z0: number, z1: number, most = 1.5): Fitting[] {
  const list: Fitting[] = [];
  for (let z = z0, k = 0; z < z1 - 0.2; k++) {
    const wide = Math.min(z1 - z, 0.55 + 1.1 * roll(seed, k)), len = most * roll(seed, k + 40) ** 1.4;
    if (len > 0.12) list.push({ key: 'concrete', x0: Math.min(edge, edge + out * len), x1: Math.max(edge, edge + out * len), y0: -0.2, y1: -0.004 - 0.01 * (k % 2), z0: z, z1: z + wide });
    for (let q = 0; q < 2; q++) { const rz = z + wide * (0.3 + 0.4 * q), l = len + 0.25 + 0.5 * roll(seed, k * 3 + q + 80); list.push({ key: 'roof_iron', x0: Math.min(edge, edge + out * l), x1: Math.max(edge, edge + out * l), y0: -0.11 - 0.03 * q, y1: -0.09 - 0.03 * q, z0: rz, z1: rz + 0.018, soft: true }); }
    z += wide;
  }
  return list;
}

/** what is left standing: the stair, a flat and a half on every floor, the passages and the rooms west of the stair open to the sky */
export function towerCorePlan(): Blueprint {
  const well: Well = { x0: -2.6, x1: 0.2, land: -3.1, far: -Z }, parapet = 1.0;
  const floors = Array.from({ length: TOWER_FLOORS }, (_, n) => {
    const seed = 900 + n * 13, f = new Floor(), fits: Fitting[] = [], open = n > 2, paper = pick(PAPERS, seed, 1), other = pick(PAPERS, seed, 2), lost = pick(PAPERS, seed, 3);
    const front: Opening[] = [win(0.7, 2.3, 0.85, 2.2)], right: Opening[] = [win(3.4, 4.8, 0.85, 2.2), win(-0.95, -0.15, 0.9, 2.1), win(-5.4, -4.2, 0.85, 2.2)], back: Opening[] = [win(-1.75, -0.65, 1.85, 2.55), win(1.6, 3.2, 0.9, 2.15)];
    if (n === 0) front.push(door(-2.65, -1.35, 2.2));
    else front.push(door(2.7, 3.5, 2.2), win(-3.4, -1.9, 0.85, 2.2)), fits.push(...balcony(0.45, 4.05, HD, 1, roll(seed, 8) < 0.3 ? 'glazed' : 'panel', pick(RAIL, seed, 10)));
    const walls: WallDef[] = [
      { side: 'front', ext: EXT, int: paper, openings: front }, { side: 'back', ext: EXT, int: 'int_plaster', openings: back }, { side: 'right', ext: EXT, int: other, openings: right },
      // the passage: its doors to the flat that stands, and to the one that is half a flat
      across(0.4, -CW, CX, [n === 0 ? gap(-2.6, -1.4, 2.2) : door(-4.2, -3.3), door(1.2, 2.1)], other, 'int_painted'),
      across(-1.5, -CW, -2.8, [gap(-4.6, -3.7)], 'int_painted', lost), across(-1.5, 0.4, CX, [door(1.4, 2.3)], 'int_painted', other),
      lengthways(-2.7, -Z, -1.6, [], lost, 'int_painted'), lengthways(0.3, -Z, -1.6, [], 'int_painted', other),
      lengthways(-0.4, 0.5, Z, n > 0 && roll(seed, 4) < 0.35 ? [gap(5.4, 6.4, 1.8)] : [], n ? lost : 'int_painted', paper), across(3.1, -0.3, CX, [gap(3.0, 4.0)], paper, other),
      ...(n === 0 ? [lengthways(-3.3, 0.5, Z, [], lost, 'int_painted')] : []),
    ];
    along(f, { x0: -0.3, x1: CX, z0: 3.2, z1: Z }, [['w', 3.4, Z - 0.3], ['n', 0, 2.8], ['e', 4.9, Z - 0.1]], pick(LIVING, seed, 11), seed, 45);
    along(f, { x0: -0.3, x1: CX, z0: 0.5, z1: 3.0 }, [['w', 0.6, 2.9], ['s', 0, 2.8]], ['painted_wooden_cabinet', 'med_sink', 'cardboard_box_01'], seed + 1, 45);
    along(f, { x0: 0.4, x1: CX, z0: -Z, z1: -1.6 }, [['e', -4.0, -1.8], ['w', -Z + 0.3, -1.8], ['s', 2.6, CX - 0.2]], roll(seed, 14) < 0.5 ? pick(KITCHEN, seed, 11) : pick(BEDROOM, seed, 11), seed + 2, 45);
    if (n > 0 && roll(seed, 4) < 0.35) clear(f, -0.4, 5.9, 0.9, 0.35);
    if (open) {
      // (a room with one wall gone: what was against the others is still there)
      along(f, { x0: -CW, x1: -0.5, z0: 0.5, z1: Z }, [['e', 1.0, 5.2]], pick([['sofa_02', 'painted_wooden_cabinet'], ['bed_wood', 'painted_wooden_nightstand'], ['wooden_bookshelf_worn', 'GreenChair_01']], seed, 15), seed + 3, 60);
      if (roll(seed, 16) < 0.5) f.floor([-3.6, 3.4]);
      fits.push(...torn(seed, -CW, -1, -HD + 0.3, HD - 0.3));
    }
    fits.push(lamp(ROOM, 1.4, -0.55));
    return { f, walls, fits };
  });
  const head = stairHead(well, -HD, parapet, EXT), r = new Floor();
  r.put('wooden_military_crate', 3.9, 6.2, 0.2).put('concrete_road_barrier', 3.0, 6.75, 0).floor([3.0, 5.6], [2.6, -4.6]);
  return {
    ...whole, w: CW * 2, joined: ['left'], walls: floors[0].walls, furniture: floors[0].f.furniture, loot: floors[0].f.loot, levels: floors.slice(1).map((q, k) => level(q, k + 1)), wells: [well],
    deck: { parapet, h: head.h, walls: head.walls, roofs: head.roofs, boxes: [...head.boxes, ...torn(77, -CW, -1, -HD + 0.3, HD - 0.3, 1.8).map((q) => ({ key: q.key, x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1, z0: q.z0, z1: q.z1, soft: q.soft }))], furniture: r.furniture, loot: r.loot, usage: ['Military'] },
    fittings: floors.map((q, k) => ({ level: k, list: q.fits })),
  };
}

/** the stump of the half that fell: two floors with their walls, the third's floor a terrace of broken concrete, open to the passage above */
export function towerFallenPlan(): Blueprint {
  const floors = [0, 1, 2].map((n) => {
    const seed = 1300 + n * 13, f = new Floor(), paper = pick(PAPERS, seed, 1), other = pick(PAPERS, seed, 2);
    const hurt = (a: number, b: number): Opening => gap(a, b, n === 2 ? 2.6 : 2.3);
    // (nothing opens where the heap lies against it: src/world/priozerny/rubble.ts, heap)
    const front: Opening[] = n === 2 ? [hurt(-4.6, -1.8), win(1.2, 2.8, 0.85, 2.2)] : [n === 0 ? hurt(3.2, 4.8) : win(2.6, 4.2, 0.85, 2.2)];
    const left: Opening[] = n === 2 ? [hurt(1.4, 6.2)] : [];
    const walls: WallDef[] = [
      { side: 'front', ext: EXT, int: paper, openings: front }, { side: 'back', ext: EXT, int: 'int_plaster', openings: [win(-3.2, -1.6, 0.85, 2.2), n === 2 ? hurt(0.6, 3.6) : win(1.0, 2.6, 0.9, 2.15)] }, { side: 'left', ext: EXT, int: other, openings: left },
      across(0.4, -CX, CW, [gap(-1.2, -0.2), gap(3.0, 4.1)], paper, 'int_painted'), across(-1.5, -CX, CW, [gap(-3.4, -2.5), gap(2.2, 3.2)], 'int_painted', other),
      lengthways(-0.5, 0.5, Z, [n === 1 ? gap(2.0, 4.4, 2.3) : gap(1.4, 2.3)], paper, other), lengthways(0.2, -Z, -1.6, [], other, paper),
    ];
    along(f, { x0: -CX, x1: -0.6, z0: 0.5, z1: Z }, [['e', 4.6, Z - 0.2], ['n', -CX + 0.2, -1.4]], pick(LIVING, seed, 11), seed, 40);
    along(f, { x0: -CX, x1: 0.1, z0: -Z, z1: -1.6 }, [['e', -Z + 0.2, -2.6]], pick(BEDROOM, seed, 12), seed + 1, 40);
    along(f, { x0: 0.3, x1: CW, z0: -Z, z1: -1.6 }, [['w', -Z + 0.2, -2.6]], pick(KITCHEN, seed, 12), seed + 2, 40);
    return { f, walls };
  });
  return {
    ...whole, w: CW * 2, joined: ['right'], walls: floors[0].walls, furniture: floors[0].f.furniture, loot: floors[0].f.loot, levels: floors.slice(1).map((q, k) => level(q, k + 1)), wells: [],
    deck: {
      parapet: 0.35, h: 2, walls: [], roofs: [], furniture: [], loot: [[-1.8, 0.05, 2.2], [2.4, 0.05, -4.4]],
      // (what stands of the walls of the floor above: stumps of the passage and of the front, and heaps between)
      boxes: [
        ...([[-5.05, -3.4, 0.3, 0.5, 1.3], [-0.6, 1.4, 0.3, 0.5, 0.8], [2.6, 5.2, 0.3, 0.5, 1.9], [1.8, 5.2, -1.6, -1.4, 1.5], [-4.2, -2.2, 7.3, 7.5, 1.1], [2.2, 5.2, 7.3, 7.5, 1.7], [3.4, 5.2, -7.5, -7.3, 1.4]] as const).map(([x0, x1, z0, z1, y1]) => ({ key: EXT, x0, x1, y0: 0, y1, z0, z1 })),
        ...Array.from({ length: 16 }, (_, k): Deck['boxes'][number] => { const x = -4.4 + 8.8 * roll(51, k), z = -6.4 + 12.6 * roll(52, k), w = 0.3 + 0.8 * roll(53, k), d = 0.25 + 0.6 * roll(54, k); return { key: k % 3 ? 'concrete' : EXT, x0: x - w / 2, x1: x + w / 2, y0: 0, y1: 0.12 + 0.35 * roll(55, k), z0: z - d / 2, z1: z + d / 2 }; }),
      ],
    },
    fittings: [{ level: 2, list: torn(61, -CW, -1, 1.6, 6, 1) }],
  };
}
