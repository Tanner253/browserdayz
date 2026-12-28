// The icon wall of a church (2026-12-28; what stood there was "a plank wall with three holes"): painted boards and gilt
// carving over the boards the plan has, the four icons one stands before beside the way through the middle, over them the
// saints and over those the prophets, and what the years and the visitors did to it: a row with gaps, an icon hanging by
// one nail, one stood on the floor, the royal doors ajar. Drawn only, and nowhere further out than a hand's length: the
// wall behind it is what stops a body, and its three ways through are left as wide as they were.
//
// Its picture was made for it (scripts/icon-wall.mjs).

import * as THREE from 'three';
import { Laid, type Cell } from './laid';

const LOCAL = (k: number): Cell => [k * 512, 0, 512, 512], SAINT = (k: number): Cell => [k * 170, 512, 170, 512], PROPHET = (k: number): Cell => [k * 320, 1024, 320, 320];
const ANGEL = (k: number): Cell => [1024 + k * 256, 1344, 256, 600], DOOR = (k: number): Cell => [1536 + k * 256, 1024, 256, 812];
const VINE: Cell = [0, 1344, 1024, 140], CORNICE: Cell = [0, 1484, 1024, 140], ARCHES: Cell = [0, 1624, 1024, 140], TWIST: Cell = [8, 1910, 1008, 132];
/** plain painted board, plain gilt, bare old wood: pieces of the bands */
const BOARD: Cell = [80, 1811, 860, 58], GILT: Cell = [10, 1512, 900, 10], WOOD: Cell = [0, 1886, 900, 10];

export interface IconWall {
  /** its breadth and height */
  w: number; h: number;
  /** half the way through its middle and how high it is; the two at the sides, from and to, and how high */
  royal: [number, number]; deacon: [number, number, number];
}

/** a gilt frame round something, `t` wide, standing out from z0 to z1 */
function frame(s: Laid, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: number, lit = 1) {
  s.block(x0, x1, y1 - t, y1, z0, z1, GILT, GILT, lit).block(x0, x1, y0, y0 + t, z0, z1, GILT, GILT, lit * 0.94).block(x0, x0 + t, y0 + t, y1 - t, z0, z1, GILT, GILT, lit * 0.97).block(x1 - t, x1, y0 + t, y1 - t, z0, z1, GILT, GILT, lit * 0.97);
}
/** painted boards from x0 to x1: turned over at every step as the carving is */
const boards = (s: Laid, x0: number, x1: number, y0: number, y1: number, z: number, lit = 1) => s.band(x0, x1, y0, y1, z - 0.02, z, BOARD, WOOD, 1.7, lit);

/** @param m the wall's face: x to the right of who stands before it, y up from the floor, z toward them */
export function iconWall(s: Laid, m: THREE.Matrix4, o: IconWall) {
  s.at(m);
  const X = o.w / 2, [R, RH] = o.royal, [d0, d1, DH] = o.deacon, foot = 0.86, head = 2.5, tier = [2.94, 4.12], top = [4.3, 5.02];
  // what it is all laid on, and the dark foot of it
  boards(s, -X, -d1, 0, head + 0.1, 0.03); boards(s, -d0, -R, 0, head + 0.1, 0.03); boards(s, R, d0, 0, head + 0.1, 0.03); boards(s, d1, X, 0, head + 0.1, 0.03);
  for (const e of [-1, 1]) boards(s, e < 0 ? -d1 : d0, e < 0 ? -d0 : d1, DH, head + 0.1, 0.03);
  boards(s, -X, X, head + 0.1, o.h, 0.03, 0.9);
  // the row one stands before: an icon in its frame over a panel, a column at each side of every way through
  const spans: [number, number, number][] = [[-X, -d1, 2], [-d0, -R, 0], [R, d0, 1], [d1, X, 3]];
  for (const [a, b, k] of spans) {
    const x0 = a + 0.13, x1 = b - 0.13, side = Math.min(x1 - x0, head - foot - 0.2), mid = (x0 + x1) / 2, y0 = foot + 0.06 + Math.max(0, (head - foot - 0.14 - side) / 2);
    s.block(x0 + 0.03, x1 - 0.03, 0.14, foot - 0.12, 0.03, 0.045, BOARD, WOOD, 0.72); frame(s, x0, x1, 0.1, foot - 0.08, 0.03, 0.07, 0.05, 0.85);
    s.band(a, b, 0, 0.09, 0.03, 0.12, BOARD, WOOD, 1.7, 0.5).band(a, b, foot - 0.05, foot + 0.02, 0.03, 0.15, GILT, GILT, 1.2, 0.9);
    s.face(mid - side / 2, mid + side / 2, y0, y0 + side, 0.05, LOCAL(k)); frame(s, mid - side / 2 - 0.045, mid + side / 2 + 0.045, y0 - 0.045, y0 + side + 0.045, 0.03, 0.1, 0.055);
    for (const x of [a + 0.065, b - 0.065]) { s.block(x - 0.075, x + 0.075, 0, foot, 0.03, 0.13, [300, 1811, 40, 58], GILT, 0.8); s.column(x, foot + 0.02, head, 0.062, 0.06, TWIST); }
  }
  s.band(-X, X, head, head + 0.13, 0.03, 0.12, VINE, GILT, 0.95).band(-X, X, head + 0.13, tier[0] - 0.03, 0.03, 0.2, CORNICE, GILT, 2.1);
  // the carved arch over the royal doors, and the lesser over the deacons'
  s.band(-R, R, RH - 0.24, RH, 0.0, 0.06, ARCHES, GILT, 1.4 * (R / 0.7));
  for (const e of [-1, 1]) s.band(e < 0 ? -d1 : d0, e < 0 ? -d0 : d1, DH - 0.02, head, 0.03, 0.07, ARCHES, GILT, 1.9, 0.92);
  // the saints: Christ over the way through, the others turned to him, a column between each two
  const mid = 0.62, each = (X - mid) / Math.round((X - mid) / 0.5), many = Math.round((X - mid) / each), order = [[1, 0, 2, 3, 6, 4, 8, 9], [7, 11, 5, 10, 9, 4, 3, 0]];
  s.face(-mid + 0.09, mid - 0.09, tier[0] + 0.05, tier[1] - 0.05, 0.06, LOCAL(1), 1.06); frame(s, -mid + 0.05, mid - 0.05, tier[0] + 0.02, tier[1] - 0.02, 0.03, 0.12, 0.05);
  for (const e of [-1, 1]) for (let k = 0; k < many; k++) {
    const a = mid + k * each, x0 = e < 0 ? -a - each : a, x1 = x0 + each, w = Math.min(each - 0.1, (tier[1] - tier[0] - 0.12) * 0.34), c = (x0 + x1) / 2, y0 = tier[0] + 0.05, y1 = tier[1] - 0.07, who = order[e < 0 ? 0 : 1][k % 8];
    s.column(e < 0 ? x1 : x0, tier[0], tier[1], 0.042, 0.045, [TWIST[0], TWIST[1], TWIST[2] * 0.8, TWIST[3]], 0.95);
    // (two are gone, and the paint behind them is as it was; one has slipped off its nail)
    if ((e > 0 && k === 5) || (e < 0 && k === 3)) { s.face(c - w / 2, c + w / 2, y0, y1, 0.034, BOARD, 1.25); continue; }
    const slip = e > 0 && k === 2, was = m;
    if (slip) s.at(m.clone().multiply(new THREE.Matrix4().makeTranslation(c, y1, 0)).multiply(new THREE.Matrix4().makeRotationZ(-0.13)).multiply(new THREE.Matrix4().makeTranslation(-c, -y1 - 0.03, 0.012)));
    s.block(c - w / 2, c + w / 2, y0, y1, 0.03, 0.062, SAINT(who), WOOD, 0.98);
    s.at(was);
  }
  s.column(X - 0.03, tier[0], tier[1], 0.042, 0.045, TWIST, 0.95).column(-X + 0.03, tier[0], tier[1], 0.042, 0.045, TWIST, 0.95);
  s.band(-X, X, tier[1] - 0.13, tier[1], 0.03, 0.09, ARCHES, GILT, 0.98).band(-X, X, tier[1], top[0], 0.03, 0.17, CORNICE, GILT, 1.3);
  // the prophets, and the cornice under the ceiling
  const n = 2 * Math.round(X / 0.8), wide = o.w / n, side = Math.min(wide - 0.14, top[1] - top[0] - 0.12);
  for (let k = 0; k < n; k++) {
    const c = -X + (k + 0.5) * wide, y = (top[0] + top[1]) / 2;
    s.column(-X + k * wide + (k ? 0 : 0.03), top[0], top[1], 0.036, 0.045, [TWIST[0], TWIST[1], TWIST[2] * 0.5, TWIST[3]], 0.9);
    if (k === 2) { s.face(c - side / 2, c + side / 2, y - side / 2, y + side / 2, 0.034, BOARD, 1.2); continue; }
    s.face(c - side / 2, c + side / 2, y - side / 2, y + side / 2, 0.05, k === n / 2 - 1 ? LOCAL(0) : k === n / 2 ? LOCAL(3) : PROPHET([0, 2, 1, 3][k % 4]), 0.95); frame(s, c - side / 2 - 0.03, c + side / 2 + 0.03, y - side / 2 - 0.03, y + side / 2 + 0.03, 0.03, 0.08, 0.04, 0.95);
  }
  s.band(-X, X, top[1], top[1] + 0.12, 0.03, 0.1, VINE, GILT, 0.88).band(-X, X, top[1] + 0.12, Math.min(o.h, top[1] + 0.34), 0.03, 0.24, CORNICE, GILT, 1.6, 0.95);

  // the royal doors: two leaves under one arch, swung in toward the altar, the right one hanging by its lower hinge
  const H = R * 1.585, arch = (e: number): [number, number][] => { const line: [number, number][] = [], N = 8, r = R; for (let k = 0; k <= N; k++) { const a = (Math.PI / 2) * (k / N); line.push([Math.cos(a) * r, 2 * H - r - 0.01 + Math.sin(a) * r]); } const right: [number, number][] = [[0, 0.02], [r, 0.02], ...line]; return e > 0 ? right : right.map(([x, y]) => [-x, y] as [number, number]).reverse(); };
  for (const e of [-1, 1]) {
    const turn = e > 0 ? 1.28 : 1.47, hinge = new THREE.Matrix4().makeTranslation(e * (R - 0.02), 0, -0.2).multiply(new THREE.Matrix4().makeRotationY(e * turn)).multiply(new THREE.Matrix4().makeRotationZ(e > 0 ? -0.035 : 0)).multiply(new THREE.Matrix4().makeTranslation(-e * R, e > 0 ? 0.03 : 0, 0));
    s.at(m.clone().multiply(hinge)).leaf(arch(e), 0, 0.045, DOOR(e > 0 ? 1 : 0), [0, 1820, 700, 50], 1);
  }
  // the deacons', an angel on each; and an icon taken down and stood against the foot of the wall
  for (const e of [-1, 1]) {
    const w = d1 - d0 - 0.04, a = e > 0 ? d1 - 0.02 : -d1 + 0.02, hinge = new THREE.Matrix4().makeTranslation(a, 0, -0.2).multiply(new THREE.Matrix4().makeRotationY(e * (e > 0 ? 1.5 : 1.2)));
    s.at(m.clone().multiply(hinge)).leaf(e > 0 ? [[-w, 0.02], [0, 0.02], [0, DH - 0.03], [-w, DH - 0.03]] : [[0, 0.02], [w, 0.02], [w, DH - 0.03], [0, DH - 0.03]], 0, 0.045, ANGEL(e > 0 ? 1 : 0), [0, 1820, 700, 50], 0.95);
  }
  s.at(m.clone().multiply(new THREE.Matrix4().makeTranslation(-(d1 + X) / 2 + 0.12, 0, 0.36)).multiply(new THREE.Matrix4().makeRotationY(0.08)).multiply(new THREE.Matrix4().makeRotationX(-0.21))).block(-0.21, 0.21, 0, 1.12, -0.03, 0, SAINT(10), WOOD, 0.9, true);
  s.at(m);
}
