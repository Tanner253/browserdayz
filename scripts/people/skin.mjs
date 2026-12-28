// The skin's picture for one of the four, from the painted views laid on the mesh: node skin.mjs 0
import fs from 'node:fs'; import sharp from 'sharp'; import { base, tris, normals, raster, SIZE, who, smooth, EYE } from './base.mjs'; import { WORK } from './mesh.mjs';
const n = +process.argv[2], B = base(n), S = SIZE, PA = 'assets-src/incoming/makehuman/paint/', info = JSON.parse(fs.readFileSync(`${PA}${who[n]}_views.json`)), nor = normals(B.pos, B.faces), T = tris(B.faces);
const SKIN = ['young_caucasian_male/young_lightskinned_male_diffuse.png', 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png', 'young_caucasian_female/', 'old_caucasian_male/'][n]; const sdir = 'assets-src/incoming/makehuman/x/makehuman_system_assets/skins/';
const skinFile = SKIN.endsWith('.png') ? sdir + SKIN : sdir + SKIN + fs.readdirSync(sdir + SKIN).find((f) => /diffuse.*\.(png|jpe?g)$/i.test(f)); console.log(skinFile);
const pic = async (f, w, h) => { const { data, info: i } = await sharp(f).removeAlpha().resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true }); return { d: data, w: i.width, h: i.height }; };
// (a view's own frame: ortho, `size` metres tall, about (0, cy, cz) in Blender's axes; the painted head stands in its
// own place, ours on the shared body's neck: `d` between them)
const size = info.size, wide = size * info.W / info.H, cy = info.cy, cz = info.cz, [dx, dy, dz] = B.d;
const at = { front: (p) => [(p[0] - dx) / wide + .5, (cz + size / 2 - (p[1] - dy)) / size, p[2]], left: (p) => [(-(p[2] - dz) - cy) / wide + .5, (cz + size / 2 - (p[1] - dy)) / size, p[0]], back: (p) => [-(p[0] - dx) / wide + .5, (cz + size / 2 - (p[1] - dy)) / size, -p[2]] };
const dir = { front: [0, 0, 1], left: [1, 0, 0], back: [0, 0, -1] }, V = {};
for (const k of ['front', 'left', 'back']) {
  const W = 1090, H = 1363, im = await pic(`${PA}${who[n]}_${k}_painted.png`, W, H), z = new Float32Array(W * H).fill(-9);
  for (const { f, c } of T) { const P = c.map((i) => { const v = f.v[i] * 3; const q = at[k]([B.pos[v], B.pos[v + 1], B.pos[v + 2]]); return [q[0] * W, q[1] * H, q[2]]; }); raster(P, W, H, (x, y, a, b, d) => { const q = a * P[0][2] + b * P[1][2] + d * P[2][2], o = y * W + x; if (q > z[o]) z[o] = q; }); }
  // what of the picture is its backdrop, from the edges in, and a little more
  const bg = new Uint8Array(W * H), near = (o) => { const r = im.d[o * 3], g = im.d[o * 3 + 1], b = im.d[o * 3 + 2]; return Math.min(r, g, b) > 178 && Math.max(r, g, b) - Math.min(r, g, b) < 22 && b >= r - 2; }, q = [];
  for (let x = 0; x < W; x++) q.push(x); for (let y = 0; y < H * .8; y++) q.push(y * W, y * W + W - 1);
  while (q.length) { const o = q.pop(); if (bg[o] || !near(o)) continue; bg[o] = 1; const x = o % W, y = (o / W) | 0; if (x) q.push(o - 1); if (x < W - 1) q.push(o + 1); if (y) q.push(o - W); if (y < H - 1) q.push(o + W); }
  let g = bg; for (let r = 0; r < 5; r++) { const m = g.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!g[o] && (g[o - 1] || g[o + 1] || g[o - W] || g[o + W])) m[o] = 1; } g = m; }
  V[k] = { im, z, bg: g, W, H };
}
const mh = await pic(skinFile, 2048, 2048);
const samp = (im, u, v) => { const x = Math.min(im.w - 1.001, Math.max(0, u * im.w - .5)), y = Math.min(im.h - 1.001, Math.max(0, v * im.h - .5)), x0 = x | 0, y0 = y | 0, a = x - x0, b = y - y0, o = (y0 * im.w + x0) * 3, r = [0, 0, 0]; for (let c = 0; c < 3; c++) r[c] = (im.d[o + c] * (1 - a) + im.d[o + 3 + c] * a) * (1 - b) + (im.d[o + im.w * 3 + c] * (1 - a) + im.d[o + im.w * 3 + 3 + c] * a) * b; return r; };
const col = new Float32Array(S * S * 3), kind = new Uint8Array(S * S), W1 = new Float32Array(S * S), skin = new Float32Array(S * S * 3), Y = new Float32Array(S * S), hw = new Float32Array(S * S), PX = new Float32Array(S * S * 3);
const bottom = cz - size / 2 + dy;
for (const { f, c } of T) {
  const Q = c.map((i) => f.uv[i]), M = f.eye ? null : c.map((i) => f.mh[i]), I = c.map((i) => f.v[i] * 3);
  raster(Q.map((u) => [u[0] * S, (1 - u[1]) * S]), S, S, (x, y, a, b, d) => {
    const o = y * S + x, w = [a, b, d]; if (kind[o] === 1 && (a < 0 || b < 0 || d < 0)) return;
    const p = [0, 1, 2].map((k) => w.reduce((s, q, i) => s + q * B.pos[I[i] + k], 0)), m = [0, 1, 2].map((k) => w.reduce((s, q, i) => s + q * nor[I[i] + k], 0)), ml = Math.hypot(...m) || 1;
    kind[o] = a < 0 || b < 0 || d < 0 ? 2 : 1; Y[o] = p[1]; PX[o * 3] = p[0]; PX[o * 3 + 1] = p[1]; PX[o * 3 + 2] = p[2];
    let sw = 0; const s = [0, 0, 0];
    for (const k of ['front', 'left', 'back']) {
      const v = V[k], flip = k === 'left' && p[0] - dx < 0, q = flip ? [2 * dx - p[0], p[1], p[2]] : p, mm = flip ? [-m[0], m[1], m[2]] : m, dt = (mm[0] * dir[k][0] + mm[1] * dir[k][1] + mm[2] * dir[k][2]) / ml; if (dt < .02) continue;
      const g = at[k](q), px = g[0] * v.W, py = g[1] * v.H; if (px < 1 || py < 1 || px > v.W - 2 || py > v.H - 2) continue; const oo = (py | 0) * v.W + (px | 0); if (v.bg[oo] || v.z[oo] > g[2] + (f.eye ? .0012 : .004)) continue;
      const e = f.eye ? (k === 'front' ? 1 : 0) : Math.pow(dt, 7) * (k === 'front' ? 1.6 : 1) + 1e-7 * dt; if (!e) continue; const r = samp(v.im, g[0], g[1]); for (let z = 0; z < 3; z++) s[z] += r[z] * e; sw += e;
    }
    if (sw) { for (let z = 0; z < 3; z++) col[o * 3 + z] = s[z] / sw; W1[o] = smooth(p[1], bottom + .008, bottom + .055); }
    if (f.eye) hw[o] = 9; else { const u = [0, 1].map((k) => w.reduce((r, q, i) => r + q * M[i][k], 0)), r = samp(mh, u[0], 1 - u[1]); for (let z = 0; z < 3; z++) skin[o * 3 + z] = r[z]; hw[o] = w.reduce((r, q, i) => r + q * (B.headW[c.map((k) => f.v[k])[i]] ?? 0), 0); }
  }, 1.5);
}
// the body's skin brought to the face's own colour, by the neck and the shoulders, where both are seen
const sum = [[], [], []]; for (let o = 0; o < S * S; o += 7) if (kind[o] && W1[o] > .6 && hw[o] < .5 && hw[o] < 9 && skin[o * 3] > 60) for (let z = 0; z < 3; z++) sum[z].push(col[o * 3 + z] / skin[o * 3 + z]);
const gain = sum.map((l) => l.sort((a, b) => a - b)[l.length >> 1]); console.log('body skin by', gain.map((v) => v.toFixed(3)).join(' '), sum[0].length);
const out = new Float32Array(S * S * 3), have = new Uint8Array(S * S);
for (let o = 0; o < S * S; o++) { if (!kind[o]) continue; const w = W1[o], eye = hw[o] === 9; if (eye) { if (w || col[o * 3]) { have[o] = 1; for (let z = 0; z < 3; z++) out[o * 3 + z] = col[o * 3 + z]; } continue; } if (!w && hw[o] > .97) continue; have[o] = 1; for (let z = 0; z < 3; z++) out[o * 3 + z] = Math.min(255, skin[o * 3 + z] * gain[z]) * (1 - w) + col[o * 3 + z] * w; }
// an eye's white past what the lids left to be seen: a wet pale grey, darker toward its edge
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x; if (hw[o] !== 9) continue; const u = x / S, v = 1 - y / S, cx = u > EYE.u + EYE.r * 1.08 ? EYE.u + EYE.r * 2.15 : EYE.u, r = Math.hypot(u - cx, v - EYE.v) / EYE.r; if (!have[o] && r > .55) { have[o] = 1; out[o * 3] = 176 - r * 40; out[o * 3 + 1] = 164 - r * 44; out[o * 3 + 2] = 156 - r * 42; } }
// what no view saw, and the gaps between the pieces, filled from what is beside it: small first, then large
{ let lv = [{ w: S, c: out, a: Float32Array.from(have) }]; while (lv.at(-1).w > 2) { const p = lv.at(-1), w = p.w >> 1, c = new Float32Array(w * w * 3), a = new Float32Array(w * w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let s = 0; const t = [0, 0, 0]; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = (y * 2 + j) * p.w + x * 2 + i; s += p.a[o]; for (let z = 0; z < 3; z++) t[z] += p.c[o * 3 + z] * p.a[o]; } if (s) { a[y * w + x] = Math.min(1, s); for (let z = 0; z < 3; z++) c[(y * w + x) * 3 + z] = t[z] / s; } } lv.push({ w, c, a }); }
  for (let l = lv.length - 2; l >= 0; l--) { const p = lv[l], q = lv[l + 1]; for (let y = 0; y < p.w; y++) for (let x = 0; x < p.w; x++) { const o = y * p.w + x, a = p.a[o]; if (a >= 1) continue; const g = samp3(q, (x + .5) / 2 - .5, (y + .5) / 2 - .5); for (let z = 0; z < 3; z++) p.c[o * 3 + z] = p.c[o * 3 + z] * a + g[z] * (1 - a); } } }
function samp3(q, x, y) { const c = (v) => Math.min(q.w - 1, Math.max(0, v)), x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, r = [0, 0, 0]; for (const [i, j, w] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const o = (c(y0 + j) * q.w + c(x0 + i)) * 3; for (let z = 0; z < 3; z++) r[z] += q.c[o + z] * w; } return r; }
// pores, lines and stubble: the picture's own small lights and darks as heights
const lum = new Float32Array(S * S); for (let o = 0; o < S * S; o++) lum[o] = (out[o * 3] * .3 + out[o * 3 + 1] * .59 + out[o * 3 + 2] * .11) / 255;
const blur = (a, r) => { const t = new Float32Array(a.length), u = new Float32Array(a.length), k = 2 * r + 1; for (let y = 0; y < S; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * S + Math.min(S - 1, Math.max(0, x))]; for (let x = 0; x < S; x++) { t[y * S + x] = s / k; s += a[y * S + Math.min(S - 1, x + r + 1)] - a[y * S + Math.max(0, x - r)]; } } for (let x = 0; x < S; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(S - 1, Math.max(0, y)) * S + x]; for (let y = 0; y < S; y++) { u[y * S + x] = s / k; s += t[Math.min(S - 1, y + r + 1) * S + x] - t[Math.max(0, y - r) * S + x]; } } return u; };
const fine = blur(lum, 1), wide1 = blur(blur(lum, 9), 9), h = new Float32Array(S * S); for (let o = 0; o < S * S; o++) h[o] = hw[o] === 9 ? 0 : Math.max(-.12, Math.min(.12, fine[o] - wide1[o]));
const nm = Buffer.alloc(S * S * 3), mr = Buffer.alloc(S * S * 3), rgb = Buffer.alloc(S * S * 3), G = 5;
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x, gx = (h[y * S + Math.min(S - 1, x + 1)] - h[y * S + Math.max(0, x - 1)]) * G, gy = (h[Math.min(S - 1, y + 1) * S + x] - h[Math.max(0, y - 1) * S + x]) * G, l = Math.hypot(gx, gy, 1); nm[o * 3] = 127.5 - gx / l * 127.5; nm[o * 3 + 1] = 127.5 + gy / l * 127.5; nm[o * 3 + 2] = 127.5 + 127.5 / l;
  const hair = hw[o] === 9 ? 0 : smooth(.36 - wide1[o], 0, .12); mr[o * 3 + 1] = hw[o] === 9 ? 30 : 255 * (.56 + .22 * hair - Math.max(-.08, Math.min(.08, h[o])) * .8); for (let z = 0; z < 3; z++) rgb[o * 3 + z] = Math.max(0, Math.min(255, out[o * 3 + z])); }
await sharp(rgb, { raw: { width: S, height: S, channels: 3 } }).png().toFile(`${WORK}skin${n}.png`); await sharp(nm, { raw: { width: S, height: S, channels: 3 } }).png().toFile(`${WORK}skin${n}_n.png`); await sharp(mr, { raw: { width: S, height: S, channels: 3 } }).resize(1024, 1024).png().toFile(`${WORK}skin${n}_mr.png`); console.log('painted', n);
