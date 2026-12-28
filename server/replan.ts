// Houses redrawn inside since something was kept in them (2026-12-27: nine kinds, among them every village house). Who
// logged out in one, and what lay in it, is where it was; a wall, a stair or a stove may stand there now. Raising
// WORLD_REV would set everybody down afresh over it, which the owner has said no to ("That deploy puts everyone online
// back at the map's edge with their gear.?? why do this? i dont want this", 2026-10-19). So only what now stands in
// something is moved, once, as it is read back (keep.ts): to the nearest free floor of that same house, or before its
// door if it has none. Whoever's spot is still free stays exactly where they were, and nothing is ever dropped.
// Which houses were redrawn is told by their plans' prints (src/world/plans-print.ts), written with what is kept.
// And rock come up on open ground since (the desert's heaps, src/world/worldgen/rock-heaps.ts): told by how many rocks
// the map had, as new ones are only ever added after the last. Whoever and whatever is inside one is set beside it.
import * as THREE from 'three';
import { RNG } from '../src/core/noise';
import { blueprint } from '../src/world/blueprints';
import { SLAB, T } from '../src/world/blueprints/types';
import { plansPrint } from '../src/world/plans-print';
import { BUILDING_FOOTPRINT, type BuildingPlot, type Instance } from '../src/world/worldgen';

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
      const k = p.scale ?? 1, c = Math.cos(p.rot), s = Math.sin(p.rot), tall = (m.max[1] - m.min[1]) * k;
      // (a model is stood by the middle of its box, on its lowest point: groundParts, src/core/gltf-utils.ts)
      h.things.push({ c: [p.x, p.y + tall / 2, p.z], ax: [[c, 0, -s], [0, 1, 0], [s, 0, c]], h: [0, 1, 2].map((i) => ((m.max[i] - m.min[i]) / 2) * k) as V3 });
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

/** what a save says of the map it was written on */
export interface MapThen { plans?: Record<string, string>; rocks?: number }
/** how many rocks the last release before they were counted had (main, 2026-12-15) */
const ROCKS_BEFORE = 1222;
/** how much of a boulder's height times the slope its outline is taken wider by (of 395 places in one, 3 are missed; with none, 14) */
const LEAN = 0.2;

/** a boulder's outline where it comes out of the ground, at its own size: node scripts/rock-feet.mjs <id ...>. One not here is taken as round as its box. */
const FEET: Record<string, [number, number][]> = {
  boulder_01: [[-0.64, -0.02], [-0.53, -0.31], [-0.05, -0.75], [0.04, -0.77], [0.36, -0.63], [0.58, 0.37], [0.52, 0.8], [0.44, 0.87], [0.26, 0.9], [-0.22, 0.74], [-0.61, 0.12]],
  namaqualand_boulder_02: [[-1.26, -0.11], [-1.17, -0.28], [-0.72, -0.59], [0.73, -0.5], [1.14, -0.36], [1.16, -0.3], [0.87, 0.55], [-0.77, 0.6], [-1.04, 0.32]],
  namaqualand_boulder_03: [[-1.16, 0.11], [-0.58, -1.07], [-0.15, -1.52], [-0.05, -1.53], [0.35, -1.25], [1.12, -0.29], [1.18, -0.11], [1.18, 0.13], [0.37, 1.21], [0.09, 1.34], [-0.29, 1.29], [-0.89, 0.73], [-1.19, 0.33]],
  namaqualand_boulder_04: [[-1.17, -0.54], [-1.07, -0.69], [-0.19, -1.03], [0.26, -1.12], [0.49, -1.01], [1.07, -0.28], [1.23, 0.06], [1.25, 0.36], [1.08, 0.7], [0.72, 0.92], [-0.01, 1.24], [-0.12, 1.24], [-0.45, 0.96], [-0.66, 0.69], [-1.11, -0.1]],
  namaqualand_boulder_05: [[-0.6, -0.12], [-0.5, -0.22], [-0.13, -0.35], [0.15, -0.37], [0.49, -0.24], [0.65, -0.13], [0.68, 0.03], [0.5, 0.23], [0.34, 0.3], [-0.33, 0.37], [-0.53, 0.32], [-0.68, 0.15]],
};
/** how far a point is outside an outline, less than 0 inside it */
const outside = (f: [number, number][], x: number, z: number) => f.reduce((most, [ax, az], i) => {
  const [bx, bz] = f[(i + 1) % f.length], ex = bx - ax, ez = bz - az;
  return Math.max(most, ((x - ax) * ez - (z - az) * ex) / Math.hypot(ex, ez));
}, -Infinity);

/** The map's rocks, for who and what was kept where one stands now. */
export class Rocks {
  private made: { x: number; z: number; r: number; top: number; stops: boolean; at(x: number, z: number, pad: number): boolean }[];

  /** @param stands what else on open ground nobody is to be set down in: trunks, and things stood about */
  constructor(rocks: readonly Instance[], models: Models, private stands: readonly Instance[][], private buildings: readonly BuildingPlot[], private groundAt: (x: number, z: number) => number) {
    this.made = rocks.map((p) => {
      const feet = FEET[p.kind], m = models[p.kind.split(/[#@]/)[0]] ?? { min: [-1, 0, -1], max: [1, 1, 1] }, k = p.scale ?? 1, c = Math.cos(p.rot), s = Math.sin(p.rot);
      const hx = ((m.max[0] - m.min[0]) / 2) * k, hz = ((m.max[2] - m.min[2]) / 2) * k, tall = (m.max[1] - m.min[1]) * k;
      // (on a slope it is laid over and comes out of the ground lower down, src/world/seat.ts: taken for as much wider)
      const lean = Math.min(0.85, Math.hypot(groundAt(p.x + 1, p.z) - groundAt(p.x - 1, p.z), groundAt(p.x, p.z + 1) - groundAt(p.x, p.z - 1)) / 2) * tall * LEAN;
      return {
        x: p.x, z: p.z, r: Math.hypot(hx, hz) + lean, top: p.y + tall + lean,
        // (one lower than this stops nobody: src/world/vegetation.ts)
        stops: tall >= 0.35,
        at: (x, z, pad) => {
          const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
          return feet ? outside(feet, lx / k, lz / k) * k < pad + lean : Math.hypot(lx / (hx + pad + lean), lz / (hz + pad + lean)) < 1;
        },
      };
    });
  }

  /** the nearest ground beside it that a body can stand on, clear of every rock, trunk, wall and thing; null: none within twenty metres */
  private beside(x: number, z: number): V3 | null {
    const groundAt = this.groundAt, by = (list: readonly { x: number; z: number }[], far: number) => list.filter((q) => Math.abs(q.x - x) < far && Math.abs(q.z - z) < far);
    const rocks = by(this.made, 40) as Rocks['made'], things = this.stands.flatMap((l) => by(l, 23)), walls = by(this.buildings, 60) as BuildingPlot[];
    for (let r = 0.25; r <= 20; r += 0.25) for (let k = 0, n = Math.ceil(r * 12); k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = groundAt(px, pz);
      // (a boulder laid over on a slope leans out past its outline: 0.5 m left one in sixty against its side)
      if (rocks.some((q) => q.at(px, pz, 0.8)) || things.some((q) => Math.hypot(q.x - px, q.z - pz) < 1.2)) continue;
      if (walls.some((b) => Math.hypot(b.x - px, b.z - pz) < Math.hypot(...BUILDING_FOOTPRINT[b.type]) / 2 + 1)) continue;
      if ([[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dz]) => Math.abs(groundAt(px + dx, pz + dz) - y) > 0.45)) continue;
      return [px, y, pz];
    }
    return null;
  }

  /** What is kept where a rock has come up since the map had `was` of them. */
  since(was: number | undefined) {
    const risen = this.made.slice(was ?? ROCKS_BEFORE), here = (x: number, y: number, z: number, pad: number) => risen.some((q) => (q.stops || !pad) && y < q.top - 0.05 && Math.abs(q.x - x) < q.r + 1 && Math.abs(q.z - z) < q.r + 1 && q.at(x, z, pad));
    return {
      risen: risen.length,
      body: (x: number, y: number, z: number): V3 | null => (here(x, y, z, FITS.wall) ? this.beside(x, z) : null),
      thing: (x: number, y: number, z: number): V3 | null => (here(x, y, z, 0) ? this.beside(x, z) : null),
    };
  }

  /** is there a rock come up since within so far of a place? (a base stands where it stands: only said, server/keep.ts) */
  near = (was: number | undefined, x: number, z: number, pad: number) => this.made.slice(was ?? ROCKS_BEFORE).some((q) => q.stops && q.at(x, z, pad));
  count = () => this.made.length;
}

/** The two together, as whoever reads a save asks: what the map is written down as, and what has changed since. */
export const keptMap = (houses: Houses, rocks: Rocks, groundAt: (x: number, z: number) => number) => ({
  written: (): Required<MapThen> => ({ plans: houses.prints(), rocks: rocks.count() }),
  since(was: MapThen) {
    const h = houses.since(was.plans, groundAt), r = rocks.since(was.rocks);
    return {
      redrawn: h.redrawn,
      risen: r.risen,
      body: (x: number, y: number, z: number) => h.body(x, y, z) ?? r.body(x, y, z),
      thing: (x: number, y: number, z: number) => h.thing(x, y, z) ?? r.thing(x, y, z),
      rockIn: (x: number, z: number, pad = 0) => rocks.near(was.rocks, x, z, pad),
    };
  },
});
