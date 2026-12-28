// The fire tower on the rim over the empty valley: four battered legs of round timber on stone feet, braced in three
// bays, a square stair climbing inside them eight flights to a boarded cab with a tin roof and no glass left, from where
// the whole valley is seen. Its measures are src/sim/valley.ts LOOKOUT; laid with the valley's timber (timber.ts).

import { LOOKOUT, TOWER } from '../../sim/valley';
import { Timber, type V3 } from './timber';

export function layTower(ground: (x: number, z: number) => number): Timber {
  const T = TOWER.level, L = LOOKOUT, t = new Timber([T.x, T.y, T.z], 0, 5), D = L.deck, S = L.stair, w = L.tread;
  const leg = (sx: number, sz: number, y: number): V3 => { const h = L.foot + (L.head - L.foot) * (y / D); return [sx * h, y, sz * h]; };
  const corners: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]], under = (x: number, z: number) => ground(T.x + x, T.z + z) - T.y;
  for (const [sx, sz] of corners) {
    const f = under(sx * L.foot, sz * L.foot);
    // (a foot of stone let into the ground, the leg off it to the deck in two lengths, lapped)
    t.board([sx * L.foot * 1.01, f - 0.5, sz * L.foot * 1.01], [sx * L.foot * 1.005, f + 0.22, sz * L.foot * 1.005], 0.62, 0.62, 'dark', { up: [1, 0, 0], solid: 'rock' });
    t.pole(leg(sx, sz, f + 0.1), leg(sx, sz, D * 0.52), 0.165, 0.15, 'dark', { sides: 8, solid: 'wood', bow: 0.02 });
    t.pole(leg(sx, sz, D * 0.47).map((v, k) => (k === 1 ? v : v * 0.965)) as V3, leg(sx, sz, D - 0.1), 0.145, 0.125, 'dark', { sides: 8, solid: 'wood', bow: 0.02 });
  }
  // (three bays of braces on each face, a girt between them; the way in, on the west, open at the ground)
  const bays = [0.35, 4.9, 9.6, D - 0.4];
  for (let k = 0; k < 4; k++) {
    const [a, b] = [corners[k], corners[(k + 1) % 4]], west = a[0] < 0 && b[0] < 0;
    for (let i = 0; i < 3; i++) {
      const [y0, y1] = [bays[i], bays[i + 1]];
      t.pole(leg(...a, y1), leg(...b, y1), 0.075, 0.07, 'dark', { sides: 6 });
      if (west && i === 0) continue;
      t.board(leg(...a, y0 + 0.15), leg(...b, y1 - 0.15), 0.16, 0.05, 'grey', { up: [a[1] === b[1] ? 0 : 1, 0, a[1] === b[1] ? 1 : 0], ...(i === 0 ? { solid: 'wood' as const } : {}) });
      // (one brace has come off its bolts on the north face)
      if (!(k === 2 && i === 1)) t.board(leg(...b, y0 + 0.15), leg(...a, y1 - 0.15), 0.16, 0.05, 'grey', { up: [a[1] === b[1] ? 0 : 1, 0, a[1] === b[1] ? 1 : 0], ...(i === 0 ? { solid: 'wood' as const } : {}) });
      else t.board(leg(...b, y0 + 0.15), [leg(...b, y0)[0] * 0.8, y0 - 2.6, leg(...b, y0)[2] * 1.02], 0.16, 0.05, 'grey', { up: [0, 0, 1] });
    }
  }
  // THE STAIR: flights along the sides of a square, each a sixth part of the way round less its corners' landings
  const at = [[-S, S], [S, S], [S, -S], [-S, -S]] as [number, number][], rise = D / L.flights, half = w + 0.02;
  for (let k = 0; k < L.flights; k++) {
    const [ax, az] = at[k % 4], [bx, bz] = at[(k + 1) % 4], len = 2 * S, ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux, y0 = k * rise, y1 = y0 + rise;
    const run0 = half, run1 = len - half, p = (d: number, off: number, y: number): V3 => [ax + ux * d + nx * off, y, az + uz * d + nz * off];
    for (const s of [-1, 1]) t.board(p(run0 - 0.1, s * w, y0 - 0.1), p(run1, s * w, y1 - 0.13), 0.05, 0.24, 'dark');
    for (let q = 1; q <= 9; q++) if (!(k === 5 && q === 4)) { const d = run0 + ((run1 - run0) * (q - 0.5)) / 9, y = y0 + (rise * q) / 9 - 0.02; t.board(p(d, -w, y), p(d, w, y), 0.27, 0.04, 'grey'); }
    // (what holds a body up: a slope as steep as the stair, 39 degrees; and a landing at its head)
    t.hull([p(run0 - 0.12, -w, y0), p(run0 - 0.12, w, y0), p(run1, -w, y1), p(run1, w, y1), p(run0 + 0.3, -w, y0 - 0.1), p(run0 + 0.3, w, y0 - 0.1), p(run1, -w, y1 - 0.25), p(run1, w, y1 - 0.25)], 'wood');
    if (k < L.flights - 1) {
      for (let q = 0; q < 4; q++) { const d = -half + ((q + 0.5) * 2 * half) / 4; t.board([bx + d, y1, bz - half], [bx + d, y1, bz + half], 0.2, 0.045, 'grey'); }
      t.hull([[bx - half, y1 + 0.02, bz - half], [bx + half, y1 + 0.02, bz - half], [bx - half, y1 + 0.02, bz + half], [bx + half, y1 + 0.02, bz + half], [bx - half, y1 - 0.16, bz - half], [bx + half, y1 - 0.16, bz - half], [bx - half, y1 - 0.16, bz + half], [bx + half, y1 - 0.16, bz + half]], 'wood');
      // (the landing hung off the leg beside it)
      t.pole([bx * 0.8, y1 - 0.12, bz * 0.8], leg(Math.sign(bx), Math.sign(bz), y1 - 0.12), 0.07, 0.065, 'dark', { sides: 6 });
      // (its rail round the outside of the corner)
      const ox = Math.sign(bx) * half, oz = Math.sign(bz) * half;
      for (const [cx, cz] of [[-ox, oz], [ox, oz], [ox, -oz]]) t.board([bx + cx, y1 - 0.1, bz + cz], [bx + cx, y1 + 1, bz + cz], 0.07, 0.07, 'grey');
      for (const [c, d] of [[[-ox, oz], [ox, oz]], [[ox, oz], [ox, -oz]]]) {
        for (const h of [0.55, 0.98]) t.board([bx + c[0], y1 + h, bz + c[1]], [bx + d[0], y1 + h, bz + d[1]], 0.045, 0.09, 'grey');
        t.hull([0, 1].flatMap((h) => [c, d].flatMap(([x, z]): V3[] => [[bx + x, y1 + h, bz + z], [bx + x * 1.1, y1 + h, bz + z * 1.1]])), 'wood');
      }
    }
    // (the flight's own rails: the outer one solid, a fall off it is a fall to the ground)
    for (const s of [-1, 1]) {
      t.board(p(run0, s * w, y0 + 0.98), p(run1, s * w, y1 + 0.98), 0.045, 0.09, 'grey');
      if (s < 0) t.board(p(run0, s * w, y0 + 0.55), p(run1, s * w, y1 + 0.55), 0.045, 0.09, 'grey');
      t.hull([p(run0, s * w, y0), p(run1, s * w, y1), p(run0, s * w, y0 + 1), p(run1, s * w, y1 + 1), p(run0, s * (w + 0.05), y0), p(run1, s * (w + 0.05), y1), p(run0, s * (w + 0.05), y0 + 1), p(run1, s * (w + 0.05), y1 + 1)], 'wood');
    }
  }
  // THE CAB. Its floor, open over the last flight (which runs north to south up its west side) and the turn before it
  const H = L.half, hx = -S + w + 0.06, hz = S - half, open = (x: number, z: number) => x > -S - w - 0.08 && z > -S - half && ((x < hx && z < hz) || (z < -S + half && x < hx + 0.75));
  for (const c of [-1, 1]) for (const e of [-H, -H * 0.34, H * 0.34, H]) if (!(c < 0 && Math.abs(e) < H)) t.board([-H, D - 0.16, e * 0.98], [H, D - 0.16, e * 0.98], 0.1, 0.2, 'dark');
  for (let k = 0; k < 27; k++) {
    const z = -H + 0.1 + k * 0.2;
    let from = -H;
    for (let x = -H; x <= H + 0.01; x += 0.05) {
      const o = open(x, z);
      if (o || x > H - 0.04) { if (x - from > 0.1) t.board([from, D - 0.02, z], [Math.min(x, H), D - 0.02, z], 0.19, 0.045, 'grey'); from = x + 0.05; }
    }
  }
  const slab = (x0: number, x1: number, z0: number, z1: number) => t.hull([D, D - 0.14].flatMap((y) => [[x0, y, z0], [x1, y, z0], [x0, y, z1], [x1, y, z1]] as V3[]), 'wood');
  slab(-H, -S - w - 0.08, -H, H); slab(-S - w - 0.08, H, -H, -S - half); slab(-S - w - 0.08, hx, hz, H); slab(hx, hx + 0.75, -S + half, H); slab(hx + 0.75, H, -S - half, H);
  // (its walls waist high, boards laid flat; a post at each corner and either side of the openings; one board of the south wall gone)
  for (let k = 0; k < 4; k++) {
    const [a, b] = [corners[k], corners[(k + 1) % 4]], pt = (u: number, y: number): V3 => [(a[0] + (b[0] - a[0]) * u) * H, D + y, (a[1] + (b[1] - a[1]) * u) * H], side: V3 = a[1] === b[1] ? [0, 0, 1] : [1, 0, 0];
    for (let q = 0; q < 5; q++) if (!(k === 0 && q === 3)) t.board(pt(0, 0.12 + q * 0.205), pt(1, 0.12 + q * 0.205), 0.2, 0.035, 'grey', { up: side });
    t.board(pt(0, 1.07), pt(1, 1.07), 0.17, 0.05, 'grey');
    for (const u of [0, 0.36, 0.64]) t.board(pt(u, 0), pt(u, L.roof), 0.11, 0.11, 'dark', u ? {} : { solid: 'wood' });
    t.board(pt(0, L.roof), pt(1, L.roof), 0.12, 0.16, 'dark');
    t.hull([0, 1.08].flatMap((y) => [pt(0, y), pt(1, y), pt(0, y).map((v, i) => (i === 1 ? v : v * 1.03)) as V3, pt(1, y).map((v, i) => (i === 1 ? v : v * 1.03)) as V3]), 'wood');
  }
  // (a rail round the way up)
  for (const [c, d] of [[[hx + 0.02, hz - 0.1], [hx + 0.02, -S + half]], [[hx + 0.02, -S + half + 0.02], [hx + 0.8, -S + half + 0.02]], [[hx + 0.8, -S + half], [hx + 0.8, -S - half]]] as [number, number][][]) {
    for (const h of [0.5, 0.95]) t.board([c[0], D + h, c[1]], [d[0], D + h, d[1]], 0.045, 0.09, 'grey');
    t.board([c[0], D, c[1]], [c[0], D + 1, c[1]], 0.07, 0.07, 'grey');
    t.hull([0, 1].flatMap((h) => [c, d].flatMap(([x, z]): V3[] => [[x, D + h, z], [x + 0.05, D + h, z + 0.05]])), 'wood');
  }
  // THE ROOF: four slopes of sheet iron on rafters, out past the walls, a stovepipe through it
  const E = H + 0.55, y0 = D + L.roof + 0.02, y1 = y0 + 1.25;
  for (let k = 0; k < 4; k++) {
    const [a, b] = [corners[k], corners[(k + 1) % 4]];
    t.board([a[0] * E, y0 - 0.1, a[1] * E], [0, y1 - 0.08, 0], 0.09, 0.12, 'dark');
    // (each slope in sheets laid up it, the outer ones cut to the hip)
    const N = 7;
    for (let q = 0; q < N; q++) {
      const u = (q + 0.5) / N * 2 - 1, reach = 1 - Math.abs(u) * 0.86, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ax = mx ? 0 : 1, az = mx ? 1 : 0;
      const lift = 0.02 + 0.015 * ((q * 7) % 3), foot: V3 = [mx * E + ax * u * E, y0 + lift, mz * E + az * u * E], head: V3 = [mx * E * (1 - reach) + ax * u * E, y0 + (y1 - y0) * reach + lift, mz * E * (1 - reach) + az * u * E];
      t.board(foot, head, (2 * E) / N + 0.05, 0.014, 'tin');
    }
  }
  t.pole([1.9, D + 0.7, -1.9], [1.9, y1 + 0.35, -1.9], 0.07, 0.07, 'tin', { sides: 8 });
  return t;
}
