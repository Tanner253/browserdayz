// KAMENKA's stone (2026-12-28): the cobbles of the upper street and the setts of its square, the kerbs and pavements of the
// road, the walls between the two levels and the stairs up them, the boards from roof to roof. What each is and where:
// src/sim/kamenka-ground.ts and src/sim/kamenka.ts. All in the town's measure.

import { ALLEY, LOWER, MASSES, type Mass, PAVED, type P2, SQUARE_Y, STEPS, type Steps, UPPER, UPPER_HALF, onLower, onUpper } from '../../sim/kamenka-ground';
import { PLANKS, houseAt } from '../../sim/kamenka';
import { type Stock, type V3, die, frame, solid } from './mesher';

/** the ground at a spot of the town */
export type Ground = (u: number, v: number) => number;
/** how far over the ground what is paved lies */
const LIFT = 0.055;
/** a slow change of tone over the stone, and darker by a wall, where nothing dries it */
const worn = (u: number, v: number) => {
  const slow = Math.sin(u * 0.31 + Math.sin(v * 0.23) * 1.7) * Math.sin(v * 0.27 + 1.3) * 0.5 + 0.5, spot = die(Math.round(u * 1.4), Math.round(v * 1.4), 3);
  return (0.8 + 0.2 * slow + 0.08 * (spot - 0.5)) * (0.72 + 0.28 * Math.min(1, Math.max(0, houseAt(u, v).off) / 1.3));
};
/** the way a line runs at one of its points, and to its east */
function runs(line: V3Like[], i: number) {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv) || 1;
  return { du: du / L, dv: dv / L, eu: dv / L, ev: -du / L };
}
type V3Like = readonly [number, number, number];

/** where the upper street stands over the yards its edge is built up, and lies level whatever the ground beside it does */
const built = (v: number) => v > -21 && v < 31.5;

export function cobbles(st: Stock, H: Ground) {
  // the street, from the road's edge round to the road's edge
  const rows: V3[][] = [], along: number[] = [], COLS = 9, l = st.far('cobbles');
  let s = 0;
  UPPER.forEach((p, i) => {
    if (i) s += Math.hypot(p[0] - UPPER[i - 1][0], p[1] - UPPER[i - 1][1]);
    const { eu, ev } = runs(UPPER, i);
    // (what of it is not on the road: the joint is cut where the asphalt begins)
    let lo = 9, hi = -9;
    for (let d = -UPPER_HALF; d <= UPPER_HALF + 1e-6; d += 0.1) if (Math.abs(onLower(p[0] + eu * d, p[1] + ev * d).d) > 3.1) lo = Math.min(lo, d), (hi = Math.max(hi, d));
    if (hi - lo < 0.3) return;
    along.push(s);
    rows.push(Array.from({ length: COLS }, (_, j) => {
      const d = lo + ((hi - lo) * j) / (COLS - 1), u = p[0] + eu * d, v = p[1] + ev * d, crown = 0.05 * (1 - (d / UPPER_HALF) ** 2);
      return [u, (built(v) ? Math.max(p[2], H(u, v)) : H(u, v)) + LIFT + crown, v];
    }));
  });
  l.sheet(rows, (i, j) => [(j / (COLS - 1)) * UPPER_HALF * 2, along[i]], (p) => worn(p[0], p[2]) * (0.86 + 0.14 * Math.min(1, Math.abs(Math.abs(onUpper(p[0], p[2]).d) - UPPER_HALF) / 0.7)));
  // the square, the church's court, the yard behind the shops
  for (const area of PAVED) {
    const skin = st.far(area.skin === 'asphalt' ? 'flags' : area.skin), poly = area.poly, v0 = Math.min(...poly.map((q) => q[1])), v1 = Math.max(...poly.map((q) => q[1])), n = Math.ceil((v1 - v0) / 0.9), sheet: V3[][] = [];
    const cols = Math.ceil((Math.max(...poly.map((q) => q[0])) - Math.min(...poly.map((q) => q[0]))) / 1);
    for (let i = 0; i <= n; i++) {
      const v = v0 + 0.001 + ((v1 - v0 - 0.002) * i) / n, cut = crossings(poly, v);
      if (cut.length < 2) continue;
      sheet.push(Array.from({ length: cols + 1 }, (_, j) => { const u = cut[0] + ((cut[1] - cut[0]) * j) / cols; return [u, H(u, v) + LIFT - 0.012, v] as V3; }));
    }
    skin.sheet(sheet, (_i, _j, p) => [p[0], p[2]], (p) => worn(p[0], p[2]));
  }
}
function crossings(poly: P2[], v: number): number[] {
  const out: number[] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if (b > v !== d > v) out.push(a + ((c - a) * (v - b)) / (d - b)); }
  return out.sort((p, q) => p - q);
}

/** kerbs of split stone down both sides of the upper street, one gone here and there, none where it is the square */
export function kerbs(st: Stock, H: Ground) {
  const l = st.near('kerb');
  for (let i = 0; i + 1 < UPPER.length; i++) for (const side of [-1, 1]) {
    const [u, v, h] = UPPER[i], { eu, ev, du, dv } = runs(UPPER, i), d = side * (UPPER_HALF + 0.09), ku = u + eu * d, kv = v + ev * d;
    if (Math.abs(onLower(ku, kv).d) < 3.7 || houseAt(ku, kv).off < 0.1) continue;
    if (side < 0 && kv > -14.6 && kv < 15.8) continue;
    if (side > 0 && kv > -20.6 && kv < 31) continue;
    const L = Math.hypot(UPPER[i + 1][0] - u, UPPER[i + 1][1] - v) + 0.05, gone = die(i, side, 5) < 0.12;
    if (gone) continue;
    const lean = (die(i, side, 7) - 0.5) * 0.05, y = Math.max(H(ku, kv), built(kv) ? h : -9), next = UPPER[i + 1][2] - h;
    l.slab(frame(ku + (du * L) / 2, y + next / 2, kv + (dv * L) / 2, Math.atan2(du, dv) + lean * 0.4, -Math.atan2(next, L), lean), -0.08, 0.08, -0.25, 0.14, -L / 2 + 0.01, L / 2 - 0.01, '-y', 0.8 + 0.3 * die(i, side));
  }
}

/** the road's pavements: from where to where on each side of it, as far as its houses' fronts */
const WALKS: ['w' | 'e', number, number][] = [['w', -52, 28.6], ['w', 37.2, 58], ['e', -50.6, -2.6], ['e', 2.9, 27.4], ['e', 50.8, 63]];
const KERB = 3.32, RISE = 0.13;
export function pavements(st: Stock, H: Ground) {
  const flags = st.far('flags'), kerb = st.far('kerb');
  for (const [side, from, to] of WALKS) {
    const s = side === 'w' ? -1 : 1, pts = LOWER.map((p, i) => ({ p, i })).filter(({ p }) => p[1] >= from && p[1] <= to), rows: V3[][] = [], dist: number[] = [];
    let run = 0, prev: P2[] | null = null, last: { u: number; v: number; y: number; out: number } | null = null;
    pts.forEach(({ p, i }) => {
      const { eu, ev } = runs(LOWER, i), at = (d: number): P2 => [p[0] + eu * d * s, p[1] + ev * d * s];
      // (to the wall of whatever stands there; a pavement's width where nothing does)
      let out = 5.3;
      for (let d = 3.7; d < 8.6; d += 0.05) { const [u, v] = at(d); if (houseAt(u, v).off < 0.03) { out = d; break; } }
      const y = Math.max(H(...at(3.5)), H(...at(Math.min(out, 5)))) + RISE, k = [KERB, KERB + 0.17, out].map((d) => at(d));
      rows.push([0, 1, 2, 3].map((j) => { const d = KERB + 0.17 + ((out - KERB - 0.17) * j) / 3, [u, v] = at(d); return [u, y, v]; }));
      const mid = at((KERB + out) / 2);
      if (last) {
        const L = Math.hypot(mid[0] - last.u, mid[1] - last.v), turn = Math.atan2(mid[0] - last.u, mid[1] - last.v);
        run += L;
        solid(frame((mid[0] + last.u) / 2, (y + last.y) / 2, (mid[1] + last.v) / 2, turn, -Math.atan2(y - last.y, L)), -Math.max(out, last.out) / 2 + KERB / 2, Math.max(out, last.out) / 2 - KERB / 2, -0.5, 0, -L / 2 - 0.03, L / 2 + 0.03);
        // the kerb's stone, its face to the road and its top
        const [a, b] = [prev!, k], kv: V3[] = [[a[0][0], last.y - 0.3, a[0][1]], [b[0][0], y - 0.3, b[0][1]], [b[0][0], y + 0.004, b[0][1]], [a[0][0], last.y + 0.004, a[0][1]], [b[1][0], y + 0.004, b[1][1]], [a[1][0], last.y + 0.004, a[1][1]]];
        const tone = 0.85 + 0.25 * die(i, s, 2);
        if (s > 0) kerb.quad(kv[0], kv[1], kv[2], kv[3], run, 0, tone).quad(kv[3], kv[2], kv[4], kv[5], run, 0.2, tone);
        else kerb.quad(kv[1], kv[0], kv[3], kv[2], run, 0, tone).quad(kv[2], kv[3], kv[5], kv[4], run, 0.2, tone);
        // and its back, where no wall is
        const o: V3[] = [[a[2][0], last.y - 0.3, a[2][1]], [b[2][0], y - 0.3, b[2][1]], [b[2][0], y, b[2][1]], [a[2][0], last.y, a[2][1]]];
        if (s > 0) kerb.quad(o[1], o[0], o[3], o[2], run, 0.4, tone); else kerb.quad(o[0], o[1], o[2], o[3], run, 0.4, tone);
      }
      dist.push(run);
      prev = k;
      last = { u: mid[0], v: mid[1], y, out };
    });
    flags.sheet(rows, (i, j) => [j * 0.7, dist[i]], (p) => worn(p[0], p[2]));
    // the two ends of it
    for (const r of [rows[0], rows[rows.length - 1]]) {
      const [a, b] = [r[0], r[3]];
      kerb.quad([a[0], a[1] - 0.3, a[2]], [b[0], b[1] - 0.3, b[2]], [b[0], b[1], b[2]], [a[0], a[1], a[2]]).quad([b[0], b[1] - 0.3, b[2]], [a[0], a[1] - 0.3, a[2]], [a[0], a[1], a[2]], [b[0], b[1], b[2]]);
    }
  }
}

/** a low wall along an edge of masonry, its coping over it */
function parapet(st: Stock, u0: number, v0: number, u1: number, v1: number, y: number, h = 0.92) {
  const L = Math.hypot(u1 - u0, v1 - v0), m = frame((u0 + u1) / 2, y, (v0 + v1) / 2, Math.atan2(u1 - u0, v1 - v0));
  st.far('stone').slab(m, -0.17, 0.17, 0, h, -L / 2, L / 2, '+y-y');
  // (the coping in lengths, one of them shifted)
  const n = Math.max(1, Math.round(L / 1.3));
  for (let k = 0; k < n; k++) { const a = -L / 2 + (L * k) / n, b = a + L / n, off = (die(u0 + k, v0, 9) - 0.5) * 0.03; st.far('kerb').slab(m, -0.23 + off, 0.23 + off, h, h + 0.09, a + 0.006, b - 0.006, '', 0.85 + 0.25 * die(k, v0 + u0)); }
  solid(m, -0.2, 0.2, -0.1, h + 0.09, -L / 2, L / 2);
}

export function masses(st: Stock) {
  const stone = st.far('stone'), top = st.far('flags'), I = frame(0, 0, 0);
  for (const m of MASSES as Mass[]) {
    stone.slab(I, m.u0, m.u1, m.foot, m.top - 0.14, m.v0, m.v1, '+y-y');
    // (its top course stands out a little all round it)
    st.far('kerb').slab(I, m.u0 - 0.03, m.u1 + 0.05, m.top - 0.14, m.top, m.v0 - 0.03, m.v1 + 0.03, '+y');
    const nu = Math.max(1, Math.ceil((m.u1 - m.u0) / 1.1)), nv = Math.max(1, Math.ceil((m.v1 - m.v0) / 1.1)), rows: V3[][] = [];
    for (let i = 0; i <= nv; i++) rows.push(Array.from({ length: nu + 1 }, (_, j) => [m.u0 - 0.03 + ((m.u1 - m.u0 + 0.08) * j) / nu, m.top, m.v0 - 0.03 + ((m.v1 - m.v0 + 0.06) * i) / nv]));
    top.sheet(rows, (_i, _j, p) => [p[0], p[2]], (p) => worn(p[0], p[2]));
    solid(I, m.u0, m.u1, m.foot, m.top, m.v0, m.v1);
    for (const p of m.parapet ?? []) {
      const [a, b] = p.side === 'e' ? [m.v0, m.v1] : [m.u0, m.u1 - 0.34], runs = p.open ? [[a, p.open[0]], [p.open[1], b]] : [[a, b]];
      for (const [x, y] of runs) if (p.side === 'e') parapet(st, m.u1 - 0.17, x, m.u1 - 0.17, y, m.top); else { const v = p.side === 'n' ? m.v0 + 0.17 : m.v1 - 0.17; parapet(st, x, v, y, v, m.top); }
    }
  }
  // (under the cobbles beside them, where the ground has begun to fall)
  solid(I, -34.4, -31.15, 4, SQUARE_Y + 0.05, -20, 28.6);
  // (and the ground of the alley under its stair, which falls sheer there)
  stone.slab(I, ALLEY.to - 9.4, ALLEY.to - 0.6, -0.6, 0.02, ALLEY.v - ALLEY.half, ALLEY.v + ALLEY.half, '-y+y');
}

/** the flights: each step a stone, worn in its middle; what a body goes up is the slope of them */
export function flights(st: Stock) {
  for (const f of STEPS as Steps[]) {
    const run = Math.abs(f.u1 - f.u0), n = Math.round((f.y1 - f.y0) / 0.168), way = Math.sign(f.u1 - f.u0), rise = (f.y1 - f.y0) / n, tread = run / n, l = st.far('kerb'), I = frame(0, 0, 0);
    for (let k = 0; k < n; k++) {
      const a = f.u0 + way * tread * k, b = a + way * (tread + 0.04), y = f.y0 + rise * (k + 1), off = (die(k, f.u0, 3) - 0.5) * 0.012;
      l.slab(I, Math.min(a, b), Math.max(a, b), y - rise - 0.25, y + off, f.v0, f.v1, `-y${way > 0 ? '+x' : '-x'}`, 0.78 + 0.3 * die(k, f.v0));
    }
    const L = Math.hypot(run, f.y1 - f.y0), pitch = Math.atan2(f.y1 - f.y0, run), m = frame((f.u0 + f.u1) / 2, (f.y0 + f.y1) / 2 + rise * 0.42, (f.v0 + f.v1) / 2, way > 0 ? Math.PI / 2 : -Math.PI / 2, -pitch);
    solid(m, -(f.v1 - f.v0) / 2, (f.v1 - f.v0) / 2, -0.4, 0, -L / 2, L / 2);
    // the walls it goes up between, in steps of their own, and an iron rail on them
    const alley = f.y0 < 1, from = 0, to = alley ? 1.9 : run, cheeks = Math.round((to - from) / 1), top = (t: number) => f.y0 + ((f.y1 - f.y0) * t) / run + 0.96;
    for (const v of [f.v0 - 0.19, f.v1 + 0.19]) {
      for (let k = 0; k < cheeks; k++) {
        const a = f.u0 + way * (from + ((to - from) * k) / cheeks), b = f.u0 + way * (from + ((to - from) * (k + 1)) / cheeks), y = f.y0 + ((f.y1 - f.y0) * (from + ((to - from) * (k + 1)) / cheeks)) / run + 0.22, lo = Math.min(a, b), hi = Math.max(a, b);
        st.far('stone').slab(I, lo, hi, f.y0 - 0.6, y, v - 0.17, v + 0.17, '-y+y');
        st.far('kerb').slab(I, lo - 0.03, hi + 0.03, y, y + 0.09, v - 0.22, v + 0.22, '', 0.85 + 0.25 * die(k, v));
        solid(I, lo, hi, f.y0 - 0.6, y + 0.09, v - 0.2, v + 0.2);
        if (f.rails) st.near('steel').pipe([(lo + hi) / 2, y + 0.05, v], [(lo + hi) / 2, top(from + ((to - from) * (k + 0.5)) / cheeks), v], 0.018);
      }
      // (from its first post to its last: past them its ends stuck out into the air)
      const end = (to - from) / cheeks / 2 - 0.06, a: V3 = [f.u0 + way * (from + end), top(from + end), v], b: V3 = [f.u0 + way * (to - end), top(to - end), v];
      if (f.rails) st.near('steel').pipe(a, b, 0.024, 7);
    }
    if (alley) {
      // (between the houses, a rail on the wall of each)
      const h = (u: number) => ((u - ALLEY.to) / (ALLEY.from - ALLEY.to)) * f.y1 + 0.95;
      for (const v of [f.v0 + 0.05, f.v1 - 0.05]) st.near('steel').pipe([-21.1, h(-21.1), v], [-28.4, h(-28.4), v], 0.024, 7);
    }
  }
}

/** boards from one roof to the next: three or four side by side, none quite straight, on a batten at either end */
export function planks(st: Stock) {
  const l = st.far('planks');
  PLANKS.forEach((p, i) => {
    const du = p.b[0] - p.a[0], dy = p.b[2] - p.a[2], dv = p.b[1] - p.a[1], flat = Math.hypot(du, dv), L = Math.hypot(flat, dy), n = Math.max(3, Math.round(p.w / 0.27)), wide = p.w / n;
    const m = frame((p.a[0] + p.b[0]) / 2, (p.a[2] + p.b[2]) / 2, (p.a[1] + p.b[1]) / 2, Math.atan2(du, dv), -Math.atan2(dy, flat));
    for (let k = 0; k < n; k++) {
      const x = -p.w / 2 + wide * (k + 0.5), off = (die(i, k, 2) - 0.5) * 0.02, q = m.clone().multiply(frame(x, off, 0, (die(i, k, 4) - 0.5) * 0.025));
      // (none longer than the line it lies on: slid along it, one went down into the lower roof. The upper ends are uneven, the lower
      // hardly, or they would be seen to hang)
      const short = [0.2, 0.05], [s0, s1] = dy > 0 ? [short[1], short[0]] : short;
      l.slab(q, -wide / 2 + 0.012, wide / 2 - 0.012, 0, 0.045, -L / 2 + s0 * die(i, k, 1), L / 2 - s1 * die(i, k, 3), '', 0.75 + 0.45 * die(i, k, 5));
    }
    for (const z of [-L / 2 + 0.55, L / 2 - 0.55]) l.slab(m, -p.w / 2 - 0.06, p.w / 2 + 0.06, -0.06, 0.002, z - 0.05, z + 0.05, '', 0.8);
    solid(m, -p.w / 2, p.w / 2, -0.05, 0.05, -L / 2, L / 2, 'wood');
  });
}
