// A far copy (`<id>_lod1.glb`, the manifest's `lods`) for a thing of our own put on the ground, as scripts/fetch-assets.mjs
// gives Poly Haven's: the same shape in `tris` triangles, its pictures at 256. Edges are collapsed, never points thrown
// together: that tears the pictures (feedback of 2026-11-02).
//   node scripts/far-copy.mjs <id> [tris=400]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [id, want = '400'] = process.argv.slice(2), OUT = 'public/assets', FILE = `${OUT}/manifest.json`;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const manifest = JSON.parse(await fs.readFile(FILE, 'utf8')), entry = manifest.models[id], doc = await io.read(path.join(OUT, '..', entry.url));
const count = () => Math.round(doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0));
await doc.transform(dequantize());
for (const error of [0.01, 0.02, 0.04, 0.08]) {
  if (count() <= +want * 1.2) break;
  await doc.transform(weld());
  // ('Prune': loose pieces smaller than the error go whole, bolts and ties: nothing else brings a thing of many small parts down)
  for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const idx = new Uint32Array(prim.getIndices().getArray()), at = new Float32Array(prim.getAttribute('POSITION').getArray());
    const [out] = MeshoptSimplifier.simplify(idx, at, 3, Math.floor((idx.length * +want) / count() / 3) * 3, error, ['Prune']);
    prim.setIndices(prim.getIndices().clone().setArray(at.length / 3 > 65535 ? out : new Uint16Array(out)));
  }
}
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256], quality: 82 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const url = `assets/models/${id}_lod1.glb`, bytes = await io.writeBinary(doc);
await fs.writeFile(path.join(OUT, '..', url), bytes);
entry.lods = [{ url, tris: count() }];
await fs.writeFile(FILE, JSON.stringify(manifest, null, 1));
console.log(id, entry.tris, '->', count(), 'triangles,', Math.round(bytes.length / 1024), 'KB');
