// How KAMENKA's rooms are laid out and furnished (2026-12-28). A floor knows its walls, the ways through them and its stairs;
// a room is told what stands in it and finds the place for each thing itself: its back to a wall, clear of every door and
// of the foot of a stair, nothing tall before a window. So thirty houses can each have a plan of their own, and no thing in
// them stands in a doorway or in another.

import { Floor, PI, Q } from '../big-buildings';
import type { Blueprint, Deck, Fitting, Furn, Level, MatKey, Opening, WallDef, Well } from '../buildings';

export interface Box { x0: number; x1: number; z0: number; z1: number }
type Wall = 'n' | 's' | 'w' | 'e';

/** how wide each thing is along its wall, how far it reaches behind its middle and before it, how high it is, and the heights things lie at on it (off its model: scripts/models) */
const THINGS: Record<string, { w: number; back: number; fore: number; h: number; at?: number[]; turn?: number; scale?: number; y?: number }> = {
  sofa_02: { w: 1.8, back: 0.48, fore: 0.34, h: 0.71, at: [0.47] }, GreenChair_01: { w: 0.7, back: 0.38, fore: 0.29, h: 0.9 }, Television_01: { w: 0.6, back: 0.26, fore: 0.21, h: 0.46 },
  painted_wooden_cabinet: { w: 1.2, back: 0.28, fore: 0.33, h: 1.18, at: [1.2] }, wooden_bookshelf_worn: { w: 1.4, back: 0.29, fore: 0.29, h: 2.06, at: [0.67, 1.28] }, Shelf_01: { w: 1, back: 0.13, fore: 0.13, h: 2.08, at: [0.94, 1.51] },
  WoodenTable_01: { w: 1.8, back: 0.33, fore: 0.33, h: 0.55, at: [0.57] }, painted_wooden_table: { w: 2.4, back: 0.57, fore: 0.57, h: 0.96, at: [0.98] }, painted_wooden_chair_01: { w: 0.45, back: 0.3, fore: 0.24, h: 0.8 },
  painted_wooden_nightstand: { w: 0.52, back: 0.25, fore: 0.26, h: 0.62, at: [0.63] }, painted_wooden_bench: { w: 1.2, back: 0.25, fore: 0.24, h: 0.8, at: [0.45] }, painted_wooden_stool: { w: 0.42, back: 0.2, fore: 0.22, h: 0.58 },
  electric_stove: { w: 0.52, back: 0.3, fore: 0.35, h: 0.86, at: [0.88] }, med_sink: { w: 0.6, back: 0.35, fore: 0.35, h: 0.93 }, mop_bucket: { w: 0.8, back: 0.24, fore: 0.24, h: 1.46 }, wood_stove: { w: 0.7, back: 0.3, fore: 0.6, h: 1.35 },
  bed_wood: { w: 0.95, back: 1, fore: 1, h: 0.96, at: [0.55] }, old_bed_frame: { w: 0.95, back: 1, fore: 1, h: 0.8, at: [0.48] }, bed_cot: { w: 0.9, back: 0.99, fore: 0.99, h: 0.66, at: [0.48] },
  metal_office_desk: { w: 2, back: 0.47, fore: 0.48, h: 0.79, at: [0.81] }, steel_locker: { w: 1.08, back: 0.28, fore: 0.28, h: 2 }, filing_cabinet: { w: 0.57, back: 0.38, fore: 0.38, h: 1.35, at: [1.37] },
  hospital_bench: { w: 2, back: 0.3, fore: 0.3, h: 0.8, at: [0.46] }, SchoolChair_01: { w: 0.55, back: 0.34, fore: 0.34, h: 0.8 }, lab_counter: { w: 2, back: 0.3, fore: 0.3, h: 0.89, at: [0.9] }, med_cabinet: { w: 1.26, back: 0.27, fore: 0.27, h: 1.97, at: [0.9] },
  rack_wide: { w: 1.82, back: 0.31, fore: 0.31, h: 1.88 }, rack_small: { w: 1.2, back: 0.31, fore: 0.31, h: 1.88 }, gun_rack: { w: 1.54, back: 0.3, fore: 0.3, h: 1.85 }, steel_frame_shelves_01: { w: 1.12, back: 0.26, fore: 0.26, h: 2.14, at: [0.65, 1.16], scale: 0.1 },
  steel_table: { w: 2.46, back: 0.58, fore: 0.58, h: 0.79, at: [0.8], turn: Q }, crate_big: { w: 1, back: 0.5, fore: 0.5, h: 1, at: [1.02] }, wooden_crate_01: { w: 0.85, back: 0.2, fore: 0.21, h: 0.34 }, cardboard_box_01: { w: 0.45, back: 0.23, fore: 0.29, h: 0.34 },
  vintage_suitcase: { w: 1.6, back: 0.13, fore: 0.11, h: 0.57 }, Barrel_01: { w: 0.6, back: 0.28, fore: 0.28, h: 0.87 }, barrel_03: { w: 0.66, back: 0.32, fore: 0.32, h: 0.93 }, wooden_military_crate: { w: 1.25, back: 0.26, fore: 0.26, h: 0.46 },
  weapons_case: { w: 1.28, back: 0.26, fore: 0.26, h: 0.43 }, water_cooler: { w: 0.36, back: 0.19, fore: 0.19, h: 1.62 }, utility_box_01: { w: 0.55, back: 0.21, fore: 0.22, h: 1.12 }, bb_workbench: { w: 1.6, back: 0.32, fore: 0.32, h: 1.13, turn: Q },
  hospital_desk: { w: 3, back: 0.48, fore: 0.48, h: 1.42 }, extinguisher_box: { w: 0.56, back: 0.15, fore: 0.15, h: 1.7, y: 1.05 }, firewood_stack: { w: 3.76, back: 0.55, fore: 0.55, h: 1.35, turn: Q }, portable_generator: { w: 0.8, back: 0.35, fore: 0.35, h: 0.6 },
};

/** a number of its own, 0 to 1, for anything counted here */
export const roll = (seed: number, k = 0) => { const s = Math.sin(seed * 91.7 + k * 257.3 + 3.1) * 24634.6345; return s - Math.floor(s); };
export const pick = <X>(list: readonly X[], seed: number, k = 0): X => list[Math.min(list.length - 1, Math.floor(roll(seed, k) * list.length))];

const meet = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** One floor of a house: its walls, what stands on it, and where nothing may stand. */
export class Storey {
  walls: WallDef[] = [];
  private fl = new Floor();
  /** what stands on it and lies on it; its rooms are furnished only now, when every wall, door and window of it is known */
  get f(): Floor {
    for (const room of this.waiting.splice(0)) room();
    this.fl.furniture.push(...this.late.splice(0));
    return this.fl;
  }
  private waiting: (() => void)[] = [];
  /** what was dragged in, dropped and knocked over since: after everything that is furnished, whose places it does not touch */
  private late: Furn[] = [];
  left(id: string, x: number, z: number, rot = 0, more: Partial<Furn> = {}): this { this.late.push({ id, x, z, rot, ...more }); return this; }
  list: Fitting[] = [];
  /** the ways through and the stairs, kept clear; and what stands already */
  private clear: Box[] = [];
  private stood: Box[] = [];
  /** the middle of every way through, and how it lies */
  private through: { x: number; z: number }[] = [];
  constructor(readonly w: number, readonly d: number) {}
  /** the inside of the outer walls */
  get box(): Box { return { x0: -this.w / 2 + 0.2, x1: this.w / 2 - 0.2, z0: -this.d / 2 + 0.2, z1: this.d / 2 - 0.2 }; }

  private ways(ops: Opening[], along: 'x' | 'z', at: number) {
    for (const o of ops) if (o.kind === 'door' || o.kind === 'gap') {
      const a = Math.min(o.a, o.b) - 0.08, b = Math.max(o.a, o.b) + 0.08, r = 0.95;
      this.clear.push(along === 'x' ? { x0: a, x1: b, z0: at - r, z1: at + r } : { x0: at - r, x1: at + r, z0: a, z1: b });
      this.through.push(along === 'x' ? { x: (a + b) / 2, z: at } : { x: at, z: (a + b) / 2 });
    }
  }
  outer(side: 'front' | 'back' | 'left' | 'right', ext: MatKey, openings: Opening[], int: MatKey = 'int_plaster', more: Partial<WallDef> = {}): this {
    this.walls.push({ side, ext, int, openings, ...more });
    this.ways(openings, side === 'front' || side === 'back' ? 'x' : 'z', side === 'front' ? this.d / 2 - 0.1 : side === 'back' ? -this.d / 2 + 0.1 : side === 'left' ? -this.w / 2 + 0.1 : this.w / 2 - 0.1);
    return this;
  }
  /** a wall along x at `z`, painted `south` toward the front and `north` toward the back; and one along z, `west` and `east` */
  across(z: number, x0: number, x1: number, openings: Opening[], south: MatKey = 'int_plaster', north: MatKey = south): this {
    this.walls.push({ side: 'inner', from: [x0, z], to: [x1, z], ext: south, int: north, openings });
    this.ways(openings, 'x', z);
    return this;
  }
  along(x: number, z0: number, z1: number, openings: Opening[], west: MatKey = 'int_plaster', east: MatKey = west): this {
    this.walls.push({ side: 'inner', from: [x, z0], to: [x, z1], ext: west, int: east, openings });
    this.ways(openings, 'z', x);
    return this;
  }
  keep(...b: Box[]): this { this.clear.push(...b); return this; }
  /** with `more` stood in the room too, can a body still walk from each of its doors to every other and to all but a corner of it? */
  private open(b: Box, more: Box): boolean {
    const S = 0.15, G = 0.3, nx = Math.floor((b.x1 - b.x0 - 2 * G) / S) + 1, nz = Math.floor((b.z1 - b.z0 - 2 * G) / S) + 1, all = [...this.stood, more];
    if (nx < 2 || nz < 2) return true;
    const free = new Uint8Array(nx * nz);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = b.x0 + G + i * S, z = b.z0 + G + k * S; if (!all.some((q) => x > q.x0 - G && x < q.x1 + G && z > q.z0 - G && z < q.z1 + G)) free[k * nx + i] = 1; }
    const doors = this.through.filter((q) => q.x > b.x0 - 0.3 && q.x < b.x1 + 0.3 && q.z > b.z0 - 0.3 && q.z < b.z1 + 0.3).map((q) => Math.max(0, Math.min(nz - 1, Math.round((q.z - b.z0 - G) / S))) * nx + Math.max(0, Math.min(nx - 1, Math.round((q.x - b.x0 - G) / S))));
    if (!doors.length) return true;
    if (!free[doors[0]]) return false;
    const stack = [doors[0]];
    free[doors[0]] = 2;
    while (stack.length) { const q = stack.pop()!, i = q % nx; for (const [n, ok] of [[q - 1, i > 0], [q + 1, i < nx - 1], [q - nx, q >= nx], [q + nx, q < nx * (nz - 1)]] as [number, boolean][]) if (ok && free[n] === 1) { free[n] = 2; stack.push(n); } }
    return doors.every((q) => free[q] === 2) && free.reduce((n, q) => n + (q === 1 ? 1 : 0), 0) * S * S < 0.4;
  }

  /** a thing stood anywhere, its place taken */
  put(id: string, x: number, z: number, rot = 0, y?: number): this {
    const t = THINGS[id], turned = Math.abs(Math.sin(rot)) > 0.7, a = t ? t.w / 2 : 0.4, b = t ? Math.max(t.back, t.fore) : 0.4;
    this.stood.push({ x0: x - (turned ? b : a), x1: x + (turned ? b : a), z0: z - (turned ? a : b), z1: z + (turned ? a : b) });
    this.fl.furniture.push({ id, x, z, rot, ...(t?.scale ? { scale: t.scale } : {}), ...(y === undefined ? {} : { y }) });
    return this;
  }
  /** the same with `n` places on it at its top (or the height named) */
  top(id: string, x: number, z: number, rot = 0, n = 1, y = THINGS[id].at![0]): this {
    this.put(id, x, z, rot);
    for (let k = 0; k < n; k++) this.fl.loot.push([x, y, z]);
    return this;
  }
  /** places on the floor: nothing is stood on them */
  floor(...at: [number, number][]): this { this.fl.floor(...at); for (const [x, z] of at) this.clear.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 }); return this; }

  /**
   * A room furnished: each thing in turn finds the first free stretch of the room's walls it fits, beginning at a wall of
   * the room's own number; what finds none is left out. `kept`: how many in the hundred of them have a place on them.
   */
  room(b: Box, ids: readonly string[], seed: number, kept = 45): this { this.waiting.push(() => this.furnish(b, ids, seed, kept)); return this; }
  private furnish(b: Box, ids: readonly string[], seed: number, kept: number) {
    const wins = this.walls.flatMap((w) => w.openings.filter((o) => o.kind === 'window').map((o) => ({ w, a: Math.min(o.a, o.b), b: Math.max(o.a, o.b), foot: o.bottom })));
    const order: Wall[] = (['n', 'w', 'e', 's'] as Wall[]).map((w, k) => ({ w, r: roll(seed, 11 + k) })).sort((p, q) => p.r - q.r).map((p) => p.w);
    // (no more of them than a body can still get about between)
    ids.slice(0, Math.max(2, Math.floor(((b.x1 - b.x0) * (b.z1 - b.z0)) / 2.3))).forEach((id, n) => {
      const t = THINGS[id];
      if (!t) throw new Error(`Kamenka: no measure for ${id}`);
      for (let k = 0; k < 4; k++) {
        const wall = order[(k + n) % 4], flat = wall === 'n' || wall === 's', lo = (flat ? b.x0 : b.z0) + 0.05, hi = (flat ? b.x1 : b.z1) - 0.05;
        if (hi - lo < t.w) continue;
        // (a window over it: the outer wall's, where the room's edge is that wall's inside)
        const face = this.box, side = wall === 'n' && Math.abs(b.z0 - face.z0) < 0.05 ? 'back' : wall === 's' && Math.abs(b.z1 - face.z1) < 0.05 ? 'front' : wall === 'w' && Math.abs(b.x0 - face.x0) < 0.05 ? 'left' : wall === 'e' && Math.abs(b.x1 - face.x1) < 0.05 ? 'right' : null;
        const low = side ? wins.filter((q) => q.w.side === side && q.foot < t.h) : [];
        const from = lo + roll(seed, 30 + n) * Math.min(1.2, hi - lo - t.w);
        const tryAt = (a: number): boolean => {
          if (a < lo - 1e-6 || a + t.w > hi + 1e-6) return false;
          if (low.some((q) => q.a < a + t.w && q.b > a)) return false;
          const deep = t.back + t.fore + 0.03, box: Box = wall === 'n' ? { x0: a, x1: a + t.w, z0: b.z0, z1: b.z0 + deep } : wall === 's' ? { x0: a, x1: a + t.w, z0: b.z1 - deep, z1: b.z1 } : wall === 'w' ? { x0: b.x0, x1: b.x0 + deep, z0: a, z1: a + t.w } : { x0: b.x1 - deep, x1: b.x1, z0: a, z1: a + t.w };
          if (this.clear.some((q) => meet(q, box)) || this.stood.some((q) => meet(q, { x0: box.x0 - 0.05, x1: box.x1 + 0.05, z0: box.z0 - 0.05, z1: box.z1 + 0.05 }))) return false;
          if (!this.open(b, box)) return false;
          const m = a + t.w / 2, off = t.back + 0.03, [x, z, rot] = wall === 'n' ? [m, b.z0 + off, 0] : wall === 's' ? [m, b.z1 - off, PI] : wall === 'w' ? [b.x0 + off, m, Q] : [b.x1 - off, m, -Q];
          this.stood.push(box);
          this.fl.furniture.push({ id, x, z, rot: rot + (t.turn ?? 0), ...(t.scale ? { scale: t.scale } : {}), ...(t.y ? { y: t.y } : {}) });
          if (t.at && roll(seed, 90 + n) * 100 < kept) this.fl.loot.push([x, pick(t.at, seed, 60 + n), z]);
          return true;
        };
        let done = false;
        for (let a = from; a + t.w <= hi && !done; a += 0.15) done = tryAt(a);
        for (let a = from - 0.15; a >= lo && !done; a -= 0.15) done = tryAt(a);
        if (done) return;
      }
    });
    if (([...LISTS.living, ...LISTS.kitchen, ...LISTS.office] as readonly (readonly string[])[]).includes(ids) && roll(seed, 70) < 0.75) this.middle(b, seed);
  }
  /** a table out in the room with its chairs pulled up, where there is the space to go round it: with all of it against the walls a room was a floor. (No place on it: the places are counted, and are the walls' things') */
  private middle(b: Box, seed: number) {
    const W = b.x1 - b.x0, D = b.z1 - b.z0, big = Math.max(W, D) > 4.6 && Math.min(W, D) > 3.6, id = big ? 'painted_wooden_table' : 'WoodenTable_01', t = THINGS[id], a = t.w / 2, c = t.fore, chair = big ? 'painted_wooden_chair_01' : 'painted_wooden_stool';
    const spots = [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => [0, 0.35, 0.7].map((r) => [(b.x0 + b.x1) / 2 + Math.cos(k * 0.785) * r, (b.z0 + b.z1) / 2 + Math.sin(k * 0.785) * r] as const)).sort((p, q) => Math.hypot(p[0] - (b.x0 + b.x1) / 2, p[1] - (b.z0 + b.z1) / 2) - Math.hypot(q[0] - (b.x0 + b.x1) / 2, q[1] - (b.z0 + b.z1) / 2));
    for (const long of W >= D ? [true, false] : [false, true]) for (const [x, z] of spots) {
      const hx = long ? a : c + 0.42, hz = long ? c + 0.42 : a, box: Box = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz }, round: Box = { x0: box.x0 - 0.36, x1: box.x1 + 0.36, z0: box.z0 - 0.36, z1: box.z1 + 0.36 };
      if (round.x0 < b.x0 || round.x1 > b.x1 || round.z0 < b.z0 || round.z1 > b.z1 || this.stood.some((q) => meet(q, round)) || this.clear.some((q) => meet(q, box)) || !this.open(b, box)) continue;
      const rot = long ? 0 : Q, at = (r: number, o: number): [number, number] => (long ? [x + r, z + o] : [x + o, z - r]);
      this.stood.push(box);
      this.fl.furniture.push({ id, x, z, rot });
      // (one on each side, neither square to it; now and then one of them gone)
      for (const s of [-1, 1]) if (roll(seed, 72 + s) < 0.8) { const [cx, cz] = at((roll(seed, 75 + s) - 0.5) * a, s * (c + 0.16)); this.fl.furniture.push({ id: chair, x: cx, z: cz, rot: rot + (s > 0 ? PI : 0) + (roll(seed, 78 + s) - 0.5) * 0.7 }); }
      return;
    }
  }
  /** a rack against a wall with places on the boards named */
  rack(id: 'rack_wide' | 'rack_small', x: number, z: number, rot: number, on: number[]): this {
    this.put(id, x, z, rot);
    (this.fl.furniture[this.fl.furniture.length - 1] as Furn).on = on;
    return this;
  }
  lamp(h: number, x: number, z: number): this { this.list.push({ key: 'lamp', x0: x - 0.6, x1: x + 0.6, y0: h - 0.07, y1: h - 0.004, z0: z - 0.09, z1: z + 0.09, soft: true }); return this; }
}

/** what stands in a room of each kind: several lists, so that no two of a kind need be alike */
export type RoomOf = 'living' | 'bed' | 'kitchen' | 'store' | 'cellar' | 'work' | 'office' | 'army';
export const LISTS: Record<RoomOf, readonly (readonly string[])[]> = {
  living: [
    ['wooden_bookshelf_worn', 'sofa_02', 'painted_wooden_cabinet', 'WoodenTable_01', 'GreenChair_01', 'Shelf_01'], ['sofa_02', 'WoodenTable_01', 'wooden_bookshelf_worn', 'painted_wooden_cabinet', 'painted_wooden_chair_01'],
    ['painted_wooden_cabinet', 'old_bed_frame', 'painted_wooden_nightstand', 'wooden_bookshelf_worn', 'GreenChair_01'], ['metal_office_desk', 'wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'sofa_02', 'Shelf_01'],
    ['sofa_02', 'vintage_suitcase', 'painted_wooden_cabinet', 'cardboard_box_01', 'cardboard_box_01'],
  ],
  bed: [
    ['bed_wood', 'painted_wooden_nightstand', 'painted_wooden_cabinet', 'Shelf_01', 'painted_wooden_chair_01'], ['old_bed_frame', 'painted_wooden_nightstand', 'old_bed_frame', 'painted_wooden_cabinet', 'wooden_bookshelf_worn'],
    ['old_bed_frame', 'vintage_suitcase', 'wooden_bookshelf_worn', 'cardboard_box_01'], ['bed_wood', 'painted_wooden_nightstand', 'WoodenTable_01', 'painted_wooden_cabinet', 'GreenChair_01'],
  ],
  kitchen: [
    ['electric_stove', 'med_sink', 'painted_wooden_cabinet', 'WoodenTable_01', 'Shelf_01', 'painted_wooden_stool'], ['med_sink', 'wood_stove', 'painted_wooden_table', 'painted_wooden_cabinet', 'painted_wooden_bench'],
    ['painted_wooden_cabinet', 'electric_stove', 'med_sink', 'Shelf_01', 'WoodenTable_01', 'painted_wooden_chair_01'],
  ],
  store: [
    ['crate_big', 'steel_frame_shelves_01', 'cardboard_box_01', 'steel_frame_shelves_01', 'wooden_crate_01', 'barrel_03'], ['steel_frame_shelves_01', 'steel_frame_shelves_01', 'cardboard_box_01', 'cardboard_box_01', 'crate_big', 'mop_bucket'],
    ['wooden_crate_01', 'crate_big', 'steel_frame_shelves_01', 'Barrel_01', 'cardboard_box_01'],
  ],
  cellar: [['crate_big', 'barrel_03', 'steel_frame_shelves_01', 'wooden_crate_01', 'firewood_stack'], ['steel_frame_shelves_01', 'crate_big', 'Barrel_01', 'cardboard_box_01', 'wooden_crate_01'], ['firewood_stack', 'steel_frame_shelves_01', 'barrel_03', 'bb_workbench']],
  work: [['bb_workbench', 'steel_frame_shelves_01', 'steel_locker', 'crate_big', 'Barrel_01', 'wooden_crate_01'], ['steel_table', 'steel_frame_shelves_01', 'bb_workbench', 'barrel_03', 'steel_locker']],
  office: [['metal_office_desk', 'filing_cabinet', 'wooden_bookshelf_worn', 'filing_cabinet', 'SchoolChair_01'], ['metal_office_desk', 'steel_locker', 'filing_cabinet', 'metal_office_desk', 'Shelf_01'], ['painted_wooden_table', 'wooden_bookshelf_worn', 'filing_cabinet', 'SchoolChair_01', 'SchoolChair_01']],
  army: [['bed_cot', 'wooden_military_crate', 'bed_cot', 'steel_locker', 'weapons_case'], ['gun_rack', 'wooden_military_crate', 'steel_table', 'weapons_case', 'steel_locker'], ['bed_cot', 'steel_locker', 'bed_cot', 'crate_big', 'bed_cot']],
};

export { Floor, PI, Q };
export type { Blueprint, Deck, Fitting, Level, MatKey, Opening, WallDef, Well };
