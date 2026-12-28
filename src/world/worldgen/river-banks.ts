// THE RIVER'S BANKS THROUGH DRY COUNTRY. They had been the valley's meadow, painted up to eighteen metres either side of
// the water: a lawn with a hard edge laid on red sand. A river in a desert has no lawn. From the water out: sand dark
// with wet, no wider than the water reaches; bars of gravel where it dropped them; reeds in clumps with their feet in
// it, their litter dark under them; past that a tussock here and there, gone to straw; then the country's own sand.
// Nothing runs along at one distance: every edge is broken by noise of its own, and the wet goes by how high the
// ground stands over the water as well as how far off it is.
//
// Only where the land is desert (`land`), so the green valley's banks are as they were; and only paint and grass: not a
// sample of the ground moves. Laid after the west's paint and before the roads' verges and the towns' lanes.

import { Simplex, clamp, lerp, smoothstep } from '../../core/noise';
import { CELL, WORLD_SEED } from './places';
import type { Reeds } from './types';
import type { Net } from './west-relief';

/** how far out the banks' own paint goes (m): past it the desert's */
const REACH = 24;
/** the river's reeds are mapped over the canyon and its two mouths, a metre a point; past them the river runs in the open sand, too far from anywhere to be stood by */
const BED = { x0: -2560, x1: -1690, z0: -600, z1: -330 };

type River = [number, number, number, number][];

/** how far each sample near the river is from its water's edge (m, under nought in it), and how high the water stands there */
function near(river: River, net: Net) {
  const off = new Map<number, [number, number]>();
  for (let k = 0; k + 1 < river.length; k++) {
    const [ax, az, ay, aw] = river[k], [bx, bz, by, bw] = river[k + 1], ex = bx - ax, ez = bz - az, len2 = ex * ex + ez * ez || 1, r = REACH + 6;
    const ix0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - net.x0) / CELL)), ix1 = Math.min(net.nx - 1, Math.ceil((Math.max(ax, bx) + r - net.x0) / CELL));
    const iz0 = Math.max(0, Math.floor((Math.min(az, bz) - r - net.z0) / CELL)), iz1 = Math.min(net.nz - 1, Math.ceil((Math.max(az, bz) + r - net.z0) / CELL));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const x = net.x0 + ix * CELL, z = net.z0 + iz * CELL, t = clamp(((x - ax) * ex + (z - az) * ez) / len2, 0, 1), d = Math.hypot(x - ax - ex * t, z - az - ez * t) - lerp(aw, bw, t) / 2, i = iz * net.nx + ix;
      const was = off.get(i);
      if (d < REACH && (!was || d < was[0])) off.set(i, [d, lerp(ay, by, t)]);
    }
  }
  return off;
}

/**
 * The banks painted into `splat`, `grass` and `sands`, and where the reeds stand.
 * @param land how much of each sample is desert, 0 to 255, the river left out of it
 */
export function layBanks(river: River, net: Net, land: Uint8Array, H: Float32Array, splat: Uint8Array, grass: Uint8Array, sands: Uint8Array): Reeds {
  const a = new Simplex(WORLD_SEED + 2207), b = new Simplex(WORLD_SEED + 2213);
  /** clumps of reeds eight to twenty metres long with open bank between them */
  const clump = (x: number, z: number) => smoothstep(0.02, 0.3, a.noise(x * 0.047, z * 0.047) + 0.4 * b.noise(x * 0.19, z * 0.19) - 0.06);
  const reedAt = (x: number, z: number, d: number, up: number) => smoothstep(-1.7, -0.7, d) * (1 - smoothstep(1.2, 2.8, d)) * (1 - smoothstep(0.35, 0.8, up)) * clump(x, z);
  const off = near(river, net);
  for (const [i, [d0, level]] of off) {
    const L = smoothstep(0.35, 0.85, land[i] / 255);
    if (L <= 0) continue;
    const x = net.x0 + (i % net.nx) * CELL, z = net.z0 + Math.floor(i / net.nx) * CELL;
    const fine = b.noise(x * 0.27 + 5, z * 0.27), wide = a.noise(x * 0.07 - 9, z * 0.07), d = d0 + 1.7 * wide + 0.8 * fine, up = H[i] - level;
    const face = splat[i * 4 + 2] / 255, wet = d0 < 0.3 ? 1 : (1 - smoothstep(0.2, 0.75, up + 0.15 * fine)) * (1 - smoothstep(2, 5.5, d));
    const reed = reedAt(x, z, d0, up);
    // (bars of gravel, thrown up a stride or two from the water and thinning out over the flat)
    const bar = smoothstep(-0.05, 0.4, a.noise(x * 0.055 + 31, z * 0.055 + 3) + 0.35 * fine) * smoothstep(-0.5, 1.2, d) * (1 - smoothstep(5, 13, d));
    // (tussocks: in patches, thickest a few metres off the water where their roots still find it)
    const tuft = smoothstep(0.15, 0.55, b.noise(x * 0.09 - 21, z * 0.09 + 14) + 0.3 * fine) * smoothstep(0.8, 3, d) * (1 - smoothstep(7, 14, d)) * (1 - face);
    const litter = clamp(0.8 * reed + 0.34 * tuft, 0, 0.8), rock = Math.max(face, 0.8 * bar * (1 - litter)), bare = Math.max(0, 1 - rock - litter);
    const sum = rock + litter + bare, to = [0, litter / sum, rock / sum, bare / sum];
    for (let ch = 0; ch < 4; ch++) splat[i * 4 + ch] = Math.round(lerp(splat[i * 4 + ch], 255 * to[ch], L));
    grass[i] = Math.round(lerp(grass[i], d0 < 0 ? 0 : 120 * tuft * (1 - wet) + 70 * reed, L));
    const o = i * 4, mud = sands[o + 3] / 255 * smoothstep(-0.1, 0.35, a.noise(x * 0.04 + 17, z * 0.04 - 6));
    sands[o] = Math.round(lerp(sands[o], 255 * (1 - 0.85 * litter), L));
    sands[o + 1] = Math.round(lerp(sands[o + 1], 0, L));
    sands[o + 2] = Math.round(lerp(sands[o + 2], 255 * wet, L));
    sands[o + 3] = Math.round(lerp(sands[o + 3], 255 * mud * (1 - wet), L));
  }
  // (the reeds themselves a metre a point, from the same rule read between the samples)
  const nx = BED.x1 - BED.x0 + 1, nz = BED.z1 - BED.z0 + 1, data = new Uint8Array(nx * nz);
  const read = (x: number, z: number): [number, number, number] | null => {
    const fx = (x - net.x0) / CELL, fz = (z - net.z0) / CELL, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    let d = 0, up = 0, l = 0;
    for (const [jx, jz, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
      const i = (iz + jz) * net.nx + ix + jx, q = off.get(i);
      if (!q) return null;
      d += q[0] * w; up += (H[i] - q[1]) * w; l += (land[i] / 255) * w;
    }
    return [d, up, l];
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = BED.x0 + i, z = BED.z0 + j, q = read(x, z);
    if (q && q[0] < 4) data[j * nx + i] = Math.round(255 * reedAt(x, z, q[0], q[1]) * smoothstep(0.4, 0.8, q[2]));
  }
  return { x0: BED.x0, z0: BED.z0, cell: 1, nx, nz, data };
}
