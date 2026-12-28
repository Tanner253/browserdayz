// The flip-up sights (2026-12-28): the MP7's own pair, taken off its rail with the clamps they stand in, and stood up.
// The AR-15, the two long rifles and the Barrett came with a rail and nothing on it, and were given a post and a notch
// made of six blocks each; the owner: "real, downloaded models only, never shapes made by hand for real things". These
// are the folding sights such rails are sold with, and the MP7 wears the same.
//   node scripts/flip-sights.mjs     then     node scripts/lean.mjs flip_sights
// Four pieces: `rear` and `front` are the clamps, `rear_leaf` and `front_leaf` what folds, stood up. x is to the muzzle, y up
// from the top of the rail, z to the right; each stands with the middle of its clamp over x 0. Where the hinge of the two
// is, and the middle of the ring and the tip of the post, is what is printed: src/game/flip-sights.ts has them.
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const from = await io.read('public/assets/models/mp7a1.glb');

/** a piece's triangles in the gun's space, in the loose bits it is made of */
function bits(name) {
  const n = from.getRoot().listNodes().find((x) => x.getName() === name), M = n.getWorldMatrix(), prim = n.getMesh().listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray();
  const v = [], group = Array.from({ length: P.getCount() }, (_, i) => i), same = new Map();
  const root = (i) => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
  for (let i = 0; i < P.getCount(); i++) {
    const p = P.getElement(i, []), m = N.getElement(i, []);
    const at = [0, 1, 2].map((k) => M[k] * p[0] + M[k + 4] * p[1] + M[k + 8] * p[2] + M[k + 12]);
    const q = [0, 1, 2].map((k) => M[k] * m[0] + M[k + 4] * m[1] + M[k + 8] * m[2]), l = Math.hypot(...q) || 1;
    v.push({ p: at, n: q.map((x) => x / l), uv: U.getElement(i, []) });
    const key = at.map((c) => Math.round(c * 1e4)).join();
    if (same.has(key)) group[root(i)] = root(same.get(key));
    else same.set(key, i);
  }
  for (let i = 0; i < I.length; i += 3) for (const j of [1, 2]) group[root(I[i + j])] = root(I[i]);
  const out = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const r = root(I[i]);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(v[I[i]], v[I[i + 1]], v[I[i + 2]]);
  }
  return { mat: prim.getMaterial(), bits: [...out.values()] };
}
const box = (t) => [0, 1, 2].map((k) => [Math.min(...t.map((v) => v.p[k])), Math.max(...t.map((v) => v.p[k]))]);

const clamps = bits('base_3'), rear = bits('sightR'), front = bits('sightF');
// (each clamp is a jaw, its body and its screw: 39 mm of rail; the drum on the rear one's right is its own bit and is the hinge)
const near = (lo, hi) => clamps.bits.filter((t) => { const b = box(t); return b[0][0] > lo && b[0][1] < hi && b[1][0] > 0.11; }).flat();
const RAIL = 0.1244, R = near(-0.12, -0.06), F = near(0.12, 0.17);
const mid = (t) => (box(t)[0][0] + box(t)[0][1]) / 2, zMid = -0.0073;
// (the hinge: the middle of the drum on the rear one, and as far along its clamp on the front one, which is the same clamp)
const HINGE = { rear: [-0.0815, 0.13145], front: [0.1505, 0.13145] };

const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), src = clamps.mat;
const mat = doc.createMaterial('flip_sights').setMetallicFactor(src.getMetallicFactor()).setRoughnessFactor(src.getRoughnessFactor()).setBaseColorFactor(src.getBaseColorFactor());
const tex = (t) => (t ? doc.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType()) : null);
const mr = tex(src.getMetallicRoughnessTexture());
mat.setBaseColorTexture(tex(src.getBaseColorTexture())).setMetallicRoughnessTexture(mr).setNormalTexture(tex(src.getNormalTexture()));
if (src.getOcclusionTexture()) mat.setOcclusionTexture(mr);
const put = (name, t, x0, hinge) => {
  // (a leaf stood up about its hinge: what lay toward the stock stands over it)
  const o = hinge ?? [x0, RAIL], h = hinge ? [hinge[0] - x0, hinge[1] - RAIL] : null;
  const at = (p, w) => { const x = p[0] - o[0] * w, y = p[1] - o[1] * w, z = p[2] - zMid * w; return h ? [y + h[0] * w, -x + h[1] * w, z] : [x, y, z]; };
  const prim = doc.createPrimitive().setMaterial(mat);
  const arr = (f, n, type) => doc.createAccessor().setType(type).setArray(new Float32Array(t.flatMap(f))).setBuffer(buffer);
  prim.setAttribute('POSITION', arr((v) => at(v.p, 1), 3, 'VEC3')).setAttribute('NORMAL', arr((v) => at(v.n, 0), 3, 'VEC3')).setAttribute('TEXCOORD_0', arr((v) => v.uv, 2, 'VEC2'));
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(t.length).map((_, i) => i)).setBuffer(buffer));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  const b = t.map((v) => at(v.p, 1)), say = (k) => [Math.min(...b.map((p) => p[k])), Math.max(...b.map((p) => p[k]))].map((c) => (c * 1000).toFixed(1)).join('..');
  console.log(name, t.length / 3, 'triangles, mm: x', say(0), 'y', say(1), 'z', say(2), h ? `hinge at ${h.map((c) => (c * 1000).toFixed(1)).join(', ')}` : '');
};
put('rear', R, mid(R));
put('rear_leaf', rear.bits.flat(), mid(R), HINGE.rear);
put('front', F, mid(F));
// (the post is a screw, as on the sight itself: turned up until its tip is level with the middle of the ring)
const post = front.bits.find((t) => box(t)[0][0] > 0.1245 && box(t)[0][0] < 0.126), ring = box(rear.bits.flat())[0][0] + 0.0045;
const up = HINGE.rear[0] - ring - (HINGE.front[0] - box(post)[0][0]);
for (const v of new Set(post)) v.p = [v.p[0] - up, v.p[1], v.p[2]];
put('front_leaf', front.bits.flat(), mid(F), HINGE.front);
console.log('the ring and the tip of the post', ((HINGE.rear[0] - ring + HINGE.rear[1] - RAIL) * 1000).toFixed(1), 'mm over the rail; the post turned up', (up * 1000).toFixed(1));

const count = () => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives()[0].getIndices().getCount() / 3, 0), tris = count(), b = getBounds(scene);
await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const file = 'public/assets/models/flip_sights.glb', list = 'public/assets/manifest.json';
await io.write(file, doc);
const manifest = JSON.parse(fs.readFileSync(list, 'utf8')), four = (v) => v.map((c) => +c.toFixed(4));
manifest.models.flip_sights = { url: 'assets/models/flip_sights.glb', tags: ['attachment'], bytes: fs.statSync(file).size, srcTris: tris, tris, min: four(b.min), max: four(b.max), lods: [] };
manifest.generated = new Date().toISOString();
fs.writeFileSync(list, JSON.stringify(manifest, null, 1));
console.log(file, fs.statSync(file).size, 'bytes', tris, 'triangles');
