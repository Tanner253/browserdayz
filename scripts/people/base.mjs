// The four on one body plan: points in metres, y up, facing +z, the men on one man's body below the neck (as DayZ has it:
// one cut of clothes fits every man), each with a head of their own; the faces that are drawn, and where each lies on
// the new picture.
import fs from 'node:fs'; import { person, islands, WORK } from './mesh.mjs';
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const who = ['p0', 'p1', 'p2', 'p3'], SIZE = 2048, EYE = { u: .05, v: .95, r: .038 };
export function base(n) {
  const own = person(who[n]), of = n === 2 ? own : person('p0'), k = JSON.parse(fs.readFileSync(WORK + 'pack.json')), N = own.pos.length / 3;
  const pos = Float64Array.from(of.pos), headW = new Float64Array(N);
  // (a head set on the neck of the shared body: moved by where its neck joint is, and let into it down the neck)
  const a = own.joints.neck_01.head, b = of.joints.neck_01.head, d = [0, 1, 2].map((c) => b[c] - a[c]);
  for (let i = 0; i < N; i++) { let w = 0; for (const [j, q] of of.w[i]) if (j === 'head') w += q; else if (j === 'neck_01') w += q; headW[i] = smooth(w, .05, .8); if (of !== own) for (let c = 0; c < 3; c++) pos[i * 3 + c] = pos[i * 3 + c] * (1 - headW[i]) + (own.pos[i * 3 + c] + d[c]) * headW[i]; }
  const joints = structuredClone(of.joints); for (const j of ['head']) joints[j] = { ...own.joints[j], head: own.joints[j].head.map((v, c) => v + d[c]), tail: own.joints[j].tail.map((v, c) => v + d[c]) };
  const eyes = Object.fromEntries(Object.entries(own.eyes).map(([s, e]) => [s, { lo: e.lo.map((v, c) => v + d[c]), hi: e.hi.map((v, c) => v + d[c]) }]));
  // the faces drawn, each corner with its place on MakeHuman's picture and on ours
  const faces = []; let at = 0; for (const f of k.of) { const F = own.faces[f], m = F.v.length; faces.push({ v: F.v, mh: F.uv, uv: Array.from({ length: m }, (_, i) => [k.uv[(at + i) * 2], k.uv[(at + i) * 2 + 1]]), f }); at += m; }
  // the eyes: the front of a ball, laid flat in a corner of the picture
  const E = []; const pts = [...pos], w = [...of.w];
  for (const [s, e] of Object.entries(eyes)) {
    const c = [(e.lo[0] + e.hi[0]) / 2, (e.lo[1] + e.hi[1]) / 2], r = Math.max(e.hi[0] - e.lo[0], e.hi[1] - e.lo[1]) / 2 * .985, z = e.hi[2] - r * 1.04, R = 9, S = 20, first = pts.length / 3, side = s === 'l' ? 1 : -1, uv = [];
    const put = (th, ph) => { const x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), bulge = 1 + .045 * (1 - smooth(th, .32, .52)); pts.push(c[0] + x * r * bulge, c[1] + y * r * bulge, z + Math.cos(th) * r * bulge); w.push([['head', 1]]); uv.push([EYE.u + (side > 0 ? 0 : EYE.r * 2.15) + x * EYE.r, EYE.v + y * EYE.r]); };
    put(0, 0); for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) put(i / R * 1.35, j / S * Math.PI * 2);
    const V = (i, j) => (i ? 1 + (i - 1) * S + (j % S) : 0); for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const q = i ? [V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)] : [0, V(1, j), V(1, j + 1)]; E.push({ v: q.map((x) => x + first), uv: q.map((x) => uv[x]), eye: s }); }
  }
  return { n, pos: Float64Array.from(pts), w, faces: [...faces, ...E], joints, eyes, headW, skinned: N, d };
}
export const tris = (faces) => faces.flatMap((f) => Array.from({ length: f.v.length - 2 }, (_, i) => ({ f, c: [0, i + 1, i + 2] })));
export function normals(pos, faces) {
  const n = new Float64Array(pos.length); for (const { f, c } of tris(faces)) { const [a, b, d] = c.map((i) => f.v[i] * 3), u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[d + k] - pos[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, d]) for (let k = 0; k < 3; k++) n[q + k] += x[k]; }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n;
}
/** every pixel a triangle covers, and a little round it: put(x, y, weights) */
export function raster(P, W, H, put, pad = 0) {
  const [[ax, ay], [bx, by], [cx, cy]] = P, den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) return; const e = pad / Math.sqrt(Math.abs(den));
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - pad)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + pad)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - pad)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + pad));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, a = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, b = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, c = 1 - a - b; if (a >= -e && b >= -e && c >= -e) put(x, y, a, b, c); }
}
export { smooth };
