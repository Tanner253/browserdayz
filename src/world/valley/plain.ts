// What is built of planks and poles about the empty valley: the foot bridge over the brook, the trunk over the pond's
// outlet, the cabin's privy and wash line, and the graves by the ruined chapel, each a low mound, some with a cross
// still up, some fenced (src/sim/valley.ts says where).

import * as THREE from 'three';
import { ADIT, CABIN, CHAPEL, CROSSINGS } from '../../sim/valley';
import { Timber, type V3 } from './timber';

type Ground = (x: number, z: number) => number;

export function layCrossings(ground: Ground): Timber {
  const t = new Timber([0, 0, 0], 0, 2);
  for (const c of CROSSINGS) {
    const [ax, az] = c.a, [bx, bz] = c.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, lift = c.kind === 'planks' ? 0.16 : 0, y0 = ground(ax, az) + lift, y1 = ground(bx, bz) + lift;
    const p = (d: number, off: number, up: number): V3 => [ax + ux * d - uz * off, y0 + ((y1 - y0) * d) / L + up, az + uz * d + ux * off];
    if (c.kind === 'trunk') {
      // (a pine that came down over the water, its top side worn flat and its bark gone where it is walked on)
      t.pole(p(-0.9, 0.1, 0.02), p(L + 1.3, -0.15, 0.1), 0.36, 0.25, 'bark', { sides: 12, solid: 'wood', bow: 0.05 });
      t.board(p(0.2, 0.09, 0.335), p(L + 0.3, -0.1, 0.36), 0.3, 0.06, 'grey');
      t.hull([p(-1.3, -0.3, -0.12), p(-1.3, 0.4, -0.12), p(0, -0.3, 0.34), p(0, 0.4, 0.34), p(0, -0.3, -0.2), p(0, 0.4, -0.2)], 'wood');
      t.hull([p(L + 1.6, -0.35, -0.12), p(L + 1.6, 0.3, -0.12), p(L + 0.3, -0.3, 0.36), p(L + 0.3, 0.3, 0.36), p(L + 0.3, -0.3, -0.2), p(L + 0.3, 0.3, -0.2)], 'wood');
      for (const [d, off, r] of [[2.6, 0.9, 0.05], [5.8, -0.8, 0.045], [7.2, 0.7, 0.04]]) t.pole(p(d, 0, 0.2), p(d + 0.35, off, 0.75), r, r * 0.6, 'bark', { sides: 5 });
      continue;
    }
    // (two logs from bank to bank, boards across them, one gone and one slipped; a rail on the upstream side)
    for (const off of [-0.42, 0.42]) t.pole(p(-0.5, off, -0.1), p(L + 0.5, off, -0.1), 0.13, 0.11, 'bark', { sides: 8 });
    const n = Math.round((L + 0.5) / 0.215);
    for (let k = 0; k < n; k++) {
      if (k === Math.floor(n * 0.62)) continue;
      const d = -0.25 + (k + 0.5) * 0.215, skew = 0.05 * Math.sin(k * 2.7), out = 0.62 + 0.05 * Math.sin(k * 5.1), slip = k === Math.floor(n * 0.3) ? 0.16 : 0;
      t.board(p(d - skew, -out + slip, 0.045), p(d + skew, out + slip, 0.045 + (slip ? 0.03 : 0)), 0.2, 0.042);
    }
    t.hull([-0.62, 0.62].flatMap((o) => [p(-0.4, o, 0.06), p(L + 0.4, o, 0.06), p(-0.9, o, -0.12), p(L + 0.9, o, -0.12)]), 'wood');
    for (const d of [0.3, L / 2, L - 0.3]) t.pole(p(d, -0.6, -0.25), p(d + 0.03, -0.64, 1.0), 0.05, 0.045, 'dark', { sides: 6 });
    t.pole(p(0.1, -0.63, 0.96), p(L - 0.1, -0.64, 0.93), 0.045, 0.035, 'dark', { sides: 6 });
  }
  return t;
}

/** the mine's mouth: boards over its big sets and poles behind their legs to hold the hill off, its gate, one leaf swung back and the other down in the yard */
export function layMouth(): Timber {
  const t = new Timber([ADIT.x, ADIT.y, ADIT.face], 0, 11), r = (k: number) => { const s = Math.sin(k * 91.3 + 5.1) * 43758.5453; return s - Math.floor(s); };
  for (let k = 0; k < 14; k++) t.board([-2.35 + k * 0.36, 4.3 + 0.04 * r(k), -2.05 - 0.4 * r(k * 3)], [-2.35 + k * 0.36 + 0.06 * (r(k * 5) - 0.5), 4.32, 0.9], 0.33, 0.06, k % 4 ? 'dark' : 'grey');
  for (const s of [-1, 1]) {
    for (let k = 0; k < 15; k++) t.pole([s * (2.36 + 0.05 * r(k + s)), 0.12 + k * 0.28, -1.75 - 0.35 * r(k * 7 + s)], [s * (2.4 + 0.05 * r(k * 2)), 0.12 + k * 0.28, 0.7], 0.14, 0.13, 'dark', { sides: 7 });
    t.hull([-1.9, 0.6].flatMap((z) => [-0.2, 4.2].flatMap((y) => [2.24, 2.54].map((x): V3 => [s * x, y, z]))), 'wood');
  }
  // (a leaf: upright boards on two ledges and a brace; from its hinge along `d`)
  const leaf = (h: V3, d: [number, number], flat = false) => {
    const at = (u: number, v: number, w: number): V3 => (flat ? [h[0] + d[0] * u - d[1] * v, h[1] + w + 0.03, h[2] + d[1] * u + d[0] * v] : [h[0] + d[0] * u - d[1] * w, h[1] + v, h[2] + d[1] * u + d[0] * w]), up: V3 = flat ? [0, 1, 0] : [-d[1], 0, d[0]];
    for (let k = 0; k < 8; k++) if (!(flat && k === 5)) t.board(at(0.1 + k * 0.205, 0.05 * r(k), 0), at(0.1 + k * 0.205, 2.9 - 0.12 * r(k * 3), 0), 0.198, 0.045, k % 3 ? 'dark' : 'grey', { up });
    for (const v of [0.5, 2.3]) t.board(at(0, v, 0.05), at(1.66, v, 0.05), 0.17, 0.05, 'dark', { up });
    t.board(at(0.08, 0.55, 0.055), at(1.58, 2.25, 0.055), 0.14, 0.045, 'dark', { up });
    if (!flat) t.hull([0, 1.66].flatMap((u) => [0, 2.85].flatMap((v) => [-0.03, 0.08].map((w) => at(u, v, w)))), 'wood');
  };
  leaf([-1.86, 0.02, -1.95], [-0.5, -0.866]);
  leaf([3.3, 0.02, -5.6], [0.94, 0.34], true);
  return t;
}

/** the privy behind the cabin, its door swung open on one hinge, and the wash line with what was left on it */
export function layYard(ground: Ground): Timber {
  const L = CABIN.level, t = new Timber([L.x, L.y, L.z], L.rot, 3), c = Math.cos(L.rot), s = Math.sin(L.rot), g = (x: number, z: number) => ground(L.x + x * c + z * s, L.z - x * s + z * c) - L.y;
  const px = 7.6, pz = -5.4, W = 0.62, D = 0.66, y = g(px, pz) + 0.02, at = (x: number, h: number, z: number): V3 => [px + x, y + h, pz + z];
  // (leaning a little: its posts are set in the ground and one has sunk)
  const lean = (x: number, h: number, z: number): V3 => at(x + h * 0.03, h, z + h * 0.02);
  for (const [x, z, h] of [[-W, -D, 1.95], [W, -D, 1.95], [-W, D, 2.25], [W, D, 2.25]] as [number, number, number][]) t.board(lean(x, -0.35, z), lean(x, h, z), 0.09, 0.09, 'dark', { solid: 'wood' });
  for (let k = 0; k < 7; k++) {
    const x = -W + 0.06 + k * 0.19;
    t.board(lean(x, 0, -D - 0.05), lean(x, 1.95 + 0.02 * (k % 3), -D - 0.05), 0.175, 0.025, 'grey', { up: [0, 0, 1] });
    for (const q of [-1, 1]) t.board(lean(q * (W + 0.05), 0, -D + 0.06 + k * 0.195), lean(q * (W + 0.05), 1.96 + k * 0.045 - 0.03 * (k % 2), -D + 0.06 + k * 0.195), 0.18, 0.025, 'grey', { up: [1, 0, 0] });
    // (the roof: boards front to back, felt gone)
    t.board(lean(-W - 0.12 + k * 0.23, 2.33, D + 0.25), lean(-W - 0.12 + k * 0.23, 1.97, -D - 0.22), 0.22, 0.028, 'dark');
  }
  t.board(lean(-W, 0.42, -0.2), lean(W, 0.42, -0.2), 0.5, 0.04); // (the seat)
  t.board(lean(-W, 0.2, 0.05), lean(W, 0.2, 0.05), 0.4, 0.03, 'grey', { up: [0, 0, 1] });
  for (let k = 0; k < 5; k++) { const d = 0.08 + k * 0.2, a = 1.9; t.board(lean(-W + Math.cos(a) * d, 0.08, D + 0.06 + Math.sin(a) * d), lean(-W + Math.cos(a) * d, 1.95 - 0.02 * (k % 2), D + 0.06 + Math.sin(a) * d), 0.19, 0.025, 'grey', { up: [Math.sin(a), 0, -Math.cos(a)] }); }
  t.hull([-W - 0.07, W + 0.07].flatMap((x) => [0, 1.95].flatMap((h) => [at(x, h, -D - 0.07), at(x, h, -D + 0.03)])), 'wood');
  for (const q of [-1, 1]) t.hull([-D, D].flatMap((z) => [0, 1.95].flatMap((h) => [at(q * W, h, z), at(q * (W + 0.08), h, z)])), 'wood');
  t.board(at(-W, 0.02, 0.2), at(W, 0.02, 0.2), 0.9, 0.05);
  // the wash line: from a post to a post, sagging, three things on it
  const a: V3 = [-6.2, g(-6.2, 4.6), 4.6], b: V3 = [-10.4, g(-10.4, -0.4), -0.4], rope = (u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + 1.75 + (b[1] - a[1]) * u - 0.22 * (1 - (2 * u - 1) ** 2), a[2] + (b[2] - a[2]) * u];
  for (const q of [a, b]) { t.pole([q[0], q[1] - 0.4, q[2]], [q[0] + 0.05, q[1] + 1.95, q[2]], 0.055, 0.045, 'dark', { sides: 6, solid: 'wood' }); }
  for (let k = 0; k < 8; k++) t.pole(rope(k / 8), rope((k + 1) / 8), 0.006, 0.006, 'rope', { sides: 3, bow: 0 });
  for (const [u, w, h, tatter] of [[0.2, 0.95, 1.1, 0.1], [0.45, 0.55, 0.65, 0.04], [0.68, 1.1, 0.85, 0.24]]) {
    const L0 = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / L0, nz = (b[0] - a[0]) / L0, geo = new THREE.PlaneGeometry(w, h, 8, 6), pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const v = pos.getX(i) / L0, d = h / 2 - pos.getY(i), r = rope(u + v), fold = 0.05 * Math.sin(pos.getX(i) * 9 + u * 20) * (0.3 + d) + 0.09 * d * d, low = d > h - 0.02 ? tatter * Math.abs(Math.sin(pos.getX(i) * 17)) : 0;
      pos.setXYZ(i, r[0] + nx * fold, r[1] - d + low, r[2] + nz * fold);
    }
    geo.computeVertexNormals();
    t.shape('cloth', geo);
  }
  return t;
}

/** the graves: a cross of the old sort on most (its bars pegged to the post, the lowest askew), leaning as the ground has moved; iron fences about some */
export function layGraves(ground: Ground): Timber {
  const t = new Timber([0, 0, 0], 0, 4);
  CHAPEL.graves.forEach(([x, z, rot, tall, lean], n) => {
    const y = ground(x, z), c = Math.cos(rot), s = Math.sin(rot), slope = lean * 0.4;
    // (the foot of the grave lies east of the cross, as they are dug: a frame of boards round it, sunk)
    const p = (u: number, h: number, v: number): V3 => { const X = u + h * slope, Z = v + h * lean * 0.35, wx = x + X * c + Z * s, wz = z - X * s + Z * c; return [wx, (h < 0.3 ? ground(wx, wz) : y) + h, wz]; };
    if (n % 3 !== 1) for (const [a, b] of [[[0.25, -0.42], [2.05, -0.42]], [[0.25, 0.42], [2.05, 0.42]], [[2.05, -0.42], [2.05, 0.42]]]) t.board(p(a[0], 0.06, a[1]), p(b[0], 0.05, b[1]), 0.05, 0.2, 'dark');
    if (tall) {
      const w = 0.1 + 0.02 * (n % 3), k = n % 4 === 2 ? 'grey' : 'dark', out = 0.036;
      t.board(p(0, -0.4, 0), p(0, tall, 0), w, 0.07, k, { up: [c, 0, -s], solid: 'wood' });
      t.board(p(out, tall * 0.74, -0.42), p(out, tall * 0.74, 0.42), w, 0.045, k, { up: [c, 0, -s] });
      t.board(p(out, tall * 0.9, -0.2), p(out, tall * 0.9, 0.2), w * 0.9, 0.045, k, { up: [c, 0, -s] });
      t.board(p(out, tall * 0.36 + 0.1, -0.25), p(out, tall * 0.36 - 0.1, 0.25), w * 0.9, 0.045, k, { up: [c, 0, -s] });
    } else {
      // (one lies where it fell)
      t.board(p(0.5, 0.05, -0.7), p(1.75, 0.12, 0.35), 0.11, 0.07, 'dark');
      t.board(p(1.1, 0.16, 0.25), p(1.6, 0.1, -0.45), 0.1, 0.045, 'dark');
    }
    // (and round some, the low iron fence a family put up, a side of it down)
    if (n % 4 !== 0) return;
    const R: [number, number][] = [[-0.5, -0.95], [2.5, -0.95], [2.5, 0.95], [-0.5, 0.95]];
    for (let q = 0; q < 4; q++) {
      const a = R[q], b = R[(q + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), gone = q === (n / 4) % 4, up = gone ? 0.16 : 0.82, n0 = Math.round(L / 0.16);
      t.board(p(a[0], -0.25, a[1]), p(a[0], 0.95, a[1]), 0.045, 0.045, 'iron');
      if (gone) continue;
      for (const h of [0.2, up]) t.board(p(a[0], h + 0.31, a[1]).map((v, i) => (i === 1 ? v - 0.31 : v)) as V3, p(b[0], h + 0.31, b[1]).map((v, i) => (i === 1 ? v - 0.31 : v)) as V3, 0.02, 0.028, 'iron');
      for (let k = 1; k < n0; k++) { const u = k / n0, qx = a[0] + (b[0] - a[0]) * u, qz = a[1] + (b[1] - a[1]) * u; t.board(p(qx, 0.31, qz).map((v, i) => (i === 1 ? v - 0.2 : v)) as V3, p(qx, 0.31 + up, qz).map((v, i) => (i === 1 ? v - 0.24 : v)) as V3, 0.014, 0.014, 'iron'); }
    }
  });
  return t;
}
