// The hotel's lobby: the rack behind the desk with a hole and a key for every room, a runner to the stairs, the board the
// town read its last orders on, and a window somebody nailed up from the inside.

import * as THREE from 'three';
import { DARK, DESK, FULL, NOTICES, POST, RUG, WOOD, boards, tag } from './cells';
import type { Laid } from './laid';

const chance = (n: number) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

/** pigeonholes over hooks, `w` wide from `y` up: some still with their letters and their keys, most of them gone */
export function keyRack(s: Laid, w: number, y: number, rows: number, cols: number) {
  const deep = 0.24, high = 0.215, wide = (w - 0.06) / cols, top = y + rows * high, x0 = -w / 2 + 0.03;
  s.face(-w / 2, w / 2, y, top, 0.012, DARK, 0.5);
  for (let r = 0; r <= rows; r++) s.block(-w / 2, w / 2, y + r * high - 0.012, y + r * high + 0.012, 0.01, deep, [0, 40 + r * 60, 512, 22], [0, 200, 512, 80]);
  for (let c = 0; c <= cols; c++) s.block(x0 + c * wide - 0.009, x0 + c * wide + 0.009, y, top, 0.01, deep - 0.006, [c * 50, 0, 18, 400], [c * 50, 0, 60, 400], 0.9);
  for (const x of [-w / 2 - 0.02, w / 2 + 0.02]) s.block(x - 0.028, x + 0.028, y - 0.06, top + 0.05, 0, deep + 0.015, boards(1, 0.4), boards(3, 0.9));
  s.block(-w / 2 - 0.09, w / 2 + 0.09, top + 0.04, top + 0.1, 0, deep + 0.05, [0, 30, 512, 40], [0, 90, 512, 90]);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const n = r * cols + c, a = x0 + c * wide + 0.014, b = a + wide - 0.028, f = y + r * high + 0.012;
    if (chance(n) < 0.36) s.face(a, b, f, f + high * 0.72, deep * (0.35 + chance(n + 50) * 0.4), POST, 0.9);
    // the key hangs from the edge of the shelf over its hole
    if (chance(n + 200) < 0.4) { const m = (a + b) / 2; s.face(m - 0.026, m + 0.026, f + high - 0.115, f + high - 0.035, deep + 0.012, tag(n), 1.15); }
  }
  return top + 0.1;
}

/** a carpet on the floor from z0 to z1, pushed up in folds where people ran over it */
export function runner(s: Laid, w: number, long: number, folds: readonly (readonly [number, number])[]) {
  const N = 40, [l, t, cw, ch] = RUG, rise = (v: number) => folds.reduce((h, [at, high]) => h + high * Math.exp(-(((v - at) / 0.075) ** 2)), 0.012);
  for (let k = 0; k < N; k++) {
    const a = (k / N) * long, b = ((k + 1) / N) * long, y = rise(a), q = rise(b), lean = Math.max(-0.35, Math.min(0.25, (q - y) * 9));
    s.quad([-w / 2, y, -a], [w / 2, y, -a], [w / 2, q, -b], [-w / 2, q, -b], [l, t + ch - ((k + 1) / N) * ch, cw, ch / N], 1 - lean);
  }
  // (its near and far ends, a centimetre of wool)
  s.face(-w / 2, w / 2, 0, 0.012, 0, [l, t + ch - 14, cw, 12], 0.6);
}

/** boards nailed over a window from inside, no two alike */
export function nailedUp(s: Laid, x0: number, x1: number, y0: number, y1: number) {
  const n = 5;
  for (let k = 0; k < n; k++) {
    const y = y0 + ((k + 0.5) * (y1 - y0)) / n, turn = (chance(k + 7) - 0.5) * 0.16, h = 0.075 + chance(k + 20) * 0.03, a = x0 - 0.12 - chance(k) * 0.16, b = x1 + 0.1 + chance(k + 3) * 0.2, m = (a + b) / 2, z = 0.012 + (k % 2) * 0.03;
    const at = (x: number, v: number, zz: number): [number, number, number] => [x, y + (x - m) * turn + v, zz], c: [number, number, number, number] = [(k * 85) % 420, 0, 82, 512], lit = 0.82 + chance(k + 40) * 0.3;
    // (a board of the picture stands up; this one lies along the window, so its piece is turned a quarter)
    s.turned(at(a, -h, z + 0.028), at(b, -h, z + 0.028), at(b, h, z + 0.028), at(a, h, z + 0.028), c, lit);
    s.turned(at(a, h, z + 0.028), at(b, h, z + 0.028), at(b, h, z), at(a, h, z), [c[0], 0, 24, 512], lit * 0.8).turned(at(a, -h, z), at(b, -h, z), at(b, -h, z + 0.028), at(a, -h, z + 0.028), [c[0], 0, 24, 512], lit * 0.5);
    for (const [e, f] of [[a, 1], [b, -1]] as const) s.quad(at(e, -h, f > 0 ? z : z + 0.028), at(e, -h, f > 0 ? z + 0.028 : z), at(e, h, f > 0 ? z + 0.028 : z), at(e, h, f > 0 ? z : z + 0.028), [c[0], 0, 80, 24], lit * 0.7);
  }
}

/** a board in its frame on a wall */
export function hungBoard(s: Laid, x: number, y: number, w: number, h: number, cell: readonly [number, number, number, number], out = 0.035, lit = 1) {
  s.block(x - w / 2, x + w / 2, y - h / 2, y + h / 2, 0, out, cell, [20, 20, 60, 400], lit);
}

/** @param wall the frame of a wall or of the floor of this building: its middle, and which way it faces */
export function hotelLobby(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4, front: number) {
  const Q = Math.PI / 2;
  s.at(wall(5.78, 0, 3.95, -Q));
  // the cupboard under the rack, its four doors, its top
  s.block(-0.98, 0.98, 0.08, 0.86, 0, 0.42, WOOD, WOOD, 0.8).block(-1.0, 1.0, 0.86, 0.9, 0, 0.45, [0, 60, 512, 30], [0, 120, 512, 120]).block(-0.95, 0.95, 0, 0.08, 0, 0.38, DARK, DARK);
  for (let k = 0; k < 4; k++) { const a = -0.96 + k * 0.48; s.block(a + 0.012, a + 0.468, 0.11, 0.83, 0.42, 0.436, boards(k + 1, 2), boards(k, 1), 1.02).block(a + (k % 2 ? 0.05 : 0.4), a + (k % 2 ? 0.075 : 0.425), 0.44, 0.52, 0.436, 0.452, tag(0), DARK, 0.8); }
  const top = keyRack(s, 1.84, 1.08, 4, 8);
  hungBoard(s, 0, top + 0.2, 1.5, 0.28, DESK);
  s.at(wall(-4.45, 0, -1.0, 0)); hungBoard(s, 0, 1.55, 1.9, 1.19, NOTICES);
  s.at(wall(-3.92, 0, front, Math.PI)); nailedUp(s, -1.0, 1.0, 0.95, 2.3);
  s.at(wall(2.115, 0, 2.6, -Q)); hungBoard(s, 0, 1.02, 1.05, 0.2, FULL, 0.02);
  s.at(wall(0.02, 0, front - 0.35, 0.05)); runner(s, 1.5, 3.43, [[0.9, 0.035], [1.06, 0.02], [2.7, 0.045]]);
}
