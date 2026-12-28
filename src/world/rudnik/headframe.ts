// THE HEADFRAME (копёр) and what is about it on the north rim: thirty metres from the yard to its wheels, so that the mine is
// known from the far rim, from the road and from the sand beyond the canyon. Its foot is boarded in round the shaft; a
// stair goes up its side to a platform that looks over everything, which is the best and the most looked-at place in
// the town; a boarded gallery goes from there down to the crusher. And the water tower.

import { ADIT, HEAD } from '../../sim/rudnik-works';
import { hang } from './signs';
import { mix, type Kit, type P3, type Stuff } from './timber';
import { postDown } from './trestle';

type Ground = (x: number, z: number) => number;
/** an opening in a wall of boards: along it from a to b, from a height to a height */
interface Hole { a: number; b: number; y0: number; y1: number }

/** a wall of boards on its frame, square to the world, from one corner to another; solid but for its openings */
export function boarded(k: Kit, stuff: Stuff, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, holes: Hole[] = []) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), o = alongX ? x0 : z0, L = alongX ? x1 - x0 : z1 - z0, t = 0.05;
  const put = (a: number, b: number, h0: number, h1: number) => {
    if (b - a < 0.02 || h1 - h0 < 0.02) return;
    if (alongX) k.box(stuff, o + a, o + b, h0, h1, z0 - t, z0 + t, { solid: true, along: 'y' });
    else k.box(stuff, x0 - t, x0 + t, h0, h1, o + a, o + b, { solid: true, along: 'y' });
  };
  let from = 0;
  for (const h of [...holes].sort((p, q) => p.a - q.a)) {
    put(from, h.a, y0, y1);
    put(h.a, h.b, y0, h.y0);
    put(h.a, h.b, h.y1, y1);
    from = h.b;
  }
  put(from, L, y0, y1);
}

export function buildHeadframe(k: Kit, ground: Ground) {
  const { x, z, y, top } = HEAD, half = (h: number) => HEAD.foot + ((HEAD.neck - HEAD.foot) * (h - y)) / (top - y);
  k.part = 'head';
  const corner = (h: number, sx: number, sz: number): P3 => [x + sx * half(h), h, z + sz * half(h)];
  // the four legs, riveted iron, on blocks; girts and braces from tier to tier on each face
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.beam('rust', corner(y - 0.3, sx, sz), corner(top, sx, sz), 0.36, 0.36, { solid: true, up: [0, 0, 1] });
    const [fx, , fz] = corner(y, sx, sz);
    k.box('concrete', fx - 0.55, fx + 0.55, y - 1.2, y + 0.35, fz - 0.55, fz + 0.55, { solid: true });
  }
  const tiers = [y + 5.3, HEAD.deck - 0.35, 25.4, 29.2, top];
  for (let i = 0; i < tiers.length; i++) {
    const h = tiers[i], g = i ? tiers[i - 1] : 0;
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
      k.beam('rust', corner(h, a[0], a[1]), corner(h, b[0], b[1]), 0.22, 0.26);
      if (i) k.beam('rust', corner(g, a[0], a[1]), corner(h, b[0], b[1]), 0.12, 0.12).beam('rust', corner(g, b[0], b[1]), corner(h, a[0], a[1]), 0.12, 0.12);
    }
  }
  // THE FOOT, boarded in: carts in from the track on the north, a man's door to the south, windows; a skirt of iron round the legs over it
  const B = 4.0, h1 = y + 5.2, wx0 = x - B, wx1 = x + B, wz0 = z - B, wz1 = z + B;
  boarded(k, 'red', wx0, wz1, wx1, wz1, y - 0.6, h1, [{ a: 0.8, b: 2.1, y0: y, y1: y + 2.4 }, { a: 3.4, b: 4.8, y0: y + 1.3, y1: y + 2.9 }, { a: 5.6, b: 7.0, y0: y + 1.3, y1: y + 2.9 }]);
  boarded(k, 'red', wx0, wz0, wx1, wz0, y - 0.6, h1, [{ a: 2.4, b: 5.6, y0: y, y1: y + 3.3 }]);
  boarded(k, 'red', wx0, wz0, wx0, wz1, y - 0.6, h1, [{ a: 1.4, b: 2.8, y0: y + 1.3, y1: y + 2.9 }]);
  boarded(k, 'red', wx1, wz0, wx1, wz1, y - 0.6, h1, [{ a: 3.2, b: 4.6, y0: y + 1.3, y1: y + 2.9 }]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam('timber', [x + sx * B, y - 0.4, z + sz * B], [x + sx * B, h1, z + sz * B], 0.2, 0.2);
  const e = B + 0.45, m = half(h1 + 1.5) - 0.1, lo = h1 - 0.1, hi = h1 + 1.5;
  for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) k.face('tin', [x + a[0] * e, lo, z + a[1] * e], [x + b[0] * e, lo, z + b[1] * e], [x + b[0] * m, hi, z + b[1] * m], [x + a[0] * m, hi, z + a[1] * m], { both: true });
  // the floor round the shaft, a rail at its edge but where the stair goes down
  const S = ADIT.shaft, f = HEAD.floor, n = B - 0.06, w = n - S;
  k.deck([x - n, f, z - S - w / 2], [x + n, f, z - S - w / 2], w, { bearers: false }).deck([x - n, f, z + S + w / 2], [x + n, f, z + S + w / 2], w, { bearers: false });
  k.deck([x - S - w / 2, f, z - S], [x - S - w / 2, f, z + S], w, { bearers: false }).deck([x + S + w / 2, f, z - S], [x + S + w / 2, f, z + S], w, { bearers: false });
  k.rail([[x + S - 1.12, f, z + S], [x - S, f, z + S], [x - S, f, z - S], [x + S, f, z - S], [x + S, f, z + S]], { stuff: 'rust', every: 1.5 });
  hang(k, 'load', [x, y + 3.85, z - B - 0.07], Math.PI, 2.6, false);
  hang(k, 'mine', [x, 27.1, z + half(27.1) + 0.2], 0, 4.6);
  hang(k, 'mine', [x, 27.1, z - half(27.1) - 0.2], Math.PI, 4.6);
  // THE STAIR up its west side, two flights by turns, to the platform
  const rise = (HEAD.deck - f) / 3, a0 = z + 4.2, a1 = z + 0.8, l1 = x - 4.85, l2 = x - 6.2, mid = (l1 + l2) / 2, wide = 2.6;
  k.stairs([l1, f + rise, a1], [l1, y + 0.06, a0], 1.2, { iron: true, rail: 'both' });
  k.deck([mid, f + rise, a1 - 1.25], [mid, f + rise, a1], wide, { bearers: false });
  k.stairs([l2, f + 2 * rise, a0], [l2, f + rise, a1], 1.2, { iron: true, rail: 'both' });
  k.deck([mid, f + 2 * rise, a0], [mid, f + 2 * rise, a0 + 1.25], wide, { bearers: false });
  k.stairs([l1, HEAD.deck, a1], [l1, f + 2 * rise, a0], 1.2, { iron: true, rail: 'both' });
  k.deck([mid, HEAD.deck, a1 - 1.25], [mid, HEAD.deck, a1], wide, { bearers: false });
  const west = mid - wide / 2, east = mid + wide / 2;
  k.rail([[east, f + rise, a1 - 1.25], [west, f + rise, a1 - 1.25], [west, f + rise, a1]], { stuff: 'rust', every: 1.4 }).rail([[west, f + 2 * rise, a0], [west, f + 2 * rise, a0 + 1.25], [east, f + 2 * rise, a0 + 1.25], [east, f + 2 * rise, a0]], { stuff: 'rust', every: 1.4 });
  k.rail([[east, HEAD.deck, a1 - 1.25], [west, HEAD.deck, a1 - 1.25], [west, HEAD.deck, a1], [mid, HEAD.deck, a1]], { stuff: 'rust', every: 1.4 });
  for (const px of [west, east]) for (const pz of [a1 - 1.25, a0 + 1.25]) postDown(k, ground, px, HEAD.deck - 0.1, pz, 0.16, 0, 0, 'rust');
  for (const px of [west, east]) k.beam('rust', [px, f + rise - 0.1, a1 - 1.25], [px, f + 2 * rise - 0.1, a0 + 1.25], 0.07, 0.09).beam('rust', [px, y + 0.2, a0 + 1.25], [px, f + rise - 0.1, a1 - 1.25], 0.07, 0.09);
  // THE PLATFORM round it, boards on brackets, iron wired to the rail where one would want it
  const D = HEAD.deck, o = 4.3, i = half(D) - 0.35, pw = o - i;
  k.deck([x - o, D, z - o + pw / 2], [x + o, D, z - o + pw / 2], pw, { bearers: false }).deck([x - o, D, z + o - pw / 2], [x + o, D, z + o - pw / 2], pw, { bearers: false });
  k.deck([x - o + pw / 2, D, z - i], [x - o + pw / 2, D, z + i], pw, { bearers: false }).deck([x + o - pw / 2, D, z - i], [x + o - pw / 2, D, z + i], pw, { bearers: false });
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.beam('rust', [x + s * half(D - 1.8), D - 1.9, z + q * half(D - 1.8)], [x + s * o, D - 0.2, z + q * o], 0.1, 0.12).beam('rust', [x + s * o, D - 0.2, z - o], [x + s * o, D - 0.2, z + o], 0.1, 0.16).beam('rust', [x - o, D - 0.2, z + q * o], [x + o, D - 0.2, z + q * o], 0.1, 0.16);
  // (its rail: open on the west where the stair comes up, on the east where the gallery goes)
  k.rail([[x - o, D, a1], [x - o, D, z + o], [x + o, D, z + o], [x + o, D, z - 0.4]], { stuff: 'rust', every: 1.6 }).rail([[x + o, D, z - 2.6], [x + o, D, z - o], [x - o, D, z - o], [x - o, D, a1 - 1.25]], { stuff: 'rust', every: 1.6 });
  for (const [ax, az, bx, bz] of [[-3.9, o, -1.2, o], [1.0, o, 3.2, o], [o, 1.0, o, 3.4], [-2.6, -o, 0.2, -o]]) k.beam('tin', [x + ax, D + 0.52, z + az], [x + bx, D + 0.5, z + bz], 0.03, 1.0, { solid: true });
  k.box('timber', x + 2.95, x + 3.9, D, D + 0.62, z + 2.9, z + 3.6, { solid: true });
  // THE HEAD: bearers, the two wheels, a roof of iron over them; the ropes down the shaft to the cage and back to the winding house
  const wz = z - 1.72, wy = top + 1.55, wr = 1.72, rope = z;
  for (const s of [-1.35, 0, 1.35]) k.beam('rust', [x + s, top + 0.1, z - 4.4], [x + s, top + 0.1, z + 2.3], 0.2, 0.34).beam('rust', [x + s, top + 0.2, wz], [x + s, wy, wz], 0.3, 0.2, { up: [1, 0, 0] });
  for (const s of [-0.68, 0.68]) k.wheel('rust', [x + s, wy, wz], [1, 0, 0], wr, { spokes: 8, rim: 0.16, deep: 0.13, from: 0.3 });
  k.rod('rust', [x - 1.6, wy, wz], [x + 1.6, wy, wz], 0.09, 8);
  k.deck([x - 1.9, top + 0.34, z + 1.4], [x + 1.9, top + 0.34, z + 1.4], 1.6, { bearers: false });
  const ry = wy + 2.5;
  for (const sx of [-1.9, 1.9]) for (const zz of [z - 4.3, z + 2.2]) k.beam('rust', [x + sx, top, zz], [x + sx, ry, zz], 0.14, 0.14);
  for (const s of [-1, 1]) k.beam('tin', [x, ry + 0.75, (z - 4.3 + z + 2.2) / 2], [x + s * 2.4, ry - 0.05, (z - 4.3 + z + 2.2) / 2], 7.5, 0.05);
  k.beam('timber', [x, ry + 0.72, z - 4.6], [x, ry + 0.72, z + 2.5], 0.12, 0.14);
  for (const zz of [z - 4.3, z + 2.2]) k.beam('rust', [x - 1.9, ry, zz], [x + 1.9, ry, zz], 0.1, 0.12).beam('rust', [x, ry, zz], [x, ry + 0.7, zz], 0.1, 0.1);
  const cage = 11.2;
  for (const s of [-0.68, 0.68]) k.rod('rail', [x + s * 0.4, cage + 2.4, rope], [x + s, wy, rope], 0.025, 5).rod('rail', [x + s, wy + 0.4, wz - wr], [x + s * 0.7, 18.4, -572.2], 0.025, 5);
  // (the guides the cage ran in, from the shaft's foot to the head)
  for (const s of [-0.86, 0.86]) k.beam('timber', [x + s, ADIT.y, rope], [x + s, top, rope], 0.12, 0.14, { up: [0, 0, 1] });
  // the cage, stopped where the power left it
  k.box('rust', x - 0.76, x + 0.76, cage - 0.1, cage, rope - 0.76, rope + 0.76).box('tin', x - 0.8, x + 0.8, cage + 2.15, cage + 2.2, rope - 0.8, rope + 0.8);
  for (const sx of [-0.72, 0.72]) for (const sz of [-0.72, 0.72]) k.beam('rust', [x + sx, cage, rope + sz], [x + sx, cage + 2.15, rope + sz], 0.07, 0.07);
  for (const sx of [-0.74, 0.74]) for (const h of [0.4, 0.8, 1.2]) k.beam('rust', [x + sx, cage + h, rope - 0.72], [x + sx, cage + h, rope + 0.72], 0.03, 0.06);
  k.beam('rust', [x - 0.5, cage + 2.2, rope], [x, cage + 2.75, rope], 0.06, 0.06).beam('rust', [x + 0.5, cage + 2.2, rope], [x, cage + 2.75, rope], 0.06, 0.06);
  k.solid('metal', [x, cage - 0.1, rope], [x, cage + 2.25, rope], 1.5, 1.5, [0, 0, 1]);
  // THE BACKSTAYS, raking to the north against the pull of the ropes
  const st = (s: number): [P3, P3] => { const g = ground(x + s * 3.6, -567.4); return [[x + s * 1.9, top, z - 1.9], [x + s * 3.6, g - 0.3, -567.4]]; };
  for (const s of [-1, 1]) { const [a, b] = st(s); k.beam('rust', b, a, 0.34, 0.42, { solid: true }); k.box('concrete', b[0] - 0.7, b[0] + 0.7, b[1] - 1, b[1] + 0.75, b[2] - 0.9, b[2] + 0.8, { solid: true }); }
  for (let q = 1; q < 6; q++) { const [a, b] = st(-1), [c, d] = st(1), t = q / 6; k.beam('rust', mix(a, b, t), mix(c, d, t), 0.16, 0.2); if (q < 5) k.beam('rust', mix(a, b, t), mix(c, d, t + 1 / 6), 0.09, 0.1).beam('rust', mix(c, d, t), mix(a, b, t + 1 / 6), 0.09, 0.1); }

  // THE GALLERY down to the crusher: a corridor of boards on two trestles, a slit left every few metres
  const g0: P3 = [x + o, D, z - 1.5], g1: P3 = [-2016.3, 17.4, z - 1.5], at = (q: number, h: number, s: number): P3 => { const p = mix(g0, g1, q); return [p[0], p[1] + h, p[2] + s]; };
  k.deck(g0, g1, 2.2, { bearers: true });
  for (const s of [-1.1, 1.1]) for (let q = 0; q < 6; q++) {
    const a = q / 6, b = (q + 1) / 6, slit = q % 2 === (s > 0 ? 0 : 1);
    for (const [h0, h1b] of slit ? [[0, 1.05], [1.62, 2.2]] : [[0, 2.2]]) { k.beam('red', at(a, (h0 + h1b) / 2, s), at(b, (h0 + h1b) / 2, s), 0.05, h1b - h0, { solid: true, open: true }); }
    k.beam('timber', at(a, 0, s), at(a, 2.25, s), 0.11, 0.11);
  }
  for (const s of [-1, 1]) {
    const c = [at(-0.02, 2.82, 0), at(1.01, 2.82, 0), at(1.01, 2.16, s * 1.36), at(-0.02, 2.16, s * 1.36)];
    k.face('tin', c[0], c[1], c[2], c[3], { both: true, turned: true });
    k.beam('timber', at(0, 2.2, s * 1.12), at(1, 2.2, s * 1.12), 0.1, 0.12);
  }
  k.solid('metal', at(0, 2.6, 0), at(1, 2.6, 0), 2.4, 0.3);
  for (const [px, q] of [[-2026.8, 0.32], [-2020.6, 0.72]]) { const p = at(q, -0.35, 0); for (const s of [-1.05, 1.05]) postDown(k, ground, px, p[1] - 0.3, p[2] + s, 0.22, 0, s * 0.07); k.beam('timber', [px, p[1] - 0.1, p[2] - 1.4], [px, p[1] - 0.1, p[2] + 1.4], 0.22, 0.26); const gy = ground(px, p[2]) + 0.6; k.beam('timber', [px + 0.14, gy, p[2] - 1.3], [px + 0.14, p[1] - 0.6, p[2] + 1.05], 0.07, 0.18).beam('timber', [px - 0.14, gy, p[2] + 1.3], [px - 0.14, p[1] - 0.6, p[2] - 1.05], 0.07, 0.18); }
}

export function buildWaterTower(k: Kit, ground: Ground) {
  const x = -1997, z = -573, g = ground(x, z), y = g + 7.4, r = 2.3, n = 6;
  k.part = 'head';
  const p = (i: number, q: number, h: number): P3 => { const a = (i / n) * Math.PI * 2 + 0.2; return [x + Math.cos(a) * q, h, z + Math.sin(a) * q]; };
  for (let i = 0; i < n; i++) {
    const foot = p(i, r + 0.75, ground(p(i, r + 0.75, 0)[0], p(i, r + 0.75, 0)[2]) - 0.3), top = p(i, r - 0.15, y), next = p(i + 1, r - 0.15, y), nf = p(i + 1, r + 0.75, g);
    k.beam('timber', foot, top, 0.24, 0.24, { solid: true, up: [0, 0, 1] });
    k.box('concrete', foot[0] - 0.35, foot[0] + 0.35, foot[1] - 0.5, foot[1] + 0.55, foot[2] - 0.35, foot[2] + 0.35);
    for (const [a, b] of [[0.08, 0.48], [0.52, 0.94]]) k.beam('timber', mix(foot, top, a), mix(nf, next, b), 0.06, 0.16).beam('timber', mix(nf, next, a), mix(foot, top, b), 0.06, 0.16);
    k.beam('timber', mix(foot, top, 0.5), mix(nf, next, 0.5), 0.12, 0.2).beam('timber', top, next, 0.2, 0.26);
  }
  for (let i = -4; i <= 4; i++) { const c = Math.sqrt(Math.max(0, (r + 0.35) ** 2 - (i * 0.55) ** 2)); k.beam('timber', [x + i * 0.55, y + 0.18, z - c], [x + i * 0.55, y + 0.18, z + c], 0.2, 0.2); }
  // the tank, staves in hoops, a dark run down them where it wept; the cone of its roof; the ladder, the pipe
  k.rod('plank', [x, y + 0.28, z], [x, y + 3.9, z], r, 22, { solid: true });
  for (const h of [0.5, 0.9, 1.4, 2.0, 2.7, 3.5]) for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.2832, b = ((i + 1) / 22) * 6.2832; k.beam('rust', [x + Math.cos(a) * (r + 0.02), y + 0.28 + h, z + Math.sin(a) * (r + 0.02)], [x + Math.cos(b) * (r + 0.02), y + 0.28 + h, z + Math.sin(b) * (r + 0.02)], 0.03, 0.07, { open: true }); }
  k.rod('tin', [x, y + 3.86, z], [x, y + 5.1, z], r + 0.35, 16, { r1: 0.08 });
  k.rod('rust', [x, g - 0.4, z], [x, y + 0.2, z], 0.13, 8, { solid: true }).rod('rust', [x, y - 1.2, z], [x + r + 1.1, y - 1.7, z], 0.08, 6).rod('rust', [x + r + 1.1, y - 1.7, z], [x + r + 1.1, y - 4.4, z], 0.1, 7);
  for (const s of [-0.22, 0.22]) k.beam('timber', [x + s, g, z + r + 1.0], [x + s, y + 4.0, z + r + 0.14], 0.06, 0.07);
  for (let h = 0.4; h < 11; h += 0.34) { const t = h / (y + 4 - g); k.rod('timber', [x - 0.22, g + h, z + r + 1.0 - 0.86 * t], [x + 0.22, g + h, z + r + 1.0 - 0.86 * t], 0.02, 5); }
}
