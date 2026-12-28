// Where a top's cloth goes when a vest is worn over it: each point, how far it is to come in towards the skin to lie a
// finger's breadth off it. Kept with the garment (`_PRESS`, tenths of a metre), so that any vest closes over any top.
import { normals } from './base.mjs'; import { regionOf, weigh, V } from './rig.mjs';
const LEFT = .007, trunk = new Map();
/** a body's trunk, bound: its points and which way is out there, asked of a hand's breadth of skin and not of a point */
export function trunkOf(n, B, R) {
  if (trunk.has(n)) return trunk.get(n); const all = [...new Set(B.faces.flatMap((f) => (f.eye ? [] : f.v)))].filter((i) => i < B.skinned), at = new Map(all.map((i) => [i, R.into(V([B.pos[i * 3], B.pos[i * 3 + 1], B.pos[i * 3 + 2]]))])), pos = new Float64Array(B.pos.length); for (const [i, p] of at) pos.set([p.x, p.y, p.z], i * 3); const nor = normals(pos, B.faces);
  const held = (i) => (B.w[i] ?? []).reduce((s, [j, w]) => s + (/^(pelvis|spine|neck|clavicle)/.test(j) ? w : 0), 0), neck = R.M.get('neck_01').y, S = all.filter((i) => held(i) > .5 && at.get(i).y > R.M.get('pelvis').y - .1 && at.get(i).y < neck + .07).map((i) => { const p = at.get(i); return { p: [p.x, p.y, p.z], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]] }; }), D2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  for (const s of S) { const m = [0, 0, 0]; for (const t of S) { const d = D2(s.p, t.p); if (d < .0064) { const w = Math.exp(-d / .0016); for (let k = 0; k < 3; k++) m[k] += t.n[k] * w; } } m[1] *= s.n[1] > .45 ? 1 : .45; const l = Math.hypot(...m) || 1; s.o = m.map((v) => v / l); }
  const r = { S, D2, neck, low: R.into(V([0, .955, 0])).y }; trunk.set(n, r); return r;
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** @returns three numbers a point */
export function pressOf(n, B, R, pts, G) {
  const { S, D2, neck, low } = trunkOf(n, B, R), out = new Float32Array(pts.length * 3); let most = 0;
  pts.forEach((v, i) => { if (G[i] === 0 || G[i] === 1 || (G[i] > 6 && G[i] < 14)) return; const p = [v.x, v.y, v.z]; let e = Infinity, s = S[0]; for (const t of S) { const d = D2(p, t.p); if (d < e) (e = d), (s = t); }
    const gap = s.o.reduce((t, o, k) => t + o * (p[k] - s.p[k]), 0) - LEFT; if (gap <= 0) return;
    const collar = Math.max(1 - step(neck - .085, neck - .02, v.y), step(.075, .1, Math.hypot(v.x, v.z - R.M.get('neck_01').z))), arm = G[i] === 6 ? 1 - step(.15, .2, Math.abs(v.x)) : 1, k = collar * arm * step(low - .07, low, v.y); if (!k) return; most = Math.max(most, gap * k); for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.max(-1, Math.min(1, -s.o[c] * gap * k * 10)); });
  console.log('  pressed under a vest by', most.toFixed(3), 'm at most'); return out;
}
