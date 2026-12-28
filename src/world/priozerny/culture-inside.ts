// The House of Culture's inside (2026-12-28): the foyer's columns, the mosaic between the two ways into the hall and
// what was still pasted up; in the hall the curtain of red velvet, its one half drawn back and the other come off its
// rings, under a pelmet in swags. Rooms and furniture are the plan's (public.ts); here is what makes them that house.

import * as THREE from 'three';
import { mark } from './marks';
import { cultureHallPlan } from './public';
import { type Laid, type Stock, die, frame, solidSlab, spot } from './mesher';

/** cloth hung in folds between two places: seen from both sides; `foot(u)`: how high its hem is, u from 0 to 1 */
function hangs(l: Laid, m: THREE.Matrix4, x0: number, x1: number, z: number, top: number, foot: (u: number) => number, fold: number, deep: number) {
  const N = Math.max(8, Math.round((Math.abs(x1 - x0) / fold) * 6)), R = 5;
  const at = (i: number, j: number) => {
    const u = i / N, v = j / R, x = x0 + (x1 - x0) * u, y = top + (foot(u) - top) * v;
    // (gathered at the head, wider at the hem, no two folds as deep)
    return spot(m, x + 0.05 * Math.sin(v * 3 + i), y, z + deep * (0.55 + 0.45 * v) * (0.7 + 0.6 * die(Math.floor(i / 6), 3)) * Math.sin((i / 6) * Math.PI * 2));
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
    const a = at(i, j + 1), b = at(i + 1, j + 1), c = at(i + 1, j), d = at(i, j);
    l.quad(a, b, c, d, i * 0.06, j); l.quad(b, a, d, c, i * 0.06, j);
  }
}

/** @param f the front's frame in the world @param h the hall's */
export function cultureInside(st: Stock, f: THREE.Matrix4, h: THREE.Matrix4) {
  const white = st.of('trim_white', 'upper'), velvet = st.of('velvet', 'upper'), iron = st.of('steel', 'upper'), H = 3.8;
  for (const x of [-5.4, 0, 5.4]) {
    const m = f.clone().multiply(frame(x, 0, 0.5));
    white.take(new THREE.CylinderGeometry(0.23, 0.26, H - 0.36, 18, 1, true), m.clone().multiply(frame(0, H / 2, 0)), [1.5, H]);
    white.slab(m, -0.36, 0.36, 0, 0.18, -0.36, 0.36, '-y'); white.slab(m, -0.36, 0.36, H - 0.2, H, -0.36, 0.36, '+y'); solidSlab(m, -0.28, 0.28, 0, H, -0.28, 0.28);
  }
  const back = -4.8 + 0.014;
  white.slab(f, -1.03, 1.03, 0.86, 0.94, back - 0.02, back + 0.05, '-z'); white.slab(f, -1.03, 1.03, 2.86, 2.94, back - 0.02, back + 0.05, '-z');
  mark(f, -0.96, 0.96, 0.94, 2.86, 'mosaic', 1, back);
  for (const [x, y, cell, w, t] of [[-4.6, 1.2, 'poster0', 0.44, 1.28], [4.55, 1.25, 'poster1', 0.44, 1.28], [6.6, 1.3, 'poster2', 0.4, 1.16], [-7.2, 1.35, 'notice', 0.24, 0.64]] as const) mark(f, x - w, x + w, y, y + t, cell, 0.95, back);
  mark(f, -13.4, -9, 1.9, 3.7, 'damp0', 0.8, back); mark(f, 7.4, 8.9, 0.2, 1.5, 'write3', 0.85, back);

  // (the seats' lower board is all but black in the bench's own picture, and grey in this light: a board of the floor's wood over it)
  const wood = st.of('floor_wood', 'upper');
  for (const b of cultureHallPlan().furniture) if (b.id === 'painted_wooden_bench') wood.slab(h.clone().multiply(frame(b.x, 0, b.z, b.rot)), -0.535, 0.545, 0.2, 0.226, -0.235, 0.235, '-y');

  // the stage: its bar, the half that is still on its rings, the half that is not
  const Z = -4.2, bar = 5.5;
  iron.pipe(spot(h, -7.6, bar, Z), spot(h, 7.6, bar, Z), 0.03, 6);
  hangs(velvet, h, -7.55, -5.0, Z, bar, (u) => 0.98 + 0.05 * Math.sin(u * 9), 0.3, 0.12);
  hangs(velvet, h, 4.2, 7.55, Z, bar - 0.02, (u) => 1.0 + 1.5 * Math.max(0, 0.55 - u) ** 1.2, 0.32, 0.12);
  // (what tore off it, over the edge of the stage)
  hangs(velvet, h, 2.5, 4.0, -3.52, 0.98, (u) => 0.32 + 0.3 * u, 0.36, 0.05);
  for (let k = 0; k < 6; k++) { const x0 = -7.6 + k * 2.533; if (k !== 3) hangs(velvet, h, x0, x0 + 2.533, -4.02, 5.72, (u) => 5.32 - 0.42 * Math.sin(u * Math.PI), 0.42, 0.05); }
}
