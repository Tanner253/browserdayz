// How PRIOZERNY's rooms are furnished: a room says which stretches of its walls are free, and what is stood along them
// is taken off a list one after another, each with its back to the wall, never across a door and nothing tall before a
// window. Three hundred rooms cannot each be drawn by hand, and no two flats over one another should be the same: which
// list a room gets, and how far in it begins, comes of its own number.

import { Floor, PI, Q } from '../big-buildings';
import type { Blueprint, Fitting, Level, MatKey, Opening, WallDef } from '../buildings';

export interface Box { x0: number; x1: number; z0: number; z1: number }
/** a free stretch of a room's wall: which one ('n' the wall at z0, 's' at z1, 'w' at x0, 'e' at x1), from and to along it; `low`: a window over it */
export type Span = [wall: 'n' | 's' | 'w' | 'e', a: number, b: number, low?: boolean];

/** how wide each thing is along its wall, how far its back is behind its middle, whether it is taller than a window's sill, and the heights things lie at on it */
const THINGS: Record<string, { w: number; d: number; tall?: boolean; at?: number[]; turn?: number }> = {
  sofa_02: { w: 1.8, d: 0.48, at: [0.47] }, GreenChair_01: { w: 0.7, d: 0.4 }, Television_01: { w: 0.6, d: 0.27 },
  painted_wooden_cabinet: { w: 1.2, d: 0.29, at: [1.2] }, wooden_bookshelf_worn: { w: 1.4, d: 0.3, tall: true, at: [0.67, 1.28] }, Shelf_01: { w: 1, d: 0.14, tall: true, at: [0.94, 1.51] },
  WoodenTable_01: { w: 1.8, d: 0.34, at: [0.57] }, painted_wooden_table: { w: 2.4, d: 0.58, at: [0.98] }, painted_wooden_chair_01: { w: 0.45, d: 0.31 }, painted_wooden_nightstand: { w: 0.52, d: 0.26, at: [0.63] },
  electric_stove: { w: 0.52, d: 0.31, at: [0.88] }, med_sink: { w: 0.6, d: 0.36 }, mop_bucket: { w: 0.5, d: 0.3 },
  bed_wood: { w: 0.95, d: 1.02, at: [0.55] }, old_bed_frame: { w: 0.95, d: 1.02, at: [0.48] }, bed_cot: { w: 0.9, d: 1.0, at: [0.48] },
  metal_office_desk: { w: 2, d: 0.48, at: [0.81] }, steel_locker: { w: 1.08, d: 0.29, tall: true }, filing_cabinet: { w: 0.57, d: 0.39, tall: true, at: [1.37] },
  hospital_bench: { w: 2, d: 0.31, at: [0.46] }, painted_wooden_bench: { w: 1.2, d: 0.26, at: [0.45] }, SchoolChair_01: { w: 0.55, d: 0.35 },
  lab_counter: { w: 2, d: 0.31, at: [0.9] }, hospital_desk: { w: 3, d: 0.49, at: [0.78] }, med_cabinet: { w: 1.26, d: 0.28, tall: true },
  rack_wide: { w: 1.82, d: 0.32, tall: true }, rack_small: { w: 1.2, d: 0.32, tall: true }, gun_rack: { w: 1.54, d: 0.31, tall: true },
  steel_frame_shelves_01: { w: 1.12, d: 0.26, tall: true, at: [0.65, 1.16] }, steel_table: { w: 2.46, d: 0.59, at: [0.8], turn: Q },
  crate_big: { w: 1, d: 0.52, at: [1.02] }, wooden_crate_01: { w: 0.8, d: 0.4 }, cardboard_box_01: { w: 0.6, d: 0.35 }, vintage_suitcase: { w: 0.8, d: 0.3 }, Barrel_01: { w: 0.7, d: 0.36 }, barrel_03: { w: 0.7, d: 0.36 },
  utility_box_01: { w: 0.55, d: 0.23 }, water_cooler: { w: 0.4, d: 0.24, tall: true }, old_tyre: { w: 0.8, d: 0.4 }, wooden_military_crate: { w: 1.1, d: 0.4 }, extinguisher_box: { w: 0.5, d: 0.1 },
};
/** hung on a wall, not stood at it: at this height */
const HUNG: Record<string, number> = { extinguisher_box: 1.05 };

/** a number of its own, 0 to 1, for anything counted here */
export const roll = (seed: number, k = 0) => { const s = Math.sin(seed * 127.1 + k * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };
export const pick = <X>(list: X[], seed: number, k = 0): X => list[Math.min(list.length - 1, Math.floor(roll(seed, k) * list.length))];

/** `ids` stood along the free walls in turn, and a place kept on so many of them (`kept` in the hundred) */
export function along(f: Floor, box: Box, spans: Span[], ids: string[], seed: number, kept = 45): Floor {
  const left = spans.map(([wall, a, b, low], k) => ({ wall, a: a + 0.04 + 0.22 * roll(seed, 40 + k), b: b - 0.04, low }));
  ids.forEach((id, n) => {
    const t = THINGS[id];
    if (!t) throw new Error(`priozerny: no measure for ${id}`);
    const s = left.find((q) => q.b - q.a >= t.w && !(q.low && t.tall));
    if (!s) return;
    const at = s.a + t.w / 2, off = t.d + 0.03, turn = t.turn ?? 0;
    s.a += t.w + 0.06 + 0.3 * roll(seed, n);
    const [x, z, rot] = s.wall === 'n' ? [at, box.z0 + off, 0] : s.wall === 's' ? [at, box.z1 - off, PI] : s.wall === 'w' ? [box.x0 + off, at, Q] : [box.x1 - off, at, -Q];
    f.furniture.push({ id, x, z, rot: rot + turn, ...(id === 'steel_frame_shelves_01' ? { scale: 0.1 } : {}), ...(HUNG[id] ? { y: HUNG[id] } : {}) });
    if (t.at && roll(seed, 90 + n) * 100 < kept) f.loot.push([x, pick(t.at, seed, 60 + n), z]);
    // (a desk or a table at a wall has its chair before it)
    if (/desk$|^WoodenTable/.test(id) && roll(seed, 70 + n) < 0.75) {
      const out = t.d + 0.62, [cx, cz] = s.wall === 'n' ? [at, box.z0 + off + out - 0.2] : s.wall === 's' ? [at, box.z1 - off - out + 0.2] : s.wall === 'w' ? [box.x0 + off + out - 0.2, at] : [box.x1 - off - out + 0.2, at];
      f.furniture.push({ id: id === 'metal_office_desk' ? 'SchoolChair_01' : 'painted_wooden_chair_01', x: cx, z: cz, rot: rot + PI + (roll(seed, 80 + n) - 0.5) * 0.7 });
    }
  });
  return f;
}

/** the rack dealt to `at` stood at `to` instead, with what lies on it: it was dealt before a window, or into what was dealt after it (scripts/rack-audit.ts) */
export function shift(f: Pick<Floor, 'furniture' | 'loot'>, at: [x: number, z: number], to: [x: number, z: number, rot?: number]) {
  const here = (x: number, z: number) => Math.hypot(x - at[0], z - at[1]) < 0.12, q = f.furniture.find((r) => r.id === 'rack_wide' && here(r.x, r.z));
  if (!q) throw new Error(`priozerny: no rack at ${at}`);
  for (const l of f.loot) if (here(l[0], l[2])) [l[0], l[2]] = to;
  [q.x, q.z] = to;
  q.rot = to[2] ?? q.rot;
}

/** a way through a wall kept clear: whatever stands within `hx`, `hz` of its middle goes, and what lay on it */
export function clear(f: Floor, x: number, z: number, hx: number, hz: number) {
  f.furniture = f.furniture.filter((q) => {
    const t = THINGS[q.id];
    if (!t) return true;
    const c = Math.abs(Math.cos(q.rot)), s = Math.abs(Math.sin(q.rot)), ex = (t.w / 2) * c + t.d * s, ez = (t.w / 2) * s + t.d * c;
    if (Math.abs(q.x - x) > hx + ex || Math.abs(q.z - z) > hz + ez) return true;
    f.loot = f.loot.filter(([lx, ly, lz]) => ly < 0.1 || Math.abs(lx - q.x) > ex || Math.abs(lz - q.z) > ez);
    return false;
  });
}

/** what stands in a room of each kind: several lists, so that no two of a kind need be alike */
export const LIVING = [
  ['sofa_02', 'painted_wooden_cabinet', 'wooden_bookshelf_worn', 'WoodenTable_01', 'GreenChair_01'], ['wooden_bookshelf_worn', 'sofa_02', 'WoodenTable_01', 'Shelf_01'],
  ['painted_wooden_cabinet', 'bed_wood', 'painted_wooden_nightstand', 'wooden_bookshelf_worn', 'GreenChair_01'], ['WoodenTable_01', 'wooden_bookshelf_worn', 'old_bed_frame', 'cardboard_box_01', 'cardboard_box_01'],
  ['sofa_02', 'Shelf_01', 'painted_wooden_cabinet', 'vintage_suitcase'], ['metal_office_desk', 'wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'sofa_02'],
];
export const BEDROOM = [
  ['bed_wood', 'painted_wooden_nightstand', 'painted_wooden_cabinet', 'Shelf_01'], ['old_bed_frame', 'painted_wooden_nightstand', 'old_bed_frame', 'painted_wooden_cabinet'],
  ['bed_wood', 'painted_wooden_nightstand', 'bed_wood', 'wooden_bookshelf_worn'], ['old_bed_frame', 'vintage_suitcase', 'painted_wooden_cabinet', 'cardboard_box_01'],
];
export const KITCHEN = [
  ['electric_stove', 'med_sink', 'painted_wooden_cabinet', 'WoodenTable_01', 'Shelf_01'], ['med_sink', 'electric_stove', 'WoodenTable_01', 'painted_wooden_cabinet', 'mop_bucket'],
  ['painted_wooden_cabinet', 'electric_stove', 'med_sink', 'Shelf_01', 'WoodenTable_01'],
];

/** an opening moved along its wall */
export const at = (o: Opening, by: number): Opening => ({ ...o, a: o.a + by, b: o.b + by });
/** a wall across the building (it runs along x), its face to +z and its face to -z painted; and one along it (to -x, to +x) */
export const across = (z: number, x0: number, x1: number, openings: Opening[], south: MatKey, north: MatKey): WallDef => ({ side: 'inner', from: [x0, z], to: [x1, z], ext: south, int: north, openings });
export const lengthways = (x: number, z0: number, z1: number, openings: Opening[], west: MatKey, east: MatKey): WallDef => ({ side: 'inner', from: [x, z0], to: [x, z1], ext: west, int: east, openings });

/** a ceiling lamp of a room `h` high */
export const lamp = (h: number, x: number, z: number): Fitting => ({ key: 'lamp', x0: x - 0.6, x1: x + 0.6, y0: h - 0.07, y1: h - 0.004, z0: z - 0.09, z1: z + 0.09, soft: true });

/** the room over a stair's head on a roof, its door out over the flight that comes up: the walls, the roof and the back of it on the parapet; its stair at the building's back wall (`back`, its outer face) */
export function stairHead(well: { x0: number; x1: number; land: number }, back: number, parapet: number, ext: MatKey) {
  const { x0, x1, land } = well, H = 2.4, xm = (x0 + x1) / 2;
  return {
    walls: [
      across(land + 0.1, x0 - 0.2, x1 + 0.2, [{ a: xm + 0.2, b: xm + 1.1, bottom: 0, top: 2.05, kind: 'door' as const }], ext, 'int_plaster'),
      lengthways(x0 - 0.1, back + 0.2, land, [], ext, 'int_plaster'), lengthways(x1 + 0.1, back + 0.2, land, [], 'int_plaster', ext),
    ],
    roofs: [{ x0: x0 - 0.2, x1: x1 + 0.2, z0: back, z1: land + 0.2 }],
    boxes: [{ key: ext, x0: x0 - 0.2, x1: x1 + 0.2, y0: parapet + 0.07, y1: H, z0: back, z1: back + 0.2 }],
    h: H,
  };
}
export type { Blueprint, Fitting, Level, MatKey, Opening, WallDef };
export { Floor, PI, Q };
