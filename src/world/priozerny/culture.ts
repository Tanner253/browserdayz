// The face of PRIOZERNY's House of Culture (2026-12-28; "the front is a flat box. Give it what makes one: a portico with
// full-height columns and a pediment, tall windows, a wide stair, posters, a crest, stucco stained and broken"). The plan
// (public.ts) has its rooms, its portico's floor and steps, and what stops a body for each column; here is what is seen:
// six columns with their stucco come off the brick, the entablature with its teeth, the pediment and what is in it, the
// tall windows' surrounds, the vases by the steps. In the building's own frame: x along the front, y up from the floor,
// z out of it, the wall's face at Z.

import * as THREE from 'three';
import { mark } from './marks';
import { type Stock, die, frame, solid, solidSlab, spot } from './mesher';
import { star } from './stone';

const Z = 5, ZC = Z + 3.05, FOOT = 0.22, HEAD = 6.5, COLUMNS = [-9.3, -5.6, -1.9, 1.9, 5.6, 9.3], BAYS = [-14.8, -11.1, -7.4, -3.7, 0, 3.7, 7.4, 11.1, 14.8];

/** a column's girth at a height, swelling a little and drawn in at the head */
const girth = (t: number) => 0.385 - 0.055 * t * t + 0.012 * Math.sin(t * Math.PI);

/** @param m the building's frame in the world */
export function culture(st: Stock, m: THREE.Matrix4) {
  const white = st.big('trim_white'), ochre = st.big('church_ochre'), brick = st.big('brick_bared'), cast = st.big('wall_concrete');
  COLUMNS.forEach((cx, k) => {
    const N = 22, ROWS = 26, broken = [0.1, 0.62, 0.0, 0.34, 0.95, 0.2][k], at = (i: number, j: number, r = 0): THREE.Vector3 => { const a = (i / N) * Math.PI * 2, t = j / ROWS, q = girth(t) + r; return spot(m, cx + Math.sin(a) * q, FOOT + 0.24 + t * (HEAD - FOOT - 0.24), ZC + Math.cos(a) * q); };
    const base = white.pos.length / 3, tile = white.tile;
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= N; i++) {
      const p = at(i, j), a = (i / N) * Math.PI * 2, n = new THREE.Vector3(Math.sin(a), 0.02, Math.cos(a)).transformDirection(m);
      white.pos.push(p.x, p.y, p.z); white.norm.push(n.x, n.y, n.z); white.uv.push((a * 0.37 + k) / tile, (p.y + k * 0.7) / tile);
    }
    /** the stucco let go in plates, from the foot up and where the rain comes in at the head */
    const gone = (i: number, j: number) => { const t = j / ROWS, a = (i / N) * Math.PI * 2, n = 0.5 + 0.28 * Math.sin(a * 2 + k * 2.1 + t * 7) + 0.22 * Math.sin(a * 3 - t * 13 + k) + 0.16 * (die(i, j, k) - 0.5); return n > 1.12 - broken * (0.62 * (1 - t) ** 1.5 + 0.18 * t ** 4 + 0.16); };
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < N; i++) {
      if (gone(i, j)) {
        // (the brick a finger back, and the broken edge of what is still there)
        brick.quad(at(i, j, -0.028), at(i + 1, j, -0.028), at(i + 1, j + 1, -0.028), at(i, j + 1, -0.028), i * 0.05, j * 0.12);
        if (!gone((i + N - 1) % N, j)) white.quad(at(i, j), at(i, j, -0.028), at(i, j + 1, -0.028), at(i, j + 1));
        if (!gone((i + 1) % N, j)) white.quad(at(i + 1, j, -0.028), at(i + 1, j), at(i + 1, j + 1), at(i + 1, j + 1, -0.028));
        if (j && !gone(i, j - 1)) white.quad(at(i, j), at(i + 1, j), at(i + 1, j, -0.028), at(i, j, -0.028));
        if (j + 1 < ROWS && !gone(i, j + 1)) white.quad(at(i, j + 1, -0.028), at(i + 1, j + 1, -0.028), at(i + 1, j + 1), at(i, j + 1));
        continue;
      }
      const q = base + j * (N + 1) + i;
      white.idx.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1);
    }
    const lathe = (pts: [number, number][]) => white.take(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 22), m.clone().multiply(new THREE.Matrix4().makeTranslation(cx, 0, ZC)), [2.4, 1]);
    // its foot: a cushion, a hollow, a cushion; its head: a ring, the bell, a slab
    lathe([[0.47, FOOT], [0.5, FOOT + 0.06], [0.47, FOOT + 0.12], [0.42, FOOT + 0.14], [0.42, FOOT + 0.17], [0.45, FOOT + 0.21], [0.43, FOOT + 0.24], [0.38, FOOT + 0.26]]);
    lathe([[girth(1), HEAD - 0.3], [girth(1) + 0.035, HEAD - 0.28], [girth(1) + 0.035, HEAD - 0.24], [girth(1), HEAD - 0.22], [girth(1), HEAD - 0.05], [girth(1) + 0.05, HEAD], [0.47, HEAD + 0.16], [0.47, HEAD + 0.2]]);
    white.slab(m, cx - 0.5, cx + 0.5, HEAD + 0.2, 6.905, ZC - 0.5, ZC + 0.5);
    solidSlab(m, cx - 0.45, cx + 0.45, HEAD, 6.9, ZC - 0.45, ZC + 0.45);
  });
  // over them: the architrave's two steps, a ledge, the frieze in the wall's own colour with the name on it, the teeth, the cornice
  const X = 10.3, F = Z + 3.75;
  white.slab(m, -X - 0.05, X + 0.05, 6.88, 7.0, Z, F + 0.05); white.slab(m, -X - 0.1, X + 0.1, 7.0, 7.07, Z, F + 0.1);
  ochre.slab(m, -X - 0.012, X + 0.012, 7.07, 7.62, Z, F + 0.012);
  mark(m, -7.6, 7.6, 7.0, 7.66, 'culture', 1, F + 0.03);
  for (let x = -X; x <= X; x += 0.36) white.slab(m, x - 0.09, x + 0.09, 7.6, 7.76, F, F + 0.14, '-z');
  for (const s of [-1, 1]) for (let z = Z + 0.3; z < F; z += 0.36) white.slab(m, s * (X + 0.07) - 0.07, s * (X + 0.07) + 0.07, 7.6, 7.76, z - 0.09, z + 0.09);
  // the pediment: its field set back, a sloping cornice each side with a bed under it, its own roof of iron
  const Y = 7.95, W = 10.75, RISE = 2.55, L = Math.hypot(W, RISE), a = Math.atan2(RISE, W), front = Z + 3.62;
  const field = (z: number, turn: number) => { const p = [spot(m, -W + 0.7, Y, z), spot(m, W - 0.7, Y, z), spot(m, 0, Y + RISE - 0.16, z)], q = turn > 0 ? p : [p[1], p[0], p[2]], n = ochre.pos.length / 3, N = new THREE.Vector3(0, 0, turn).transformDirection(m); q.forEach((v, i) => { ochre.pos.push(v.x, v.y, v.z); ochre.norm.push(N.x, N.y, N.z); ochre.uv.push([0, 20, 10][i] / ochre.tile, [0, 0, RISE][i] / ochre.tile); }); ochre.idx.push(n, n + 1, n + 2); };
  field(front, 1); field(Z + 0.05, -1);
  for (const s of [-1, 1]) {
    const R = m.clone().multiply(frame((s * W) / 2, Y + RISE / 2 + 0.08, 0, 0, 0, -s * a));
    white.slab(R, -L / 2 - 0.12, L / 2 + (s < 0 ? 0.03 : 0.03), -0.02, 0.16, Z + 3.4, Z + 4.12); white.slab(R, -L / 2 + 0.3, L / 2, -0.15, -0.02, Z + 3.4, Z + 3.86);
    for (let q = -L / 2 + 0.7; q < L / 2 - 0.3; q += 0.36) white.slab(R, q - 0.08, q + 0.08, -0.13, -0.02, Z + 3.86, Z + 3.98, '-z');
    st.big('roof_iron').slab(R, -L / 2 - 0.14, L / 2 + 0.04, 0.16, 0.2, Z - 0.2, Z + 4.16);
    solid(L / 2, 0.12, 2.1, m.clone().multiply(frame((s * W) / 2, Y + RISE / 2 + 0.12, Z + 2, 0, 0, -s * a)));
  }
  white.slab(m, -W, W, Y, Y + 0.06, Z, Z + 4.05);
  solidSlab(m, -W * 0.72, W * 0.72, Y, Y + 0.7, Z + 0.1, front); solidSlab(m, -W * 0.36, W * 0.36, Y, Y + 1.55, Z + 0.1, front);
  // what is in it: a wreath about a star, two banners fallen away either side of it
  const C = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, Y + 1.03, front));
  white.take(new THREE.TorusGeometry(0.78, 0.09, 8, 36), C, [5, 0.6]); star(white, C.clone().multiply(frame(0, 0, 0.02)), 0.62, 0.17);
  for (let k = 0; k < 26; k++) { const q = Math.PI * (0.62 + (k / 25) * 1.76), side = k % 2 ? 0.88 : 0.68; if (die(k, 7) > 0.1) white.box(0.05, 0.13, 0.03, C.clone().multiply(frame(Math.cos(q + 1.5708 * 2) * side, Math.sin(q + 1.5708 * 2) * side, 0.07, 0, 0, q + (k % 2 ? 0.5 : -0.5)))); }
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const x = s * (1.3 + k * 0.62), h = 0.92 - k * 0.12; if (!(s > 0 && k > 3)) white.slab(C, Math.min(x, x + s * 0.55), Math.max(x, x + s * 0.55), -0.62, -0.62 + h, 0, 0.05 + 0.03 * (k % 2), '-z'); }
  brick.slab(C, 3.9, 5.5, -0.7, -0.2, 0, 0.012, '-z');

  // the windows: one tall frame about the lower and the upper of each bay, a panel between the two, a ledge on brackets over it
  BAYS.forEach((x, k) => {
    const way = Math.abs(x) < 4, w = way ? 0.92 : 0.86, y0 = way ? 0 : 0.42, y1 = 7.02;
    if (Math.abs(x) < 10) for (const s of [-1, 1]) white.slab(m, x + s * w - 0.1, x + s * w + 0.1, y0, y1 - 0.12, Z - 0.02, Z + 0.075, '-z');
    if (Math.abs(x) >= 10) for (const s of [-1, 1]) white.slab(m, x + s * w - 0.1, x + s * w + 0.1, y0, y1, Z - 0.02, Z + 0.075, '-z');
    white.slab(m, x - w + 0.1, x + w - 0.1, way ? 2.96 : 3.42, 4.26, Z - 0.02, Z + 0.035, '-z');
    ochre.slab(m, x - w + 0.3, x + w - 0.3, way ? 3.14 : 3.56, 4.1, Z, Z + 0.05, '-z');
    if (k % 2) star(white, m.clone().multiply(frame(x, way ? 3.62 : 3.83, Z + 0.05)), 0.22, 0.05);
    else white.take(new THREE.TorusGeometry(0.17, 0.035, 6, 20), m.clone().multiply(frame(x, way ? 3.62 : 3.83, Z + 0.06)), [1, 0.2]);
    if (Math.abs(x) >= 10) { white.slab(m, x - w - 0.22, x + w + 0.22, y1 - 0.02, y1 + 0.1, Z - 0.02, Z + 0.2, '-z'); for (const s of [-1, 1]) white.slab(m, x + s * (w + 0.02) - 0.07, x + s * (w + 0.02) + 0.07, y1 - 0.3, y1 - 0.02, Z - 0.02, Z + 0.15, '-z'); }
    // (the damp under each sill, and what a fire in the library did over two of them)
    mark(m, x - 0.95, x + 0.95, 2.2, 4.4, k % 3 ? 'grime0' : 'grime2', 0.5, Z + 0.09);
    if (k === 1 || k === 2) mark(m, x - 1.25, x + 1.25, 6.75, 8.3, k === 1 ? 'soot0' : 'soot1', 1, Z + 0.1);
  });
  // the wings' own cornice, run on from the portico's
  for (const s of [-1, 1]) white.slab(m, s > 0 ? X : -17.2, s > 0 ? 17.2 : -X, 7.5, 7.72, Z - 0.02, Z + 0.26, '-z');
  for (const s of [-1, 1]) for (let x = 10.8; x < 17; x += 0.36) white.slab(m, s * x - 0.08, s * x + 0.08, 7.38, 7.5, Z - 0.02, Z + 0.14, '-z');
  // posters: two cases by the doors with their glass gone, and the ones pasted on the wings
  for (const [x, cell] of [[-5.55, 'poster0'], [5.55, 'poster1']] as const) { st.of('trim', 'upper').slab(m, x - 0.62, x + 0.62, 0.95, 2.5, Z, Z + 0.07, '-z'); mark(m, x - 0.53, x + 0.53, 1.03, 2.42, cell, 1, Z + 0.085); }
  for (const [x, y, cell] of [[-12.95, 1.3, 'notice'], [12.95, 1.2, 'poster2'], [13.0, 2.6, 'notice']] as const) mark(m, x - 0.24, x + 0.24, y, y + 0.68, cell, 0.95, Z + 0.075);
  mark(m, 9.6, 12.9, 0.95, 2.1, 'write1', 0.9, Z + 0.1); mark(m, -X, X, 6.0, 7.05, 'damp0', 0.75, Z + 0.02);
  // the steps' two blocks, a vase of concrete on each (the one's rim shot off), a lamp's iron stump
  for (const s of [-1, 1]) {
    const x = s * 10.95;
    cast.slab(m, x - 0.55, x + 0.55, -1.7, 0.28, Z + 2.2, Z + 5.4, '-y'); cast.slab(m, x - 0.62, x + 0.62, 0.28, 0.38, Z + 2.13, Z + 5.47); solidSlab(m, x - 0.55, x + 0.55, -1.7, 0.38, Z + 2.2, Z + 5.4);
    const V = m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.38, Z + 4.7));
    white.take(new THREE.LatheGeometry(([[0.3, 0], [0.3, 0.07], [0.12, 0.16], [0.13, 0.26], [0.4, 0.46], [0.5, 0.72], [0.5, s > 0 ? 0.7 : 0.82], [0.44, 0.7], [0.02, 0.58]] as [number, number][]).map(([r, y]) => new THREE.Vector2(r, y)), 18), V, [2, 1]);
    solidSlab(V, -0.35, 0.35, 0, 0.78, -0.35, 0.35);
  }
}
