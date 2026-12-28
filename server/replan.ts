// Houses redrawn inside since something was kept in them (2026-12-27: nine kinds, among them every village house). Who
// logged out in one, and what lay in it, is where it was; a wall, a stair or a stove may stand there now. Raising
// WORLD_REV would set everybody down afresh over it, which the owner has said no to ("That deploy puts everyone online
// back at the map's edge with their gear.?? why do this? i dont want this", 2026-10-19). So only what now stands in
// something is moved, once, as it is read back (keep.ts): to the nearest free floor of that same house, or before its
// door if it has none. Whoever's spot is still free stays exactly where they were, and nothing is ever dropped.
// Which houses were redrawn is told by their plans' prints (src/world/plans-print.ts), written with what is kept.
import * as THREE from 'three';
import { RNG } from '../src/core/noise';
import { blueprint } from '../src/world/blueprints';
import { SLAB, T } from '../src/world/blueprints/types';
import { plansPrint } from '../src/world/plans-print';
import type { BuildingPlot, Instance } from '../src/world/worldgen';

type V3 = [number, number, number];
/** a box turned any way: its middle, its three axes, its half sizes */
interface Box { c: V3; ax: [V3, V3, V3]; h: V3 }
interface House { plot: BuildingPlot; walls: Box[]; things: Box[]; hw: number; hd: number; /** its floors' heights, and its top */ floors: number[]; top: number; free?: V3[] }
type Models = Record<string, { min: V3; max: V3 } | undefined>;

/** the plans as the last release before prints were kept had them (main, 2026-12-15): what a save with none is of */
const BEFORE: Record<string, string> = {
  abbot: 'ch7s4j', barn: 'dqngyg', barn_sunk: '4pehhi', barracks: '1xhh661', belfry: '10w3w4x', blockhouse: '1digh1z', boathouse: '1q55via',
  cabin: 'kpzfyg', cathedral: '1mtaequ', cathedral_apse: '1vkww1w', cathedral_arm: '1qo0jwk', cells: '1dywugn', chapel: 'f0j3kc', clinic: '12yi3by',
  flats: 'hw6vjz', garage: 'fnnuj3', guardpost: 'xn8n3i', hospital: '13gq3do', hospital_lobby: '1x8c9q3', hospital_wing: '1q92bx2',
  house_brick: 'lf75uj', house_small: 'ljbge6', house_two: '313g1e', hut: '7d5j9r', izba: '1sbzzjw', izba_two: 'slou6p', izba_wet: '6l35y5',
  merchant: 'xyyntd', police: '1cyaa9a', police_cells: 'd73apx', police_garage: '17kjsmc', police_hq: '1j4ufpd', refectory: 'mxj3qh',
  sawmill: '138r78d', shanty: '1l1unwz', shed: '116qzyp', smithy: '1hloa7k', smokehouse: '1tecr4k', store: '15i574f', tavern: 'w4j5yw',
  tent: 'fp7r5y', tower: 'nitso2', townhouse: '39sy44', works_hall: '1i3tng6', works_office: 'ruu1r3', zavod_flats: '105gt1w',
};
/** a body: its half width where it is asked if it still fits, and where it is to be set down; the heights it is felt at */
const FITS = { wall: 0.22, thing: 0.1 }, SET = 0.33, HEIGHTS = [0.4, 0.75, 1.1, 1.45, 1.7];
/** how fine the floor is looked over, metres, and how many such squares together are a floor and not a gap behind a stove */
const STEP = 0.2, ENOUGH = 20;

/** how far a point is from a box, 0 inside it */
const gap = (b: Box, x: number, y: number, z: number) => {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    const a = b.ax[i], d = Math.max(0, Math.abs((x - b.c[0]) * a[0] + (y - b.c[1]) * a[1] + (z - b.c[2]) * a[2]) - b.h[i]);
    s += d * d;
  }
  return Math.sqrt(s);
};

export class Houses {
  private all: House[] = [];
  private of = new Map<number, House>();

  /** @param buildings the map's, in the order they are planned: `note` is told each box by that number */
  constructor(private buildings: readonly BuildingPlot[]) {}

  /** a box that stops a body, as a building is planned (Buildings.solid, src/world/buildings.ts) */
  note = (i: number, hx: number, hy: number, hz: number, m: THREE.Matrix4) => {
    let h = this.of.get(i);
    if (!h) {
      const plot = this.buildings[i], bp = plot && plot.type !== 'tower' ? blueprint(plot.type, new RNG(plot.seed)) : null;
      // (one that is all a model's stops a body by the model's own triangles, which are not here)
      if (!bp || bp.whole) return;
      const up = bp.levels ?? (bp.upper ? [bp.upper] : []), floors = [0];
      let top = bp.h;
      for (const l of up) floors.push(top + SLAB), (top += SLAB + l.h);
      this.of.set(i, (h = { plot, walls: [], things: [], hw: bp.w / 2, hd: bp.d / 2, floors, top }));
      this.all.push(h);
    }
    const e = m.elements;
    h.walls.push({ c: [e[12], e[13], e[14]], ax: [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]], h: [Math.abs(hx), Math.abs(hy), Math.abs(hz)] });
  };

  /** what stands in the rooms, by its model's own size, once everything is planned */
  furnish(props: readonly Instance[], models: Models) {
    for (const p of props) {
      const h = this.at(p.x, p.y + 0.3, p.z), m = h && models[p.kind.split(/[#@]/)[0]];
      if (!h || !m) continue;
      const k = p.scale ?? 1, c = Math.cos(p.rot), s = Math.sin(p.rot), mid = [0, 1, 2].map((i) => ((m.min[i] + m.max[i]) / 2) * k);
      h.things.push({ c: [p.x + mid[0] * c + mid[2] * s, p.y + mid[1], p.z - mid[0] * s + mid[2] * c], ax: [[c, 0, -s], [0, 1, 0], [s, 0, c]], h: [0, 1, 2].map((i) => ((m.max[i] - m.min[i]) / 2) * k) as V3 });
    }
  }

  private local(h: House, x: number, z: number): [number, number] {
    const c = Math.cos(h.plot.rot), s = Math.sin(h.plot.rot), dx = x - h.plot.x, dz = z - h.plot.z;
    return [dx * c - dz * s, dx * s + dz * c];
  }
  private world(h: House, lx: number, lz: number): [number, number] {
    const c = Math.cos(h.plot.rot), s = Math.sin(h.plot.rot);
    return [h.plot.x + lx * c + lz * s, h.plot.z - lx * s + lz * c];
  }

  /** the house a place is in, its walls with it */
  at(x: number, y: number, z: number): House | null {
    for (const h of this.all) {
      if (Math.abs(h.plot.x - x) > 25 || Math.abs(h.plot.z - z) > 25 || y < h.plot.floorY - 0.5 || y > h.plot.floorY + h.top) continue;
      const [lx, lz] = this.local(h, x, z);
      if (Math.abs(lx) < h.hw && Math.abs(lz) < h.hd) return h;
    }
    return null;
  }

  /** does somebody standing here fit, and stand on something */
  private stands(h: House, x: number, y: number, z: number, wall: number, thing: number) {
    if (HEIGHTS.some((up) => h.walls.some((b) => gap(b, x, y + up, z) < wall) || h.things.some((b) => gap(b, x, y + up, z) < thing))) return false;
    // (what they stood on may be gone: a bed, a stair, an upper floor there is a well in now)
    for (let d = -0.1; d <= 0.45; d += 0.05) if (h.walls.some((b) => gap(b, x, y - d, z) < 0.03) || h.things.some((b) => gap(b, x, y - d, z) < 0.03)) return true;
    return false;
  }

  /** every place on its floors where a body can stand clear, but for corners closed off by what stands in it */
  private freeOf(h: House): V3[] {
    if (h.free) return h.free;
    const out: V3[] = [], nx = Math.floor((2 * (h.hw - T - SET)) / STEP) + 1, nz = Math.floor((2 * (h.hd - T - SET)) / STEP) + 1;
    for (const f of h.floors) {
      const y = h.plot.floorY + f, cells = new Map<number, V3>();
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const [x, z] = this.world(h, -h.hw + T + SET + i * STEP, -h.hd + T + SET + k * STEP);
        // (on the floor itself, and not on a stair or a table)
        if (h.walls.some((b) => gap(b, x, y - 0.03, z) < 0.01) && this.stands(h, x, y, z, SET, SET)) cells.set(i * 1000 + k, [x, y, z]);
      }
      while (cells.size) {
        const room: V3[] = [], next = [cells.keys().next().value as number];
        while (next.length) {
          const q = next.pop()!, p = cells.get(q);
          if (!p) continue;
          cells.delete(q);
          room.push(p);
          next.push(q + 1000, q - 1000, q + 1, q - 1);
        }
        if (room.length >= ENOUGH) out.push(...room);
      }
    }
    return (h.free = out);
  }

  /** the nearest free floor of a house to a place in it, its own storey first; before its door if there is none */
  private clear(h: House, x: number, y: number, z: number, groundAt: (x: number, z: number) => number): V3 {
    let best: V3 | null = null, least = Infinity;
    for (const p of this.freeOf(h)) {
      const d = Math.hypot(p[0] - x, p[2] - z) + 4 * Math.abs(p[1] - y);
      if (d < least) [best, least] = [p, d];
    }
    if (best) return best;
    const [ox, oz] = this.world(h, 0, h.hd + 1.5);
    return [ox, groundAt(ox, oz), oz];
  }

  /**
   * What is kept in houses whose plan is not `was` any more: where a body, and where a thing left lying, is now. Null
   * where it was. (`was`: the prints written with it; none, and it is from before they were.)
   */
  since(was: Record<string, string> | undefined, groundAt: (x: number, z: number) => number) {
    const now = this.prints(), then = was ?? BEFORE, redrawn = new Set(Object.keys(now).filter((k) => then[k] && then[k] !== now[k]));
    const house = (x: number, y: number, z: number) => { const h = redrawn.size ? this.at(x, y, z) : null; return h && redrawn.has(h.plot.type) ? h : null; };
    return {
      redrawn,
      body: (x: number, y: number, z: number): V3 | null => {
        const h = house(x, y + 0.3, z);
        return !h || this.stands(h, x, y, z, FITS.wall, FITS.thing) ? null : this.clear(h, x, y, z, groundAt);
      },
      thing: (x: number, y: number, z: number): V3 | null => {
        const h = house(x, y + 0.1, z);
        if (!h) return null;
        const inWall = h.walls.some((b) => gap(b, x, y + 0.08, z) < 0.03), on = h.things.find((b) => gap(b, x, y + 0.04, z) < 0.08);
        // (on or in a thing that stands there now, a table, a shelf: it lies there as well as it did)
        if (!inWall && (on || h.walls.some((b) => gap(b, x, y - 0.05, z) < 0.12))) return null;
        return this.clear(h, x, y, z, groundAt);
      },
    };
  }

  /** the prints written with what is kept, to be asked about by a later release */
  prints = () => (this.printed ??= plansPrint(this.buildings));
  private printed?: Record<string, string>;
}
