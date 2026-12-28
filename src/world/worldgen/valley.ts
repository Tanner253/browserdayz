// THE EMPTY VALLEY'S GROUND (2026-12-28; the owner's note in the game, on the woods between Lipki and the west road:
// "would be nice to add more map features less open space around here like cabin in the woods etc a cave in the mountain
// etc... we should add some character to the world here"). The places themselves are src/sim/valley.ts; this cuts what
// they stand in: the bowl the waterfall drops into and the gully over it, the brook and its two ponds, the mine's cut
// and its tip, the furrow the plane ploughed, a level under each building, and a foot path benched into each slope.
//
// One call shapes the ground (toWorld, after the roads' beds), one paints it, one says what grows no more. No tree or
// rock is taken off its list: they are told by their numbers, so what is in the way is shrunk to nothing.

import { Simplex, clamp, lerp, smoothstep } from '../../core/noise';
import { CELL, WORLD_SEED } from './places';
import type { Net } from './west-relief';
import type { Lake, River } from '../../sim/water';
import { ADIT, BROOK, CABIN, CHAPEL, CRASH, CROSSINGS, FALL, GULLY, MERE, OUTLET, POND, TOWER, WAYS, waySide, type P } from '../../sim/valley';

const n1 = new Simplex(WORLD_SEED + 951), n2 = new Simplex(WORLD_SEED + 952);
/** the part of the world any of this reaches */
const BOX = { x0: -1000, x1: -500, z0: 230, z1: 560 };
export const inValley = (x: number, z: number) => x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1;

/** the nearest point of a line to a spot: how far off, how far along, which stretch and how much of it */
export function onLine(line: readonly (readonly number[])[], x: number, z: number) {
  let best = { d: Infinity, along: 0, k: 0, t: 0, side: 0 }, run = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1e-6;
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (L * L), 0, 1), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < best.d) best = { d, along: run + L * t, k, t, side: Math.sign((x - ax) * ez - (z - az) * ex) };
    run += L;
  }
  return best;
}

/** each sample of the net in a box, its height given and taken back */
export function brush(H: Float32Array, net: Net, b: { x0: number; x1: number; z0: number; z1: number }, f: (x: number, z: number, h: number, i: number) => number) {
  for (let iz = Math.max(0, Math.floor((b.z0 - net.z0) / CELL)); iz <= Math.min(net.nz - 1, Math.ceil((b.z1 - net.z0) / CELL)); iz++)
    for (let ix = Math.max(0, Math.floor((b.x0 - net.x0) / CELL)); ix <= Math.min(net.nx - 1, Math.ceil((b.x1 - net.x0) / CELL)); ix++) {
      const i = iz * net.nx + ix;
      H[i] = f(net.x0 + ix * CELL, net.z0 + iz * CELL, H[i], i);
    }
}
export const around = (line: readonly (readonly number[])[], more: number) => ({
  x0: Math.min(...line.map((p) => p[0])) - more, x1: Math.max(...line.map((p) => p[0])) + more, z0: Math.min(...line.map((p) => p[1])) - more, z1: Math.max(...line.map((p) => p[1])) + more,
});
const at = (H: Float32Array, net: Net, x: number, z: number) => {
  const fx = clamp((x - net.x0) / CELL, 0, net.nx - 1.001), fz = clamp((z - net.z0) / CELL, 0, net.nz - 1.001), i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k, a = k * net.nx + i;
  // (as heightAt reads it, by its two triangles)
  return u + v <= 1 ? H[a] + (H[a + 1] - H[a]) * u + (H[a + net.nx] - H[a]) * v : H[a + net.nx + 1] + (H[a + net.nx] - H[a + net.nx + 1]) * (1 - u) + (H[a + 1] - H[a + net.nx + 1]) * (1 - v);
};

/** a line walked every `step` metres, its bends rounded */
export function walk(line: readonly P[], step: number): P[] {
  const out: P[] = [];
  for (let k = 0; k + 1 < line.length; k++) {
    const p0 = line[Math.max(0, k - 1)], p1 = line[k], p2 = line[k + 1], p3 = line[Math.min(line.length - 1, k + 2)], n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let i = 0; i < n; i++) {
      const t = i / n, q = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([q(p0[0], p1[0], p2[0], p3[0]), q(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([...line[line.length - 1]] as P);
  return out;
}

/** the ground at a spot brought up to `y` by the samples round it that `dry` says are none of the water's */
function lift(H: Float32Array, net: Net, x: number, z: number, y: number, dry: (x: number, z: number) => boolean) {
  const less = y - at(H, net, x, z);
  if (less <= 0) return;
  const i = Math.floor((x - net.x0) / CELL), j = Math.floor((z - net.z0) / CELL), u = (x - net.x0) / CELL - i, v = (z - net.z0) / CELL - j, share = u + v <= 1 ? [1 - u - v, u, v, 0] : [0, 1 - v, 1 - u, u + v - 1];
  let much = 0;
  const all = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b], q) => ({ k: (j + b) * net.nx + i + a, w: share[q], on: dry(net.x0 + (i + a) * CELL, net.z0 + (j + b) * CELL) }));
  for (const q of all) if (q.on) much += q.w;
  if (much > 0.02) for (const q of all) if (q.on) H[q.k] += Math.min(1.2, less / much);
}

/**
 * A stream's water down a line: a little under the ground, never uphill, from the height it starts at to the one it
 * ends at, and where it falls steeply it goes in steps, as a brook on a hillside: a slide down among stones, then a
 * few metres of quiet run. The slide comes FIRST in each step: with the run first the water stood over the hillside it
 * had yet to come down, a sheet lying on the grass (2026-12-28). `still`: spots it lies quiet at (a bridge's).
 */
function streamWater(H: Float32Array, net: Net, line: readonly P[], from: number, to: number, width: [number, number], o: { under?: number; still?: P[]; held?: P[]; late?: number } = {}): River['pts'] {
  const pts = walk(line, 1.2), n = pts.length, y = new Array<number>(n), under = o.under ?? 0.55;
  const run = [0];
  for (let k = 1; k < n; k++) run.push(run[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  // (level with the pool it comes out of until it is out of it)
  let a = 0;
  while (o.held && a < n - 2 && within(o.held, ...pts[a + 1])) a++;
  for (let k = 0; k <= a; k++) y[k] = from;
  // (the ground along it, no higher than it was upstream, and no lower than what is left to fall)
  for (let k = a + 1; k < n; k++) {
    let low = Infinity;
    for (const [dx, dz] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) low = Math.min(low, at(H, net, pts[k][0] + dx, pts[k][1] + dz));
    // (nor over the ground a few paces off it: along a slope it stood behind its own bank, higher than who walked beside it)
    for (const [dx, dz] of [[4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5], [3.2, 3.2], [-3.2, 3.2], [3.2, -3.2], [-3.2, -3.2]]) low = Math.min(low, at(H, net, pts[k][0] + dx, pts[k][1] + dz) + 0.35);
    y[k] = Math.max(to, Math.min(y[k - 1] - 0.002 * (run[k] - run[k - 1]), low - under));
  }
  // (into steps: a step ends short of a quiet place and the next past it)
  const ends = (o.still ?? []).flatMap((s) => { const q = onLine(pts, ...s).along; return [q - 5, q + 3]; }).sort((p, q) => p - q);
  while (a < n - 1) {
    let end = run[a] + 5.6 + 3.4 * n1.noise(a * 0.37 + line[0][0], 3.3), b = a + 1;
    for (const e of ends) if (run[a] < e - 0.8 && run[a] > e - 9) { end = e; break; }
    while (b < n - 1 && run[b] < end - 0.3) b++;
    const top = y[a], fall = top - y[b], L = run[b] - run[a], long = clamp(0.5 + 0.12 * n2.noise(a * 0.53, line[0][1]), 0.36, 0.62);
    if (fall / L > 0.1) for (let k = a + 1; k < b; k++) y[k] = top - fall * (0.94 * smoothstep(0, long, (run[k] - run[a]) / L) + 0.06 * ((run[k] - run[a]) / L));
    a = b;
  }
  // (no edge in it where a slide begins or ends: a fold right across the water)
  for (let p = 0; p < 2; p++) { const w = y.slice(); for (let k = 1; k < n - 1; k++) if (w[k] < from) y[k] = Math.min(from, (w[k - 1] + 2 * w[k] + w[k + 1]) / 4); }
  return pts.map(([x, z], k) => [x, z, y[k], lerp(width[0], width[1], (run[k] / run[n - 1]) ** (o.late ?? 1)) * (1 + 0.18 * n2.noise(run[k] * 0.09, 7.1))]);
}

/** how far past its edge a stream's water is drawn (River.margin), and how high its banks stand over it at the least */
const EDGE = 1.7, BANK = 0.34;
/**
 * Its bed cut under it, its banks over it all the way and laid back to the ground either side. The net is two metres
 * and the water falls as much in two: a bank is as high as the water is anywhere across from it (a pace and a half up
 * and down), and the bed as deep, or between two samples the one is drowned and the other dry.
 */
function cutStream(H: Float32Array, net: Net, pts: River['pts'], deep: number, back = 0.75, hold: (z: number) => boolean = () => true, but: P[][] = []) {
  const n = pts.length, dir = pts.map((_, k) => { const p = pts[Math.max(0, k - 1)], q = pts[Math.min(n - 1, k + 1)], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; });
  brush(H, net, around(pts, 16), (x, z, h) => {
    // (not in the pond it runs into or out of: its banks were two dykes out into it)
    if (but.some((b) => within(b, x, z))) return h;
    const o = onLine(pts, x, z), y = lerp(pts[o.k][2], pts[o.k + 1][2], o.t), hw = lerp(pts[o.k][3], pts[o.k + 1][3], o.t) / 2;
    if (o.d > hw + 14) return h;
    let low = y, need = -Infinity;
    for (let k = 0; k < n; k++) {
      const dx = x - pts[k][0], dz = z - pts[k][1];
      if (dx * dx + dz * dz > 256) continue;
      const along = Math.abs(dx * dir[k][0] + dz * dir[k][1]), off = Math.abs(dx * dir[k][1] - dz * dir[k][0]), w = pts[k][3] / 2;
      if (along < 1.5 && off < w + 0.4) low = Math.min(low, pts[k][2]);
      need = Math.max(need, pts[k][2] - 3 * Math.max(0, along - 1.5) - 0.42 * Math.max(0, off - w - EDGE - 1.5));
    }
    if (o.d < hw) return Math.min(h, low - deep * (1 - 0.55 * (o.d / hw) ** 2));
    const lip = need + BANK + 0.08 * n1.noise(x * 0.31, z * 0.31), cut = y + BANK + Math.max(0, o.d - hw - 0.8) * back * (1 + 0.35 * n2.noise(x * 0.12, z * 0.12)), g = Math.min(h, Math.max(cut, lip));
    return hold(z) ? Math.max(g, lip) : g;
  });
  // (and where a bend left an edge of it over a sample of its own bed, the bank there brought up)
  for (let p = 0; p < 3; p++) for (let k = 0; k < n; k++) if (hold(pts[k][1])) for (const s of [-1, 1]) {
    const [x, z, y, w] = pts[k], q = pts[Math.min(n - 1, k + 1)], L = Math.hypot(q[0] - x, q[1] - z) || 1, X = x - ((q[1] - z) / L) * s * (w / 2 + 0.5), Z = z + ((q[0] - x) / L) * s * (w / 2 + 0.5);
    if (!but.some((b) => within(b, X, Z))) lift(H, net, X, Z, y + 0.02, (gx, gz) => { const o = onLine(pts, gx, gz); return o.d > lerp(pts[o.k][3], pts[o.k + 1][3], o.t) / 2 - 0.2; });
  }
}

/** the valley's running water, by name: its stones are laid along it (src/world/valley/rocks.ts) */
export const VALLEY_WATER = ['the gully', 'the brook', 'the outlet'], VALLEY_LAKES = ['the pond', 'the mere', 'the plunge pool'];

/** is a spot inside a closed line? */
export function within(o: readonly P[], x: number, z: number) {
  let inn = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > z !== o[j][1] > z && x < ((o[j][0] - o[i][0]) * (z - o[i][1])) / (o[j][1] - o[i][1]) + o[i][0]) inn = !inn;
  return inn;
}

/** the shore of a pond: from its middle out, each way, to where the ground first stands over its water */
function shoreOf(H: Float32Array, net: Net, c: P, level: number, most: number, full = most): P[] {
  const N = 40, r: number[] = [];
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    let d = 2;
    while (d < most && at(H, net, c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d) < level) d += 0.25;
    r.push(d);
  }
  // (each no further out than a little past its neighbours: a gap in the rim is the outlet's, not the pond's)
  for (let p = 0; p < 3; p++) for (let k = 0; k < N; k++) r[k] = Math.min(r[k], (r[(k + 1) % N] + r[(k + N - 1) % N]) / 2 + 0.7);
  // (and no compass drew it: where the hollow is wider than `full`, a wet margin is left round it)
  const turn = (k: number, f: number): P => [Math.cos((k / N) * Math.PI * 2) * f + c[0], Math.sin((k / N) * Math.PI * 2) * f + c[1]];
  for (let k = 0; k < N; k++) r[k] = Math.max(2, Math.min(r[k], full * (1 + 0.32 * n1.noise(...turn(k, 1.3)))) + 0.9 * n2.noise(...turn(k, 3.1)) - 0.3);
  return r.map((d, k) => [c[0] + Math.cos((k / N) * Math.PI * 2) * d, c[1] + Math.sin((k / N) * Math.PI * 2) * d]);
}
/** a pond's bed deepened to its middle, and its shore held a hand over its water */
function cutPond(H: Float32Array, net: Net, shore: P[], level: number, deep: number) {
  const ring = [...shore, shore[0]];
  brush(H, net, around(shore, 8), (x, z, h) => {
    const d = onLine(ring, x, z).d;
    if (within(shore, x, z)) return Math.min(h, level - 0.08 - (deep - 0.08) * smoothstep(0, 8, d));
    return d < 5 ? Math.max(h, level + 0.1 + 0.08 * d + 0.08 * n1.noise(x * 0.2, z * 0.2)) : h;
  });
}

/**
 * A pond's edge on the ground as it is at last: out from its middle to where the ground stands over its water, and a
 * hand into it, so that no edge of it hangs in the air. Where a stream comes in or goes out there is no shore: it
 * ends there no further out than its neighbours, on the stream's own water.
 */
function edgeOf(H: Float32Array, net: Net, c: P, level: number, was: P[], streams: River['pts'][]): P[] {
  const N = 112, r: number[] = [], most = Math.max(...was.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))) + 5, out = (k: number, d: number): P => [c[0] + Math.cos((k / N) * Math.PI * 2) * d, c[1] + Math.sin((k / N) * Math.PI * 2) * d];
  for (let k = 0; k < N; k++) {
    let d = 2;
    while (d < most && at(H, net, ...out(k, d)) < level + 0.03) d += 0.1;
    r.push(d >= most ? Infinity : d);
  }
  const shut = r.slice();
  for (let k = 0; k < N; k++) if (r[k] === Infinity) for (let i = 1, a = 0, b = 0; i < N && !(a && b); i++) { a ||= Number.isFinite(r[(k + N - i) % N]) ? r[(k + N - i) % N] : 0; b ||= Number.isFinite(r[(k + i) % N]) ? r[(k + i) % N] : 0; shut[k] = Math.min(a || Infinity, b || Infinity); }
  // (its first shape there, which the stream's banks were cut to)
  const first = r.map((_, k) => { const q = (k / N) * was.length, i = Math.floor(q), [a, b] = [was[i], was[(i + 1) % was.length]].map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])); return a + (b - a) * (q - i); });
  for (let k = 0; k < N; k++) if (r[k] === Infinity) shut[k] = Math.max(shut[k], first[k]);
  // (nor out through the mouth to the stream's far bank, a spike of pond up it)
  for (let p = 0; p < 4; p++) for (let k = 0; k < N; k++) if (r[k] !== Infinity) shut[k] = Math.min(shut[k], Math.min(shut[(k + 1) % N], shut[(k + N - 1) % N]) + 0.9);
  const edge = shut.map((d, k) => { let e = d; while (e < d + 0.35 && at(H, net, ...out(k, e + 0.05)) >= level) e += 0.05; return out(k, e); });
  // (and between two of its corners, over a dip: the dip filled)
  for (let p = 0; p < 2; p++) for (let k = 0; k < N; k++) for (const t of [0, 0.5]) {
    const a = edge[k], b = edge[(k + 1) % N], x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
    if (!streams.some((s) => { const o = onLine(s, x, z); return o.d < s[o.k][3] / 2 + EDGE; })) lift(H, net, x, z, level + 0.01, (gx, gz) => !within(edge, gx, gz) || onLine([...edge, edge[0]], gx, gz).d < 2.3);
  }
  return edge;
}

/** ground brought level round a spot, laid back to what was there; `r` level, `out` over which it is */
export function level(H: Float32Array, net: Net, x0: number, z0: number, rx: number, rz: number, y: number, out: number, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), m = Math.hypot(rx, rz) + out + 2;
  brush(H, net, { x0: x0 - m, x1: x0 + m, z0: z0 - m, z1: z0 + m }, (x, z, h) => {
    const dx = x - x0, dz = z - z0, u = Math.max(Math.abs(dx * c - dz * s) - rx, 0), v = Math.max(Math.abs(dx * s + dz * c) - rz, 0), d = Math.hypot(u, v) * (1 + 0.22 * n1.noise(x * 0.13, z * 0.13));
    return d >= out ? h : lerp(y, h, smoothstep(0, out, d));
  });
}

/** the ground of the valley's places: cut, in the order they lie on each other @returns the water that lies in it */
export function shapeValley(H: Float32Array, net: Net, padY: Map<string, number>): { lakes: Lake[]; rivers: River[] } {
  // THE FALL'S BOWL: a round hollow let into the scarp, open to the north, its floor the plunge pool's; its wall as good
  // as sheer, broken by a ledge half way up where the water lands and goes over again
  const F = FALL;
  brush(H, net, { x0: F.x - 34, x1: F.x + 34, z0: F.z - 40, z1: F.z + 26 }, (x, z, h) => {
    const dx = x - F.x, dz = z - F.z, open = dz < 0 ? 0.42 : 1, r = Math.hypot(dx, dz * open), a = Math.atan2(dx, dz);
    const wob = 1.4 * n1.noise(Math.cos(a) * 1.4 + 4, Math.sin(a) * 1.4) + (r > F.r + 1 ? 0.6 * n2.noise(x * 0.25, z * 0.25) : 0), q = r + wob;
    // (the apron of fallen rock from the water to the wall's foot, higher under the wall)
    const apron = F.pool + 0.35 + Math.max(0, q - F.r) * 0.45;
    // (the ledge: across the back, dying out into the wall either side)
    const back = Math.max(0, Math.cos(a)) * (dz > 0 ? 1 : 0), ledge = smoothstep(0.62, 0.86, back), w0 = F.r + 2.2, w1 = w0 + 1.4, w2 = w1 + 3.6 * ledge;
    let wall: number;
    if (q < w0) wall = apron;
    else if (q < w1) wall = lerp(apron, F.ledge, (q - w0) / (w1 - w0));
    else if (q < w2) wall = F.ledge + 0.12 * (q - w1);
    else wall = F.ledge + (q - w2) * 9;
    return Math.min(h, q < F.r ? F.pool - 0.1 - 1.7 * smoothstep(0, F.r * 0.8, F.r - q) : wall);
  });
  // (the lip the water goes over, a notch in the rock; the pool dug back under the lower leap; and a way up the west side
  // to the ledge, steep, for whoever looks for it)
  const climb = walk(F.climb, 1);
  brush(H, net, { x0: F.x - 16, x1: F.x + 6, z0: F.z - 8, z1: F.z + 22 }, (x, z, h) => {
    const dx = Math.abs(x - F.x);
    if (dx < 4.6 && z > 463 && z < 467) h = Math.min(h, F.lip - 0.5);
    if (dx < 3.4 && z > F.z && z < 457) h = Math.min(h, F.pool - 0.9);
    // (where it comes out on the ledge: a bay let into the wall's corner, room to turn round in beside the water)
    if (x > F.x - 8.9 && x < F.x - 4.1 && z > 455 && z < 462.9) return F.ledge + 0.2;
    const o = onLine(climb, x, z);
    return o.d < 3.3 && o.along > 0 ? lerp(h, lerp(32, F.ledge + 0.2, Math.min(1, (o.k + o.t) / (climb.length - 2))), 1 - smoothstep(1.8, 3.3, o.d)) : h;
  });
  const pool = shoreOf(H, net, [F.x, F.z], F.pool, F.r + 5);
  // THE GULLY over it, from the spring down to the lip: its water in steps
  const gully = streamWater(H, net, GULLY.line, at(H, net, ...GULLY.line[0]) - 1.5, F.lip, GULLY.width, { under: 1.45, late: 6 });
  // (its banks held but at the lip itself, which is a notch and no dyke)
  cutStream(H, net, gully, 0.4, 2.4, (z) => z > 474);
  // THE MINE: a cut into the scarp's foot with a level floor and an upright face, and the tip its waste was run out onto
  const M = ADIT;
  brush(H, net, { x0: M.x - 30, x1: M.x + 30, z0: M.tip.z1 - 14, z1: M.face + 8 }, (x, z, h) => {
    const dx = x - M.x, wob = 0.8 * n1.noise(x * 0.17, z * 0.17);
    // (the cut: as wide as the yard before the face, its cheeks laid back steeply; the face itself one step of the net)
    if (z > M.yard.z0 - 1 && z < M.face + 1) {
      const side = Math.abs(dx) + wob - M.yard.half - (M.face - z) * 0.12;
      const y = M.y + 0.02 * (M.face - z) * -1 + Math.max(0, side) * 1.7;
      if (h > y) h = lerp(h, y, smoothstep(M.yard.z0 - 1, M.yard.z0 + 3, z));
    }
    // (the tip: a flat top as wide as the rail and a barrow want, its sides and its nose at the angle broken rock lies at)
    const T = M.tip, along = clamp((z - T.z1) / (M.yard.z0 + 2 - T.z1), 0, 1), cx = M.x + T.bend * (1 - along) ** 1.4, off = Math.max(Math.abs(x - cx) - T.half * (1 + 0.25 * n2.noise(z * 0.2, 1)), 0), nose = Math.max(T.z1 - z, 0);
    if (z < M.yard.z0 + 4) h = Math.max(h, M.y - 0.12 - Math.hypot(off, nose) * 0.72 * (1 + 0.16 * n1.noise(x * 0.23 + 9, z * 0.23)));
    return h;
  });
  // THE POND in its hollow, the brook down to it from the plunge pool, and on from it to the mere in the low ground
  const pond = shoreOf(H, net, POND.at, POND.level, 26, 15), mere = shoreOf(H, net, MERE.at, MERE.level, 24, 19);
  const still = CROSSINGS.map(({ a, b }): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  const brook = streamWater(H, net, BROOK.line, F.pool, POND.level, BROOK.width, { still: [still[0]], held: pool }), outlet = streamWater(H, net, OUTLET.line, POND.level, MERE.level, OUTLET.width, { still: [still[1]], held: pond });
  cutPond(H, net, pond, POND.level, POND.deep);
  cutPond(H, net, mere, MERE.level, MERE.deep);
  cutStream(H, net, brook, 0.45, 0.75, undefined, [pond, pool]);
  cutStream(H, net, outlet, 0.4, 0.75, undefined, [pond, mere]);
  // THE FURROW the plane ploughed coming down: earth thrown up either side, deeper as it stops
  brush(H, net, around(CRASH.scar, 9), (x, z, h) => {
    const o = onLine(CRASH.scar, x, z), u = o.along / CRASH.long, w = lerp(1.6, 3.1, u), deep = lerp(0.25, 0.85, smoothstep(0, 0.7, u)) * (o.along <= 0 ? 0 : 1);
    if (o.d < w) return h - deep * (1 - 0.35 * (o.d / w) ** 2) * (1 + 0.3 * n1.noise(x * 0.4, z * 0.4));
    return h + deep * 0.75 * (1 - smoothstep(w, w + 3, o.d)) * (0.8 + 0.5 * n2.noise(x * 0.35, z * 0.35));
  });
  // A LEVEL under each building, its height the ground's own there: what its floor is measured from
  for (const [name, L] of [[CABIN.name, CABIN.level], [CHAPEL.name, CHAPEL.level], [TOWER.name, TOWER.level]] as const) {
    level(H, net, L.x, L.z, L.rx, L.rz, L.y, L.out, L.rot);
    padY.set(name, L.y);
  }
  padY.set(ADIT.name, ADIT.y);
  // THE PATHS, last: each benched into the slope it crosses, a shoulder wide, never into the water it crosses
  const wet = [gully, brook, outlet];
  for (const w of WAYS) benchPath(H, net, w.line, (x, z) => wet.some((s) => { const o = onLine(s, x, z); return o.d < lerp(s[o.k][3], s[o.k + 1][3], o.t) / 2 + 2.4; }));
  return {
    lakes: [{ name: 'the pond', level: POND.level, outline: edgeOf(H, net, POND.at, POND.level, pond, wet), peat: true }, { name: 'the mere', level: MERE.level, outline: edgeOf(H, net, MERE.at, MERE.level, mere, wet), peat: true }, { name: 'the plunge pool', level: F.pool, outline: edgeOf(H, net, [F.x, F.z], F.pool, pool, wet) }],
    rivers: [{ name: 'the gully', pts: gully, white: 0.8, edge: EDGE }, { name: 'the brook', pts: brook, white: 0.8, edge: EDGE }, { name: 'the outlet', pts: outlet, white: 0.7, edge: EDGE }],
  };
}

/** a path's own line of heights (the ground's, its bumps walked out of it), and the ground brought to it a shoulder either side */
function benchPath(H: Float32Array, net: Net, line: readonly P[], wet: (x: number, z: number) => boolean) {
  const pts = walk(line, 2), g = pts.map(([x, z]) => at(H, net, x, z)), y = g.map((_, k) => {
    let s = 0, w = 0;
    for (let j = -4; j <= 4; j++) { const q = g[clamp(k + j, 0, g.length - 1)], e = 5 - Math.abs(j); s += q * e; w += e; }
    return s / w;
  });
  // (each sample by the nearest of the line: hairpins one over the other keep each their own)
  brush(H, net, around(pts, 6), (x, z, h) => {
    const o = onLine(pts, x, z);
    if (o.d > 4.6 || wet(x, z)) return h;
    const end = Math.min(1, o.along / 4), t = lerp(y[o.k], y[o.k + 1], o.t);
    return lerp(h, t, (1 - smoothstep(1.1, 4.4, o.d)) * 0.92 * end);
  });
}

/** what of the ground is bare rock, trodden, mud or shingle: painted over the land's own paint, everywhere in the valley's box */
export function paintValley(H: Float32Array, net: Net, splat: Uint8Array, grass: Uint8Array, water: { lakes: Lake[]; rivers: River[] }) {
  const put = (i: number, k: number, by: number) => {
    // (k: 0 grass, 1 the forest's floor, 2 rock, 3 gravel)
    if (by <= 0) return;
    for (let c = 0; c < 4; c++) splat[i * 4 + c] = Math.round(splat[i * 4 + c] * (1 - by) + (c === k ? 255 * by : 0));
    if (k !== 0) grass[i] = Math.round(grass[i] * (1 - by * (k === 1 ? 0.6 : 1)));
  };
  // (the seam at the square's old west edge, a line of odd paint one sample wide: what is either side of it, drawn over it)
  brush(H, net, { x0: -772, x1: -764, z0: 60, z1: 760 }, (x, _z, h, i) => {
    if (x !== -768 && x !== -770 && x !== -766) return h;
    const l = i - (x + 774) / CELL, r = i + (-762 - x) / CELL, t = (x + 774) / 12;
    for (let c = 0; c < 4; c++) splat[i * 4 + c] = Math.round(lerp(splat[l * 4 + c], splat[r * 4 + c], t));
    grass[i] = Math.round(lerp(grass[l], grass[r], t));
    return h;
  });
  const steep = (i: number) => Math.hypot(H[i + 1] - H[i - 1], H[i + net.nx] - H[i - net.nx]) / (2 * CELL);
  // the bowl and the gully: rock where it is steep, wet moss and shingle where it is not
  brush(H, net, { x0: FALL.x - 34, x1: FALL.x + 40, z0: FALL.z - 26, z1: FALL.z + 92 }, (x, z, h, i) => {
    // (a band either side of the water, ragged: the box this is done in is not to be seen from the air)
    const s = steep(i), d = Math.hypot(x - FALL.x, z - FALL.z), off = Math.min(d - 9, onLine(GULLY.line, x, z).d), rag = 5 * n1.noise(x * 0.07, z * 0.07) + 2 * n2.noise(x * 0.22, z * 0.22);
    put(i, 2, smoothstep(0.7, 1.3, s) * (1 - smoothstep(5 + rag, 15 + rag, off)));
    if (d < 15) put(i, 3, (1 - smoothstep(0.4, 0.9, s)) * (1 - smoothstep(9, 15, d)) * 0.75);
    return h;
  });
  for (const { pts } of water.rivers) brush(H, net, around(pts, 6), (x, z, h, i) => {
    const o = onLine(pts, x, z), e = o.d - lerp(pts[o.k][3], pts[o.k + 1][3], o.t) / 2 + 0.7 * n1.noise(x * 0.4, z * 0.4);
    if (e < 1.4) put(i, 3, 0.8 * (1 - smoothstep(0.2, 1.4, e)));
    else if (e < 3.4) put(i, 1, 0.5 * (1 - smoothstep(1.4, 3.4, e)));
    return h;
  });
  for (const l of water.lakes.slice(0, 2)) brush(H, net, around(l.outline, 6), (_x, _z, h, i) => {
    // (mud at the edge and under it, then the ground's own)
    const over = h - l.level;
    if (over < 0.75) put(i, over < 0.05 ? 3 : 1, 0.85 * (1 - smoothstep(0.3, 0.75, over)));
    return h;
  });
  // the mine's yard and tip: broken rock, trodden grey between
  brush(H, net, { x0: ADIT.x - 22, x1: ADIT.x + 22, z0: ADIT.tip.z1 - 12, z1: ADIT.face + 6 }, (x, z, h, i) => {
    const T = ADIT.tip, yard = z > ADIT.yard.z0 - 2 && Math.abs(x - ADIT.x) < ADIT.yard.half + 3, cx = ADIT.x + T.bend * clamp((ADIT.yard.z0 + 2 - z) / (ADIT.yard.z0 + 2 - T.z1), 0, 1) ** 1.4;
    const tip = 1 - smoothstep(T.half + 4, T.half + 8 + 2 * n1.noise(x * 0.2, z * 0.2), Math.hypot(x - cx, Math.max(T.z1 - z, 0) * 1.05)), s = steep(i);
    if (yard) put(i, s > 0.8 ? 2 : 3, 0.9 * (1 - smoothstep(ADIT.yard.half + 1, ADIT.yard.half + 3, Math.abs(x - ADIT.x) + 1.2 * n1.noise(x * 0.3, z * 0.3))) * (1 - smoothstep(ADIT.face + 2, ADIT.face + 6, z + 2 * n2.noise(x * 0.25, z * 0.1))));
    else if (z < ADIT.yard.z0 + 3 && tip > 0) put(i, 3, tip * (0.8 + 0.2 * n2.noise(x * 0.3, z * 0.3)));
    return h;
  });
  // the furrow: raw earth, its thrown banks with it
  brush(H, net, around(CRASH.scar, 8), (x, z, h, i) => {
    const o = onLine(CRASH.scar, x, z), w = lerp(2, 4.4, o.along / CRASH.long) + 0.9 * n1.noise(x * 0.3, z * 0.3);
    put(i, 1, 0.92 * (1 - smoothstep(w, w + 1.6, o.d)));
    return h;
  });
  // the yards: trodden round the cabin's door and its fire, round the tower's feet, before the chapel
  for (const [x0, z0, r, k] of [...CABIN.worn, ...CHAPEL.worn, ...TOWER.worn] as [number, number, number, number][]) brush(H, net, { x0: x0 - r - 2, x1: x0 + r + 2, z0: z0 - r - 2, z1: z0 + r + 2 }, (x, z, h, i) => {
    put(i, k, 0.8 * (1 - smoothstep(r * 0.5, r, Math.hypot(x - x0, z - z0) + 1.2 * n1.noise(x * 0.3, z * 0.3))));
    return h;
  });
  // the paths: one trodden line, bare earth, gravel where the ground is steep; in and out as feet have it
  for (const w of WAYS) {
    const pts = walk(w.line, 2);
    brush(H, net, around(pts, 4), (x, z, h, i) => {
      const o = onLine(pts, x, z), wob = 0.3 * n2.noise(x * 0.5, z * 0.5), bare = 1 - smoothstep(0.75 + wob, 1.5 + wob, o.d);
      if (bare > 0) put(i, steep(i) > 0.55 ? 3 : 1, bare * 0.85), (grass[i] = Math.round(grass[i] * (1 - bare)));
      return h;
    });
  }
  // (no blade of grass under any of the water)
  for (const { pts } of water.rivers) brush(H, net, around(pts, 5), (x, z, h, i) => {
    const o = onLine(pts, x, z);
    if (grass[i] && o.d < lerp(pts[o.k][3], pts[o.k + 1][3], o.t) / 2 + EDGE && h < lerp(pts[o.k][2], pts[o.k + 1][2], o.t) + 0.05) grass[i] = 0;
    return h;
  });
  for (const l of water.lakes) brush(H, net, around(l.outline, 2), (x, z, h, i) => {
    if (grass[i] && h < l.level + 0.05 && within(l.outline, x, z)) grass[i] = 0;
    return h;
  });
}

/** Is a spot one of the valley's places, or a way to one: where nothing of the woods may stand (metres more round it)? */
export function takenByValley(x: number, z: number, more: number, water: { lakes: Lake[]; rivers: River[] }): boolean {
  if (!inValley(x, z)) return false;
  const near = (line: readonly (readonly number[])[], d: number) => onLine(line, x, z).d < d + more, box = (x0: number, z0: number, rx: number, rz: number) => Math.abs(x - x0) < rx + more && Math.abs(z - z0) < rz + more;
  return Math.hypot(x - FALL.x, z - FALL.z) < FALL.r + 5 + more || box(ADIT.x, (ADIT.yard.z0 + ADIT.face) / 2, ADIT.yard.half + 1, (ADIT.face - ADIT.yard.z0) / 2 + 1) || box(ADIT.x + ADIT.tip.bend / 2, (ADIT.tip.z1 + ADIT.yard.z0) / 2, 5, 9) ||
    near(CRASH.scar, 4) || CRASH.clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + more) || box(CABIN.level.x, CABIN.level.z, 9, 8) || box(CHAPEL.level.x, CHAPEL.level.z, 9, 7) || box(TOWER.level.x, TOWER.level.z, 7, 7) ||
    water.rivers.some((r) => near(r.pts, 2.2)) || water.lakes.some((l) => l.outline.length && near([...l.outline, l.outline[0]], 0.8)) || water.lakes.some((l) => within(l.outline, x, z)) || WAYS.some((w) => near(w.line, waySide)) ||
    CHAPEL.graves.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 1.6 + more);
}
