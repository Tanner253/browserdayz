// The stones of the valley's running water: cobbles in drifts along both its edges and in its shallows, half sunk;
// bigger ones where it slides, so that it goes down among rock; great worn boulders about the plunge pool. By their
// own numbers and no chance, off the water itself: the same stones for everybody.

import { CROSSINGS, FALL, WAYS, waySide } from '../../sim/valley';
import type { River } from '../../sim/water';
import { onLine } from '../worldgen/valley';
import type { FieldPiece } from '../rock-field';

const hash = (x: number, z: number, k: number) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
/** how tall each stands for a metre of it, and how often it is taken: the grey and the white more than the red */
const COBBLES: [id: string, tall: number, share: number][] = [['river_stone_e', 0.66, 0.36], ['river_stone_c', 0.53, 0.28], ['river_stone_b', 0.52, 0.24], ['river_stone_a', 0.47, 0.12]];
/** and past a seat's size, boulders: worn, but cornered yet (metres long, metres tall as they come) */
const BOULDERS: [id: string, long: number, tall: number][] = [['namaqualand_boulder_04', 2.6, 1.9], ['namaqualand_boulder_05', 1.36, 0.54]];
const pick = (h: number) => { let q = h; for (const c of COBBLES) if ((q -= c[2]) <= 0) return c; return COBBLES[0]; };

export function brookStones(ground: (x: number, z: number) => number, rivers: River[]): FieldPiece[] {
  const out: FieldPiece[] = [], way = (x: number, z: number, d: number) => CROSSINGS.some(({ a, b }) => onLine([a, b], x, z).d < d + 0.75) || WAYS.some((w) => onLine(w.line, x, z).d < waySide * 0.6 + d);
  /** one laid down: `size` metres long, `sunk` the share of its height that is under the ground */
  const lay = (x: number, z: number, size: number, sunk: number, h: (k: number) => number) => {
    if (way(x, z, size * 0.5)) return;
    const big = size > 0.95 ? BOULDERS[h(20) > 0.5 ? 1 : 0] : null, [id, tall] = big ? [big[0], big[2] / big[1]] : pick(h(20));
    out.push({ id, at: [x, ground(x, z) - tall * size * sunk, z], turn: h(21) * 6.283, tilt: [0.7 * (h(22) - 0.5), 0.7 * (h(23) - 0.5)], scale: big ? size / big[1] : size, ...(size < 0.55 ? { small: true } : {}) });
  };
  for (const [n, river] of rivers.entries()) for (let k = 0; k + 1 < river.pts.length; k++) {
    const [x0, z0, y0, w] = river.pts[k], [x1, z1, y1] = river.pts[k + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, drop = Math.min(1, (y0 - y1) / L), nx = (z0 - z1) / L, nz = (x1 - x0) / L;
    // (in drifts: a stretch thick with them, a stretch with next to none)
    const drift = 0.5 + 0.5 * Math.sin(k * 0.55 + n * 2) * Math.sin(k * 0.21 + 1.3);
    for (let j = 0; j < 17; j++) {
      const h = (i: number) => hash(k * 17 + j, n * 13 + 1, 40 + i), mid = j > 14;
      if (h(0) > (mid ? 0.1 + 0.6 * drop : 0.14 + 0.5 * drift + 0.4 * drop)) continue;
      // (most a hand or two long, one in ten a seat: the bigger where the water throws them)
      const size = mid ? 0.55 + 0.75 * h(1) * (0.5 + drop) : 0.18 + 0.34 * h(1) ** 1.3 + (h(2) > 0.9 - 0.22 * drop ? 0.35 + 0.8 * h(3) * (0.4 + drop) : 0);
      const o = mid ? (h(4) - 0.5) * w * 0.75 : (j % 2 ? 1 : -1) * (w / 2 - 0.45 + 1.35 * h(4) ** 1.5), t = h(5);
      lay(x0 + (x1 - x0) * t + nx * o, z0 + (z1 - z0) * t + nz * o, size, mid ? 0.2 : size < 0.55 ? 0.22 + 0.2 * h(6) : 0.4 + 0.15 * h(6), h);
    }
  }
  // (about the pool: boulders its flood has worn, cobbles between them; none on the way in or up)
  for (let k = 0; k < 190; k++) {
    const h = (i: number) => hash(k, 3, 60 + i), a = h(1) * 6.283, r = FALL.r - 1.2 + 7 * h(2) ** 1.5, x = FALL.x + Math.sin(a) * r, z = FALL.z + Math.cos(a) * r * (Math.cos(a) > 0 ? 0.85 : 1.25);
    const steep = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
    if (steep > 1 || onLine(FALL.climb, x, z).d < 1.7 || rivers.some((q) => onLine(q.pts, x, z).d < 1.1)) continue;
    lay(x, z, h(3) > 0.76 ? 1 + 1.2 * h(4) : 0.2 + 0.5 * h(4) ** 1.4, h(3) > 0.76 ? 0.42 : 0.28, h);
  }
  return out;
}
