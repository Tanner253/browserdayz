// PRIOZERNY's ground as the world's net has it (src/sim/priozerny-ground.ts says what it is): the land shaped to its
// levels, plots and streets; what is paved, worn and grown over; and where nothing of the wild is planted. Called from
// west.ts, a line each.

import { type Simplex, clamp, smoothstep } from '../../core/noise';
import { PAVED, RETAIN, cityPlots } from '../../sim/priozerny';
import { LAKE, LEVELS, PRIOZERNY, STEPS, STREETS, STREET_LINES, cityGround, off, streetAt } from '../../sim/priozerny-ground';
import { BUILDING_FOOTPRINT } from './layout';
import { CELL } from './places';
import type { World } from './types';

interface Net { x0: number; z0: number; nx: number; nz: number }

/** every sample of the net the city's ground reaches to */
function each(net: Net, f: (i: number, x: number, z: number) => void) {
  const X = PRIOZERNY.x, Z = PRIOZERNY.z, [hx, hz] = PRIOZERNY.pad, m = 24;
  for (let iz = Math.max(0, Math.floor((Z - hz - m - net.z0) / CELL)); iz <= Math.min(net.nz - 1, Math.ceil((Z + hz + m - net.z0) / CELL)); iz++)
    for (let ix = Math.max(0, Math.floor((X - hx - m - net.x0) / CELL)); ix <= Math.min(net.nx - 1, Math.ceil((X + hx + m - net.x0) / CELL)); ix++) f(iz * net.nx + ix, net.x0 + ix * CELL, net.z0 + iz * CELL);
}

/** the hill east of the towers, over the lower town: where from, where to */
const HILL = { x: [-1062, -984], z: [-345, -226] } as const;
/**
 * That hill made one slope: two steps of the valley's side, two metres high and as straight as a kerb, ran down it from
 * end to end (the owner's note, 2026-12-28: "this looks weird terrain"). Each spot is brought toward its neighbours', but
 * for those a cliff's height off, so the crag over the lower town keeps its edge.
 */
function easeHill(H: Float32Array, net: Net) {
  const i0 = Math.ceil((HILL.x[0] - net.x0) / CELL), i1 = Math.floor((HILL.x[1] - net.x0) / CELL), k0 = Math.ceil((HILL.z[0] - net.z0) / CELL), k1 = Math.floor((HILL.z[1] - net.z0) / CELL), w = i1 - i0 + 1, d = k1 - k0 + 1;
  if (i0 < 1 || k0 < 1 || i1 > net.nx - 2 || k1 > net.nz - 2) return;
  let from = new Float32Array(w * d), to = new Float32Array(w * d);
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) from[k * w + i] = H[(k0 + k) * net.nx + i0 + i];
  for (let pass = 0; pass < 60; pass++) {
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
      const me = from[k * w + i], edge = Math.min(i, k, w - 1 - i, d - 1 - k) * CELL;
      let sum = 0, n = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (i + a < 0 || i + a >= w || k + b < 0 || k + b >= d) continue;
        const it = from[(k + b) * w + i + a];
        if (Math.abs(it - me) < 3.5) (sum += it), n++;
      }
      to[k * w + i] = n ? me + (sum / n - me) * 0.7 * smoothstep(0, 12, edge) : me;
    }
    [from, to] = [to, from];
  }
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) H[(k0 + k) * net.nx + i0 + i] = from[k * w + i];
}

/** the land shaped under it: but where the main road's bed is (`gap`: how far each sample is outside a road's edge) the road's, eased into the city's over five metres; nor in the lake */
export function shapeCity(H: Float32Array, net: Net, gap: Float32Array, lake: [number, number][]) {
  const plots = cityPlots(BUILDING_FOOTPRINT);
  easeHill(H, net);
  each(net, (i, x, z) => {
    const g = gap[i];
    if (g < 1 || off(lake, x, z) <= 0) return;
    let y = cityGround(x, z, H[i], plots);
    // (between a street and a wall that holds its bank the ground is no higher than the street: a mound of the old hill
    // came up through the walk there, the owner's note, 2026-12-28)
    const s = y > 0 ? streetAt(x, z, 8) : null;
    if (s && y > s.y + 0.03 && RETAIN.some((r) => off([...r.line, ...r.line.slice(1, -1).reverse()], x, z) < r.walk + 1)) y = s.y + 0.03;
    H[i] += (y - H[i]) * smoothstep(1, 6, g);
  });
}

/** the strip the embankment is laid on (LEVELS) */
const SHELF = LEVELS.find((l) => l.ease === 3)!.poly;
const PLOTS = () => cityPlots(BUILDING_FOOTPRINT);
let plots: ReturnType<typeof PLOTS> | null = null;
/** how far a spot is from what is built, paved or levelled here: the city has no pad, and the woods come up to its yards */
function room(x: number, z: number) {
  if (Math.abs(x - PRIOZERNY.x) > PRIOZERNY.pad[0] + 30 || Math.abs(z - PRIOZERNY.z) > PRIOZERNY.pad[1] + 30) return 60;
  let d = 60;
  for (const p of (plots ??= PLOTS())) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue;
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    d = Math.min(d, Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p.hw), Math.max(0, Math.abs(dx * s + dz * c) - p.hd)));
  }
  const st = streetAt(x, z, 14);
  if (st) d = Math.min(d, Math.max(0, st.d - (STREETS[st.k].walk ? 2.4 : 0)));
  for (const f of STEPS) d = Math.min(d, Math.max(0, Math.hypot(x - (f.foot[0] + f.head[0]) / 2, z - (f.foot[1] + f.head[1]) / 2) - Math.hypot(f.head[0] - f.foot[0], f.head[1] - f.foot[1]) / 2 - f.w / 2));
  for (const l of LEVELS) if (l.y > 7.6 || l.poly[0][0] > -1045) d = Math.min(d, off(l.poly, x, z));
  return d;
}
/** as `offPad` tells it for a town with a pad (which keeps what is wild 12 m off): here five metres from anything */
export const cityOff = (x: number, z: number) => Math.max(0, room(x, z) + 7);

/** the asphalt of its streets, laid on the ground as it is */
export const cityRoads = (H: (x: number, z: number) => number): World['roads'] => STREETS.filter((s) => !s.earth).map((s) => {
  const line = STREET_LINES[STREETS.indexOf(s)], points = new Float32Array(line.length * 3);
  line.forEach(([x, z], k) => points.set([x, H(x, z), z], k * 3));
  return { points, width: s.w, side: true };
});

/**
 * How its ground is worn: no blade within a step of a wall; gravel under the streets and what is paved; the yards'
 * grass trodden in patches; the earth lane its two ruts.
 */
export function paintCity(splat: Uint8Array, grass: Uint8Array, net: Net, noise: Simplex, sands: Uint8Array, heights: Float32Array) {
  const all = (plots ??= PLOTS());
  each(net, (i, x, z) => {
    let bare = 0, keep = 1;
    const st = streetAt(x, z, 8);
    if (st) {
      const s = STREETS[st.k], edge = (s.walk ? 2.3 : 0.5) + 0.7 * noise.noise(x * 0.23, z * 0.23);
      if (s.earth) bare = Math.max(bare, 0.95 - 0.45 * (1 - smoothstep(0, 0.9, Math.abs(st.d + s.w / 2)) ) - smoothstep(-0.4, 0.8, st.d));
      else bare = Math.max(bare, 1 - smoothstep(edge, edge + 1.4, st.d));
      keep = Math.min(keep, smoothstep(edge - 0.3, edge + 1.2, st.d));
    }
    for (const p of PAVED) {
      const d = off(p.poly, x, z);
      if (d < 2) { bare = Math.max(bare, 1 - smoothstep(0.2, 1.8, d)); keep = Math.min(keep, smoothstep(0.4, 1.8, d)); }
    }
    let wall = 60;
    for (const p of all) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue;
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      wall = Math.min(wall, Math.max(Math.abs(dx * c - dz * s) - p.hw, Math.abs(dx * s + dz * c) - p.hd));
    }
    if (wall < 12) {
      // (trodden about the doors and along the walls, in patches farther out)
      const worn = 0.5 + 0.5 * noise.noise(x * 0.09 + 11, z * 0.09);
      bare = Math.max(bare, (1 - smoothstep(0.8, 2.6, wall)) * 0.85, (1 - smoothstep(3, 12, wall)) * 0.75 * smoothstep(0.45, 0.8, worn));
      keep = Math.min(keep, smoothstep(1.4, 2.6, wall));
    }
    // (the town's beach, south of the embankment: raked sand once, the grass coming in from the land side)
    if (x > -1174 && x < -1134 && z > -150 && z < -122) {
      const sand = smoothstep(-1137, -1143, x) * smoothstep(-124.5, -130, z + 2.2 * noise.noise(x * 0.16, z * 0.16 + 9)) * smoothstep(-1173, -1168, x);
      bare = Math.max(bare, sand); keep = Math.min(keep, 1 - sand);
      // (the west coast's own sand, dry and at the water wet: World.sand)
      if (sand > 0) {
        const wet = 1 - smoothstep(LAKE + 0.03, LAKE + 0.2, heights[i]);
        sands.set([sand, sand * (1 - wet), sand * wet, 0].map((v) => Math.round(v * 255)), i * 4);
      }
    }
    bare = clamp(bare, 0, 1);
    // (the lawn between the embankment and its houses: the lake's shore had been sand up to where they stand)
    if (bare < 1 && x > -1135 && x < -1110 && z < -140 && z > -262 && off(SHELF, x, z) <= 2) {
      const green = 0.92 - 0.5 * smoothstep(0.25, 0.7, noise.noise(x * 0.12, z * 0.12 + 40));
      for (let ch = 0; ch < 4; ch++) splat[i * 4 + ch] = Math.round(splat[i * 4 + ch] * (1 - green) + (ch === 0 ? 255 * green : 0));
      grass[i] = Math.max(grass[i], Math.round(170 * green));
    }
    if (bare > 0) for (let ch = 0; ch < 4; ch++) splat[i * 4 + ch] = Math.round(splat[i * 4 + ch] * (1 - bare) + (ch === 3 ? 255 * bare : 0));
    if (bare > 0 || keep < 1) grass[i] = Math.round(grass[i] * keep * (1 - 0.85 * bare));
  });
}
