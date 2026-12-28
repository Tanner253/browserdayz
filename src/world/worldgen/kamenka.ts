// KAMENKA BUILT AGAIN (2026-12-28), on the ground and among the lists the old town left. The old one's stages in generate.ts
// run as they always have, so that their dice, trees and rocks, and every building, place and door of the rest of the map,
// are the ones they were; this then lays the new town over it: its two levels (src/sim/kamenka-ground.ts), its bent street
// in the old one's line, its houses (src/sim/kamenka.ts) in the old ones' places in the list, and the rest of them, with
// what is planted and set down, after everything else there is (`after`). Called twice from generate.ts, a line each.

import { type Simplex, clamp, lerp, smoothstep } from '../../core/noise';
import { IN_PLACE, KAM_PLOTS, STAYS, placedPlot } from '../../sim/kamenka';
import { KAM, LOWER, MASSES, PAVED, SCARP, STEPS, UPPER_HALF, UPPER_WALK, kamGround, kamToTown, kamToWorld, onLower, onUpper, shaped } from '../../sim/kamenka-ground';
import { KAM_TREES, kamThings } from '../../sim/kamenka-things';
import { heightAt } from './ground';
import type { BuildingPlot } from './layout';
import { CELL, SQUARE_HALF, SQUARE_RES } from './places';
import type { Instance, World } from './types';

interface Square {
  heights: Float32Array; surface: Float32Array | null; splat: Uint8Array; grass: Uint8Array; roadDist: Float32Array;
  trees: Instance[]; rocks: Instance[]; props: Instance[]; buildings: BuildingPlot[]; roads: World['roads'];
  paint: (ix: number, iz: number) => void; noise: Simplex;
}

/** how high the town's old floor stood: the road's own bed at its middle */
export const KAM_FLOOR = 81;
/** the old street's points among its road's: from the first of the town's to the last */
const inside = (points: Float32Array, k: number) => { const [u, v] = kamToTown(points[k * 3], points[k * 3 + 2]); return Math.abs(u) < 1.5 && v > -80.5 && v < 92.5; };
/** how far a spot of the town is outside a shape of straight sides (under nought: in it) */
export function off(poly: readonly (readonly [number, number])[], u: number, v: number) {
  let d = 1e9, within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j], ex = bx - ax, ey = by - ay, t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
    d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t));
    if (ay > v !== by > v && u < ((bx - ax) * (v - ay)) / (by - ay) + ax) within = !within;
  }
  return within ? -d : d;
}

/** The ground, the street, the houses in the old ones' places; what is left over of them is given back. */
export function rebuildKamenka(sq: Square): BuildingPlot[] {
  const { heights: H, buildings } = sq, N = SQUARE_RES, half = SQUARE_HALF;
  const first = buildings.findIndex((b) => b.type === 'townhouse' && Math.hypot(b.x - KAM.x, b.z - KAM.z) < 100);
  const cells = (reach: number, f: (i: number, x: number, z: number, u: number, v: number) => void) => {
    for (let iz = Math.max(0, Math.floor((KAM.z - reach + half) / CELL)); iz <= Math.min(N - 1, Math.ceil((KAM.z + reach + half) / CELL)); iz++)
      for (let ix = Math.max(0, Math.floor((KAM.x - reach + half) / CELL)); ix <= Math.min(N - 1, Math.ceil((KAM.x + reach + half) / CELL)); ix++) {
        const x = -half + ix * CELL, z = -half + iz * CELL, [u, v] = kamToTown(x, z);
        f(iz * N + ix, x, z, u, v);
      }
  };
  const before = H.slice(), REACH = 145;

  // 1. the ground: the town's two levels over the old floor, let down under every house to below its floor
  cells(REACH, (i, _x, _z, u, v) => {
    const w = shaped(u, v);
    if (w > 0) H[i] = lerp(H[i], KAM_FLOOR + kamGround(u, v, H[i] - KAM_FLOOR), w);
  });
  for (const p of KAM_PLOTS) {
    // (the four with their feet in the yards: under their street front is the street's own bank, behind a wall)
    const c = Math.cos(p.turn), s = Math.sin(p.turn), stepped = p.type.startsWith('kam_step'), bed = KAM_FLOOR + p.floor - 0.14;
    cells(REACH, (i, _x, _z, u, v) => {
      const du = u - p.u, dv = v - p.v, lx = du * c - dv * s, lz = du * s + dv * c;
      if (Math.abs(lx) > p.w / 2 + 1.45 || Math.abs(lz) > p.d / 2 + 1.45 || (stepped && lz > p.d / 2 - 3.9)) return;
      H[i] = Math.min(H[i], bed);
    });
  }

  // 2. the road through it: the old street's stretch of its line bent (both its ends where they were)
  const road = sq.roads.find((r) => { let n = 0; for (let k = 0; k * 3 < r.points.length; k++) if (inside(r.points, k)) n++; return n > 20; });
  if (first < 0 || !road) throw new Error('Kamenka: the old town is not where it was');
  const old = road.points, count = old.length / 3, pts: number[] = [];
  let from = 0;
  while (!inside(old, from)) from++;
  let to = count - 1;
  while (!inside(old, to)) to--;
  for (let k = 0; k <= from; k++) pts.push(old[k * 3], old[k * 3 + 1], old[k * 3 + 2]);
  for (const [u, v] of LOWER.slice(1, -1)) { const [x, z] = kamToWorld(u, v); if (v > -78.5) pts.push(x, heightAt(H, x, z) + 0.08, z); }
  for (let k = to; k < count; k++) pts.push(old[k * 3], old[k * 3 + 1], old[k * 3 + 2]);
  road.points = new Float32Array(pts);
  // (how far each spot is from it: the old street's forgotten, the hospital's drive, which was nearer than that, kept)
  cells(REACH, (i, _x, _z, u, v) => {
    if (v < -80 || v > 92 || Math.abs(u) > 34) return;
    const d = Math.abs(onLower(u, v).d);
    sq.roadDist[i] = sq.roadDist[i] < Math.abs(u) - 0.4 && u > 5 ? Math.min(d, sq.roadDist[i]) : d;
  });

  // 3. the houses
  let k = 0;
  const all: BuildingPlot[] = [];
  for (let n = first; k < IN_PLACE; n++) if (!STAYS.includes(buildings[n].id)) all.push((buildings[n] = placedPlot(KAM_PLOTS[k++], n, KAM_FLOOR) as BuildingPlot));
  const rest = KAM_PLOTS.slice(IN_PLACE).map((p, n) => placedPlot(p, 1000 + n, KAM_FLOOR) as BuildingPlot);
  all.push(...rest);
  const built = (u: number, v: number) => KAM_PLOTS.reduce((d, p) => { const c = Math.cos(p.turn), s = Math.sin(p.turn), du = u - p.u, dv = v - p.v; return Math.min(d, Math.hypot(Math.max(0, Math.abs(du * c - dv * s) - p.w / 2), Math.max(0, Math.abs(du * s + dv * c) - p.d / 2))); }, 1e9);

  // 4. what grew and lay there: on the ground as it is now, or out of the way (told by its number, so shrunk to nothing and never off the list)
  for (const list of [sq.trees, sq.rocks, sq.props]) for (const t of list) {
    const [u, v] = kamToTown(t.x, t.z);
    if (Math.abs(u) > 115 || Math.abs(v) > 100) continue;
    const g = list === sq.trees ? 1 : 0, up = onUpper(u, v);
    const gone = built(u, v) < 2 + g || Math.abs(onLower(u, v).d) < 5 + g || Math.abs(up.d) < 4.6 + g || PAVED.some((p) => off(p.poly, u, v) < 1 + g) || [...MASSES, ...STEPS].some((m) => u > Math.min(m.u0, m.u1) - 1.5 && u < Math.max(m.u0, m.u1) + 1.5 && v > m.v0 - 1.5 && v < m.v1 + 1.5);
    if (gone && shaped(u, v) > 0) t.scale = 0.01;
    t.y += heightAt(H, t.x, t.z) - heightAt(before, t.x, t.z);
  }

  // 5. and it is painted: by the map's own rule, and then as a town's ground is worn
  buildings.push(...rest);
  cells(REACH, (i, x, z, u, v) => {
    if (shaped(u, v) <= 0 && Math.abs(H[i] - before[i]) < 1e-4) return;
    sq.paint(i % N, Math.floor(i / N));
    if (sq.surface) sq.surface[i] = H[i];
    const up = Math.abs(onUpper(u, v).d), wall = built(u, v), rough = 0.6 * sq.noise.noise(x * 0.23, z * 0.23);
    let bare = 1 - smoothstep(UPPER_HALF + UPPER_WALK + rough, UPPER_HALF + UPPER_WALK + 1.6 + rough, up);
    for (const p of PAVED) bare = Math.max(bare, 1 - smoothstep(0.3, 1.8, off(p.poly, u, v) + rough));
    // (trodden along the walls and, in patches, farther out; the houses' yards more than the gardens on the hill)
    const worn = 0.5 + 0.5 * sq.noise.noise(x * 0.09 + 11, z * 0.09);
    bare = Math.max(bare, (1 - smoothstep(0.8, 2.8, wall)) * 0.9, (1 - smoothstep(3, 13, wall)) * 0.8 * smoothstep(0.38, 0.72, worn));
    if (u < -13 && u > -21 && v > SCARP.from - 4 && v < SCARP.to + 1) bare = 1;
    bare = clamp(bare, 0, 1);
    if (bare > 0) for (let ch = 0; ch < 4; ch++) sq.splat[i * 4 + ch] = Math.round(sq.splat[i * 4 + ch] * (1 - bare) + (ch === 3 ? 255 * bare : 0));
    sq.grass[i] = Math.round(sq.grass[i] * (1 - 0.92 * bare) * smoothstep(0.5, 1.7, wall));
  });
  buildings.length -= rest.length;
  return rest;
}

/** The rest of the houses, the trees and what stands in its streets, after everything else on the map (`at`: the ground as it is in the end) */
export function restOfKamenka(rest: BuildingPlot[], world: { buildings: BuildingPlot[]; trees: Instance[]; props: Instance[] }, at: (x: number, z: number) => number) {
  // (not in the towns' own numbers: a plot is told apart by its id, and these are `kam_<house>_<n>`)
  world.buildings.push(...rest);
  for (const [kind, u, v, scale] of KAM_TREES) { const [x, z] = kamToWorld(u, v); world.trees.push({ kind, x, y: at(x, z), z, rot: (u * 7 + v * 3) % 6.28, scale }); }
  for (const t of kamThings()) {
    const [x, z] = kamToWorld(t.u, t.v);
    world.props.push({ kind: t.kind, x, y: (t.y === undefined ? at(x, z) : KAM_FLOOR + t.y) + (t.up ?? 0), z, rot: KAM.rot + t.turn, scale: t.scale ?? 1, later: true, ...(t.far ? { far: t.far } : {}) });
  }
}
