// The places the walls are looked at from (src/dev/walls.ts): a building by its id, the eye at (ex, ez) looking at
// (lx, ly, lz) in the building's own frame, metres, its front +z, heights over its floor; or a place on the map.
import { RNG } from '../core/noise';
import { blueprint } from '../world/blueprints';
import { SLAB } from '../world/blueprints/types';
import { heightAt, type World } from '../world/worldgen';

type Of = { b: string; e: [number, number]; l: [number, number, number]; eye?: number; /** everything over this height above its floor left out: a building with its lid off */ cut?: number };
type On = { at: [number, number]; to: [number, number]; up: number; eye?: number };
export type WallView = Of | On;
const of = (b: string, ex: number, ez: number, lx: number, ly: number, lz: number, eye?: number): Of => ({ b, e: [ex, ez], l: [lx, ly, lz], eye });
const on = (x: number, z: number, tx: number, tz: number, up: number, eye?: number): On => ({ at: [x, z], to: [tx, tz], up, eye });

export const WALL_VIEWS: Record<string, WallView> = {
  small: of('house_small_5', 3, 9, 0, 1.4, 3),
  brick: of('house_brick_7', -5, 11, 0, 2.2, 3),
  brickarm: of('house_brick_7', 2, 6.2, -1, 1.1, 3.5),
  town: of('townhouse_77', 5, 14, 0, 3, 4),
  flats: of('flats_140', 8, 20, 0, 5, 5),
  barn: of('barn_13', 7, 10, 0, 2, 3),
  room: of('house_small_5', -1.6, 1.2, 2, 1.1, -2, 1.7),
  hall: of('house_brick_7', 1.5, 1.8, -2.5, 1.2, -2, 1.7),
  izba: of('pokrov_11', 4, 10, 0, 2.4, 3),
  church: of('pokrov_0', -14, 22, 0, 6, 4),
  peskiy: of('peski_1', 5, 9, 0, 1.3, 3),
  peskiarm: of('peski_2', 2.5, 5.6, 0, 0.9, 3.2),
  works: of('zavod_0', 14, 30, 0, 4, 6),
  worksarm: of('zavod_1', 4, 11, 0, 1.6, 4),
  roadsand: on(-3472, 34, -3482, 12, 0),
  roadgreen: on(46, 22, 20, 14, 0),
  roadat: on(-3400, 21, -3412, 24, 0),
  barrel: on(-3492.6, 58.4, -3494, 56, 0.3),
  car: on(-3415, 60, -3420, 56, 0.6),
  boxes: on(-2738, -358, -2746, -366, 1.2),
};

/**
 * A view by its name: one of those above; or any building on the map, by its id. `house_two_3@2_1_-3_1.2_-2`: inside
 * it, the eye at (2, 1) looking at (-3, 1.2, -2), its own frame (a sixth figure: how high the eye is over the floor).
 * `open.house_two_3`: it with its lid off, from over its front, every room at once; `open.house_two_3.1` its first
 * floor up.
 */
export function wallView(world: World, name: string): WallView {
  const known = WALL_VIEWS[name];
  if (known) return known;
  const [, id, floor] = /^open\.([^.]+)\.?(.*)$/.exec(name) ?? [], plot = world.buildings.find((p) => p.id === (id ?? name.split('@')[0]));
  if (!plot) throw new Error(`no view or building ${name}`);
  if (!id) {
    const [ex, ez, lx, ly, lz, eye] = name.split('@')[1].split('_').map(Number);
    return of(plot.id, ex, ez, lx, ly, lz, eye ?? 1.62);
  }
  const bp = blueprint(plot.type, new RNG(plot.seed)), tall = [bp.h, ...(bp.upper ? [bp.upper.h] : (bp.levels ?? []).map((l) => l.h))], n = +(floor || 0);
  // (a building that is one downloaded model says itself where its floors are)
  const base = bp.whole ? [0, ...bp.whole.floors][n] : tall.slice(0, n).reduce((s, h) => s + h + SLAB, 0), up = Math.max(bp.w * 0.62, bp.d * 0.95) + 1.5;
  return { ...of(plot.id, 0.01, bp.d * 0.3, 0, base, bp.d * 0.02, base + up), cut: base + Math.min(tall[n] ?? bp.h, 3.2) - 0.25 };
}

/** a view's eye and what it looks at, in the world */
export function seatAt(world: World, v: WallView): { x: number; z: number; y?: number; lx: number; ly: number; lz: number; cut?: number } {
  if ('b' in v) {
    const b = world.buildings.find((p) => p.id === v.b)!, c = Math.cos(b.rot), s = Math.sin(b.rot);
    const at = (x: number, z: number) => [b.x + x * c + z * s, b.z - x * s + z * c];
    const [x, z] = at(...v.e), [lx, lz] = at(v.l[0], v.l[2]);
    return { x, z, y: v.eye === undefined ? undefined : b.floorY + v.eye, lx, ly: b.floorY + v.l[1], lz, cut: v.cut === undefined ? undefined : b.floorY + v.cut };
  }
  return { x: v.at[0], z: v.at[1], y: v.eye, lx: v.to[0], ly: heightAt(world.heights, v.to[0], v.to[1]) + v.up, lz: v.to[1] };
}
