// Gives a model its normals (which way each point of it faces), worked out from its triangles.
//
//   node scripts/normals.mjs <in.glb> <out.glb>
//
// The stab vest lying on the ground was a black hole in it (2026-12-27): the script that laid the worn vest flat left
// every one of its 6,841 points facing nowhere, and nothing can be lit that faces nowhere. Points that lie in one place
// face one way, whichever seam of the picture they belong to, so that no seam shows as a crease.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [from, to] = process.argv.slice(2);
if (!to) throw new Error('node scripts/normals.mjs <in.glb> <out.glb>');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(from);
let n = 0;
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices(), many = pos.getCount(), at = [], box = [Infinity, -Infinity];
  for (let i = 0; i < many; i++) {
    at.push(pos.getElement(i, []));
    for (const v of at[i]) box[0] = Math.min(box[0], v), box[1] = Math.max(box[1], v);
  }
  const fine = 1e5 / (box[1] - box[0] || 1), place = at.map((v) => v.map((x) => Math.round(x * fine)).join()), sum = new Map();
  for (let k = 0, m = idx ? idx.getCount() : many; k < m; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => (idx ? idx.getScalar(k + j) : k + j)), u = at[b].map((x, j) => x - at[a][j]), v = at[c].map((x, j) => x - at[a][j]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) {
      const s = sum.get(place[q]) ?? [0, 0, 0];
      for (let j = 0; j < 3; j++) s[j] += f[j];
      sum.set(place[q], s);
    }
  }
  const out = new Float32Array(many * 3);
  for (let i = 0; i < many; i++) {
    const s = sum.get(place[i]) ?? [0, 1, 0], l = Math.hypot(...s);
    out.set(l > 0 ? s.map((x) => x / l) : [0, 1, 0], i * 3);
  }
  const buffer = pos.getBuffer() ?? doc.getRoot().listBuffers()[0];
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(out).setBuffer(buffer));
  n += many;
}
await io.write(to, doc);
console.log(`${to}: ${n} points given the way they face`);
