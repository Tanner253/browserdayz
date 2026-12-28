// How the pasture stands, place by place: a map of two numbers every two metres that the blades (grass.ts) read under
// their clump's root. Grass is not one height over a whole meadow: it is trodden short along a track, in a yard and
// before a door, stands rank where nobody walks (along walls and fences, round trunks), and is taller and greener in a
// hollow and by the water. All of it from what the world and its ground know already; made once, in the page's idle
// moments (a tenth of a second in all, which the start need not wait for): until then the grass stands all alike.

import * as THREE from 'three';
import type { Terrain } from './terrain';
import { BUILDING_FOOTPRINT, CELL, WORLD_NX as NX, WORLD_NZ as NZ, WORLD_X0 as X0, WORLD_Z0 as Z0, type World } from './worldgen';

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the page's next idle moment, or half a second from now */
const idle = () => new Promise<void>((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 500 }) : setTimeout(r, 0)));

/** @param fences the middle of every panel of the yards' fences @returns red: the height, half its light for as built; green: how damp */
export function swardMap(world: World, terrain: Pick<Terrain, 'ground'>, fences: [number, number][]): THREE.DataTexture {
  // (128 and 0, over and over)
  const px = new Uint8Array(new Uint16Array(NX * NZ).fill(128).buffer);
  const t = new THREE.DataTexture(px, NX, NZ, THREE.RGFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  void fill(world, terrain.ground!.weights, fences, px).then(() => (t.needsUpdate = true));
  return t;
}

async function fill(world: World, weights: Uint8Array[], fences: [number, number][], px: Uint8Array) {
  await idle();
  // (a few milliseconds at a time, so that no frame waits for it)
  let since = performance.now();
  const late = () => performance.now() - since > 5, rest = async () => { await idle(); since = performance.now(); };
  const n = NX * NZ, rank = new Uint8Array(n), foot = new Uint8Array(n), damp = new Uint8Array(n), H = world.heights;
  /** every point of a box asked how much of something it has, 0 to 1; the most it has been told is kept */
  const box = (into: Uint8Array, x0: number, z0: number, x1: number, z1: number, at: (x: number, z: number, k: number) => number) => {
    const i0 = Math.max(0, Math.ceil((x0 - X0) / CELL)), i1 = Math.min(NX - 1, Math.floor((x1 - X0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((z1 - Z0) / CELL));
    for (let j = Math.max(0, Math.ceil((z0 - Z0) / CELL)); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NX + i, v = 255 * at(X0 + i * CELL, Z0 + j * CELL, k);
      if (v > into[k]) into[k] = v;
    }
  };
  /** all along a line, from its edge (`wide` from its middle) out to `to` metres past it */
  const along = (into: Uint8Array, ax: number, az: number, bx: number, bz: number, wide: number, to: number, much = 1) => {
    const ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1e-9, m = wide + to;
    box(into, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m, (x, z) => {
      const q = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / L)), dx = x - ax - ex * q, dz = z - az - ez * q;
      return much * (1 - smooth(wide, m, Math.sqrt(dx * dx + dz * dz)));
    });
  };

  // where feet and wheels go: the verge of a road, a track, the ground worn at a crossing
  for (const { points: p, width } of [world.road, ...world.roads]) for (let i = 0; i + 5 < p.length; i += 3) {
    along(foot, p[i], p[i + 2], p[i + 3], p[i + 5], width / 2 + 2, 9);
    if (late()) await rest();
  }
  for (const { line, r = 1 } of [...(world.paths as { line: [number, number][]; r?: number }[]), ...world.worn]) for (let i = 0; i < line.length; i++) { const a = line[Math.max(0, i - 1)], b = line[i]; along(foot, a[0], a[1], b[0], b[1], r, 3); if (late()) await rest(); }
  // a house: worn before its front (+z, see layGround's yards), rank against its other walls
  for (const b of world.buildings) {
    const [w, d] = BUILDING_FOOTPRINT[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot), m = Math.hypot(w, d) / 2 + 9;
    const part = (front: boolean) => (x: number, z: number) => {
      const dx = x - b.x, dz = z - b.z, u = Math.max(0, Math.abs(dx * c - dz * s) - w / 2), v = dx * s + dz * c, f = v - d / 2;
      if (f > 0) return front ? (1 - smooth(0, 3, u)) * (1 - smooth(3, 8.5, f)) : 0;
      return front ? 0 : 0.6 * (1 - smooth(2.6, 5.2, Math.hypot(u, Math.max(0, -d / 2 - v))));
    };
    box(foot, b.x - m, b.z - m, b.x + m, b.z + m, part(true));
    box(rank, b.x - m, b.z - m, b.x + m, b.z + m, part(false));
    if (late()) await rest();
  }
  // what nobody walks through: fences, walls, trunks
  for (const [x, z] of fences) along(rank, x, z, x, z, 0.8, 2);
  for (const w of world.walls) { const x = (Math.cos(w.yaw) * w.long) / 2, z = (-Math.sin(w.yaw) * w.long) / 2; along(rank, w.x - x, w.z - z, w.x + x, w.z + z, 0.8, 2); }
  for (const { a, b } of world.slabs ?? []) along(rank, a[0], a[1], b[0], b[1], 0.8, 2);
  for (let i = 0; i < world.trees.length; i++) {
    const t = world.trees[i];
    if (!t.kind.startsWith('bush')) along(rank, t.x, t.z, t.x, t.z, 0.5, 1.8, 0.7);
    if (i % 200 === 0 && late()) await rest();
  }
  // the water's edge: a river's banks by its line, a lake's by how little the ground stands over it
  for (const { level, outline } of world.water?.lakes ?? []) {
    const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]);
    box(damp, Math.min(...xs) - 14, Math.min(...zs) - 14, Math.max(...xs) + 14, Math.max(...zs) + 14, (_x, _z, k) => 1 - smooth(0.25, 1.7, H[k] - level));
    if (late()) await rest();
  }
  for (const { pts } of world.water?.rivers ?? []) for (let s = 0; s + 1 < pts.length; s++) {
    along(damp, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1], Math.max(pts[s][3], pts[s + 1][3]) / 2 + 1, 12);
    if (late()) await rest();
  }

  // (of the ground's own kinds: the trodden earth, and what it calls a hollow; see layGround. A phone's ground has none.)
  const none = weights.length ? null : new Uint8Array(NX * NZ * 4), [, , worn = none!, , low = none!] = weights, S = world.splat, G = world.grass, walked = (k: number) => Math.max(worn[k * 4], S[k * 4 + 3]);
  for (let j = 1; j < NZ - 1; j++) {
    if (late()) await rest();
    for (let i = 1, k = j * NX + 1; i < NX - 1; i++, k++) {
      if (!G[k] && !G[k + 1] && !G[k + NX] && !G[k - 1] && !G[k - NX]) continue;
      const by = (2 * walked(k) + walked(k - 1) + walked(k + 1) + walked(k - NX) + walked(k + NX)) / 1530;
      const f = Math.max(by > 0.03 ? smooth(0.03, 0.5, by) : 0, foot[k] / 255), up = rank[k] / 255, wet = Math.min(1, damp[k] / 255 + (0.75 * low[k * 4 + 2]) / 255);
      // (what stands by a wall is out of the way of feet, in a yard as in a field)
      px[k * 2] = Math.min(255, 128 * ((1 + 0.3 * wet) * (1 - 0.56 * f * (1 - 0.7 * up)) + 0.62 * up * (1 - 0.6 * f)));
      px[k * 2 + 1] = 255 * wet * (1 - 0.6 * f);
    }
  }
}
