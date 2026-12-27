// The made fishing rod (2026-12-27; the owner: "we need fishing and a fishing rod"): the straightest of Poly Haven's scanned
// dry branches, by itself, thick end down and 1.75 m long, its butt at x 0, z 0.
//   node scripts/stick-rod.mjs          then   node scripts/packs.mjs stick_rod
// (The found rod is the owner's own download, `fishing_rod` in assets.config.mjs.)

import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const SRC = process.env.ASSETS_SRC ?? path.resolve('assets-src');
const DIR = path.join(SRC, 'incoming/higgsfield/fishing');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

/** a mesh's points laid out in the world, with its uvs and triangles */
function read(node) {
  const M = node.getWorldMatrix(), prim = node.getMesh().listPrimitives()[0], out = { p: [], n: [], uv: [], i: [...prim.getIndices().getArray()], mat: prim.getMaterial() };
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0');
  for (let k = 0; k < P.getCount(); k++) {
    const v = P.getElement(k, []), n = N.getElement(k, []);
    out.p.push([0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]));
    const q = [0, 1, 2].map((r) => M[r] * n[0] + M[4 + r] * n[1] + M[8 + r] * n[2]), l = Math.hypot(...q) || 1;
    out.n.push(q.map((x) => x / l));
    out.uv.push(U.getElement(k, []));
  }
  return out;
}
async function write(from, node, m, file) {
  // (the source's own document, with its material and pictures, and nothing in it but the one mesh)
  const doc = from, buffer = doc.getRoot().listBuffers()[0], prim = doc.createPrimitive().setMaterial(m.mat);
  prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.p.flat())).setBuffer(buffer));
  prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.n.flat())).setBuffer(buffer));
  prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(m.uv.flat())).setBuffer(buffer));
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(m.i)).setBuffer(buffer));
  const scene = doc.getRoot().listScenes()[0];
  for (const n of doc.getRoot().listNodes()) n.dispose();
  scene.addChild(doc.createNode('rod').setMesh(doc.createMesh('rod').addPrimitive(prim)));
  await io.write(path.join(DIR, file), doc);
  const lo = [0, 1, 2].map((k) => Math.min(...m.p.map((v) => v[k]))), hi = [0, 1, 2].map((k) => Math.max(...m.p.map((v) => v[k])));
  console.log(file, m.i.length / 3, 'triangles', lo.map((v) => v.toFixed(3)).join(' '), 'to', hi.map((v) => v.toFixed(3)).join(' '));
}

{
  const doc = await io.read(path.join(SRC, 'models/dry_branches_medium_01/dry_branches_medium_01_1k.gltf')), node = doc.getRoot().listNodes().find((n) => n.getName().endsWith('_b')), m = read(node);
  const lo = [0, 1, 2].map((k) => Math.min(...m.p.map((v) => v[k]))), hi = [0, 1, 2].map((k) => Math.max(...m.p.map((v) => v[k]))), S = 1.75 / (hi[2] - lo[2]);
  // (its thick end down)
  const wide = (a, b) => { const q = m.p.filter((v) => v[2] >= a && v[2] <= b), r = (k) => Math.max(...q.map((v) => v[k])) - Math.min(...q.map((v) => v[k])); return r(0) + r(1); };
  const len = hi[2] - lo[2], up = wide(lo[2], lo[2] + len * 0.12) > wide(hi[2] - len * 0.12, hi[2]);
  const mid = (a, b, k) => { const q = m.p.filter((v) => v[2] >= a && v[2] <= b); return q.reduce((s, v) => s + v[k], 0) / q.length; };
  const butt = up ? [lo[2], lo[2] + len * 0.12] : [hi[2] - len * 0.12, hi[2]], cx = mid(...butt, 0), cy = mid(...butt, 1);
  m.p = m.p.map((v) => (up ? [-(v[0] - cx) * S, (v[2] - lo[2]) * S, (v[1] - cy) * S] : [(v[0] - cx) * S, (hi[2] - v[2]) * S, (v[1] - cy) * S]));
  m.n = m.n.map((v) => (up ? [-v[0], v[2], v[1]] : [v[0], -v[2], v[1]]));
  await write(doc, node, m, 'stick_rod_sized.glb');
}
