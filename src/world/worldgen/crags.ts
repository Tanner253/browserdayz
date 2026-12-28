// The bare tops of the eastern mountain broken into ridges and gullies (2026-12-28). They were smooth heaps of a hundred
// metres, and stood like wax over the first village anybody sees. Carved last of all, and only where nothing is: a tree,
// a rock, a thing, a house, a road or a way within reach keeps the ground it was seated on, to the centimetre, so nothing
// of the map moves for it and no dice of its making are thrown differently.
import { clamp, smoothstep } from '../../core/noise';
import { CELL, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0 } from './places';

const dice = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
/** the four corners last asked for, size by size: the next point of the ground is nearly always between the same four */
const LAST = new Float64Array(16 * 6).fill(NaN);
/**
 * Mountains, 0 to about 1. Ridged noise by itself made a row of teeth of one size (the first of these, that same day). Here
 * the coarse rises are folded to a crest, and each finer lot is held back where the ground is steep already, as running
 * water does it: long clean flanks, sharp crests, and the small stuff only on the tops and in the valley floors.
 * @param size how broad the greatest of them is, metres @param fine how many sizes, each half the last
 */
function eroded(x: number, z: number, size: number, fine: number): number {
  let px = x / size + 3.7, pz = z / size - 8.2, sum = 0, amp = 0.6, sx = 0, sz = 0;
  for (let o = 0; o < fine; o++) {
    const i = Math.floor(px), j = Math.floor(pz), u = px - i, v = pz - j;
    const ux = u * u * u * (u * (u * 6 - 15) + 10), vz = v * v * v * (v * (v * 6 - 15) + 10), du = 30 * u * u * (u * (u - 2) + 1), dv = 30 * v * v * (v * (v - 2) + 1);
    const k = o * 6;
    if (LAST[k] !== i || LAST[k + 1] !== j) (LAST[k] = i), (LAST[k + 1] = j), (LAST[k + 2] = dice(i, j)), (LAST[k + 3] = dice(i + 1, j)), (LAST[k + 4] = dice(i, j + 1)), (LAST[k + 5] = dice(i + 1, j + 1));
    const a = LAST[k + 2], b = LAST[k + 3], c = LAST[k + 4], e = a - b - c + LAST[k + 5];
    let n = a + (b - a) * ux + (c - a) * vz + e * ux * vz, nx = du * (b - a + e * vz), nz = dv * (c - a + e * ux);
    if (o < 4) { const side = n > 0.5 ? -2 : 2; n = 1 - Math.abs(2 * n - 1); nx *= side; nz *= side; }
    // (its own slope counts against the next, not against itself: else every flat spot of the coarsest stood up as a dome)
    sum += (amp * n) / (1 + sx * sx + sz * sz);
    sx += nx * 0.2; sz += nz * 0.2;
    amp *= 0.53;
    // (turned a little each time, so that no grain of the net shows)
    const qx = 1.6 * px - 1.2 * pz; pz = 1.2 * px + 1.6 * pz; px = qx;
  }
  return sum;
}
/**
 * Ridges and gullies about a level of 0, some -0.7 to 1.2: what a place's crags are, wherever it is (beyond.ts goes on with them)
 * @param fine how many sizes of ridge: five are as fine as the ground's own net can show
 */
export const cragged = (x: number, z: number, fine = 5) => (eroded(x, z, 210, fine) - 0.8) * 2.4;
/** the range past the map's edge (beyond.ts) */
export const massif = (x: number, z: number) => eroded(x, z, 900, 6);
/** how much of them a height has: none under the snow's edge, all of them on the tops */
export const cragHeight = (h: number) => smoothstep(125, 195, h);
export const CRAG = { high: 46, from: 520, near: 7, far: 85 };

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
