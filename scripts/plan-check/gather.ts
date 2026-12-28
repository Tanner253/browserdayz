// Every building on the map as the server lays it (Buildings.plan), each taken into its own measure (x across, z to its
// front, y up from its floor): the boxes that stop a body, the pieces that are drawn, what stands in it, its places for
// things, its doors. Nothing is loaded and nothing drawn: a second or two for the map (see scripts/plan-check.ts).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { assets } from '../../src/core/assets';
import { RNG } from '../../src/core/noise';
import { Buildings, blueprintOf, type Blueprint, type LootPoint } from '../../src/world/buildings';
import { placedKits } from '../../src/sim/towns';
import { CRATE_KINDS } from '../../src/sim/storage';
import { packWorld, unpackWorld } from '../../src/world/world-file';
import { generateWorld, heightAt, WORLD_NX, type BuildingPlot, type Instance, type World } from '../../src/world/worldgen';

export type V3 = [number, number, number];
/** a box, turned any way: its middle, its axes, its half sizes; `lo`..`hi` round it, and whether it is square to the building */
export interface Box { c: V3; ax: [V3, V3, V3]; h: V3; lo: V3; hi: V3; square: boolean; /** a body only: glass, bars, rails, ramps */ soft: boolean; what: string }
export interface Thing extends Box { id: string; x: number; y: number; z: number; rot: number; own: boolean }
export interface House {
  plot: BuildingPlot; bp: Blueprint; H: number;
  /** what stops a body, what is drawn, what stands in it or by it */
  solids: Box[]; drawn: Box[]; things: Thing[];
  /** the shapes that are drawn, corner by corner, in its own measure (of the first building of each plan only) */
  shapes: { key: string; geo: THREE.BufferGeometry }[];
  loot: { at: V3; floor: boolean; racked: boolean }[];
  /** how many places its plan names, and how many came of them (a place on a thing that is not there is dropped) */
  asked: number; got: number;
  doors: { id: string; at: V3; dir: [number, number]; w: number; h: number }[];
  flights: { foot: V3; head: V3 }[];
  /** how high the ground is at a place of its own measure, over its floor */
  ground: (x: number, z: number) => number;
}
export const manifest = JSON.parse(readFileSync(path.join(process.cwd(), 'public', 'assets', 'manifest.json'), 'utf8')) as { models: Record<string, { min: V3; max: V3 }> };

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function box(c: V3, ax: [V3, V3, V3], h: V3, what: string, soft = false): Box {
  const r = [0, 1, 2].map((i) => Math.abs(ax[0][i]) * h[0] + Math.abs(ax[1][i]) * h[1] + Math.abs(ax[2][i]) * h[2]) as V3;
  const square = ax.every((a) => Math.max(...a.map(Math.abs)) > 0.99999);
  return { c, ax, h, lo: [c[0] - r[0], c[1] - r[1], c[2] - r[2]], hi: [c[0] + r[0], c[1] + r[1], c[2] + r[2]], square, soft, what };
}
export const aabb = (lo: V3, hi: V3, what: string): Box => box([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2], what);
/** how far two boxes go into each other, along the way that parts them soonest (0 or less: apart) */
export function depth(a: Box, b: Box): number {
  for (let i = 0; i < 3; i++) if (a.lo[i] >= b.hi[i] || b.lo[i] >= a.hi[i]) return 0;
  const axes: V3[] = [...a.ax, ...b.ax];
  if (!a.square || !b.square) for (const u of a.ax) for (const v of b.ax) {
    const w: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w);
    if (l > 1e-4) axes.push([w[0] / l, w[1] / l, w[2] / l]);
  }
  const d: V3 = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]];
  let least = Infinity;
  for (const n of axes) {
    const ra = a.h[0] * Math.abs(dot(a.ax[0], n)) + a.h[1] * Math.abs(dot(a.ax[1], n)) + a.h[2] * Math.abs(dot(a.ax[2], n));
    const rb = b.h[0] * Math.abs(dot(b.ax[0], n)) + b.h[1] * Math.abs(dot(b.ax[1], n)) + b.h[2] * Math.abs(dot(b.ax[2], n));
    least = Math.min(least, ra + rb - Math.abs(dot(d, n)));
    if (least <= 0) return 0;
  }
  return least;
}
export const within = (b: Box, p: V3, grow = 0): boolean => { const d: V3 = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]]; return b.ax.every((a, i) => Math.abs(dot(a, d)) <= b.h[i] + grow); };

/**
 * what a thing takes up, by its model (a chair's back, a shelf's posts: the box of all of it), in the frame it is given in.
 * (Stood by the middle of that box, on its lowest point, as the game stands it: groundParts, src/core/gltf-utils.ts.)
 */
export function thing(id: string, x: number, y: number, z: number, rot: number, scale: number, own: boolean): Thing | null {
  const m = manifest.models[id.split(/[#@]/)[0]];
  if (!m) return null;
  const c = Math.cos(rot), s = Math.sin(rot);
  let h = [0, 1, 2].map((i) => ((m.max[i] - m.min[i]) / 2) * scale) as V3;
  // (a tyre is drawn laid on its side: LAID_FLAT in vegetation.ts)
  if (id === 'old_tyre') h = [h[0], h[2], h[1]];
  return { ...box([x, y + ((m.max[1] - m.min[1]) / 2) * scale, z], [[c, 0, -s], [0, 1, 0], [s, 0, c]], h, id), id, x, y, z, rot, own };
}

/** the map: made once and kept in the machine's temporary folder until anything it is made of changes (half a minute each time, without) */
function theWorld(): World {
  const h = createHash('sha1'), read = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = path.join(dir, e.name); if (e.isDirectory()) read(f); else if (/\.ts$/.test(e.name)) h.update(e.name).update(readFileSync(f)); } };
  read('src/world/worldgen');
  read('src/sim');
  for (const f of ['worldgen.ts', 'terrain.ts', 'cave-carve.ts']) if (existsSync(`src/world/${f}`)) h.update(readFileSync(`src/world/${f}`));
  const dir = path.join(tmpdir(), 'zona-plan-check'), file = path.join(dir, `${h.digest('hex').slice(0, 16)}.bin`);
  if (existsSync(file)) return unpackWorld(readFileSync(file));
  const w = generateWorld();
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, packWorld(w, WORLD_NX));
  return unpackWorld(readFileSync(file));
}
export interface Deck { x: number; y: number; z: number; h: V3; rot: number }
/** the whole map's buildings */
export function gather(): { world: World; houses: House[]; b: Buildings; decks: Deck[] } {
  (assets as { manifest: unknown }).manifest = manifest;
  const world = theWorld(), b = new Buildings(world, null as never), any = b as unknown as Record<string, any>;
  const houses: House[] = [], decks: Deck[] = [], shaped = new Set<string>();
  let inv = new THREE.Matrix4(), cur: House | null = null;
  const P = new THREE.Vector3(), R = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4();
  any.collider = (hx: number, hy: number, hz: number, m: THREE.Matrix4, surface: string, groups?: number) => {
    if (!cur) return;
    M.multiplyMatrices(inv, m).decompose(P, R, S);
    const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => new THREE.Vector3(...(v as V3)).applyQuaternion(R).toArray().map((q) => (Math.abs(q) < 1e-6 ? 0 : q))) as [V3, V3, V3];
    cur.solids.push(box(P.toArray() as V3, ax, [Math.abs(hx), Math.abs(hy), Math.abs(hz)], surface, groups !== undefined));
  };
  // (every building's pieces are noted, not the first of each kind only)
  b.pieces = [];
  any.piecesOf = { has: () => false, add: () => undefined };
  const lay = any.planBuilding.bind(b);
  any.planBuilding = (plot: BuildingPlot) => {
    inv = new THREE.Matrix4().compose(new THREE.Vector3(plot.x, plot.floorY, plot.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), plot.rot), new THREE.Vector3(1, 1, 1)).invert();
    const bp = blueprintOf(plot.type, new RNG(plot.seed));
    const c = Math.cos(plot.rot), s = Math.sin(plot.rot);
    cur = {
      plot, bp, H: bp.levels ? bp.levels.reduce((q, l) => q + 0.2 + l.h, bp.h) : bp.upper ? bp.h + 0.2 + bp.upper.h : bp.h,
      solids: [], drawn: [], things: [], shapes: [], loot: [], doors: [], flights: [], asked: 0, got: 0,
      ground: (x, z) => heightAt(world.heights, plot.x + x * c + z * s, plot.z - x * s + z * c) - plot.floorY,
    };
    const n = { loot: b.lootPoints.length, rack: any.racked.length, props: world.props.length, doors: b.doorSpecs.length, added: any.addedDoors.length, fl: b.flights.length };
    b.pieces!.length = 0;
    // (a hatch in the floor is shut until somebody opens it, and walked over)
    if (plot.trap) cur.solids.push(aabb([plot.trap.x - plot.trap.half, -0.1, plot.trap.z - plot.trap.half], [plot.trap.x + plot.trap.half, 0, plot.trap.z + plot.trap.half], 'the hatch'));
    lay(plot);
    const at = (x: number, y: number, z: number) => P.set(x, y, z).applyMatrix4(inv).toArray() as V3;
    const sig = `${plot.type}|${JSON.stringify(bp)}`, first = !shaped.has(sig);
    shaped.add(sig);
    if (first) cur.shapes = b.pieces!.map((q) => ({ key: q.key, geo: q.geo.clone().applyMatrix4(inv) }));
    for (const q of b.pieces!) {
      const pos = q.geo.getAttribute('position'), lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
      const pts: V3[] = [];
      for (let i = 0; i < pos.count; i++) { const p = at(pos.getX(i), pos.getY(i), pos.getZ(i)); pts.push(p); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
      // (a box square to the building has every corner on its own bounds; whatever else is, is not one)
      const square = pos.count === 24 && pts.every((p) => p.every((v, k) => Math.abs(v - lo[k]) < 1e-3 || Math.abs(v - hi[k]) < 1e-3));
      cur.drawn.push({ ...aabb(lo, hi, q.key), square });
    }
    b.pieces!.length = 0;
    const local = (it: Instance, own: boolean) => { const p = at(it.x, it.y, it.z); return thing(it.kind, p[0], p[1], p[2], it.rot - plot.rot, it.scale ?? 1, own); };
    for (const it of world.props.slice(n.props)) { const t = local(it, it.far !== undefined); if (t) cur.things.push(t); }
    const mine = (list: LootPoint[], from: number, racked: boolean) => { for (const q of list.slice(from)) cur!.loot.push({ at: at(q.x, q.y, q.z), floor: q.floor, racked }); };
    mine(b.lootPoints, n.loot, false);
    mine(any.racked, n.rack, true);
    // (a place in a crate is the crate's own: what is in it comes from a table)
    const crated = (l: { loot: [number, number, number][]; furniture: Blueprint['furniture'] }) => l.loot.filter(([x, y, z]) => y < 0.1 || !l.furniture.some((f) => CRATE_KINDS.has(f.id) && Math.hypot(f.x - x, f.z - z) < 0.5)).length;
    cur.asked = [bp, bp.upper, ...(bp.levels ?? []), bp.deck].reduce((q, l) => q + (l ? crated(l) : 0), 0);
    cur.got = cur.loot.filter((q) => !q.racked && Math.abs(q.at[0]) < bp.w / 2 && Math.abs(q.at[2]) < bp.d / 2).length;
    for (const d of [...b.doorSpecs.slice(n.doors), ...any.addedDoors.slice(n.added)]) {
      const m = new THREE.Matrix4().multiplyMatrices(inv, d.m), e = m.elements;
      cur.doors.push({ id: d.id, at: [e[12], e[13], e[14]], dir: [e[0], e[2]], w: d.w, h: d.h });
    }
    for (const f of b.flights.slice(n.fl)) cur.flights.push({ foot: at(f.foot.x, f.foot.y, f.foot.z), head: at(f.head.x, f.head.y, f.head.z) });
    houses.push(cur);
    cur = null;
  };
  b.plan();
  // (the decks of the villages on the water, which a house there is walked to by)
  for (const t of world.towns ?? []) for (const k of placedKits(t)) for (const q of k.boxes) decks.push({ x: q.c[0], y: q.c[1], z: q.c[2], h: q.h as V3, rot: q.rot });
  return { world, houses, b, decks };
}
/** a wall as a line: where it runs from and to, along which axis, how high its foot is and how tall it is */
export interface Line { side: string; storey: number; along: 'x' | 'z'; at: number; from: number; to: number; y: number; h: number; openings: Blueprint['walls'][number]['openings']; covered: [number, number][] }
export function lines(bp: Blueprint): Line[] {
  const hw = bp.w / 2, hd = bp.d / 2, T = 0.2, J = new Set<string>(bp.joined ?? []), out: Line[] = [];
  const floors: [Blueprint['walls'], number, number][] = [[bp.walls, 0, bp.h]];
  if (bp.upper) floors.push([bp.upper.walls, bp.h + 0.2, bp.upper.h]);
  let top = bp.h;
  for (const l of bp.levels ?? []) { floors.push([l.walls, top + 0.2, l.h]); top += 0.2 + l.h; }
  for (const s of bp.whole?.rooms ?? []) floors.push([s.walls, s.y, s.h]);
  if (bp.deck) floors.push([bp.deck.walls, top + 0.2, bp.deck.h]);
  floors.forEach(([walls, y, h], storey) => {
    for (const w of walls) {
      if (w.side !== 'inner' && J.has(w.side)) continue;
      const base = { side: w.side, storey, y, h, openings: w.openings, covered: (w.covered ?? []).map(([a, b]): [number, number] => [Math.min(a, b), Math.max(a, b)]) };
      if (w.side === 'front' || w.side === 'back') out.push({ ...base, along: 'x', at: w.side === 'front' ? hd - T / 2 : -hd + T / 2, from: -hw, to: hw });
      else if (w.side === 'left' || w.side === 'right') out.push({ ...base, along: 'z', at: w.side === 'right' ? hw - T / 2 : -hw + T / 2, from: J.has('back') ? -hd : -hd + T, to: J.has('front') ? hd : hd - T });
      else {
        const [a, b] = [w.from!, w.to!], x = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]);
        out.push({ ...base, along: x ? 'x' : 'z', at: x ? a[1] : a[0], from: x ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), to: x ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]) });
      }
    }
  });
  return out;
}
/** a box standing on a wall's line: along it from a to b, y0 to y1 over the building's floor, n0 to n1 either side of its middle */
export const onLine = (l: Line, a: number, b: number, y0: number, y1: number, n0: number, n1: number, what: string): Box =>
  l.along === 'x' ? aabb([a, y0, l.at + n0], [b, y1, l.at + n1], what) : aabb([l.at + n0, y0, a], [l.at + n1, y1, b], what);
