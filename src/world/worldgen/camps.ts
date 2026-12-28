// THE CAMPS' GROUND (src/sim/camps.ts): the army camp's trenches dug and their spoil thrown up along one side, the level
// its helicopters' mat lies on, the track worn in past the gate and round the fire. As the valley's is (valley.ts): one
// call shapes, one paints, one says what grows no more; nothing is taken off a list.

import { Simplex, lerp, smoothstep } from '../../core/noise';
import { ARMY } from '../../sim/camps';
import { DOLINA_YARDS, GARDENS } from '../../sim/dolina';
import { WORLD_SEED } from './places';
import { around, brush, level, onLine, walk } from './valley';
import type { Net } from './west-relief';

const n1 = new Simplex(WORLD_SEED + 961), n2 = new Simplex(WORLD_SEED + 962);
type P = [number, number];
const BOX = { x0: -300, x1: -190, z0: -75, z1: 75 };
/** in the army's camp, or the very middle of the village its yards are laid from: neither has a pad of its own */
export const inCamps = (x: number, z: number) => (x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1) || (x === DOLINA_YARDS.x && z === DOLINA_YARDS.z);
const track = [...walk(ARMY.track, 2), ...walk(ARMY.loop, 2)] as P[];

export function shapeCamps(H: Float32Array, net: Net) {
  const M = ARMY.mat;
  level(H, net, M.x, M.z, M.r * 0.72, M.r * 0.72, M.y, M.out + 2.4, M.rot);
  for (const T of ARMY.trenches) {
    const long = T.line.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - T.line[k][0], p[1] - T.line[k][1]), 0);
    brush(H, net, around(T.line, 7), (x, z, h) => {
      const o = onLine(T.line, x, z), side = o.side * T.out;
      if (o.d > 6) return h;
      // (in at either end by a slope one walks down; the floor trodden uneven)
      const end = smoothstep(0, 3.2, Math.min(o.along, long - o.along)), dug = (1 - smoothstep(ARMY.floor, ARMY.half, o.d)) * ARMY.deep * end * (1 + 0.1 * n1.noise(x * 0.4, z * 0.4));
      // (what was dug out of it: a bank along the side it looks out on, a little of it on the other)
      const bank = smoothstep(1.7, 2.6, o.d) * (1 - smoothstep(3, 5.6, o.d)) * (side > 0 ? 0.55 : 0.16) * lerp(0.4, 1, end) * (0.85 + 0.35 * n2.noise(x * 0.3, z * 0.3));
      return h - dug + bank;
    });
  }
}

export function paintCamps(H: Float32Array, net: Net, splat: Uint8Array, grass: Uint8Array) {
  const put = (i: number, k: number, by: number) => {
    if (by <= 0) return;
    for (let c = 0; c < 4; c++) splat[i * 4 + c] = Math.round(splat[i * 4 + c] * (1 - by) + (c === k ? 255 * by : 0));
    grass[i] = Math.round(grass[i] * (1 - by));
  };
  // (the track: earth, stones showing where the wheels go; ragged, as nobody keeps it up)
  brush(H, net, around(track, 6), (x, z, h, i) => {
    const o = onLine(track, x, z), w = 1.5 + 0.7 * n1.noise(x * 0.15, z * 0.15) + 0.4 * n2.noise(x * 0.5, z * 0.5), by = 1 - smoothstep(w, w + 1.5, o.d);
    put(i, 1, by * 0.85), put(i, 3, by * (0.45 + 0.35 * n2.noise(x * 0.11, z * 0.11)));
    return h;
  });
  for (const [x0, z0, r] of ARMY.worn) brush(H, net, { x0: x0 - r - 2, x1: x0 + r + 2, z0: z0 - r - 2, z1: z0 + r + 2 }, (x, z, h, i) => {
    put(i, 1, 0.94 * (1 - smoothstep(r * 0.45, r, Math.hypot(x - x0, z - z0) + 1.5 * n1.noise(x * 0.25, z * 0.25))));
    return h;
  });
  // (the village's kitchen gardens: dug earth, weeds coming in from their edges)
  for (const g of GARDENS) brush(H, net, { x0: g.at[0] - 7, x1: g.at[0] + 7, z0: g.at[1] - 7, z1: g.at[1] + 7 }, (x, z, h, i) => {
    const dx = x - g.at[0], dz = z - g.at[1], c = Math.cos(g.rot), s = Math.sin(g.rot);
    const by = 1 - smoothstep(0.1, 1.3, Math.max(Math.abs(dx * c - dz * s) - g.w, Math.abs(dx * s + dz * c) - g.d) + 0.5 * n1.noise(x * 0.4, z * 0.4));
    // (the forest's floor alone reads green from a few steps: earth through it)
    put(i, 1, by * 0.95), put(i, 3, by * 0.6);
    return h;
  });
  // (nothing grows yet where a tent burnt)
  for (const [kind, x0, z0] of ARMY.fallen) if (kind === 'tent_burnt') brush(H, net, { x0: x0 - 8, x1: x0 + 8, z0: z0 - 8, z1: z0 + 8 }, (x, z, h, i) => {
    put(i, 1, 1 - smoothstep(4.4, 6.4, Math.hypot(x - x0, z - z0) + 1.2 * n1.noise(x * 0.3, z * 0.3)));
    return h;
  });
  // (raw earth in the trenches and on their banks)
  for (const T of ARMY.trenches) brush(H, net, around(T.line, 6), (x, z, h, i) => {
    const o = onLine(T.line, x, z), w = (o.side * T.out > 0 ? 4 : 2.6) + 0.9 * n1.noise(x * 0.3, z * 0.3);
    put(i, 1, 0.92 * (1 - smoothstep(w - 0.8, w + 0.9, o.d)));
    return h;
  });
  const M = ARMY.mat;
  brush(H, net, { x0: M.x - 14, x1: M.x + 14, z0: M.z - 14, z1: M.z + 14 }, (x, z, h, i) => {
    put(i, 3, 0.85 * (1 - smoothstep(M.r, M.r + 3.4, Math.hypot(x - M.x, z - M.z) + 1.4 * n1.noise(x * 0.25, z * 0.25))));
    return h;
  });
  for (const line of ARMY.boards) brush(H, net, around(line, 3), (x, z, h, i) => (put(i, 1, 0.7 * (1 - smoothstep(0.7, 1.8, onLine(line, x, z).d))), h));
}

/** Is a spot one of the camps' own, where nothing of the woods may stand (metres more round it)? */
export function takenByCamps(x: number, z: number, more: number): boolean {
  if (!inCamps(x, z)) return false;
  return ARMY.trenches.some((T) => onLine(T.line, x, z).d < 3.8 + more) || Math.hypot(x - ARMY.mat.x, z - ARMY.mat.z) < ARMY.mat.r + 3 + more || onLine(track, x, z).d < 2 + more || ARMY.fallen.some(([, a, b]) => Math.hypot(x - a, z - b) < 5.2 + more) ||
    ARMY.boards.some((l) => onLine(l, x, z).d < 1.2 + more) || ARMY.worn.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + more);
}
