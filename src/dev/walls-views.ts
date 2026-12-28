// The places the walls are looked at from (src/dev/walls.ts): a building by its id, the eye at (ex, ez) looking at
// (lx, ly, lz) in the building's own frame, metres, its front +z, heights over its floor; or a place on the map.
import { physics } from '../core/physics';
import { BUILDING_FOOTPRINT, heightAt, type World } from '../world/worldgen';

type Of = { b: string; e: [number, number]; l: [number, number, number]; eye?: number };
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
  street: on(38, 58, 24, 0, 2),
  yellow: on(56, -16, 39, -1, 1.5),
  townhouse: of('townhouse_98', -13, 3, -4, 3, -1),
  kalatfar: on(-3080, 60, -3215, 230, 10),
  kalat: on(-3226, 252, -3215, 236, 2.5),
  hutarm: of('hut_107', 8, 6, 2, 1.4, 2.5),
  hutin: of('hut_107', -5.9, 1.6, 1, 1.1, -1.5, 1.7),
  boxes: on(-2738, -358, -2746, -366, 1.2),
};

/** a view's eye and what it looks at, in the world */
export function seatAt(world: World, v: WallView) {
  if ('b' in v) {
    const b = world.buildings.find((p) => p.id === v.b)!, c = Math.cos(b.rot), s = Math.sin(b.rot);
    const at = (x: number, z: number) => [b.x + x * c + z * s, b.z - x * s + z * c];
    const [x, z] = at(...v.e), [lx, lz] = at(v.l[0], v.l[2]);
    return { x, z, y: v.eye === undefined ? undefined : b.floorY + v.eye, lx, ly: b.floorY + v.l[1], lz };
  }
  return { x: v.at[0], z: v.at[1], y: v.eye, lx: v.to[0], ly: heightAt(world.heights, v.to[0], v.to[1]) + v.up, lz: v.to[1] };
}

/**
 * Inside any building, with nobody to pick the spot: `in.house_two_67` (or `in.house_two`, the first of them), or `in.house_two_67.2` for the next room. The eye
 * stands where it has half a metre clear all round and looks the way it sees furthest: each next one at least 3.5 m on.
 */
export function insideOf(world: World, name: string) {
  const [, id, n] = name.split('.'), b = world.buildings.find((p) => p.id === id) ?? world.buildings.find((p) => p.type === id), room = +(n ?? 1);
  if (!b) throw new Error(`no building ${id}`);
  const c = Math.cos(b.rot), s = Math.sin(b.rot), y = b.floorY + 1.6, far = 7;
  const see = (x: number, z: number, a: number, up = 0) => physics.raycast({ x, y: y + up, z }, { x: Math.sin(a), y: 0, z: Math.cos(a) }, far)?.toi ?? far;
  const [wide, deep] = BUILDING_FOOTPRINT[b.type];
  const seats: { x: number; z: number; a: number; score: number }[] = [];
  for (let u = -wide / 2 + 0.7; u < wide / 2 - 0.6; u += 0.45) {
    for (let v = -deep / 2 + 0.7; v < deep / 2 - 0.6; v += 0.45) {
      const x = b.x + u * c + v * s, z = b.z - u * s + v * c;
      const round = Array.from({ length: 24 }, (_, i) => Math.min(see(x, z, (i * Math.PI) / 12), see(x, z, (i * Math.PI) / 12, -0.7) + 1.2));
      if (Math.min(...round) < 0.5) continue;
      for (let i = 0; i < 24; i++) {
        let score = 0;
        for (let k = -3; k <= 3; k++) score += Math.min(round[(i + k + 24) % 24], 5.5);
        seats.push({ x, z, a: (i * Math.PI) / 12, score });
      }
    }
  }
  seats.sort((p, q) => q.score - p.score);
  const taken: typeof seats = [];
  for (const p of seats) if (taken.length < room && taken.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 3.5)) taken.push(p);
  const p = taken[Math.min(room, taken.length) - 1];
  if (!p) throw new Error(`nowhere to stand in ${id}`);
  return { x: p.x, z: p.z, y, lx: p.x + Math.sin(p.a) * 4, ly: y - 0.35, lz: p.z + Math.cos(p.a) * 4 };
}
