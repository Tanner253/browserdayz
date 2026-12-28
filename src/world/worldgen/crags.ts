// The bare tops of the eastern mountain broken into ridges and gullies (2026-12-28). They were smooth heaps of a hundred
// metres, and stood like wax over the first village anybody sees. Carved last of all, and only where nothing is: a tree,
// a rock, a thing, a house, a road or a way within reach keeps the ground it was seated on, to the centimetre, so nothing
// of the map moves for it and no dice of its making are thrown differently.
import { Simplex, clamp, smoothstep } from '../../core/noise';
import { CELL, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0 } from './places';

const teeth = new Simplex(4409);

/**
 * Ridges and gullies about a level of 0, some -0.7 to 1.2: what a place's crags are, wherever it is (beyond.ts goes on with them)
 * @param fine how many sizes of ridge, each half the last, from 175 m: five are as fine as the ground's own net can show
 */
export function cragged(x: number, z: number, fine = 5): number {
  const wx = x + 22 * teeth.noise(x / 150, z / 150 + 9), wz = z + 22 * teeth.noise(x / 150 + 31, z / 150);
  let sum = 0, a = 1, f = 1 / 175, w = 1;
  // (each finer lot of ridges only on the flanks of the coarser: gullies stay smooth where their scree lies)
  for (let o = 0; o < fine; o++) {
    const n = 1 - Math.abs(teeth.noise(wx * f, wz * f + o * 17)), v = n * n * w;
    sum += v * a;
    w = Math.min(1, v * 1.8);
    a *= 0.52;
    f *= 2.07;
  }
  return sum - 0.68;
}
/** how much of them a height has: none under the snow's edge, all of them on the tops */
export const cragHeight = (h: number) => smoothstep(125, 195, h);
export const CRAG = { high: 46, from: 520, near: 7, far: 34 };

/** @param stood everything that stands on the ground, and points along every way: x and z of each, and how far round it nothing is touched besides */
export function carveCrags(w: { heights: Float32Array; surface: Float32Array; splat: Uint8Array }, stood: Iterable<readonly [number, number, number]>) {
  const i0 = Math.round((CRAG.from - WORLD_X0) / CELL), NX = WORLD_NX - i0, free = new Float32Array(NX * WORLD_NZ).fill(CRAG.far);
  for (const [x, z, more] of stood) {
    if (x < CRAG.from - CRAG.far - more) continue;
    const r = CRAG.far + more, ci = (x - WORLD_X0) / CELL - i0, cj = (z - WORLD_Z0) / CELL, k = r / CELL;
    for (let j = Math.max(0, Math.ceil(cj - k)); j <= Math.min(WORLD_NZ - 1, cj + k); j++) for (let i = Math.max(0, Math.ceil(ci - k)); i <= Math.min(NX - 1, ci + k); i++) {
      const d = Math.hypot(i - ci, j - cj) * CELL - more, o = j * NX + i;
      if (d < free[o]) free[o] = d;
    }
  }
  let most = 0;
  for (let j = 0; j < WORLD_NZ; j++) for (let i = 0; i < NX; i++) {
    const o = j * WORLD_NX + i + i0, h = w.heights[o], much = cragHeight(h) * smoothstep(CRAG.near, CRAG.far, free[j * NX + i]) * smoothstep(0, 60, i * CELL);
    if (much <= 0) continue;
    const up = much * CRAG.high * cragged(WORLD_X0 + (i + i0) * CELL, WORLD_Z0 + j * CELL);
    w.heights[o] = h + up;
    if (w.surface !== w.heights) w.surface[o] += up;
    most = Math.max(most, Math.abs(up));
    // (and bare rock: no grass is painted on a crag)
    const rock = clamp(much * 1.6, 0, 1);
    for (let q = 0; q < 4; q++) w.splat[o * 4 + q] = Math.round(w.splat[o * 4 + q] * (1 - rock) + (q === 2 ? 255 : 0) * rock);
  }
  return most;
}
