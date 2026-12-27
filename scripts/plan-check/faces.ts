// The finished shapes of a building as they are seen (2026-12-27, asked for with the checker: what players call a gap is
// often a face): two faces in one plane that flicker, a face seen from behind (drawn from one side only, so one looks
// through it), a shape turned inside out. Rays, from every room at the height of an eye and from all round outside.
import * as THREE from 'three';
import { overlaps } from '../../src/dev/overlap';
import type { House, V3 } from './gather';
import { storeyOf, storeys, type Fault, type Walk } from './checks';

const n2 = (v: number) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2), at3 = (p: V3) => `${n2(p[0])}, ${n2(p[1])}, ${n2(p[2])}`;
interface Shape { key: string; lo: V3; hi: V3; tri: Float64Array; n: Float64Array }

const shapesOf = (h: House): Shape[] => h.shapes.filter((s) => s.key !== 'glass').map(({ key, geo }) => {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.getAttribute('position'), tri = new Float64Array(p.count * 3), n = new Float64Array(p.count);
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) { const v = p.getComponent(i, k); tri[i * 3 + k] = v; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  for (let t = 0; t < p.count / 3; t++) {
    const o = t * 9, a = [tri[o + 3] - tri[o], tri[o + 4] - tri[o + 1], tri[o + 5] - tri[o + 2]], b = [tri[o + 6] - tri[o], tri[o + 7] - tri[o + 1], tri[o + 8] - tri[o + 2]];
    n[t * 3] = a[1] * b[2] - a[2] * b[1]; n[t * 3 + 1] = a[2] * b[0] - a[0] * b[2]; n[t * 3 + 2] = a[0] * b[1] - a[1] * b[0];
  }
  return { key, lo, hi, tri, n };
});

/** where faces lie over one another within `near` metres, facing one way: those that show */
export function flicker(h: House, near = 0.01): Fault[] {
  return overlaps(h.shapes, near).filter((f) => f.shows && f.area > 0.004 && f.at.y > -0.09 && !(f.n.y < -0.9 && f.at.y < 0.05)).map((f) => {
    const at = f.at.toArray() as V3;
    return { kind: 'flicker', what: `${f.a} and ${f.b} in one plane at ${at3(at)}, ${f.area.toFixed(3)} m², ${(f.gap * 1000).toFixed(0)} mm apart, facing ${[f.n.x, f.n.y, f.n.z].map((v) => v.toFixed(0)).join(',')}`, at, storey: storeyOf(h, at[1]) };
  });
}

/** shapes whose faces look inward: the room they shut in is less than nothing */
export function insideOut(h: House): Fault[] {
  const out: Fault[] = [];
  for (const s of shapesOf(h)) {
    let v = 0;
    const c = s.lo.map((e, k) => (e + s.hi[k]) / 2);
    for (let t = 0; t < s.n.length / 3; t++) v += ((s.tri[t * 9] - c[0]) * s.n[t * 3] + (s.tri[t * 9 + 1] - c[1]) * s.n[t * 3 + 1] + (s.tri[t * 9 + 2] - c[2]) * s.n[t * 3 + 2]) / 6;
    if (v < -1e-7) out.push({ kind: 'inside out', what: `${s.key} ${at3(s.lo)} to ${at3(s.hi)}`, at: c as V3, storey: storeyOf(h, c[1]) });
  }
  return out;
}

/** the first face a ray meets, whichever way it looks */
function first(shapes: Shape[], o: V3, d: V3): { t: number; s: Shape; back: boolean } | null {
  const inv = d.map((v) => 1 / (Math.abs(v) < 1e-9 ? 1e-9 : v));
  let best = Infinity, hit: Shape | null = null, back = false;
  for (const s of shapes) {
    let a = 0, b = best;
    for (let k = 0; k < 3 && a <= b; k++) { let p = (s.lo[k] - 1e-6 - o[k]) * inv[k], q = (s.hi[k] + 1e-6 - o[k]) * inv[k]; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); }
    if (a > b) continue;
    const T = s.tri;
    for (let t = 0, i = 0; t < s.n.length; t += 3, i += 9) {
      const nd = s.n[t] * d[0] + s.n[t + 1] * d[1] + s.n[t + 2] * d[2];
      if (Math.abs(nd) < 1e-12) continue;
      const r = (s.n[t] * (T[i] - o[0]) + s.n[t + 1] * (T[i + 1] - o[1]) + s.n[t + 2] * (T[i + 2] - o[2])) / nd;
      if (r < 1e-4 || r >= best) continue;
      const p = [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r];
      let ok = true;
      for (let e = 0; e < 3 && ok; e++) {
        const u = i + e * 3, v = i + ((e + 1) % 3) * 3, ex = T[v] - T[u], ey = T[v + 1] - T[u + 1], ez = T[v + 2] - T[u + 2], px = p[0] - T[u], py = p[1] - T[u + 1], pz = p[2] - T[u + 2];
        if ((ey * pz - ez * py) * s.n[t] + (ez * px - ex * pz) * s.n[t + 1] + (ex * py - ey * px) * s.n[t + 2] < -1e-9) ok = false;
      }
      if (ok) { best = r; hit = s; back = nd > 0; }
    }
  }
  return hit && { t: best, s: hit, back };
}

const EYE = 1.62, RAYS = 420;
const WAYS: V3[] = Array.from({ length: RAYS }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** faces seen from behind from where a player stands */
export function fromBehind(h: House, w: Walk): Fault[] {
  const shapes = shapesOf(h), eyes: V3[] = [], step = Math.max(1.3, Math.sqrt(h.bp.w * h.bp.d) / 9);
  storeys(h).forEach((s, k) => {
    const got: V3[] = [];
    for (let j = 0; j < w.nz; j += 2) for (let i = 0; i < w.nx; i += 2) if (w.floors[k][j * w.nx + i] === 2) {
      const x = w.x0 + (i + 0.5) * 0.1, z = w.z0 + (j + 0.5) * 0.1;
      if (!got.some((q) => Math.hypot(q[0] - x, q[2] - z) < step)) got.push([x, s.y + EYE, z]);
    }
    eyes.push(...got);
  });
  const round = 2 * (h.bp.w + h.bp.d), n = Math.min(40, Math.ceil(round / 2.5));
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; eyes.push([Math.cos(a) * (h.bp.w / 2 + 2.4), EYE, Math.sin(a) * (h.bp.d / 2 + 2.4)]); }
  const seen = new Map<Shape, { n: number; at: V3; from: V3 }>();
  for (const o of eyes) for (const d of WAYS) {
    const q = first(shapes, o, d);
    if (!q?.back) continue;
    const e = seen.get(q.s);
    if (e) e.n++; else seen.set(q.s, { n: 1, at: [o[0] + d[0] * q.t, o[1] + d[1] * q.t, o[2] + d[2] * q.t], from: o });
  }
  return [...seen].map(([s, e]) => ({ kind: 'seen from behind', what: `${s.key} ${at3(s.lo)} to ${at3(s.hi)}, by ${e.n} looks, one of them from ${at3(e.from)}`, at: e.at, storey: storeyOf(h, e.at[1]) }));
}
export const faces = (h: House, w: Walk): Fault[] => (h.shapes.length && !h.bp.whole ? [...flicker(h), ...insideOut(h), ...fromBehind(h, w)] : []);
/** (for the checker's own proof) */
export const turned = (geo: THREE.BufferGeometry): THREE.BufferGeometry => { const g = geo.clone(), i = g.index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } return g; };
