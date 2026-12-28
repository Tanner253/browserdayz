// THE ADIT (штольня): a door in the cliff's foot by the river, a tunnel on timber sets under the works, two drifts that
// were followed off it and given up, and the shaft, with a stair round its walls up into the headframe's foot. The one
// way from the river to the rim that nobody sees taken. Rough rock of its own, always pushed out from the way and never
// in, plain walls behind it for a body; the ground over it is open only at its mouth and at the shaft's
// (src/sim/rudnik-works.ts RUDNIK_MOUTHS), and stone and boards stand round both of those holes.

import { noise3 } from '../cave-carve';
import { ADIT, HEAD, inAdit } from '../../sim/rudnik-works';
import { hang } from './signs';
import { sub, type Kit, type P3 } from './timber';
import { skip } from './incline';

/** half of the tunnel's section, from its floor's edge to its crown: how far from the middle, as a share of its half width, and how high, as a share of its height */
const ARCH: [number, number][] = [[1, 0], [1.05, 0.22], [1.07, 0.44], [1, 0.66], [0.84, 0.85], [0.5, 0.98], [0, 1.02]];

/** a skin of rock over a net of points, each pushed out from the way along `out`; `skip`: a cell left open */
function rock(k: Kit, net: P3[][], inward: (p: P3) => P3, open: (i: number, j: number) => boolean = () => false, ends: [boolean, boolean] = [true, true]) {
  const N = net.length, M = net[0].length;
  const P = net.map((row, i) => row.map((p, j): P3 => {
    // (nothing at its edges, where the next piece meets it)
    const edge = Math.min(1, (ends[0] ? i : 9) / 1.5, (ends[1] ? N - 1 - i : 9) / 1.5), n = inward(p), b = (noise3(p[0] * 0.55, p[1] * 0.55, p[2] * 0.55) * 0.6 + noise3(p[0] * 1.7, p[1] * 1.7, p[2] * 1.7) * 0.4 + 0.5) * 0.42 * edge * (j === 0 || j === M - 1 ? 0.35 : 1);
    return [p[0] - n[0] * b, p[1] - n[1] * b, p[2] - n[2] * b];
  }));
  const cr = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const v = (i: number, j: number) => {
    const p = P[i][j], n = cr(sub(P[Math.min(N - 1, i + 1)][j], P[Math.max(0, i - 1)][j]), sub(P[i][Math.min(M - 1, j + 1)], P[i][Math.max(0, j - 1)])), l = Math.hypot(...n) || 1, s = dot(n, inward(net[i][j])) < 0 ? -1 / l : 1 / l;
    return { p, n: [n[0] * s, n[1] * s, n[2] * s] as P3, uv: [0, 0] as [number, number] };
  };
  const S = k.shape('rock');
  // (its picture by the metre along the way and round it)
  const along = net.map((r, i) => (i ? Math.hypot(...sub(r[0], net[i - 1][0])) : 0)), round = net[0].map((p, j) => (j ? Math.hypot(...sub(p, net[0][j - 1])) : 0));
  for (let i = 1; i < N; i++) along[i] += along[i - 1];
  for (let j = 1; j < M; j++) round[j] += round[j - 1];
  for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < M; j++) {
    if (open(i, j)) continue;
    const q = ([[i, j], [i, j + 1], [i + 1, j], [i + 1, j + 1]] as const).map(([a, b]) => ({ ...v(a, b), uv: [round[b] / 2.6, along[a] / 2.6] as [number, number] }));
    const face = cr(sub(q[1].p, q[0].p), sub(q[3].p, q[0].p));
    S.skin(dot(face, inward(net[i][j])) > 0 ? [[q[0], q[1]], [q[2], q[3]]] : [[q[1], q[0]], [q[3], q[2]]]);
  }
}

/** a length of tunnel from a to b (its floor's middle), its section an arch; `gaps`: where a drift leaves it, from and to along it, and which side */
function tunnel(k: Kit, a: P3, b: P3, half: number, tall: number, gaps: { from: number; to: number; side: -1 | 1 }[] = [], shut = false) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), d: [number, number] = [(b[0] - a[0]) / L, (b[2] - a[2]) / L], s: [number, number] = [-d[1], d[0]];
  const cuts = [0, ...gaps.flatMap((g) => [g.from, g.to]), L].sort((p, q) => p - q), at: number[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) { const w = cuts[i + 1] - cuts[i], n = Math.max(1, Math.round(w / 0.7)); for (let j = 0; j < n; j++) at.push(cuts[i] + (w * j) / n); }
  at.push(L);
  // (its feet a hand under the floor, whose edges reach out past them: both are rough, and met edge to edge the sky was between them)
  const ring: [number, number][] = [...ARCH.map(([x, y]): [number, number] => [x * half, y * tall || -0.3]), ...ARCH.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x * half, y * tall || -0.3])];
  const P = (q: number, x: number, y: number): P3 => [a[0] + d[0] * q + s[0] * x, a[1] + y, a[2] + d[1] * q + s[1] * x];
  const mid = (p: P3): P3 => { const q = (p[0] - a[0]) * d[0] + (p[2] - a[2]) * d[1], c = P(q, 0, tall * 0.5), v = sub(c, p), l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const M = ring.length, open = (i: number, j: number) => gaps.some((g) => at[i] >= g.from - 0.01 && at[i + 1] <= g.to + 0.01 && (g.side > 0 ? j < 4 : j >= M - 5));
  rock(k, at.map((q) => ring.map(([x, y]) => P(q, x, y))), mid, open);
  rock(k, at.map((q) => [-1.24, -0.4, 0.4, 1.24].map((x) => P(q, x * half, 0))), () => [0, 1, 0], undefined, [true, true]);
  if (shut) rock(k, [0, 0.34, 0.67, 1].map((t) => ring.map(([x, y]) => P(L, x * (1 - t * 0.999), y * (1 - t) + tall * 0.45 * t))), () => [-d[0], 0, -d[1]], undefined, [true, false]);
  // (its floor, its roof and its walls, for a body)
  const wall = (q0: number, q1: number, x: number) => { if (q1 - q0 > 0.05) k.solid('concrete', P(q0, x, tall / 2), P(q1, x, tall / 2), 0.5, tall + 0.6); };
  // (its floor out before the door as far as the ground is let go there: src/sim/rudnik-works.ts inAdit)
  k.solid('concrete', P(-1.6, 0, -0.25), P(L + 0.2, 0, -0.25), half * 2 + 1.4, 0.5).solid('concrete', P(-0.1, 0, tall + 0.3), P(L + 0.1, 0, tall + 0.3), half * 2 + 1.4, 0.5);
  for (const side of [-1, 1] as const) { let from = 0; for (const g of gaps.filter((q) => q.side === side)) { wall(from, g.from, side * (half + 0.3)); from = g.to; } wall(from, L, side * (half + 0.3)); }
  // (and black behind the end's rough rock: the sky was in a crack of it)
  if (shut) k.beam('char', P(L + 0.55, 0, -0.5), P(L + 0.55, 0, tall + 0.6), half * 2 + 1.2, 0.1, { up: [d[0], 0, d[1]] });
  if (shut) k.solid('concrete', P(L + 0.2, -half, tall / 2), P(L + 0.2, half, tall / 2), 0.5, tall);
  // the timber: a cap on two legs every stride or three, laths behind it where the roof is bad
  const n = Math.max(1, Math.round((L - 1) / 2.6));
  for (let i = 0; i <= n; i++) {
    const q = 0.5 + ((L - 1) * i) / n;
    if (gaps.some((g) => q > g.from - 0.1 && q < g.to + 0.1)) continue;
    const w = half - 0.14, h = tall - 0.24;
    for (const x of [-1, 1]) k.beam('timber', P(q, x * w, -0.05), P(q + k.jog(0.03), x * (w - 0.1), h), 0.2, 0.2, { solid: true, up: [d[0], 0, d[1]] });
    k.beam('timber', P(q, -half + 0.02, h + 0.1), P(q, half - 0.02, h + 0.1 + k.jog(0.03)), 0.22, 0.22, { up: [0, 1, 0] });
    if (i < n && k.roll() < 0.55) for (const x of [-0.8, -0.25, 0.3, 0.85]) k.beam('plank', P(q - 0.2, x * half * 0.8, h + 0.25), P(q + (L - 1) / n + 0.2, x * half * 0.8 + k.jog(0.1), h + 0.25), 0.18, 0.04);
  }
  return P;
}

export function buildAdit(k: Kit) {
  const A = ADIT, { x, y } = A, S = A.shaft, foot = HEAD.z + S, F: P3 = [x, y, A.z0], B: P3 = [x, y, foot - 0.02];
  k.part = 'adit';
  const gaps = A.side.map((d) => ({ from: A.z0 - d.z - A.drift, to: A.z0 - d.z + A.drift, side: d.way as -1 | 1 }));
  tunnel(k, F, B, A.half, A.tall, gaps);
  for (const d of A.side) {
    tunnel(k, [x + d.way * (A.half - 0.22), y, d.z], [x + d.way * (A.half + d.long), y, d.z], A.drift, 2.35, [], true);
    // (a set at the drift's mouth, of heavier stuff)
    for (const o of [-1, 1]) k.beam('timber', [x + d.way * (A.half - 0.1), y - 0.05, d.z + o * (A.drift + 0.02)], [x + d.way * (A.half - 0.1), y + 2.3, d.z + o * (A.drift + 0.02)], 0.24, 0.24, { solid: true, up: [1, 0, 0] });
    k.beam('timber', [x + d.way * (A.half - 0.1), y + 2.38, d.z - 1.5], [x + d.way * (A.half - 0.1), y + 2.38, d.z + 1.5], 0.24, 0.26);
  }
  k.track([[x, y - 0.03, A.z0], [x, y - 0.03, foot + 1.6]]);
  k.track([[x - 1.6, y - 0.03, A.side[0].z], [x - 13.4, y - 0.03, A.side[0].z]]);
  // (off the rails, on its side, half across the way: one goes round it)
  skip(k, [x + 0.72, y + 0.52, -530.4], [0.12, 0, 1], { over: -1.5 });
  // what came down where the drift was given up
  for (let i = 0; i < 16; i++) { const q = 0.16 + k.roll() * 0.3, X = x + 9.4 - k.roll() * k.roll() * 2.2, Z = A.side[1].z + k.jog(1.0); k.beam('rock', [X - q, y + q * 0.5 + k.roll() * 0.5 * (X > x + 8.8 ? 1.6 : 0.3), Z], [X + q, y + q * 0.6 + k.roll() * 0.3, Z + k.jog(0.3)], q * 1.7, q * 1.5, { solid: i < 6 }); }

  k.part = 'dark';
  k.box('char', x - A.half - 0.1, x + A.half + 0.1, y - 0.2, y + A.tall + 0.2, A.z0 - 2.4, A.z0 - 2.3).box('char', x - S - 0.1, x + S + 0.1, 11, 11.1, HEAD.z - S - 0.1, HEAD.z + S + 0.1);
  // THE MOUTH (always drawn: the ground is open there, and the sky was in it from the far rim): a headwall of stone over the hole in the ground, wings along the cut, boards over the door
  k.part = 'mouth';
  const z1 = A.z0, z0 = z1 - 2.55, top = 3.5, w = 3.25, h = A.tall + 0.1;
  for (const s of [-1, 1]) k.box('stone', Math.min(x + s * (A.half + 0.06), x + s * w), Math.max(x + s * (A.half + 0.06), x + s * w), y - 1, top, z0, z1, { solid: true });
  k.box('stone', x - A.half - 0.06, x + A.half + 0.06, y + h, top, z0, z1, { solid: true });
  for (let i = 0; i < 6; i++) k.beam('flag', [x - w - 0.12 + i * 1.13, top + 0.07 + k.jog(0.02), z1 - 0.18], [x - w + 0.96 + i * 1.13, top + 0.07 + k.jog(0.02), z1 - 0.18], 0.66, 0.15);
  for (const [s, tall] of [[-1, [2.0, 1.3, 0.5, -0.5]], [1, [0.9, 0.0, -0.9, -1.7]]] as const) tall.forEach((t, i) => { const a = z1 + i * 2, X = x + s * 3.0; k.box('stone', X - 0.28, X + 0.28, y - 0.8, t, a - (i ? 0 : 0.3), a + 2, { solid: true }).beam('flag', [X, t + 0.05, a], [X, t + 0.05 + k.jog(0.02), a + 1.96], 0.68, 0.12); });
  hang(k, 'adit', [x, 0.98, z1 + 0.62], 0, 2.5);
  hang(k, 'blast', [x + 2.35, y + 1.85, z1 + 0.04], 0, 0.95, false);

  k.part = 'adit';
  // THE SHAFT: lagged with boards behind squared frames, from its foot to the headframe's floor
  const up = HEAD.y + 0.02;
  for (const [a, b] of [[[-S, -S], [S, -S]], [[S, -S], [S, S]], [[-S, S], [-S, -S]]]) k.face('plank', [x + a[0], y, HEAD.z + a[1]], [x + b[0], y, HEAD.z + b[1]], [x + b[0], up, HEAD.z + b[1]], [x + a[0], up, HEAD.z + a[1]], { turned: true });
  const o = A.half + 0.02, over = y + A.tall - 0.02;
  k.face('plank', [x + S, y, foot], [x + o, y, foot], [x + o, up, foot], [x + S, up, foot], { turned: true }).face('plank', [x - o, y, foot], [x - S, y, foot], [x - S, up, foot], [x - o, up, foot], { turned: true }).face('plank', [x + o, over, foot], [x - o, over, foot], [x - o, up, foot], [x + o, up, foot], { turned: true });
  k.face('rock', [x - S, y, foot], [x + S, y, foot], [x + S, y, HEAD.z - S], [x - S, y, HEAD.z - S]);
  for (let h2 = y + 1.6; h2 < HEAD.y - 0.4; h2 += 1.605) for (const [a, b] of [[[-S, -S], [S, -S]], [[S, -S], [S, S]], [[S, S], [-S, S]], [[-S, S], [-S, -S]]]) if (h2 > over + 0.2 || a[1] !== S || b[1] !== S) k.beam('timber', [x + a[0] * 0.97, h2 + 0.62, HEAD.z + a[1] * 0.97], [x + b[0] * 0.97, h2 + 0.62, HEAD.z + b[1] * 0.97], 0.16, 0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam('timber', [x + sx * (S - 0.08), y, HEAD.z + sz * (S - 0.08)], [x + sx * (S - 0.08), HEAD.y, HEAD.z + sz * (S - 0.08)], 0.17, 0.17);
  const mid = (y - 1 + HEAD.y) / 2, high = (HEAD.y - y + 1) / 2;
  const shell = (cx: number, cz: number, wx: number, wz: number) => k.solid('wood', [cx, mid - high, cz], [cx, mid + high, cz], wx, wz, [0, 0, 1]);
  shell(x - S - 0.25, HEAD.z, 0.5, S * 2 + 1);
  shell(x + S + 0.25, HEAD.z, 0.5, S * 2 + 1);
  shell(x, HEAD.z - S - 0.25, S * 2 + 1, 0.5);
  for (const s of [-1, 1]) shell(x + s * (S + o) / 2, foot + 0.12, S - o, 0.24);
  k.solid('wood', [x, over, foot + 0.12], [x, HEAD.y, foot + 0.12], o * 2, 0.24, [0, 0, 1]);
  k.solid('concrete', [x, y - 0.25, HEAD.z - S - 0.3], [x, y - 0.25, foot + 0.3], S * 2 + 0.6, 0.5);
  // THE STAIR round it: ten short flights, a landing in each corner, the cage's way open down the middle
  const c = S - 0.6, e = 0.9, corners: [number, number][] = [[-c, -c], [c, -c], [c, c], [-c, c]], rise = (HEAD.floor - y) / 10;
  for (let i = 0; i < 10; i++) {
    const [ax, az] = corners[i % 4], [bx, bz] = corners[(i + 1) % 4], ux = Math.sign(bx - ax), uz = Math.sign(bz - az), h0 = y + rise * i, h1 = h0 + rise;
    k.stairs([x + bx - ux * (c - e), h1, HEAD.z + bz - uz * (c - e)], [x + ax + ux * (c - e), h0, HEAD.z + az + uz * (c - e)], 1.06, { rail: 'right' });
    k.deck([x + bx - 0.58, h1, HEAD.z + bz], [x + bx + 0.58, h1, HEAD.z + bz], 1.16, { bearers: false });
    if (i < 9) k.beam('timber', [x + bx - 0.6, h1 - 0.2, HEAD.z + bz - Math.sign(bz) * 0.5], [x + bx + 0.6, h1 - 0.2, HEAD.z + bz - Math.sign(bz) * 0.5], 0.12, 0.16);
  }
}

/** how dark it is in it, 0 to 1: the day comes a few metres in at the door, and down the shaft a little */
export function aditDark(x: number, y: number, z: number) {
  if (!inAdit(x, y, z)) return 0;
  const A = ADIT, ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };
  if (Math.abs(x - A.x) < A.shaft && Math.abs(z - HEAD.z) < A.shaft) return 0.93 - 0.5 * ease((y - 1) / (HEAD.y - 1));
  return 0.94 * ease((A.z0 + 0.5 - z) / 10);
}
