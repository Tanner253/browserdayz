// What stands in KAMENKA's square and yards that is no prop (2026-12-28; of its first pictures: "the square is bare: give it
// something at its middle … market stalls … washing lines"): the miners' stone, the stalls, the limes' beds, the washing from
// wall to wall and the wires over the streets. Where each is: src/sim/kamenka-things.ts. All in the town's measure.

import * as THREE from 'three';
import { houseAt } from '../../sim/kamenka';
import { KAM, LOWER, UPPER, kamToWorld } from '../../sim/kamenka-ground';
import { LIMES, LINES, POSTS, STALLS, STONE, beside } from '../../sim/kamenka-things';
import { heightAt, type World } from '../worldgen';
import { type Hung, hang, sizeOf } from './cloth';
import { ground, mark } from './marks';
import { TOWN_AT, type Stock, type V3, die, frame, solid } from './mesher';
import { townTop } from './plans';
import type { Ground } from './street';

const Q = Math.PI / 2;
/** a mark in a frame of the town */
const on = (m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, cell: string, alpha = 1, z = 0.012, late = false) => mark(TOWN_AT.clone().multiply(m), x0, x1, y0, y1, cell, alpha, z, late);
const spot = (m: THREE.Matrix4, x: number, y: number, z: number): V3 => { const p = new THREE.Vector3(x, y, z).applyMatrix4(m); return [p.x, p.y, p.z]; };

/** the stone in the middle of the square: two steps, a block of the hill's own rock with a capping, two lengths of rail, and on them the last cart up out of the pit (a prop) */
function stone(st: Stock, H: Ground) {
  const { u, v, base, top } = STONE, y = H(u, v), rock = st.far('stone'), dressed = st.far('kerb');
  const box = (l: typeof rock, hx: number, hz: number, y0: number, y1: number, stop = true) => { const m = frame(u, y, v); l.slab(m, -hx, hx, y0, y1, -hz, hz, '-y'); if (stop) solid(m, -hx, hx, y0, y1, -hz, hz, 'rock'); };
  box(dressed, 2.1, 2.3, -0.4, base / 2); box(dressed, 1.7, 1.9, base / 2, base);
  box(rock, 0.95, 1.2, base, top - 0.16); box(dressed, 1.08, 1.33, base, base + 0.24, false); box(dressed, 1.08, 1.33, top - 0.16, top);
  const iron = st.near('cold_steel');
  for (const s of [-0.29, 0.29]) iron.slab(frame(u, y, v), s - 0.03, s + 0.03, top, top + 0.1, -1.3, 1.3, '-y');
  // (its words look down the square toward the street one comes up)
  on(frame(u + 0.95, y, v, Q), -0.98, 0.98, 1.0, 1.77, 'plaque');
}

/** a market stall: four posts, a frame, its cloth let down to the front, and a rag of a curtain at its back */
function stall(st: Stock, H: Ground, u: number, v: number, cloth: number) {
  const m = frame(u, H(u, v), v, Q), iron = st.near('steel'), W = 1.42, D = 0.95, hi = 2.55, lo = 2.08;
  for (const x of [-W, W]) for (const z of [-D, D]) { iron.pipe(spot(m, x, -0.1, z), spot(m, x, z > 0 ? lo : hi, z), 0.022); solid(m, x - 0.03, x + 0.03, 0, z > 0 ? lo : hi, z - 0.03, z + 0.03, 'metal'); }
  for (const x of [-W, 0, W]) iron.pipe(spot(m, x, hi, -D), spot(m, x, lo, D), 0.016, 5);
  for (const [z, h] of [[-D, hi], [D, lo], [-D, 1.0]] as const) iron.pipe(spot(m, -W, h, z), spot(m, W, h, z), 0.016, 5);
  // (sagging between its bars: two lengths of it, each let down in the middle)
  const roof = m.clone().multiply(frame(0, (hi + lo) / 2 + 0.03, 0.08, 0, Math.atan2(hi - lo, 2 * D) - Q)), L = Math.hypot(hi - lo, 2 * D) / 2 + 0.17;
  on(roof, -W - 0.08, W + 0.08, -L, L, `awn${cloth}`, 1, 0, true);
  hang(st, m.clone().multiply(frame(-W + 0.52, 1.0, -D - 0.03)), 'table', 0.95, 0.88, u + v, 0.03);
}

/** a line and what was hung on it: from a to b, let down by `sag` in the middle */
function line(st: Stock, a: V3, b: V3, sag: number, full: number) {
  const iron = st.near('steel'), L = Math.hypot(b[0] - a[0], b[2] - a[2]), rot = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), N = 8;
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let k = 0; k < N; k++) iron.pipe(at(k / N), at((k + 1) / N), 0.006, 3);
  if (!full) return;
  // (what is on it: no two alike side by side, now and then a gap; all of a line blown one way)
  const K: Hung[] = ['sheet', 'shirt', 'cover', 'towel', 'trousers', 'table', 'shirt', 'sheet', 'towel'], blow = (die(a[2], b[0]) - 0.35) * 0.16;
  let last: Hung | '' = '';
  for (let s = 0.45, k = 0; ; k++) {
    let q = Math.floor(die(s, a[2], k) * K.length * 0.999); if (K[q] === last) q = (q + 1) % K.length;
    const kind = K[q], [w, h] = sizeOf(kind, die(s, b[2])), p = at((s + w / 2) / L), slope = Math.atan2(at((s + w) / L)[1] - at(s / L)[1], w);
    if (s + w > L - 0.4) break;
    if (die(s, a[2], k + 9) < full) (hang(st, frame(p[0], p[1], p[2], rot, 0, slope), kind, w, h, s * 7 + a[2], blow), (last = kind));
    s += w + 0.07 + die(k, a[2]) * 0.45;
  }
}
/** from a spot out one way until a house that stands so high: where its wall is */
function wall(u: number, v: number, du: number, dv: number, y: number, reach: number): [number, number] | null {
  for (let d = 0; d < reach; d += 0.05) { const h = houseAt(u + du * d, v + dv * d); if (h.off <= 0.01) return townTop(h.p) > y + 0.3 ? [u + du * d, v + dv * d] : null; }
  return null;
}

export function yards(st: Stock, H: Ground, world: World) {
  stone(st, H);
  for (const { u, v, cloth } of STALLS) stall(st, H, u, v, cloth);
  // the limes: a bed of earth in a kerb let into the setts
  for (const [u, v] of LIMES) {
    const m = frame(u, H(u, v), v), a = 0.95, k = 0.13, kerb = st.far('kerb');
    for (const [x0, x1, z0, z1] of [[-a, a, -a, -a + k], [-a, a, a - k, a], [-a, -a + k, -a + k, a - k], [a - k, a, -a + k, a - k]]) kerb.slab(m, x0, x1, -0.2, 0.2, z0, z1, '-y');
    st.far('floor_earth').slab(m, -a + k, a - k, 0, 0.13, -a + k, a - k, '-x+x-z+z-y');
  }
  // the washing over the yard, and in the gardens
  for (const [v, west, east] of LINES) {
    const w = wall(-17.5, v, -1, 0, west, 8), e = wall(-17.5, v, 1, 0, east, 12);
    if (w && e) line(st, [w[0], west, v], [e[0], east, v], 0.24, 0.62);
  }
  for (const [a, b] of POSTS) {
    const ends = [a, b].map(([u, v]) => { const y = H(u, v); st.near('planks').slab(frame(u, y, v, die(u, v) * 3), -0.05, 0.05, -0.4, 2.1, -0.05, 0.05, '-y'); solid(frame(u, y, v), -0.06, 0.06, 0, 2.1, -0.06, 0.06, 'wood'); return [u, y + 2.02, v] as V3; });
    line(st, ends[0], ends[1], 0.16, 0.7);
  }
  // the wires from house to house over the streets, two and two
  for (const [way, at, y] of [[UPPER, -27, 12.4], [UPPER, -8.4, 11.2], [UPPER, 22.6, 11], [LOWER, -34, 6.3], [LOWER, -14.8, 5.8], [LOWER, 12.6, 6.1], [LOWER, 23.4, 5.7], [LOWER, 49.5, 5.6]] as const) {
    const s = beside(way, at, 0), du = Math.cos(s.along), dv = -Math.sin(s.along), a = wall(s.u, s.v, -du, -dv, y, 9), b = wall(s.u, s.v, du, dv, y, 9);
    if (a && b) for (const q of [0, 0.22]) line(st, [a[0], y + q, a[1]], [b[0], y + q * 1.6, b[1]], 0.3 + q, 0);
  }
  // the iron let into the road: a manhole here and there down its middle, a drain by its kerb, oil where cars stood
  const h = (x: number, z: number) => heightAt(world.heights, x, z);
  for (const [cell, v, d, r] of [['manhole', -61, 0.7, 0.36], ['manhole', -27, -0.5, 0.36], ['manhole', 3.4, 0.6, 0.36], ['manhole', 47, -0.7, 0.36], ['drain', -40, -2.75, 0.3], ['drain', -8, -2.75, 0.3], ['drain', 18, 2.75, 0.3], ['drain', 58, -2.8, 0.3], ['oil', -48, 1.6, 1.1], ['oil', 26, -1.2, 0.9], ['oil', 52, 1.3, 1.2]] as const) {
    const b = beside(LOWER, v, d), [x, z] = kamToWorld(b.u, b.v);
    ground(h, x, z, r, r, KAM.rot + b.along, cell, cell === 'oil' ? 0.7 : 1);
  }
}
