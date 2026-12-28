// The small things people left in their houses (2026-12-28, the owner: "buildings need character"; the tables, the shelves
// and the walls stood bare): a kettle and a mug, a radio, plates, books; a carpet nailed over the bed, photographs, a
// calendar, curtains, the icons' corner of a log house, a rug. A third of the rooms stay poor, and every house throws dice of
// its own, so that no two have the same. None of it can be taken or stood on: it is the page's alone. Where a thing is found
// on a table the table is shared: the loot keeps the greater part of it, and nothing of ours is laid there.
import * as THREE from 'three';
import { assets } from '../../core/assets';
import { TOUCH } from '../../core/device';
import type { LootPoint } from '../buildings';
import type { Furn } from '../blueprints/types';
import type { RoomFace } from '../house/insides';
import type { HouseJob } from '../house/parts';
import type { FloorHole } from '../house/litter';
import type { Rooms, RoomSpot } from '../house/rooms';
import { dice } from '../house/shape';
import { CARPET, DEER, RAG, RUNNER } from './cells';
import { calendar, curtains, framed, hungCarpet, iconCorner, oilcloth, rug, smallIcon } from './cloth';

const HOMES = /^(house_(?!banya)|cabin|izba(?!_wet)|tavern|flats|zavod_flats|brick_|tower_(block|core)|barracks_mine|abbot|merchant|kam_(?!works|police|gate|nave|belfry|burnt|hall|hotel|reading))/;
/** the old houses, whose people had icons in the corner */
const OLD = /^(izba|cabin|house_(plank|stone|bank)|abbot|kam_(widow|miner|step|wedge|tailor|smith|long))/;
/** what says that a room was lived in, and what says that it was worked in */
const LIVED = /^(old_bed_frame|bed_wood|sofa_02|Television_01|GreenChair_01|electric_stove|scandinavian_masonry_heater|wood_stove|WoodenTable_01|painted_wooden_nightstand)$/, WORKED = /^(metal_office_desk|SchoolChair_01|hospital_|lab_|med_cabinet|steel_|surgical|filing|gun_rack|barrel_03)/;
const HOT = /heater|stove/;
/** tables and dressers whose tops are clear: how far in from the edge a thing stands */
const TOPS: Record<string, number> = { WoodenTable_01: 0.05, painted_wooden_table: 0.12, painted_wooden_cabinet: 0.07, painted_wooden_nightstand: 0.04, electric_stove: 0.08 };
const BOARDS: Record<string, { at: number[]; clear: number; in: [number, number] }> = {
  Shelf_01: { at: [0.38, 0.66, 0.94, 1.22, 1.51], clear: 0.25, in: [0.08, 0.02] }, wooden_bookshelf_worn: { at: [0.39, 0.67, 0.96, 1.28, 1.66], clear: 0.25, in: [0.12, 0.1] },
};
const SETS: Record<string, string[][]> = {
  WoodenTable_01: [['enamel_kettle', 'enamel_mug'], ['plate_stack', 'enamel_mug'], ['jug_01', 'enamel_mug', 'ashtray'], ['oil_lamp', 'ashtray'], ['enamel_mug', 'ashtray'], ['pot_enamel_01', 'plate_stack'], ['milk_jug', 'enamel_mug', 'enamel_mug'], ['wooden_cutting_board', 'milk_jug']],
  painted_wooden_cabinet: [['valve_radio'], ['valve_radio', 'alarm_clock_01'], ['jug_01', 'plate_stack'], ['oil_lamp'], ['milk_jug', 'enamel_mug'], ['book_row'], ['enamel_kettle'], ['wicker_basket_01']],
  painted_wooden_nightstand: [['alarm_clock_01'], ['oil_lamp'], ['enamel_mug'], ['valve_radio'], ['ashtray']],
  electric_stove: [['enamel_kettle'], ['pot_enamel_01']],
  boards: [['milk_jug'], ['book_row'], ['enamel_mug', 'enamel_mug'], ['jug_01'], ['plate_stack'], ['paper_stack'], ['pot_enamel_01'], ['alarm_clock_01']],
};
SETS.painted_wooden_table = SETS.WoodenTable_01;
/** within how many metres they are drawn: through a door and across a room */
const SEEN = 17;

interface Home {
  job: HouseJob;
  faces: RoomFace[];
  floors: { y: number; h: number; rooms: Rooms }[];
  storeys: { y: number; stood: Furn[] }[];
  holes: FloorHole[];
  /** the places things are found at in this building, in the world, and the world as the building sees it */
  points: LootPoint[];
  inverse: THREE.Matrix4;
  put: (kind: string, x: number, y: number, z: number, rot: number, scale: number, far: number) => void;
}
/** what a piece of furniture takes up, about its own middle, and how high it is */
function sizeOf(f: Furn) {
  const e = assets.manifest.models[f.id], k = f.scale ?? 1;
  return e ? { hx: ((e.max[0] - e.min[0]) / 2) * k, hz: ((e.max[2] - e.min[2]) / 2) * k, top: e.max[1] * k } : { hx: 0.3, hz: 0.3, top: 1 };
}
const spin = (f: Furn, ox: number, oz: number): [number, number] => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return [f.x + ox * c + oz * s, f.z - ox * s + oz * c]; };
const back = (f: Furn, x: number, z: number): [number, number] => { const c = Math.cos(f.rot), s = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; return [c * dx - s * dz, s * dx + c * dz]; };
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z), Y = (a: number) => new THREE.Matrix4().makeRotationY(a), Z = (a: number) => new THREE.Matrix4().makeRotationZ(a);

export function homeThings(h: Home) {
  const { job } = h;
  if (TOUCH || !HOMES.test(job.type)) return;
  const v = new THREE.Vector3(), roll = dice(job.seed ^ 0x6b43a9), any = <V>(l: V[]) => l[Math.floor(roll() * 0.9999 * l.length)], between = (a: number, b: number) => a + roll() * (b - a);
  // (every third room of a house, from one or another of its first three: a house of two is never bare throughout)
  let nth = Math.floor(roll() * 3), icons = OLD.test(job.type) && roll() < 0.8;
  const part = (name: string, make: () => THREE.BufferGeometry, at: THREE.Matrix4) => job.part({ paint: 'home_things', shape: `home|${name}`, at, far: 45, make });
  const found = h.points.map((p) => ({ p, at: new THREE.Vector3(p.surf?.x ?? p.x, p.y, p.surf?.z ?? p.z).applyMatrix4(h.inverse) }));

  h.floors.forEach((floor, level) => {
    // (of these one to a floor at most)
    const once = { calendar: roll() < 0.7, clock: roll() < 0.45, books: 2 };
    const stood = h.storeys[level]?.stood ?? [], inside = h.faces.filter((f) => Math.abs(f.G.elements[13] - floor.y) < 0.3), hung = new Map<RoomFace, [number, number, number, number][]>();
    /** each piece of furniture as a wall sees it: along it from, to; how far out from, to; its top */
    const seen = new Map(inside.map((f) => { const inv = f.G.clone().invert(); return [f, stood.map((q) => { const s = sizeOf(q), b = [1e9, -1e9, 1e9, -1e9]; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = spin(q, i * s.hx, j * s.hz); v.set(x, floor.y, z).applyMatrix4(inv); b[0] = Math.min(b[0], v.x), b[1] = Math.max(b[1], v.x), b[2] = Math.min(b[2], v.z), b[3] = Math.max(b[3], v.z); } return { q, x0: b[0], x1: b[1], z0: b[2], z1: b[3], top: (q.y ?? 0) + s.top }; })] as const; }));
    /** (its middle may be in the thickness of the wall it stands against, as the net has it: then a step before it) */
    const roomOf = (q: Furn) => { const id = floor.rooms.at(q.x, q.z); return id >= 0 ? id : floor.rooms.at(...spin(q, 0, 0.35)); };
    const roomAt = (f: RoomFace, x: number) => { v.set(x, 0, 0.3).applyMatrix4(f.G); return floor.rooms.at(v.x, v.z); };
    /** whether a piece of wall is one room's, clear of its openings, its switches, what stands before it and what hangs there */
    const clear = (f: RoomFace, room: RoomSpot, x: number, y: number, hw: number, hh: number, over?: Furn, window = false) => x - hw > 0.06 && x + hw < f.L - 0.06 && y + hh < f.h - 0.16
      && [x - hw, x, x + hw].every((a) => roomAt(f, a) === room.id)
      && (window || !f.cuts.some((c) => c.x0 - 0.14 < x + hw && c.x1 + (c.kind === 'door' ? 0.34 : 0.14) > x - hw && c.y0 - 0.16 < y + hh && c.y1 + 0.16 > y - hh))
      && !(hung.get(f) ?? []).some(([a, b, c, d]) => a < x + hw + 0.06 && b > x - hw - 0.06 && c < y + hh + 0.05 && d > y - hh - 0.05)
      && !seen.get(f)!.some((s) => { const m = HOT.test(s.q.id) ? 0.3 : 0.05; return s.q !== over && s.z0 < (window ? 0.2 : 0.6) && s.z1 > 0 && s.x0 - m < x + hw && s.x1 + m > x - hw && s.top > y - hh - 0.03; });
    const hang = (f: RoomFace, x: number, y: number, hw: number, hh: number) => { if (!hung.has(f)) hung.set(f, []); hung.get(f)!.push([x - hw, x + hw, y - hh, y + hh]); };
    /** a clear piece of a room's wall, tried for a few times */
    const spot = (room: RoomSpot, walls: RoomFace[], y: number, hw: number, hh: number): { f: RoomFace; x: number } | null => {
      for (let k = 0; k < 40 && walls.length; k++) { const f = any(walls), x = between(hw + 0.08, Math.max(hw + 0.09, f.L - hw - 0.08)); if (clear(f, room, x, y, hw, hh)) return hang(f, x, y, hw, hh), { f, x }; }
      return null;
    };

    for (const room of floor.rooms.list) {
      const own = stood.filter((q) => roomOf(q) === room.id);
      if (room.area < 4 || !own.some((q) => LIVED.test(q.id)) || own.some((q) => WORKED.test(q.id))) continue;
      /** a poor room has hardly any of it */
      const poor = nth++ % 3 === 2, luck = (p: number) => roll() < (poor ? p * 0.22 : p);
      const walls = inside.filter((f) => { for (let x = 0.4; x < f.L; x += 0.5) if (roomAt(f, x) === room.id) return true; return false; });

      // --- the icons, in a corner away from the stove (first, as that corner was kept for them)
      if (icons && own.some((q) => /Table|bed|heater/.test(q.id))) {
        const corners = walls.flatMap((f) => { const a = new THREE.Vector3().applyMatrix4(f.G); const g = walls.find((o) => o !== f && a.distanceTo(new THREE.Vector3(o.L, 0, 0).applyMatrix4(o.G)) < 0.3); return g ? [{ f, g }] : []; });
        for (const { f, g } of corners.sort(() => roll() - 0.5)) {
          // (a wall's length runs on into the thickness of the next: the corner of the room is where the two faces meet)
          const e = -v.set(0, 0, 0).applyMatrix4(f.G).applyMatrix4(g.G.clone().invert()).z, o = -v.set(g.L, 0, 0).applyMatrix4(g.G).applyMatrix4(f.G.clone().invert()).z;
          if (e < -0.01 || o < -0.01 || !clear(f, room, e + 0.38, 1.78, 0.22, 0.36) || !clear(g, room, g.L - o - 0.38, 1.78, 0.22, 0.36)) continue;
          const towel = roll() < 0.7, saint = Math.floor(roll() * 2), corner = f.G.clone().multiply(T(e, 1.72, 0));
          part(`icons|${saint}|${towel}`, () => iconCorner(saint, towel), corner.clone().multiply(Y(Math.PI / 4)).multiply(T(0, 0, 0.004)));
          if (roll() < 0.7) part('icon|2', () => smallIcon(2), corner.clone().multiply(T(0.47, 0.06, 0)));
          if (roll() < 0.4) part(`icon|${1 - saint}`, () => smallIcon(1 - saint), corner.clone().multiply(T(0, 0.04, 0.47)).multiply(Y(Math.PI / 2)));
          hang(f, e + 0.32, 1.78, 0.34, 0.4), hang(g, g.L - o - 0.32, 1.78, 0.34, 0.4), (icons = false);
          break;
        }
      }
      // --- curtains, all of a room's of one cloth
      if (luck(0.76)) {
        const cloth = Math.floor(roll() * 2.999), torn = roll() < 0.35;
        for (const f of walls) for (const c of f.cuts) {
          const mid = (c.x0 + c.x1) / 2, w = c.x1 - c.x0, y = Math.min(c.y1 + 0.13, f.h - 0.07), drop = y - c.y0 - 0.07, ends = roll(), n = Math.floor(roll() * 64);
          if (c.kind !== 'window' || c.y0 < 0.45 || w < 0.5 || w > 2.4 || y < c.y1 + 0.04 || roomAt(f, mid) !== room.id || !clear(f, room, mid, y - drop / 2, w / 2 + 0.2, 0.1, undefined, true)) continue;
          const sides: [boolean, boolean] = torn ? [ends < 0.55, ends > 0.35] : [true, true], W = Math.round(w * 20) / 20, D = Math.round(drop * 20) / 20;
          part(`curtain|${W}|${D}|${cloth}|${sides}|${n}`, () => curtains(W, D, cloth, sides, n), f.G.clone().multiply(T(mid, y, 0)));
          hang(f, mid, y - drop / 2, w / 2 + 0.2, drop / 2 + 0.03);
        }
      }
      // --- a carpet on the wall over the bed or the sofa
      const beds = own.filter((q) => /^(old_bed_frame|bed_wood|sofa_02)$/.test(q.id) && !q.tip);
      const nail = (f: RoomFace, x: number, foot: number, w: number, sofa: boolean) => {
        const deer = roll() < 0.5, H = w * 0.62;
        part(`carpet|${sofa}|${deer}`, () => hungCarpet(w, H, deer ? DEER : CARPET), f.G.clone().multiply(T(x, foot, 0.002)));
      };
      let nailed = false;
      if (beds.length && luck(0.85)) {
        const q = any(beds), sofa = q.id === 'sofa_02';
        for (const f of walls) {
          const s = seen.get(f)!.find((o) => o.q === q)!, w = sofa ? 1.72 : 1.86, H = w * 0.62, foot = (sofa ? 0.78 : 0.68) + (q.y ?? 0);
          if (s.x1 - s.x0 < 1.5 || s.z0 > 0.75 || s.z0 < -0.3) continue;
          const x = Math.max(w / 2 + 0.08, Math.min(f.L - w / 2 - 0.08, (s.x0 + s.x1) / 2));
          if (!clear(f, room, x, foot + H / 2, w / 2, H / 2, q)) continue;
          nail(f, x, foot, w, sofa), hang(f, x, foot + H / 2, w / 2, H / 2), (nailed = true);
          break;
        }
      }
      // (or on the bare wall of a big room, which is where the other one hung)
      if (!nailed && room.area > 13 && luck(0.45)) { const at = spot(room, walls, 1.52, 0.86, 0.54); if (at) nail(at.f, at.x, 0.985, 1.72, true); }
      // --- photographs, a few together, none quite straight
      if (luck(0.85)) {
        const n = 1 + Math.floor(roll() * 3.99), hw = [0.12, 0.27, 0.41, 0.41][n - 1], hh = n === 4 ? 0.36 : 0.2, at = spot(room, walls, 1.62, hw, hh), frame = Math.floor(roll() * 3), first = Math.floor(roll() * 8);
        if (at) for (let k = 0; k < n; k++) {
          const big = n === 4 ? k !== 3 : true, w = big ? 0.17 : 0.24, H = w * 1.5, x = n === 4 ? (k < 3 ? (k - 1) * 0.27 : 0) : (k - (n - 1) / 2) * 0.28, y = n === 4 ? (k < 3 ? 0.21 : -0.17) : between(-0.03, 0.03), of = (first + k * 3) % 8;
          part(`photo|${of}|${big}|${frame}`, () => framed(of, w, H, frame), at.f.G.clone().multiply(T(at.x + x, 1.62 + y, 0)).multiply(Z(roll() < 0.18 ? between(-0.2, 0.2) : between(-0.025, 0.025))));
        }
      }
      if (once.calendar && luck(0.75)) {
        const torn = roll() < 0.5, at = spot(room, walls, 1.55, torn ? 0.07 : 0.18, torn ? 0.09 : 0.26);
        if (at) part(`calendar|${torn}`, () => calendar(torn), at.f.G.clone().multiply(T(at.x, 1.55, 0.002))), (once.calendar = false);
      }
      if (once.clock && luck(0.6)) {
        const at = spot(room, walls, 1.98, 0.16, 0.16), e = assets.manifest.models.wall_clock, k = 0.72;
        if (at) {
          v.set(at.x, 1.98 - ((e.max[1] + e.min[1]) / 2) * k, 0.004 - e.min[2] * k).applyMatrix4(at.f.G);
          h.put('wall_clock', v.x, v.y, v.z, Math.atan2(at.f.G.elements[8], at.f.G.elements[10]), k, 24), (once.clock = false);
        }
      }
      // --- a rug: by the bed, before the sofa, or out in the room; never where something is found on the floor
      if (luck(0.62)) {
        const q = beds.length ? any(beds) : null, s = q && sizeOf(q), big = roll() < 0.4 && room.area > 12, cell = big ? CARPET : roll() < 0.6 ? RAG : RUNNER, w = big ? 2.1 : cell === RAG ? 0.7 : 1.7, d = big ? 1.4 : cell === RAG ? 1.5 : 0.75;
        for (let k = 0; k < 8; k++) {
          let x = room.x + between(-0.6, 0.6), z = room.z + between(-0.6, 0.6), turn = (roll() < 0.5 ? 0 : Math.PI / 2) + between(-0.09, 0.09);
          if (q && s && k < 2) { const along = s.hx > s.hz, side = k ? -1 : 1; [x, z] = along ? spin(q, 0, side * (s.hz + (big ? 0.6 : 0.5))) : spin(q, side * (s.hx + (big ? 0.6 : 0.5)), 0); turn = q.rot + (along === w > d ? 0 : Math.PI / 2) + between(-0.06, 0.06); }
          const M = T(x, floor.y + 0.001, z).multiply(Y(turn)), back = M.clone().invert(), corners = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => v.set((i * w) / 2, 0, (j * d) / 2).applyMatrix4(M).clone()));
          if (corners.some((c) => floor.rooms.at(c.x, c.z) !== room.id || h.holes.some((o) => level > 0 && c.x > o.x0 - 0.1 && c.x < o.x1 + 0.1 && c.z > o.z0 - 0.1 && c.z < o.z1 + 0.1))) continue;
          if (found.some(({ p, at }) => { if (!p.floor || Math.abs(at.y - floor.y) > 0.4) return false; v.copy(at).applyMatrix4(back); return Math.abs(v.x) < w / 2 + 0.35 && Math.abs(v.z) < d / 2 + 0.35; })) continue;
          part(`rug|${cell[0]}|${cell[1]}|${w}`, () => rug(w, d, cell, false), M);
          break;
        }
      }
      // --- and what stands about
      for (const q of own) {
        const s = sizeOf(q), foot = floor.y + (q.y ?? 0), shelf = BOARDS[q.id], inset = TOPS[q.id];
        if (q.tip || (!shelf && inset === undefined)) continue;
        const on = (y: number) => found.filter(({ p, at }) => { if (!p.surf || Math.abs(at.y - y) > 0.05) return false; const [x, z] = back(q, at.x, at.z); return Math.abs(x) < s.hx + 0.02 && Math.abs(z) < s.hz + 0.02; });
        /** things laid in a piece of a top, turned as they fell, none over another */
        const lay = (set: string[], x0: number, x1: number, hz: number, y: number, tall: number, straight: boolean) => {
          const laid: [number, number, number][] = [];
          for (const kind of set) {
            const e = assets.manifest.models[kind];
            if (!e || e.max[1] - e.min[1] > tall || (kind === 'book_row' && once.books-- <= 0)) continue;
            const hx = (e.max[0] - e.min[0]) / 2, hd = (e.max[2] - e.min[2]) / 2, r = straight ? hx : Math.hypot(hx, hd) * 0.94, rz = straight ? hd : r;
            if (2 * r > x1 - x0 + 0.02 || rz > hz + 0.015) continue;
            for (let k = 0; k < 12; k++) {
              const x = between(Math.min(x0 + r, (x0 + x1) / 2), Math.max(x1 - r, (x0 + x1) / 2)), z = straight ? -Math.max(0, hz - rz) * roll() * 0.8 : between(-1, 1) * Math.max(0, hz - rz);
              if (laid.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + r + 0.02)) continue;
              laid.push([x, z, r]);
              const turn = straight ? between(-0.12, 0.12) + (kind === 'alarm_clock_01' ? Math.PI : 0) : roll() * Math.PI * 2, [wx, wz] = spin(q, x, z);
              h.put(kind, wx, y - e.min[1], wz, q.rot + turn, 1, SEEN);
              break;
            }
          }
        };
        if (shelf) {
          for (const b of shelf.at) if (luck(0.55) && !on(foot + b).length) { const side = roll() < 0.5 ? -1 : 1, X = s.hx - shelf.in[0]; lay(any(SETS.boards), side < 0 ? -X : 0, side < 0 ? 0 : X, s.hz - shelf.in[1], foot + b + 0.003, shelf.clear, true); }
          continue;
        }
        const top = foot + s.top, here = on(top), X = s.hx - inset, side = roll() < 0.5 ? -1 : 1, cabinet = q.id === 'painted_wooden_cabinet', night = q.id === 'painted_wooden_nightstand';
        // (a set stands on it already: a television on a bedside table)
        if (stood.some((o) => o !== q && (o.y ?? 0) > 0.2 && Math.abs(o.x - q.x) < s.hx + 0.3 && Math.abs(o.z - q.z) < s.hz + 0.3)) continue;
        if (q.id === 'WoodenTable_01' && luck(0.42)) part(`oilcloth|${s.hx.toFixed(2)}`, () => oilcloth(s.hx, s.hz), T(q.x, top, q.z).multiply(Y(q.rot)));
        if (!luck(0.88)) continue;
        if (!here.length) { lay(any(SETS[q.id]), cabinet || night ? -X : side < 0 ? -X : -0.1, cabinet || night ? X : side < 0 ? 0.1 : X, s.hz - inset, top + 0.004, 1, cabinet || night); continue; }
        // one thing may be found on it: that has the rest of the top, and we an end
        if (here.length > 1 || X < 0.45) continue;
        const { p } = here[0], strip = cabinet ? 0.34 : 0.5, rest = p.surf!.hx - strip / 2, shift = -side * (strip / 2), c = Math.cos(p.surf!.rot), n = Math.sin(p.surf!.rot);
        if (p.surf!.hx < p.surf!.hz || rest < 0.36) continue;
        p.spare = { ...p.surf!, x: p.surf!.x + shift * c, z: p.surf!.z - shift * n, hx: rest };
        lay(any(SETS[q.id]), side < 0 ? -X : X - strip + 0.02, side < 0 ? -X + strip - 0.02 : X, s.hz - inset, top + 0.004, 1, cabinet);
      }
    }
  });
}
