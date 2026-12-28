// Takes separate pieces out of a model: every piece whose whole self lies in a box (metres, as the model stands).
//   node scripts/cut-pieces.mjs <in.glb> <out.glb> "x0,y0,z0,x1,y1,z1" ["another box" ...]
// (first for the K6-3, 2026-12-28: its chin strap is modelled at the height of the nose and lay across the face behind the
// visor as a black band, the owner: "the t3 helmet has some black face artifact":
//   for f in helmet_k63 helmet_k63_lod1 hi/helmet_k63; do node scripts/cut-pieces.mjs public/assets/models/$f.glb public/assets/models/$f.glb "-0.131,0.02,-0.092,0.123,0.103,0.045"; done)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [from, to, ...boxes] = process.argv.slice(2), B = boxes.map((b) => b.split(',').map(Number));
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(from);
for (const n of doc.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) {
  const a = p.getAttribute('POSITION'), I = p.getIndices().getArray(), N = a.getCount(), s = n.getWorldScale(), t = n.getWorldTranslation();
  // (pieces: corners at one place are one corner)
  const up = Array.from({ length: N }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), at = Array.from({ length: N }, (_, i) => a.getElement(i, []).map((v, k) => v * s[k] + t[k]));
  at.forEach((e, i) => { const k = e.map((v) => Math.round(v * 5000)).join(); if (seen.has(k)) up[root(i)] = root(seen.get(k)); else seen.set(k, i); });
  for (let i = 0; i < I.length; i += 3) { up[root(I[i + 1])] = root(I[i]); up[root(I[i + 2])] = root(I[i]); }
  const out = new Map(); for (const i of I) { const c = root(i), e = at[i], w = out.get(c) ?? B.map(() => true); B.forEach((b, k) => { for (let q = 0; q < 3; q++) if (e[q] < b[q] || e[q] > b[q + 3]) w[k] = false; }); out.set(c, w); }
  const keep = []; for (let i = 0; i < I.length; i += 3) if (!out.get(root(I[i])).some(Boolean)) keep.push(I[i], I[i + 1], I[i + 2]);
  console.log(from, p.getMaterial()?.getName(), 'triangles', I.length / 3, '->', keep.length / 3);
  p.getIndices().setArray(new I.constructor(keep));
}
await io.write(to, doc);
