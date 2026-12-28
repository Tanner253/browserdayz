// The market hall of Priozerny: a striped awning over every row of counters, cloths on them, the prices of the last day,
// the sellers' signs on their rods, and the town's welcome come loose from the wall at one end.

import type * as THREE from 'three';
import { stalls } from '../priozerny/works';
import { BANNER, DARK, GREEN, LINEN, RED, SIGN, WOOD, boards, price, sign } from './cells';
import type { Cell, Laid } from './laid';

type P = [number, number, number];
const chance = (n: number) => { const s = Math.sin(n * 78.2 + 5.7) * 43758.5; return s - Math.floor(s); };

/** cloth over a grid of points, seen from both sides: `cell(c, r)` the piece on each square */
function sheet(s: Laid, cols: number, rows: number, at: (u: number, v: number) => P, cell: (c: number, r: number) => Cell, under = 0.62) {
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a = at(c / cols, (r + 1) / rows), b = at((c + 1) / cols, (r + 1) / rows), d = at((c + 1) / cols, r / rows), e = at(c / cols, r / rows), [l, t, w, h] = cell(c, r);
    s.quad(a, b, d, e, [l, t, w, h]).quad(b, a, e, d, [l + w, t, -w, h], under);
  }
}

/** an awning over counters from x0 to x1, a cloth to every `bay`; one here and there is gone, or hangs from its back rail */
function awning(s: Laid, x0: number, x1: number, cloth: Cell, seed: number) {
  const n = Math.round((x1 - x0) / 2.2), bay = (x1 - x0) / n, back = -0.5, front = 0.36, out = 0.85, hi = 2.62, lo = 2.26;
  for (let k = 0; k <= n; k++) for (const z of [back, front]) { const x = x0 + k * bay, top = z === back ? hi - 0.03 : hi - ((hi - lo) * (front - back)) / (out - back) - 0.03; s.block(x - 0.026, x + 0.026, 0, top, z - 0.026, z + 0.026, boards(k + 1, 0.4), boards(k + 2, 0.4), 0.9, true); }
  for (const [z, y] of [[back, hi - 0.06], [front, 2.36]] as const) s.block(x0 - 0.05, x1 + 0.05, y, y + 0.045, z - 0.02, z + 0.02, [0, 60, 512, 30], [0, 200, 512, 30], 0.9, true);
  for (let k = 0; k < n; k++) {
    const r = chance(seed + k), a = x0 + k * bay + 0.03, w = bay - 0.06, piece = (c: number, q: number, of: number): Cell => [cloth[0] + (c % 4) * 64, cloth[1] + (q * cloth[3]) / of, 64, cloth[3] / of];
    if (r < 0.14) continue;
    if (r < 0.32) { sheet(s, 8, 5, (u, v) => [a + u * w, hi - v * 1.35 - 0.05 * Math.sin(u * 9 + seed) * v, back + 0.035 + 0.045 * Math.sin(u * 17 + v * 2) * (0.3 + v)], (c, q) => piece(c, q, 5), 0.75); continue; }
    const sag = 0.05 + 0.07 * chance(seed + k + 30), y = (u: number, v: number) => hi - (hi - lo) * v - sag * 4 * u * (1 - u) * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.1));
    sheet(s, 8, 4, (u, v) => [a + u * w, y(u, v), back + v * (out - back)], (c, q) => piece(c, q, 4));
    // its hem, cut in tongues
    sheet(s, 16, 1, (u, v) => [a + u * w, y(u, 1) - v * (0.12 + 0.09 * Math.abs(Math.sin(u * 8 * Math.PI))), out + 0.012 * Math.sin(u * 23)], (c) => [cloth[0] + ((c >> 1) % 4) * 64 + (c % 2) * 32, cloth[1] + 300, 32, 60], 0.8);
  }
}

export function marketHall(s: Laid, wall: (x: number, y: number, z: number, turn: number) => THREE.Matrix4) {
  for (const [z, x0, x1, cloth, name, seed] of [[4.2, -10.1, -3.5, GREEN, SIGN.greens, 3], [4.2, 1.9, 8.5, RED, SIGN.dairy, 14], [0.6, -10.1, -3.5, RED, SIGN.meat, 27], [0.6, 1.3, 10.1, GREEN, SIGN.fish, 41]] as const) {
    s.at(wall(0, 0, z, 0)); awning(s, x0, x1, cloth, seed);
    const m = (x0 + x1) / 2, y = 3.16;
    s.block(m - 1.05, m + 1.05, y - 0.2, y + 0.2, -0.02, 0.02, sign(name), WOOD);
    s.face(m + 1.05, m - 1.05, y - 0.2, y + 0.2, -0.021, sign(name), 0.9);
    for (const x of [m - 0.9, m + 0.9]) s.block(x - 0.007, x + 0.007, y + 0.2, 4.37, -0.007, 0.007, DARK, DARK, 1.4, true);
  }
  for (const [n, { x, z, rot }] of stalls().entries()) {
    s.at(wall(x, 0, z, rot));
    const kind = Math.floor(chance(n + 60) * 4), cloth = kind === 0 ? RED : kind === 1 ? GREEN : LINEN, long = 0.45 + 0.28 * chance(n + 61);
    // (a cloth over the counter and down its face; a bare one is boarded instead)
    if (kind < 3) {
      s.quad([-1.02, 0.897, 0.312], [1.02, 0.897, 0.312], [1.02, 0.897, -0.31], [-1.02, 0.897, -0.31], cloth);
      sheet(s, 14, 2, (u, v) => [-1.02 + 2.04 * u, 0.897 - v * (long + 0.05 * Math.sin(u * 11 + n)), 0.314 + 0.022 * v * (1 + Math.sin(u * 40 + n * 2))], (c, r) => [cloth[0] + ((c * 32) % 224), cloth[1] + r * 150, 32, 150], 0.7);
    } else for (let k = 0; k < 8; k++) s.block(-1.0 + k * 0.25 + 0.004, -1.0 + k * 0.25 + 0.246, 0.05, 0.86, 0.302, 0.32, boards(k + n), boards(k), 0.85 + 0.3 * chance(k + n * 9));
    if (chance(n + 80) < 0.6) for (const q of [-0.72, 0.25]) if (chance(n * 3 + q) < 0.7) { const c = price(Math.floor(chance(n + q * 7 + 90) * 6)); s.quad([q - 0.075, 0.9, 0.24], [q + 0.075, 0.9, 0.24], [q + 0.075, 1.01, 0.2], [q - 0.075, 1.01, 0.2], c, 1.1).quad([q + 0.075, 0.9, 0.24], [q - 0.075, 0.9, 0.24], [q - 0.075, 1.01, 0.2], [q + 0.075, 1.01, 0.2], LINEN, 0.8); }
  }
  // the welcome over the way to the store: its right end has pulled its nails and hangs
  s.at(wall(0, 0, -2.4, 0));
  const N = 26, L = 6.4, high = 1.1, bend = 0.54, line: { x: number; y: number; a: number }[] = [{ x: -3.35, y: 4.08, a: -0.02 }];
  for (let k = 1; k <= N; k++) { const u = k / N, p = line[k - 1], a = -0.02 - (u > bend ? 1.25 * Math.min(1, (u - bend) / 0.38) : 0); line.push({ x: p.x + (Math.cos(a) * L) / N, y: p.y + (Math.sin(a) * L) / N, a }); }
  sheet(s, N, 3, (u, v) => { const p = line[Math.round(u * N)], loose = Math.max(0, u - bend + 0.1); return [p.x + Math.sin(p.a) * high * v, p.y - Math.cos(p.a) * high * v, 0.03 + loose * 0.16 * (1 + Math.sin(u * 34 + v * 1.5))]; }, (c, r) => [BANNER[0] + (c * BANNER[2]) / N, BANNER[1] + (r * BANNER[3]) / 3, BANNER[2] / N, BANNER[3] / 3], 0.7);
}
