// THE JEEP'S CANVAS TOP, made again (2026-12-27, the owner: "jeep has texture problem on the spine of the canopy with
// overlapping textures"). As it came its roof is two halves that share one piece of the picture, each run two
// centimetres past the middle in the same plane: there they flickered through each other; the one half's folds were the
// other's in a mirror, and on one side the light fell on them the wrong way. The canvas itself was a pale grey smear.
// Here the two halves meet in the middle, the second has a piece of the picture of its own beside the first (nothing was
// painted there), and the canvas is painted as canvas: army khaki the sun has had, its folds the maker's own, two felled
// seams, the three hoops it is stretched over, dust and old water. The same cloth on the quarters behind the doors and the
// back, told by being grey in the picture. Nothing else of the car is touched, and no triangle is lost.
//
//   ASSETS_SRC=<...>/assets-src node scripts/jeep-canvas.mjs     both copies are written (no tier-now.mjs); then lean.mjs uaz_469, lean-ktx.mjs models/uaz_469
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', HI = 'public/assets/models/hi/uaz_469.glb', WORLD = 'public/assets/models/uaz_469.glb', S = 2048, MARK = 'canvas 1';
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.env.FROM ?? HI);
if (doc.getRoot().getExtras().made === MARK) throw new Error('its canvas is made already: take the file as it was out of git first (FROM=<file>)');
await doc.transform(dequantize());
const raw = async (name) => sharp(path.join(SRC, 'models/uaz_469/textures', `UAZ-469_${name}.png`)).removeAlpha().resize(S, S).raw().toBuffer();
const [colour, normal, rough] = [await raw('baseColor'), await raw('normal'), await raw('metallicRoughness')], first = { colour: Buffer.from(colour), normal: Buffer.from(normal) };

const node = doc.getRoot().listNodes().find((n) => n.getName() === 'body'), T = node.getTranslation(), K = node.getScale(), prim = node.getMesh().listPrimitives()[0];
const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray();
const at = (i) => P.getElement(i, []).map((v, k) => v * K[k] + T[k]);
/** in the picture as it came: the spine, and the roof's foot and head */
const SPINE = 0.2163, ROOF = [0.5905, 0.942], mid = (ROOF[0] + ROOF[1]) / 2;

// ---- the shape: each half to the middle and no further; the left half's picture laid out on the other side of the spine
const tris = [];
for (let i = 0; i < I.length; i += 3) tris.push([I[i], I[i + 1], I[i + 2]]);
const pulled = new Set(), moved = new Set();
for (const t of tris) {
  const p = t.map(at), cx = (p[0][0] + p[1][0] + p[2][0]) / 3;
  for (let k = 0; k < 3; k++) if (Math.abs(p[k][0]) > 1e-4 && Math.abs(p[k][0]) < 0.045 && Math.sign(p[k][0]) !== Math.sign(cx) && p[k][1] > 1.9) pulled.add(t[k]);
  const uv = t.map((i) => U.getElement(i, []));
  if (cx < 0 && uv.every(([u, v]) => u > SPINE - 0.002 && u < 0.345 && v > ROOF[0] - 0.001 && v < ROOF[1])) for (const i of t) moved.add(i);
}
for (const i of pulled) { const p = P.getElement(i, []); p[0] = -T[0] / K[0]; P.setElement(i, p); }
for (const i of moved) { const [u, v] = U.getElement(i, []); U.setElement(i, [2 * SPINE - u, v]); }
for (const t of tris) if (t.some((i) => moved.has(i)) && !t.every((i) => moved.has(i))) throw new Error('a corner of the roof is shared with something that stays');
// (worked out by the card from the picture's own lie: those kept in the file had the left half's the wrong way round)
prim.setAttribute('TANGENT', null);
console.log(`${pulled.size} corners brought to the middle, ${moved.size} given a place of their own in the picture`);

// ---- where on the car each point of the picture is
const X = new Float32Array(S * S).fill(NaN), Y = new Float32Array(S * S), Z = new Float32Array(S * S), used = new Uint8Array(S * S);
for (const t of tris) {
  const uv = t.map((i) => U.getElement(i, []).map((v) => v * S)), p = t.map(at), roof = p.every((q) => q[1] > 1.3), d = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (uv[1][1] - uv[0][1]);
  if (Math.abs(d) < 0.01 || !roof) continue;
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(...uv.map((q) => q[k]))) - 2)), hi = [0, 1].map((k) => Math.min(S - 1, Math.ceil(Math.max(...uv.map((q) => q[k]))) + 2));
  for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
    const a = ((uv[1][0] - x - 0.5) * (uv[2][1] - y - 0.5) - (uv[2][0] - x - 0.5) * (uv[1][1] - y - 0.5)) / d, b = ((uv[2][0] - x - 0.5) * (uv[0][1] - y - 0.5) - (uv[0][0] - x - 0.5) * (uv[2][1] - y - 0.5)) / d, c = 1 - a - b, o = y * S + x;
    // (a little past each edge, so that no bare rim shows; its own points first)
    const inside = Math.min(a, b, c) >= -1e-4;
    if (Math.min(a, b, c) < -0.08 || (used[o] && !inside)) continue;
    if (inside) used[o] = 1;
    [X[o], Y[o], Z[o]] = [0, 1, 2].map((k) => a * p[0][k] + b * p[1][k] + c * p[2][k]);
  }
}

// ---- the paint
const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), l = (a, b, t) => a + (b - a) * t; return l(l(hash(i, j, s), hash(i + 1, j, s), u), l(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); };
const cloud = (x, y, s = 0) => (noise(x, y, s) * 8 + noise(x * 2.1, y * 2.1, s + 1) * 4 + noise(x * 4.3, y * 4.3, s + 2) * 2 + noise(x * 8.9, y * 8.9, s + 3)) / 15;
const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const KHAKI = [0.082, 0.080, 0.042], BLEACHED = [0.150, 0.142, 0.082], DUST = [0.200, 0.165, 0.110];
/** the seams, metres either side of the middle; the hoops under the cloth, along the car */
const SEAM = 0.41, HOOPS = [-0.42, 0.38, 1.16];
const u0 = Math.round((2 * SPINE - 0.345) * S), u1 = Math.round(0.345 * S), v0 = Math.round(ROOF[0] * S), v1 = Math.round(ROOF[1] * S), spine = SPINE * S;
// (the folds of the roof as slopes, both halves: the second half the first's, end for end, and still at the spine)
const W = u1 - u0, H = v1 - v0, sx = new Float32Array(W * H), sy = new Float32Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = u0 + i, left = x < spine, far = Math.abs(x + 0.5 - spine), ox = Math.min(S - 1, Math.floor(spine + far)), oy = left ? v0 + v1 - 1 - (v0 + j) : v0 + j, o = (oy * S + ox) * 3;
  const nx = first.normal[o] / 127.5 - 1, ny = first.normal[o + 1] / 127.5 - 1, still = step(0, 26, far), calm = 0.35 + 0.65 * step(0, 60, far);
  sx[j * W + i] = (left ? -nx : nx) * still;
  sy[j * W + i] = (left ? -ny : ny) * calm;
}
const slope = (a, i, j) => a[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
let painted = 0;
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const o = y * S + x, q = o * 3, roof = x >= u0 && x < u1 && y >= v0 && y < v1;
  if (!roof && !(X[o] === X[o])) continue;
  const [r, g, b] = [first.colour[q], first.colour[q + 1], first.colour[q + 2]];
  // (canvas elsewhere: whatever of the upper body is grey and pale in the picture; its shade there is kept)
  if (!roof && !(Math.max(r, g, b) - Math.min(r, g, b) < 12 && r > 84 && Y[o] > 1.42)) continue;
  painted++;
  const i = x - u0, j = y - v0, has = X[o] === X[o];
  const px = roof ? (x + 0.5 - spine) / 312 : X[o], pz = has ? Z[o] : 0, py = has ? Y[o] : 2, a = roof ? px : px + pz * 0.7, c = roof ? (y + 0.5) / 312 : py;
  let fold = 0, dip = 0, seam = 0, hoop = 0, stitch = 0, nx, ny;
  if (roof) {
    nx = slope(sx, i, j) * 0.85; ny = slope(sy, i, j) * 0.85;
    // (which way the cloth bends: a valley holds dirt, a ridge is rubbed pale)
    dip = 0;
    for (const s of [2, 5]) dip += (slope(sx, i + s, j) - slope(sx, i - s, j) + (slope(sy, i, j + s) - slope(sy, i, j - s))) / 2;
    fold = Math.hypot(nx, ny);
    const away = Math.abs(Math.abs(px) - SEAM);
    seam = 1 - step(0.010, 0.014, away);
    if (seam > 0) { nx *= 0.4; ny *= 0.4; }
    nx += Math.sign(Math.abs(px) - SEAM) * Math.sign(px) * 0.42 * (step(0.007, 0.011, away) - step(0.014, 0.019, away));
    stitch = (1 - step(0.0016, 0.0032, Math.abs(away - 0.0075))) * step(0.35, 0.5, Math.abs(((c * 110) % 1) - 0.5) * 2);
    for (const h of HOOPS) { const e = pz - h; hoop = Math.max(hoop, Math.exp(-((e / 0.02) ** 2)) * step(0.0, 0.5, 1 - Math.abs(px) / 0.8)); ny += 0.22 * (e / 0.03) * Math.exp(-((e / 0.035) ** 2)); }
  }
  const broad = cloud(a * 1.7 + 9, c * 1.7 + pz * 0.8, 3), small = cloud(a * 13, c * 13 + pz * 6, 11), grain = hash(x, y, 5) - 0.5, thread = noise(x * 0.9, y * 0.11, 21) + noise(x * 0.11, y * 0.9, 22) - 1;
  const was = roof ? 1 : Math.min(1.25, Math.max(0.35, (r + g + b) / 3 / 148));
  let sun = 0.30 + 0.55 * step(0.35, 0.7, broad) + 0.25 * hoop + 0.35 * Math.max(0, -dip) - (roof ? 0 : 0.18);
  sun = Math.min(1, Math.max(0, sun));
  let tone = (0.90 + 0.22 * small + 0.10 * grain + 0.10 * thread) * was ** 1.2 * (1 - 0.42 * Math.min(1, Math.max(0, dip) * 1.6)) * (1 - 0.10 * fold) * (1 - 0.30 * stitch);
  tone *= 1 - 0.20 * (1 - step(0.017, 0.032, roof ? Math.abs(Math.abs(px) - SEAM) : 1)) * (1 - seam);
  // (what rain left: a darker line where a pool stood between two hoops and dried)
  const pool = roof ? cloud(px * 2.3 + 40, pz * 2.3, 31) : 0, tide = roof ? 1 - step(0.008, 0.022, Math.abs(pool - 0.56)) : 0, dusty = Math.min(1, 0.10 + 0.55 * step(0.48, 0.72, cloud(a * 4.1 + 3, c * 4.1 + pz, 41)) + 0.35 * Math.max(0, dip)) * (roof ? 0.55 : 0.25);
  for (let k = 0; k < 3; k++) {
    let v = KHAKI[k] + (BLEACHED[k] - KHAKI[k]) * sun;
    v = v * tone * (1 - 0.16 * tide);
    v += (DUST[k] * (0.7 + 0.5 * small) - v) * dusty * 0.6;
    colour[q + k] = srgb(v);
  }
  if (roof) {
    nx += thread * 0.05; ny += thread * 0.05;
    const l = Math.hypot(nx, ny, 1);
    normal[q] = Math.round((nx / l + 1) * 127.5); normal[q + 1] = Math.round((ny / l + 1) * 127.5); normal[q + 2] = Math.round((1 / l + 1) * 127.5);
  }
  rough[q] = 255; rough[q + 1] = Math.round(255 * (0.88 + 0.08 * small)); rough[q + 2] = 0;
}
console.log(`${painted} points of the picture painted as canvas`);

// ---- both copies written: the pictures as they are, and as the world is drawn with (scripts/tiers.mjs: 1024 and 512, and its mark).
// The relief is kept without loss of colour: packed as a photograph is, squares of eight came up on the cloth as a camouflage.
const mat = prim.getMaterial(), img = (buf) => sharp(buf, { raw: { width: S, height: S, channels: 3 } });
const put = async (side, other) => {
  mat.getBaseColorTexture().setImage(await img(colour).resize(side, side).webp({ quality: 90, smartSubsample: true, effort: 6 }).toBuffer()).setMimeType('image/webp');
  mat.getNormalTexture().setImage(await img(normal).resize(other, other).webp({ nearLossless: true, quality: 40, effort: 6 }).toBuffer()).setMimeType('image/webp');
  mat.getMetallicRoughnessTexture().setImage(await img(rough).resize(other, other).webp({ quality: 88, effort: 6 }).toBuffer()).setMimeType('image/webp');
};
if (process.env.SEE) { await img(colour).png().toFile(`${process.env.SEE}-colour.png`); await img(normal).png().toFile(`${process.env.SEE}-normal.png`); }
doc.getRoot().setExtras({ ...doc.getRoot().getExtras(), made: MARK });
await put(S, S);
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(HI, doc);
await put(1024, 512);
doc.getRoot().setExtras({ ...doc.getRoot().getExtras(), zonaTier: 'world 1024/512' });
await io.write(WORLD, doc);
const file = 'public/assets/manifest.json', manifest = JSON.parse(fs.readFileSync(file, 'utf8')), e = manifest.models.uaz_469;
e.bytes = fs.statSync(WORLD).size;
e.hiBytes = fs.statSync(HI).size;
fs.writeFileSync(file, JSON.stringify(manifest, null, 1));
console.log(`${WORLD} ${e.bytes}, ${HI} ${e.hiBytes}`);
