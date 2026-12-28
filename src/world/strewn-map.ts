// How much of what lies strewn over the ground (strewn.ts) stands where: a map of the world two metres to a point, read off
// the ground's own paint. By itself, with nothing of the page in it, so that the ground's worker makes it (ground.worker.ts).
import { RNG, clamp, smoothstep } from '../core/noise';
import { KIND_AT } from './ground';
import { snowAt } from './snow';
import { TRADER_SPOTS, YARD_WORN } from '../sim/camp-place';
import { BUILDING_FOOTPRINT } from './worldgen/layout';
import { CELL, SEA_LEVEL, WORLD_NX as NX, WORLD_NZ as NZ, WORLD_X0 as X0, WORLD_Z0 as Z0, type World } from './worldgen';

/** how much of each lies at every point of the world's net: stones, rocks, bushes, litter; and beside it how red the ground is */
export function densities(world: World, W: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const S = world.splat, out = new Uint8Array(NX * NZ * 4), K = KIND_AT, H = world.heights;
  const w = (k: number, i: number) => W[k >> 2][i * 4 + (k & 3)] / 255;
  // (a slow pattern, so that stones lie in drifts with clean ground between them)
  const net = 24, gx = Math.ceil(NX / net) + 2, gz = Math.ceil(NZ / net) + 2, rng = new RNG(4417), slow = Float32Array.from({ length: gx * gz * 2 }, () => rng.next());
  const drift = (ix: number, iz: number, of: number) => {
    const u = ix / net, v = iz / net, a = Math.floor(u), b = Math.floor(v), s = smoothstep(0, 1, u - a), t = smoothstep(0, 1, v - b), at = (x: number, z: number) => slow[(z * gx + x) * 2 + of];
    return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t;
  };
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const i = iz * NX + ix;
    if (H[i] < SEA_LEVEL + 0.4) continue;
    const red = w(K.dune, i) + w(K.cracked, i) + w(K.canyon, i) + w(K.grit, i), foot = W[4][i * 4 + 2] / 255, d = drift(ix, iz, 0), e = drift(ix, iz, 1);
    // (the world calls sand bare, as it has no grass on it; what is meant here is ground that people have cleared)
    const bare = (S[i * 4 + 3] / 255) * (1 - clamp(red, 0, 1));
    const face = w(K.canyon, i) + w(K.rock, i), stony = w(K.grit, i) + w(K.stony, i), flat = 1 - clamp(face * 1.4, 0, 1);
    const lie = 0.25 + 0.95 * smoothstep(0.3, 0.72, d);
    out[i * 4] = 255 * clamp((stony * 0.95 + w(K.cracked, i) * 0.4 + w(K.dune, i) * 0.42 + w(K.trodden, i) * 0.3 + w(K.beach, i) * 0.05 + foot * 0.3) * lie * flat, 0, 1);
    out[i * 4 + 1] = 255 * clamp((stony * 0.7 + w(K.cracked, i) * 0.14 + w(K.dune, i) * 0.24 + foot * (0.35 + 0.5 * red) + face * 0.12) * lie * (1 - 0.75 * bare), 0, 1);
    out[i * 4 + 2] = 255 * clamp(red * flat * (1 - 0.5 * w(K.cracked, i)) * (0.16 + 0.8 * smoothstep(0.36, 0.74, e) + 0.35 * foot) * (1 - bare), 0, 1);
    out[i * 4 + 3] = 255 * clamp((w(K.needle, i) + w(K.leaf, i) + w(K.earth, i) * 0.6 + w(K.edge, i) * 0.35 + w(K.moss, i) * 0.4) * (0.3 + 0.8 * d), 0, 1);
  }
  // ---- small stones lie about the feet of the great ones they broke from, and scrub in their lee
  for (const t of world.rocks) if (t.kind.startsWith('namaqualand')) {
    const far = 3 + 2.2 * t.scale;
    for (let iz = Math.max(0, Math.floor((t.z - far - Z0) / CELL)); iz <= Math.min(NZ - 1, (t.z + far - Z0) / CELL); iz++) for (let ix = Math.max(0, Math.floor((t.x - far - X0) / CELL)); ix <= Math.min(NX - 1, (t.x + far - X0) / CELL); ix++) {
      const near = 1 - smoothstep(0.25, 1, Math.hypot(X0 + ix * CELL - t.x, Z0 + iz * CELL - t.z) / far), o = (iz * NX + ix) * 4;
      for (const [c, k] of [[0, 235], [1, 200], [2, 120]]) out[o + c] = Math.max(out[o + c], near * k);
    }
  }
  // ---- and none where people have cleared the ground, or built on it
  const none = (x: number, z: number, r: number, soft = 1.2, of = 15) => {
    for (let iz = Math.max(0, Math.floor((z - r - soft - Z0) / CELL)); iz <= Math.min(NZ - 1, Math.ceil((z + r + soft - Z0) / CELL)); iz++)
      for (let ix = Math.max(0, Math.floor((x - r - soft - X0) / CELL)); ix <= Math.min(NX - 1, Math.ceil((x + r + soft - X0) / CELL)); ix++) {
        const k = smoothstep(r, r + soft, Math.hypot(X0 + ix * CELL - x, Z0 + iz * CELL - z));
        for (let c = 0; c < 4; c++) if (of & (1 << c)) out[(iz * NX + ix) * 4 + c] *= k;
      }
  };
  for (const rd of [world.road, ...(world.roads ?? [])]) for (let i = 0; i + 1 < rd.points.length / 3; i++) {
    const ax = rd.points[i * 3], az = rd.points[i * 3 + 2], bx = rd.points[i * 3 + 3], bz = rd.points[i * 3 + 5], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
    for (let k = 0; k < n; k++) none(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, rd.width / 2 + 0.5, 1.6);
  }
  for (const rv of world.water?.rivers ?? []) for (const [x, z, , wide] of rv.pts) none(x, z, wide / 2);
  for (const q of TRADER_SPOTS) none(q.yard[0], q.yard[1], YARD_WORN[0] + 2, 3);
  for (const b of world.buildings) {
    const [bw, bd] = BUILDING_FOOTPRINT[b.type] ?? [8, 8], hw = bw / 2 + 0.7, hd = bd / 2 + 0.7, c = Math.cos(b.rot), s = Math.sin(b.rot), r = Math.hypot(hw, hd) + CELL;
    for (let iz = Math.floor((b.z - r - Z0) / CELL); iz <= (b.z + r - Z0) / CELL; iz++) for (let ix = Math.floor((b.x - r - X0) / CELL); ix <= (b.x + r - X0) / CELL; ix++) {
      if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
      const dx = X0 + ix * CELL - b.x, dz = Z0 + iz * CELL - b.z, lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c);
      if (lx < hw + CELL * 0.7 && lz < hd + CELL * 0.7) out.fill(0, (iz * NX + ix) * 4, (iz * NX + ix) * 4 + 4);
    }
  }
  // ---- (nor under the snow, which lies in the east)
  for (let iz = 0; iz < NZ; iz++) for (let ix = Math.floor((-700 - X0) / CELL); ix < NX; ix++) {
    const i = (iz * NX + ix) * 4;
    if ((out[i] || out[i + 1] || out[i + 3]) && snowAt(world, X0 + ix * CELL, Z0 + iz * CELL)) out.fill(0, i, i + 4);
  }
  return out;
}
