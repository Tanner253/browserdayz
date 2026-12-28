// The small plants strewn round the eye (src/world/undergrowth.ts), out of Poly Haven's scans (CC0):
//
//   ASSETS_SRC=<the checkout that has assets-src> node scripts/gen-undergrowth.mjs
//
// Every plant's picture goes into one sheet and every plant's shape into one file, so that a wood's floor and a meadow
// are one material: no picture and no shader changes between one plant and the next. Each comes at two details. A scan
// is lightened leaf by leaf and never melted whole: its leaves are thinned out (the ones kept grown a little wider to
// cover for those gone) and each leaf's own bends evened, which leaves its outline and its picture as they were.
//
// A meadow is thousands of tufts, more than can be drawn leaf by leaf: a metre of it is also photographed from the side
// (SWARDS), out of the same scans, and stood up as three crossed cards of six triangles.
//
// Writes public/assets/plants/plants.glb (meshes `<kind>_0`, `<kind>_1`, `sward_<kind>`), plants.webp and plants.json.
// tools/plants.html shows them all in rows.

import { bleed } from './bleed.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SRC = path.join(process.env.ASSETS_SRC ?? path.join(ROOT, 'assets-src'), 'models');
const OUT = path.join(ROOT, 'public', 'assets', 'plants');
const SHEET = 2048;

/** each scan: its files, and where in the sheet its picture goes [x, y, side] */
const SCANS = {
  grass_medium_01: { gltf: 'grass_medium_01.gltf', diff: 'grass_medium_01_diff_2k.jpg', alpha: 'grass_medium_01_alpha_2k.png', at: [0, 0, 1024] },
  grass_medium_02: { gltf: 'grass_medium_02.gltf', diff: 'grass_medium_02_diff_2k.jpg', alpha: 'grass_medium_02_alpha_2k.png' }, // (in the swards' pictures only)
  nettle_plant: { gltf: 'nettle_plant_2k.gltf', diff: 'nettle_plant_diff_2k.jpg', alpha: 'nettle_plant_alpha_2k.jpg', at: [0, 1024, 512] },
  shrub_03: { gltf: 'shrub_03_2k.gltf', diff: 'shrub_03_diff_2k.jpg', alpha: 'shrub_03_alpha_2k.jpg', at: [512, 1024, 512] },
  dandelion_01: { gltf: 'dandelion_01_2k.gltf', diff: 'dandelion_01_diff_2k.jpg', alpha: 'dandelion_01_alpha_2k.jpg', at: [1024, 1024, 512] },
  fern_02: { gltf: 'fern_02_1k.gltf', diff: 'fern_02_diff_1k.jpg', alpha: 'fern_02_alpha_1k.png', at: [1536, 1024, 512] },
  dry_branches_medium_01: { gltf: 'dry_branches_medium_01_1k.gltf', diff: 'dry_branches_medium_01_diff_1k.jpg', at: [0, 1536, 512] },
  weed_plant_02: { gltf: 'weed_plant_02_2k.gltf', diff: 'weed_plant_02_diff_2k.jpg', alpha: 'weed_plant_02_alpha_2k.png', at: [512, 1536, 512] },
  shrub_sorrel_01: { gltf: 'shrub_sorrel_01_2k.gltf', diff: 'shrub_sorrel_01_diff_2k.jpg', alpha: 'shrub_sorrel_01_alpha_2k.png', at: [1024, 1536, 512] },
};

/**
 * The plants: [name, scan, the scan's nodes set side by side (one plant, or a few round a point: [node, x, z, turn]),
 * triangles near, triangles far, how far its light is turned to the sky (0 its leaves' own, 1 all of it)]
 */
const PLANTS = [
  ['tuft_a', 'grass_medium_01', ['mid_a'], 620, 90, 0.7],
  ['tuft_b', 'grass_medium_01', ['large_a'], 760, 96, 0.7],
  ['tuft_c', 'grass_medium_01', ['large_c'], 700, 96, 0.7],
  ['seed_a', 'grass_medium_01', [['tall_a', 0, 0, 0], ['tall_b', 0.09, 0.05, 2.1], ['mid_b', -0.02, 0.07, 1]], 760, 110, 0.6],
  ['seed_b', 'grass_medium_01', [['tall_c', 0, 0, 0], ['tall_a', -0.08, 0.06, 3.4], ['small_a', 0.05, -0.04, 1]], 700, 110, 0.6],
  ['nettle_a', 'nettle_plant', [['tall_a', 0, 0, 0], ['medium_a', 0.07, 0.04, 2.4], ['medium_b', -0.05, 0.06, 4]], 1100, 330, 0.45],
  ['nettle_b', 'nettle_plant', [['tall_b', 0, 0, 0], ['small_a', -0.06, 0.03, 1.4], ['medium_b', 0.06, -0.05, 3]], 1000, 330, 0.45],
  ['weed_a', 'shrub_03', [['_a', 0, 0, 0], ['_c', 0.12, 0.07, 2.2]], 900, 260, 0.4],
  ['weed_b', 'shrub_03', [['_b', 0, 0, 0], ['_d', -0.1, 0.08, 1.1]], 860, 260, 0.4],
  ['dandelion_a', 'dandelion_01', ['01_c'], 760, 240, 0.5],
  ['dandelion_b', 'dandelion_01', ['01_d'], 620, 220, 0.5],
  ['fern_a', 'fern_02', ['_a'], 784, 140, 0.45],
  ['fern_b', 'fern_02', ['_d'], 816, 140, 0.45],
  ['rosette', 'weed_plant_02', ['_a'], 620, 200, 0.5],
  ['sorrel', 'shrub_sorrel_01', [['_d', 0, 0, 0], ['_e', 0.05, 0.03, 1], ['_b', -0.05, 0.02, 2.2], ['_a', 0.01, -0.06, 4], ['_e', -0.03, 0.07, 5]], 900, 300, 0.6],
  ['twig_a', 'dry_branches_medium_01', ['_a'], 420, 90, 0],
  ['twig_b', 'dry_branches_medium_01', ['_b'], 320, 70, 0],
  ['twig_c', 'dry_branches_medium_01', ['_c'], 280, 60, 0],
];

/**
 * The swards: a metre of growth photographed from the side, two pictures each. [name, the colour it is brought to (as light, its mean:
 * the scans came from a dull wood, and the meadow they are set in is of its own colour, see KINDS in src/world/ground.ts),
 * [what, how many, size from, to]...]: set down by the dice through a strip a third of a metre deep.
 */
const G1 = 'grass_medium_01', G2 = 'grass_medium_02', SWARD = { w: 1, h: 0.5, px: 512 };
const SWARDS = [
  ['meadow', [0.072, 0.086, 0.043], [[G1, 'mid_a'], 7, 1.2, 1.9], [[G1, 'large_a'], 6, 1.2, 1.8], [[G1, 'large_c'], 6, 1.2, 1.9], [[G1, 'mid_b'], 5, 1.1, 1.6], [[G1, 'tall_b'], 2, 0.8, 1.1]],
  ['seed', [0.1, 0.104, 0.056], [[G1, 'mid_a'], 5, 1.1, 1.7], [[G1, 'large_c'], 6, 1.1, 1.7], [[G1, 'tall_a'], 3, 1, 1.35], [[G1, 'tall_b'], 3, 1, 1.4], [[G1, 'tall_c'], 3, 1, 1.35]],
  ['dry', [0.147, 0.128, 0.082], [[G2, '_d'], 5, 0.8, 1.2], [[G2, '_e'], 3, 0.6, 0.85], [[G1, 'large_c'], 5, 1.1, 1.8], [[G1, 'mid_a'], 3, 1.1, 1.5], [[G1, 'tall_c'], 3, 1, 1.35]],
  ['wild', [0.062, 0.077, 0.038], [[G1, 'mid_a'], 5, 1.2, 1.8], [[G1, 'large_a'], 5, 1.2, 1.8], [['nettle_plant', 'tall_a'], 2, 1.2, 1.7], [['nettle_plant', 'medium_a'], 3, 1.2, 1.9], [['dandelion_01', '01_c'], 3, 1.1, 1.6], [['shrub_03', '_b'], 1, 0.8, 1], [[G1, 'tall_a'], 2, 1, 1.3]],
];

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await fs.mkdir(OUT, { recursive: true });

/** a number of its own for each `k`, 0 to 1, the same every run */
const dice = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** the loose pieces a shape is made of (its leaves, blades and stems): each a list of triangles */
function pieces(pos, idx) {
  // (joined by place: a scan's leaf is cut along its picture's seams)
  const at = new Map(), of = new Int32Array(pos.length / 3);
  for (let v = 0; v < of.length; v++) {
    const k = `${Math.round(pos[v * 3] * 2e4)},${Math.round(pos[v * 3 + 1] * 2e4)},${Math.round(pos[v * 3 + 2] * 2e4)}`;
    if (!at.has(k)) at.set(k, v);
    of[v] = at.get(k);
  }
  const up = Int32Array.from(of, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < idx.length; t += 3) for (const q of [1, 2]) up[root(of[idx[t]])] = root(of[idx[t + q]]);
  const out = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const r = root(of[idx[t]]);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  return [...out.values()];
}

/** the scan's nodes put together as one plant, about its own foot */
function gather(doc, parts) {
  const P = [], N = [], U = [], I = [];
  for (const part of parts) {
    const [name, x, z, turn] = Array.isArray(part) ? part : [part, 0, 0, 0];
    const node = doc.getRoot().listNodes().find((n) => n.getMesh() && n.getName().replace(/_LOD0$/, '').endsWith(name));
    if (!node) throw new Error(`no node ${name}`);
    const c = Math.cos(turn), s = Math.sin(turn);
    for (const prim of node.getMesh().listPrimitives()) {
      const p = prim.getAttribute('POSITION'), n = prim.getAttribute('NORMAL'), u = prim.getAttribute('TEXCOORD_0'), base = P.length / 3, e = [];
      const min = p.getMin([]), max = p.getMax([]), mx = Math.abs((min[0] + max[0]) / 2) > 0.4 ? (min[0] + max[0]) / 2 : 0, mz = Math.abs((min[2] + max[2]) / 2) > 0.4 ? (min[2] + max[2]) / 2 : 0;
      for (let v = 0; v < p.getCount(); v++) {
        p.getElement(v, e);
        const px = e[0] - mx, py = e[1], pz = e[2] - mz;
        P.push(px * c + pz * s + x, py, -px * s + pz * c + z);
        n.getElement(v, e);
        N.push(e[0] * c + e[2] * s, e[1], -e[0] * s + e[2] * c);
        u.getElement(v, e);
        U.push(e[0], e[1]);
      }
      for (const i of prim.getIndices().getArray()) I.push(base + i);
    }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: Uint32Array.from(I) };
}

/** each leaf evened by itself as far as `error` metres, its outline and its picture held */
function even(g, share, error, hold) {
  const list = pieces(g.P, g.I), out = [];
  for (const tris of list) {
    const want = Math.max(6, Math.round((tris.length * share) / 3) * 3);
    if (tris.length <= want) { out.push(tris); continue; }
    const uv = new Float32Array(g.U);
    const [kept] = hold < 0.1 ? MeshoptSimplifier.simplify(Uint32Array.from(tris), g.P, 3, want, error, ['ErrorAbsolute', 'Prune']) : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(tris), g.P, 3, uv, 2, [hold, hold], null, want, error, ['ErrorAbsolute']);
    out.push(kept.length >= 3 ? [...kept] : tris);
  }
  return out;
}

/** thinned to about `budget` triangles: some leaves left out by the dice, the rest grown wider about their own stalk to cover for them */
function lighten(g, budget, far, wood) {
  let list = null;
  // (as much as can be had by evening each leaf, before one is taken away)
  // (a dead branch is all one piece, of bark that is alike all along: it bears more)
  for (const error of wood ? (far ? [0.01, 0.02, 0.04, 0.07] : [0.004, 0.008, 0.012]) : far ? [0.002, 0.004, 0.008, 0.014] : [0.0006, 0.0012, 0.002, 0.003]) {
    list = even(g, wood ? budget / (g.I.length / 3) : 0.02, error, wood ? 0.02 : 0.4);
    if (list.reduce((n, l) => n + l.length / 3, 0) <= budget) break;
  }
  const total = list.reduce((n, l) => n + l.length / 3, 0);
  const box = list.map((l) => { let y = Infinity, top = -Infinity, x = 0, z = 0; for (const v of l) { if (g.P[v * 3 + 1] < y) { y = g.P[v * 3 + 1]; x = g.P[v * 3]; z = g.P[v * 3 + 2]; } top = Math.max(top, g.P[v * 3 + 1]); } return { x, y, z, top }; });
  // (the tallest leaves are what a plant is known by: they are the last to go)
  const order = list.map((_, i) => i).sort((a, b) => box[b].top * (0.5 + dice(b)) - box[a].top * (0.5 + dice(a)));
  const kept = [];
  let n = 0;
  for (const i of order) { if (n + list[i].length / 3 > budget && kept.length) continue; kept.push(i); n += list[i].length / 3; }
  const grow = Math.min(far ? 1.45 : 1.35, Math.max(1, Math.sqrt(total / n)));
  const P = [], N = [], U = [], I = [];
  for (const i of kept) {
    const at = new Map(), b = box[i];
    // (wider across, no taller: nothing here may stand higher than its scan)
    for (const v of list[i]) {
      if (!at.has(v)) {
        at.set(v, P.length / 3);
        P.push(b.x + (g.P[v * 3] - b.x) * grow, g.P[v * 3 + 1], b.z + (g.P[v * 3 + 2] - b.z) * grow);
        N.push(g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]);
        U.push(g.U[v * 2], g.U[v * 2 + 1]);
      }
      I.push(at.get(v));
    }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: new Uint32Array(I), from: list.length, kept: kept.length, grow };
}

// ---- the sheet
const sheet = new Uint8ClampedArray(SHEET * SHEET * 4);
for (const [id, s] of Object.entries(SCANS)) {
  if (!s.at) continue;
  const [x0, y0, side] = s.at, dir = path.join(SRC, id, 'textures');
  const rgb = await sharp(path.join(dir, s.diff)).resize(side, side, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
  const a = s.alpha ? await sharp(path.join(dir, s.alpha)).resize(side, side, { kernel: 'lanczos3' }).greyscale().raw().toBuffer() : null;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = (y * side + x) * 3, o = ((y0 + y) * SHEET + x0 + x) * 4;
    sheet[o] = rgb[i]; sheet[o + 1] = rgb[i + 1]; sheet[o + 2] = rgb[i + 2];
    // (thin blades fade out of the smaller copies of a picture: their edges are held a little fuller than they came)
    sheet[o + 3] = a ? Math.min(255, a[y * side + x] * 1.35) : 255;
  }
}
// ---- the swards' pictures, drawn here triangle by triangle (twice as large as they are kept)
const docs = {}, pictures = {};
async function pictureOf(id) {
  if (pictures[id]) return pictures[id];
  const dir = path.join(SRC, id, 'textures'), s = SCANS[id], side = 2048;
  return (pictures[id] = { side, rgb: await sharp(path.join(dir, s.diff)).resize(side, side).removeAlpha().raw().toBuffer(), a: await sharp(path.join(dir, s.alpha)).resize(side, side).greyscale().raw().toBuffer() });
}
async function photograph(list, mean, seed, x0, y0) {
  const S = SWARD.px * 2, W = SWARD.w * S, H = SWARD.h * S, px = new Float32Array(W * H * 4), depth = new Float32Array(W * H).fill(-Infinity);
  let k = seed * 1000;
  const roll = () => dice(++k);
  for (const [[id, node], count, from, to] of list) for (let c = 0; c < count; c++) {
    docs[id] ??= await io.read(path.join(SRC, id, SCANS[id].gltf));
    const pic = await pictureOf(id), g = gather(docs[id], [[node, 0, 0, roll() * 6.283]]), size = from + (to - from) * roll(), fresh = 0.82 + 0.36 * roll();
    let r = 0;
    for (let v = 0; v < g.P.length; v += 3) r = Math.max(r, Math.abs(g.P[v]) * size);
    // (none of it cut off at the picture's side)
    const m = Math.min(0.5, r + 0.01), cx = m + (SWARD.w - 2 * m) * ((c + roll()) / count), cz = (roll() - 0.5) * 0.34;
    const X = (v) => (cx + g.P[v * 3] * size) * S, Y = (v) => H - 3 - g.P[v * 3 + 1] * size * S, Z = (v) => cz + g.P[v * 3 + 2] * size;
    for (let t = 0; t < g.I.length; t += 3) {
      const [a, b, d] = [g.I[t], g.I[t + 1], g.I[t + 2]], ax = X(a), ay = Y(a), bx = X(b), by = Y(b), dx = X(d), dy = Y(d), area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const lit = 0.72 + 0.28 * Math.abs(g.N[a * 3 + 1]);
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, dy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, dy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, dx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, dx))); x++) {
        const u = ((bx - x - 0.5) * (dy - y - 0.5) - (by - y - 0.5) * (dx - x - 0.5)) / area, v = ((dx - x - 0.5) * (ay - y - 0.5) - (dy - y - 0.5) * (ax - x - 0.5)) / area, w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = Z(a) * u + Z(b) * v + Z(d) * w, at = y * W + x;
        if (z <= depth[at]) continue;
        const wrap = (q) => q - Math.floor(q), q = Math.min(pic.side - 1, (wrap(g.U[a * 2 + 1] * u + g.U[b * 2 + 1] * v + g.U[d * 2 + 1] * w) * pic.side) | 0) * pic.side + Math.min(pic.side - 1, (wrap(g.U[a * 2] * u + g.U[b * 2] * v + g.U[d * 2] * w) * pic.side) | 0);
        if (pic.a[q] < 110) continue;
        depth[at] = z;
        // (what stands behind, and what is low among the rest, is in the others' shade)
        const up = 1 - y / H, shade = fresh * lit * (0.78 + 0.22 * Math.min(1, Math.max(0, z / 0.34 + 0.5))) * (0.62 + 0.38 * Math.min(1, up / 0.3));
        for (let n = 0; n < 3; n++) px[at * 4 + n] = pic.rgb[q * 3 + n] * shade;
        px[at * 4 + 3] = 1;
      }
    }
  }
  // brought to its mean, the light and dark of it as they fell
  const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), paint = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055), sum = [0, 0, 0, 0];
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { sum[3]++; for (let q = 0; q < 3; q++) sum[q] += light(px[i + q] / 255); }
  const by = mean.map((m, q) => (m * sum[3]) / sum[q]);
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) for (let q = 0; q < 3; q++) px[i + q] = paint(light(px[i + q] / 255) * by[q]);
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) {
    const o = ((y0 + y) * SHEET + x0 + x) * 4;
    let n = 0;
    const c = [0, 0, 0];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const at = ((y * 2 + j) * W + x * 2 + i) * 4; if (px[at + 3]) { n++; for (let q = 0; q < 3; q++) c[q] += px[at + q]; } }
    for (let q = 0; q < 3; q++) sheet[o + q] = n ? c[q] / n : 0;
    sheet[o + 3] = Math.min(255, n * 80);
  }
}
const swardAt = (i, k) => [1024 + k * SWARD.px, i * SWARD.px * SWARD.h];
for (let i = 0; i < SWARDS.length; i++) for (const k of [0, 1]) await photograph(SWARDS[i].slice(2), SWARDS[i][1], i * 2 + k + 1, ...swardAt(i, k));
// (a scan's own edge pixels are mixed with the black it was cut from: they take the leaf's colour too)
bleed(sheet, SHEET, 235);
// The scans were taken in a wet spring and stood on the pasture as fresh green from somewhere else: every leaf drawn
// toward olive by how green it is (the swards are of the ground's own colour already, and wood and straw are not green).
for (let y = 0; y < SHEET; y++) for (let x = 0; x < SHEET; x++) {
  if (x >= 1024 && y < SWARDS.length * SWARD.px * SWARD.h) continue;
  const o = (y * SHEET + x) * 4, [r, g, b] = sheet.subarray(o, o + 3), most = Math.max(r, b);
  if (g <= most) continue;
  const l = 0.3 * r + 0.59 * g + 0.11 * b, k = 0.62 * Math.min(1, (g - most) / (0.14 * g));
  [1.07, 1.01, 0.62].forEach((t, q) => (sheet[o + q] += (Math.min(255, l * t) - sheet[o + q]) * k));
}
await sharp(Buffer.from(sheet.buffer), { raw: { width: SHEET, height: SHEET, channels: 4 } }).webp({ quality: 86, alphaQuality: 90, exact: true }).toFile(path.join(OUT, 'plants.webp'));

// ---- the shapes
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), meta = {};
for (const [name, scan, parts, near, far, sky] of PLANTS) {
  const s = SCANS[scan];
  docs[scan] ??= await io.read(path.join(SRC, scan, s.gltf));
  const g = gather(docs[scan], parts), [x0, y0, side] = s.at, said = [];
  let height = 0, radius = 0;
  for (let v = 0; v < g.P.length; v += 3) { height = Math.max(height, g.P[v + 1]); radius = Math.max(radius, Math.hypot(g.P[v], g.P[v + 2])); }
  [near, far].forEach((budget, lod) => {
    const m = lighten(g, budget, lod === 1, !sky);
    for (let v = 0; v < m.P.length / 3; v++) {
      // (a picture laid beyond its own edge is laid again from the other side: brought back within it)
      const wrap = (t) => (t >= 0 && t <= 1 ? t : t - Math.floor(t)), pad = 1.5 / side;
      m.U[v * 2] = (x0 + Math.min(1 - pad, Math.max(pad, wrap(m.U[v * 2]))) * side) / SHEET;
      m.U[v * 2 + 1] = (y0 + Math.min(1 - pad, Math.max(pad, wrap(m.U[v * 2 + 1]))) * side) / SHEET;
      const n = [m.N[v * 3], m.N[v * 3 + 1], m.N[v * 3 + 2]];
      // (small plants are lit as the turf they stand in: their light turned part of the way to the sky, and out from their middle)
      const r = Math.hypot(m.P[v * 3], m.P[v * 3 + 2]) || 1, out = 0.35 * Math.min(1, r / radius);
      const up = n[1] < 0 ? -1 : 1, q = [n[0] * up * (1 - sky) + (m.P[v * 3] / r) * out * sky, n[1] * up * (1 - sky) + sky, n[2] * up * (1 - sky) + (m.P[v * 3 + 2] / r) * out * sky], l = Math.hypot(...q) || 1;
      for (let k = 0; k < 3; k++) m.N[v * 3 + k] = sky ? q[k] / l : n[k];
    }
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
    const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', m.P)).setAttribute('NORMAL', acc('VEC3', m.N)).setAttribute('TEXCOORD_0', acc('VEC2', m.U)).setIndices(acc('SCALAR', m.I));
    scene.addChild(doc.createNode(`${name}_${lod}`).setMesh(doc.createMesh(`${name}_${lod}`).addPrimitive(prim)));
    said.push(`${m.I.length / 3}t ${m.kept}/${m.from} leaves x${m.grow.toFixed(2)}`);
  });
  meta[name] = { height: +height.toFixed(3), radius: +radius.toFixed(3) };
  console.log(name.padEnd(12), `h ${height.toFixed(2)} r ${radius.toFixed(2)}`, said.join(' | '));
}
// a sward's cards: three, crossed off their middles so that no two share a line, each leaning out a little
SWARDS.forEach(([name], i) => {
  const P = [], N = [], U = [], I = [];
  for (let c = 0; c < 3; c++) {
    const a = (c * Math.PI) / 3 + 0.2, [x0, y0] = swardAt(i, c % 2), flip = c === 2, dx = Math.cos(a), dz = Math.sin(a), off = [0.13, -0.1, 0.12][c], base = P.length / 3;
    for (const v of [0, 1]) for (const u of [0, 1]) {
      const out = off + v * 0.07 * Math.sign(off), across = (u - 0.5) * SWARD.w;
      P.push(across * dx - out * dz, v * SWARD.h, across * dz + out * dx);
      const l = Math.hypot(0.3 * (u - 0.5), 1);
      N.push((0.3 * (u - 0.5) * dx) / l, 1 / l, (0.3 * (u - 0.5) * dz) / l);
      U.push((x0 + (flip ? 1 - u : u) * (SWARD.px - 3) + 1.5) / SHEET, (y0 + (1 - v) * (SWARD.px * SWARD.h - 3) + 1.5) / SHEET);
    }
    I.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))).setIndices(acc('SCALAR', new Uint32Array(I)));
  scene.addChild(doc.createNode(`sward_${name}_1`).setMesh(doc.createMesh(`sward_${name}_1`).addPrimitive(prim)));
  meta[`sward_${name}`] = { height: SWARD.h, radius: SWARD.w / 2 };
});
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(path.join(OUT, 'plants.glb'), doc);
await fs.writeFile(path.join(OUT, 'plants.json'), JSON.stringify(meta, null, 1));
for (const f of ['plants.glb', 'plants.webp']) console.log(f, (await fs.stat(path.join(OUT, f))).size);
