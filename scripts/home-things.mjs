// The small things of the homes (src/world/homes/), made ready for scripts/packs.mjs. Six of them came as ONE model (a
// kettle, a radio, a jug, a mug, plates and an ashtray set apart in one picture): each is taken out here, stood on its foot
// about its own middle, turned to face +z, made its true size, and given a picture of its own: the pieces of the big one
// that are its, packed close, or each would carry the pictures of all six. And out of two of Poly Haven's sets: eight
// volumes of twenty-four, and the oil lamp without the flame (nobody is at home).
//   ASSETS_SRC=<...>/assets-src node scripts/home-things.mjs
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', DIR = path.join(SRC, 'incoming/higgsfield/homes'), HAVEN = path.join(SRC, 'incoming/polyhaven-homes');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
/** each by where its middle is in the picture's own frame (up, and along: the picture's left is +z), and its size: how long along x or how high, metres */
const THINGS = [
  { name: 'enamel_kettle', y: 0.09, z: 0.38, high: 0.27 }, { name: 'valve_radio', y: 0.05, z: 0, wide: 0.36 }, { name: 'milk_jug', y: 0.04, z: -0.4, high: 0.22 },
  { name: 'enamel_mug', y: -0.16, z: 0.36, high: 0.09 }, { name: 'plate_stack', y: -0.18, z: 0, wide: 0.245 }, { name: 'ashtray', y: -0.2, z: -0.37, wide: 0.15 },
];

function joined(n) { const up = Array.from({ length: n }, (_, i) => i); const of = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }; return { of, join: (a, b) => { up[of(a)] = of(b); } }; }

const all = await io.read(path.join(DIR, 'things.glb')), prim = all.getRoot().listMeshes()[0].listPrimitives()[0], mat = prim.getMaterial();
const pos = prim.getAttribute('POSITION').getArray(), nor = prim.getAttribute('NORMAL').getArray(), uv = prim.getAttribute('TEXCOORD_0').getArray(), idx = prim.getIndices().getArray();
const maps = [];
for (const [kind, t] of [['colour', mat.getBaseColorTexture()], ['orm', mat.getMetallicRoughnessTexture()], ['normal', mat.getNormalTexture()]]) maps.push({ kind, ...(await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true })) });
const W = maps[0].info.width;
// what hangs together by its corners' places is one solid; by its corners' numbers, one piece of the picture
const n = pos.length / 3, solid = joined(n), chart = joined(n), place = new Map();
for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 20000)).join(); if (place.has(k)) solid.join(i, place.get(k)); else place.set(k, i); }
for (let t = 0; t < idx.length; t += 3) for (const q of [solid, chart]) { q.join(idx[t], idx[t + 1]); q.join(idx[t], idx[t + 2]); }
const boxes = new Map();
for (const i of idx) { const r = solid.of(i); let b = boxes.get(r); if (!b) boxes.set(r, (b = { lo: [9, 9, 9], hi: [-9, -9, -9] })); for (let j = 0; j < 3; j++) { b.lo[j] = Math.min(b.lo[j], pos[i * 3 + j]); b.hi[j] = Math.max(b.hi[j], pos[i * 3 + j]); } }
const whose = new Map([...boxes].map(([r, b]) => { const y = (b.lo[1] + b.hi[1]) / 2, z = (b.lo[2] + b.hi[2]) / 2; return [r, THINGS.reduce((a, c) => (Math.hypot(c.y - y, c.z - z) < Math.hypot(a.y - y, a.z - z) ? c : a)).name]; }));

for (const it of THINGS) {
  const tris = []; for (let t = 0; t < idx.length; t += 3) if (whose.get(solid.of(idx[t])) === it.name) tris.push(idx[t], idx[t + 1], idx[t + 2]);
  // its pieces of the picture, tallest first, in rows on a square as small as takes them
  const pieces = new Map(), PAD = 8;
  for (const i of tris) { const r = chart.of(i), u = uv[i * 2] * W, v = uv[i * 2 + 1] * W; let c = pieces.get(r); if (!c) pieces.set(r, (c = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 })); c.x0 = Math.min(c.x0, u); c.y0 = Math.min(c.y0, v); c.x1 = Math.max(c.x1, u); c.y1 = Math.max(c.y1, v); }
  const list = [...pieces.values()].map((c) => Object.assign(c, { x0: Math.max(0, Math.floor(c.x0) - PAD), y0: Math.max(0, Math.floor(c.y0) - PAD), x1: Math.min(W, Math.ceil(c.x1) + PAD), y1: Math.min(W, Math.ceil(c.y1) + PAD) })).sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0));
  let S = 256;
  for (; ; S += 64) { let x = 0, y = 0, row = 0; for (const c of list) { const w = c.x1 - c.x0, h = c.y1 - c.y0; if (x + w > S) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += w; row = Math.max(row, h); if (w > S) y = 1e9; } if (y + row <= S) break; }
  const doc = new Document(), buf = doc.createBuffer(), m = doc.createMaterial(it.name).setRoughnessFactor(1).setMetallicFactor(1);
  for (const map of maps) {
    const out = Buffer.alloc(S * S * 3, map.kind === 'normal' ? 128 : 90);
    if (map.kind === 'normal') for (let k = 2; k < out.length; k += 3) out[k] = 255;
    for (const c of list) for (let y = c.y0; y < c.y1; y++) map.data.copy(out, ((c.y + y - c.y0) * S + c.x) * 3, (y * W + c.x0) * 3, (y * W + c.x1) * 3);
    const tex = doc.createTexture(`${it.name}_${map.kind}`).setMimeType('image/png').setImage(await sharp(out, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer());
    if (map.kind === 'colour') m.setBaseColorTexture(tex); else if (map.kind === 'normal') m.setNormalTexture(tex); else m.setMetallicRoughnessTexture(tex).setOcclusionTexture(tex);
  }
  // turned a quarter so that what faced +x faces +z: x' = -z, z' = x
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of tris) { const p = [-pos[i * 3 + 2], pos[i * 3 + 1], pos[i * 3]]; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[j]); hi[j] = Math.max(hi[j], p[j]); } }
  const k = it.high ? it.high / (hi[1] - lo[1]) : it.wide / (hi[0] - lo[0]), mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  const at = new Map(), P = [], N = [], U = [], I = [];
  for (const i of tris) {
    if (!at.has(i)) { at.set(i, at.size); const c = pieces.get(chart.of(i)); P.push((-pos[i * 3 + 2] - mid[0]) * k, (pos[i * 3 + 1] - mid[1]) * k, (pos[i * 3] - mid[2]) * k); N.push(-nor[i * 3 + 2], nor[i * 3 + 1], nor[i * 3]); U.push((uv[i * 2] * W - c.x0 + c.x) / S, (uv[i * 2 + 1] * W - c.y0 + c.y) / S); }
    I.push(at.get(i));
  }
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const p = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))).setIndices(acc('SCALAR', new Uint32Array(I))).setMaterial(m);
  doc.createScene().addChild(doc.createNode(it.name).setMesh(doc.createMesh(it.name).addPrimitive(p)));
  await io.write(path.join(DIR, `${it.name}.glb`), doc);
  console.log(it.name, tris.length / 3, 'tris, picture', S, 'size', [0, 1, 2].map((j) => ((hi[j] - lo[j]) * k).toFixed(3)).join(' x '));
}

fs.mkdirSync(HAVEN, { recursive: true });
for (const [id, name, keep] of [['book_encyclopedia_set_01', 'book_row', (s) => /book(0[1-8])$/.test(s)], ['vintage_oil_lamp', 'oil_lamp', (s) => !/flame/.test(s)]]) {
  const doc = await io.read(path.join(SRC, 'models', id, `${id}_1k.gltf`));
  for (const q of doc.getRoot().listNodes()) if (q.getMesh() && !keep(q.getName())) q.dispose();
  // (the lamp's chimney is gone as well: our things are drawn without a pane of their own, and as a solid it was a copper straw)
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (/glass/.test(p.getMaterial()?.getName() ?? '')) p.dispose();
  await doc.transform(prune());
  await io.write(path.join(HAVEN, `${name}.glb`), doc);
  console.log(name, doc.getRoot().listNodes().length, 'pieces');
}
