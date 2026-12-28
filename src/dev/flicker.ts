// Faces of the buildings that lie in one plane, one over the other, in two paints, and so flicker as somebody walks by:
// what scripts/look/flicker.js counts in the page, counted from the plan alone in seconds, with no browser:
//   npx tsx src/dev/flicker.ts [lines=60] [a word the line must have in it] [a house's id: each fight in it, both faces]
// `b` is a plain box of the building's, `p` a part standing on it (src/world/house). Two faces of ONE paint fight as well
// where it is laid on them two ways (the grain of a window's upright and of its bar, crossing in one plane: the owner,
// 2026-12-27, "windows have overlapping textures in the center"): those are the lines with one paint against itself.
import fs from 'node:fs';
import * as THREE from 'three';
import { assets } from '../core/assets';
import { physics } from '../core/physics';
import { Buildings } from '../world/buildings';
import { generateWorld } from '../world/worldgen';

const NEAR = 0.0025, LEAST = 0.02, [lines = '60', word = '', one = ''] = process.argv.slice(2);
assets.manifest = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
await physics.init();
const world = generateWorld(), b = new Buildings(world, null as never);
b.plan();
type V = [number, number];
interface Tri { d: number; flat: V[]; paint: string; x: number; y: number; z: number; lo: V; hi: V; n: [number, number, number]; uv: number[]; size: string; big: number; a: number[][]; gx: number; gz: number; e1: number[]; e2: number[] }
const planes = new Map<string, Tri[]>(), v = new THREE.Vector3();
let read = 0;
function lay(paint: string, g: THREE.BufferGeometry, M: THREE.Matrix4 | null) {
  const size = (g.userData.box as number[] | undefined)?.map((q) => q.toFixed(2)).join('x') ?? '';
  const P = g.getAttribute('position'), U = g.getAttribute('uv'), I = g.index, count = I ? I.count : P.count, a = new Float64Array(9);
  for (let i = 0; i + 2 < count; i += 3) {
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I ? I.getX(i + k) : i + k); if (M) v.applyMatrix4(M); v.toArray(a, k * 3); }
    const ux = a[3] - a[0], uy = a[4] - a[1], uz = a[5] - a[2], vx = a[6] - a[0], vy = a[7] - a[1], vz = a[8] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l / 2 < LEAST / 2) continue;
    nx /= l; ny /= l; nz /= l; read++;
    const w = Math.abs(ny) > 0.7, h = Math.hypot(nx, nz), e1 = w ? [1, 0, 0] : [-nz / h, 0, nx / h], e2 = [ny * e1[2] - nz * e1[1], nz * e1[0] - nx * e1[2], nx * e1[1] - ny * e1[0]];
    // (measured from a point close by: a thin face's own way is a hair out, and two kilometres from the map's middle that hair was a metre)
    const gx = Math.round(a[0] / 24) * 24, gz = Math.round(a[2] / 24) * 24;
    const flat = [0, 3, 6].map((o): V => [(a[o] - gx) * e1[0] + a[o + 1] * e1[1] + (a[o + 2] - gz) * e1[2], (a[o] - gx) * e2[0] + a[o + 1] * e2[1] + (a[o + 2] - gz) * e2[2]]);
    const key = `${Math.round(nx * 100)},${Math.round(ny * 100)},${Math.round(nz * 100)},${gx},${gz}`;
    let list = planes.get(key);
    if (!list) planes.set(key, (list = []));
    list.push({ n: [nx, ny, nz], uv: [0, 1, 2].flatMap((k) => { const j = I ? I.getX(i + k) : i + k; return [U.getX(j), U.getY(j)]; }), size, big: l / 2, a: [0, 3, 6].map((o) => [a[o] - gx, a[o + 1], a[o + 2] - gz]), gx, gz, e1, e2, d: nx * (a[0] - gx) + ny * a[1] + nz * (a[2] - gz), flat, paint, x: (a[0] + a[3] + a[6]) / 3, y: (a[1] + a[4] + a[7]) / 3, z: (a[2] + a[5] + a[8]) / 3,
      lo: [Math.min(flat[0][0], flat[1][0], flat[2][0]), Math.min(flat[0][1], flat[1][1], flat[2][1])], hi: [Math.max(flat[0][0], flat[1][0], flat[2][0]), Math.max(flat[0][1], flat[1][1], flat[2][1])] });
  }
}
const kept = b as unknown as { geoms: Map<string, { g: THREE.BufferGeometry }[]>; parts: { paints: Map<string, { shapes: THREE.BufferGeometry[]; placed: { shape: number; at: THREE.Matrix4 }[] }> } };
for (const [key, list] of kept.geoms) if (key !== 'glass') for (const { g } of list) lay(`b.${key}`, g, null);
for (const [key, p] of kept.parts.paints) if (key !== 'glass') for (const s of p.placed) lay(`p.${key}`, p.shapes[s.shape], s.at);

let mid: V = [0, 0];
/** how much of one triangle lies over another, m2; the middle of that in `mid` */
function over(A: V[], C: V[]) {
  let poly = A;
  const s = Math.sign((C[1][0] - C[0][0]) * (C[2][1] - C[0][1]) - (C[1][1] - C[0][1]) * (C[2][0] - C[0][0]));
  for (let i = 0; i < 3 && poly.length; i++) {
    const [x0, y0] = C[i], [x1, y1] = C[(i + 1) % 3], side = ([x, y]: V) => s * ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)), out: V[] = [];
    for (let k = 0; k < poly.length; k++) {
      const u = poly[k], w = poly[(k + 1) % poly.length], p = side(u), q = side(w);
      if (p >= 0) out.push(u);
      if (p * q < 0) { const t = p / (p - q); out.push([u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t]); }
    }
    poly = out;
  }
  mid = [0, 0];
  for (const c of poly) { mid[0] += c[0] / poly.length; mid[1] += c[1] / poly.length; }
  let sum = 0;
  for (let k = 0; k < poly.length; k++) { const u = poly[k], w = poly[(k + 1) % poly.length]; sum += u[0] * w[1] - w[0] * u[1]; }
  return Math.abs(sum) / 2;
}
/** which spot of its picture a triangle shows at a place in its plane */
function shows(t: number[], C: V[], [x, y]: V): V {
  const [[ax, ay], [bx, by], [cx, cy]] = C, d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy), i = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, k = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
  return [t[0] * i + t[2] * k + t[4] * (1 - i - k), t[1] * i + t[3] * k + t[5] * (1 - i - k)];
}
const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const house = (x: number, z: number) => {
  let best = null, bd = 30;
  for (const q of world.buildings) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = q; } }
  return best;
};
const found = new Map<string, { m2: number; in: Set<unknown>; big: number; at: string }>();
for (const list of planes.values()) {
  list.sort((p, q) => p.d - q.d);
  for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length && list[k].d - list[i].d < 0.02; k++) {
    const p = list[i], q = list[k];
    if (p.lo[0] >= q.hi[0] || q.lo[0] >= p.hi[0] || p.lo[1] >= q.hi[1] || q.lo[1] >= p.hi[1]) continue;
        // (how far apart, by the plane of the larger: a thin one's own is a little out, and by two kilometres' lever a good deal)
    const g = p.big > q.big ? p : q, [fp, fq] = [p, q].map((t) => t.a.map((c): V => [dot(c, g.e1), dot(c, g.e2)])), same = p.paint.slice(2) === q.paint.slice(2), m2 = over(fp, fq);
    if (m2 < (same ? 0.0006 : 0.004)) continue;
    if (same) {
      // (the same spot of the same picture on both: nothing to see, whichever is in front)
      const [u1, v1] = shows(p.uv, fp, mid), [u2, v2] = shows(q.uv, fq, mid), off = (d: number) => Math.abs(d - Math.round(d));
      if (off(u1 - u2) < 0.004 && off(v1 - v2) < 0.004) continue;
    }
    const apart = g.n[0] * (q.x - p.x) + g.n[1] * (q.y - p.y) + g.n[2] * (q.z - p.z);
    if (Math.abs(apart) > NEAR) continue;
    const h = house(p.x, p.z), key = `${h?.type ?? 'nowhere'} · ${[p.paint, q.paint].sort((s, t) => s.slice(2).localeCompare(t.slice(2))).join(' / ')}`, f = found.get(key) ?? { m2: 0, in: new Set(), big: 0, at: '' };
    f.m2 += m2; if (h) f.in.add(h);
    if (one && h?.id === one) console.log(m2.toFixed(3), p.paint, p.size, q.paint, q.size, `${(apart * 1000).toFixed(1)} mm`, ...[p, q].map((t) => {
      const c = Math.cos(h.rot), s = Math.sin(h.rot), at = t.a.map(([x, y, z]) => [(x + t.gx - h.x) * c - (z + t.gz - h.z) * s, y - h.floorY, (x + t.gx - h.x) * s + (z + t.gz - h.z) * c]);
      return `| ${[0, 1, 2].map((k) => `${'xyz'[k]} ${Math.min(...at.map((q) => q[k])).toFixed(2)}..${Math.max(...at.map((q) => q[k])).toFixed(2)}`).join(' ')}`;
    }));
    if (m2 > f.big && h) { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = p.x - h.x, dz = p.z - h.z; const way = Math.abs(p.n[1]) > 0.7 ? (p.n[1] > 0 ? 'up' : 'down') : [[p.n[0] * c - p.n[2] * s, 'x'], [p.n[0] * s + p.n[2] * c, 'z']].filter(([w]) => Math.abs(w as number) > 0.7).map(([w, l]) => ((w as number) > 0 ? '+' : '-') + l).join() || 'slant'; f.big = m2; f.at = `${h.id} ${way} ${[dx * c - dz * s, p.y - h.floorY, dx * s + dz * c].map((n) => n.toFixed(2)).join(' ')}; ${p.paint} ${p.size} over ${q.paint} ${q.size}, ${(apart * 1000).toFixed(1)} mm`; }
    found.set(key, f);
  }
}
const all = [...found].sort((p, q) => q[1].m2 - p[1].m2);
console.log(`${read} faces; ${all.length} pairs of paints fight, ${all.reduce((n, [, f]) => n + f.m2, 0).toFixed(1)} m²`);
for (const [k, f] of all.filter(([q]) => q.includes(word)).slice(0, +lines)) console.log(`${f.m2.toFixed(2).padStart(8)} m² in ${String(f.in.size).padStart(3)}  ${k}   (${f.at})`);
process.exit(0);
