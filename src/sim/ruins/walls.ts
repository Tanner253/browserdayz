// a wall cut into the lengths it is built of: its top line, its openings, its soffits
// (One part of ruins.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import { clamp01, hash, rough, through, type Opening, type V2, type Wall } from './shapes';

// ------------------------------------------------------------------ a wall, cut into the lengths it is built of

/** the height of a wall's top at a point along it, before anything is broken off it */
function topLine(w: Wall, s: number): number {
  return typeof w.top === 'number' ? w.top : through(w.top, s);
}

/** The height of a wall's top, as it is left, at a point along it. (The length it belongs to has this height all along.) */
export function wallTop(w: Wall, s: number, total = wallLength(w)): number {
  const full = topLine(w, s);
  let t = full;
  const R = w.ruin;
  if (R) {
    // a slow rise and fall along the wall, and a quicker one stone by stone: more gone where both say so
    const e = 0.6 * rough(s / 4.7, R.seed * 0.37, R.seed) + 0.4 * hash(Math.round(s * 3), 7, R.seed);
    t -= R.bite * e * e * 1.5;
    // and here and there a bite out of it from the top: where one stone went, the ones beside it followed
    if (R.bite >= 0.7) {
      const shift = hash(1, 2, R.seed), cell = Math.floor(s / 7 + shift), at = (cell + 0.2 + 0.6 * hash(cell, 5, R.seed) - shift) * 7, wide = 0.9 + 2.2 * hash(cell, 6, R.seed);
      if (hash(cell, 4, R.seed) < 0.45) t -= R.bite * (0.8 + 1.4 * hash(cell, 8, R.seed)) * clamp01(1 - Math.abs(s - at) / wide);
    }
    if (R.ends) {
      if (R.ends[0] > 0) t = Math.min(t, R.floor + (full - R.floor) * clamp01(s / R.ends[0]));
      if (R.ends[1] > 0) t = Math.min(t, R.floor + (full - R.floor) * clamp01((total - s) / R.ends[1]));
    }
    // (it breaks along its courses: a quarter of a metre each)
    t = Math.max(R.floor, Math.round(t * 4) / 4);
  }
  // a breach: down to its floor between its ends, and climbing back to the wall's own height over the shoulder either side
  for (const [a, b, y, shoulder = 0] of w.gaps ?? []) {
    const d = s < a ? a - s : s > b ? s - b : 0;
    if (d > 0 && d >= shoulder) continue;
    const lip = y + 0.125 * Math.round(hash(Math.round(s * 2), 3, 11) * 2);
    t = Math.min(t, d > 0 ? Math.round((lip + (full - lip) * (d / shoulder) ** 1.3) * 4) / 4 : lip);
  }
  return Math.min(t, full);
}

export function wallLength(w: Wall): number {
  let s = 0;
  const n = w.closed ? w.pts.length : w.pts.length - 1;
  for (let i = 0; i < n; i++) s += Math.hypot(w.pts[(i + 1) % w.pts.length][0] - w.pts[i][0], w.pts[(i + 1) % w.pts.length][1] - w.pts[i][1]);
  return s;
}

/** the underside of an opening at a point along the wall: level, or the curve of an arch */
function soffit(o: Opening, s: number): number {
  if (!o.arch) return o.y1;
  const r = o.w / 2, d = Math.min(r, Math.abs(s - o.s));
  return o.y1 - r + Math.sqrt(r * r - d * d);
}

/** one length of a wall: from where to where along it, its four corners on the ground (left and right of somebody walking it, at its start and its end), and what of it is solid: [from how high at its start, at its end, up to how high, is that the wall's own top] */
export interface Length {
  span: number;
  s0: number;
  s1: number;
  l0: V2;
  l1: V2;
  r0: V2;
  r1: V2;
  solids: [number, number, number, boolean][];
}

/**
 * A wall as the lengths it is built of, in order along it. A length is cut at every corner, at the sides of every
 * opening, along the curve of an arch, and every metre or two between: each has one height of top. What is drawn
 * and what stops a body are both made from these, so they cannot disagree.
 */
export function wallLengths(w: Wall): Length[] {
  const P = w.pts, n = P.length, spans = w.closed ? n : n - 1, half = w.thick / 2, total = wallLength(w);
  const dir = (i: number): V2 => {
    const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  /** the corner of the wall's face at point `j`: where the faces of the two stretches that meet there cross (`side` 1: the left of somebody walking the line) */
  const corner = (j: number, side: number): V2 => {
    const prev = w.closed || j > 0 ? dir((j - 1 + spans) % spans) : null, next = w.closed || j < n - 1 ? dir(j % spans) : null;
    const nl = (d: V2): V2 => [d[1] * side, -d[0] * side];
    const a = prev ? nl(prev) : nl(next!), b = next ? nl(next) : nl(prev!);
    let mx = a[0] + b[0], mz = a[1] + b[1];
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const k = Math.min(3, 1 / Math.max(0.2, mx * b[0] + mz * b[1]));
    return [P[j % n][0] + mx * half * k, P[j % n][1] + mz * half * k];
  };
  const out: Length[] = [];
  let s = 0;
  for (let i = 0; i < spans; i++) {
    const a = P[i], b = P[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const la = corner(i, 1), lb = corner(i + 1, 1), ra = corner(i, -1), rb = corner(i + 1, -1);
    // where it is cut: first what must be (the sides of openings, the curve of an arch, the ends of a breach)
    const cuts = [0, len];
    for (const o of w.openings ?? []) {
      const strips = o.arch ? 8 : 1;
      for (let k = 0; k <= strips; k++) cuts.push(o.s - o.w / 2 + (o.w * k) / strips - s);
    }
    for (const [g0, g1, , shoulder = 0] of w.gaps ?? []) cuts.push(g0 - s, g1 - s, g0 - shoulder - s, g1 + shoulder - s);
    if (typeof w.top !== 'number') for (const [at] of w.top) cuts.push(at - s);
    const must = cuts.filter((c) => c >= 0 && c <= len).sort((p, q) => p - q).filter((c, k, all) => k === 0 || c - all[k - 1] > 0.04);
    // then every so often between: a broken wall in the lengths its stones come away in, a whole one more seldom
    const step = w.ruin ? (w.thick > 2.5 ? 2.2 : 1.25) : 3.2, all = [...must];
    for (let k = 1, m = Math.max(1, Math.round(len / step)); k < m; k++) {
      const c = ((k + (w.ruin ? (hash(k, i, w.ruin.seed) - 0.5) * 0.5 : 0)) * len) / m;
      if (must.every((q) => Math.abs(q - c) > 0.3)) all.push(c);
    }
    all.sort((p, q) => p - q);
    const at = (c: number, p: V2, q: V2): V2 => [p[0] + ((q[0] - p[0]) * c) / len, p[1] + ((q[1] - p[1]) * c) / len];
    for (let k = 0; k + 1 < all.length; k++) {
      const c0 = all[k], c1 = all[k + 1], mid = s + (c0 + c1) / 2, top = wallTop(w, mid, total);
      // what is solid: the wall from its foot to its top, less every opening over this length
      let solids: [number, number, number, boolean][] = top > w.foot + 0.02 ? [[w.foot, w.foot, top, true]] : [];
      for (const o of w.openings ?? []) {
        if (mid < o.s - o.w / 2 || mid > o.s + o.w / 2) continue;
        const ya = soffit(o, s + c0), yb = soffit(o, s + c1), next: typeof solids = [];
        for (const [f0, f1, t, own] of solids) {
          if (o.y0 > Math.max(f0, f1) + 0.02) next.push([f0, f1, Math.min(t, o.y0), own && t <= o.y0]);
          if (t > Math.max(ya, yb) + 0.08) next.push([Math.max(f0, ya), Math.max(f1, yb), t, own]);
        }
        solids = next;
      }
      out.push({ span: i, s0: s + c0, s1: s + c1, l0: at(c0, la, lb), l1: at(c1, la, lb), r0: at(c0, ra, rb), r1: at(c1, ra, rb), solids });
    }
    s += len;
  }
  return out;
}
