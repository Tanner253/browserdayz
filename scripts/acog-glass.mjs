// The ACOG's two panes of glass given a stuff of their own (2026-12-27): it came as one shape with one see-through
// paint, its panes a pale grey in it, and drawn solid as the rest of it must be they were two milky discs. Parted here
// by where they are (the eyepiece) and by how see-through they were painted (the objective), and named a lens, which the
// game draws as coated glass (src/game/gun-look.ts).
//   node scripts/acog-glass.mjs      models/acog_scope -> incoming/acog/acog.glb; then packs.mjs acog_sight, lods, lean, lean-ktx
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const SRC = process.env.ASSETS_SRC ?? path.resolve('assets-src'), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(path.join(SRC, 'models/acog_scope/scene.gltf')), node = doc.getRoot().listNodes().find((n) => n.getMesh()), mesh = node.getMesh(), [p] = mesh.listPrimitives(), M = node.getWorldMatrix();
const { data, info } = await sharp(Buffer.from(p.getMaterial().getBaseColorTexture().getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), body = [], glass = [];
const at = (i) => { const v = pos.getElement(i, []); return [0, 1, 2].map((k) => M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k]); };
for (let t = 0; t < I.length; t += 3) {
  const tri = [I[t], I[t + 1], I[t + 2]], c = tri.map(at), w = tri.map((i) => uv.getElement(i, [])), mid = [0, 1].map((k) => (((w[0][k] + w[1][k] + w[2][k]) / 3) % 1 + 1) % 1);
  const clear = data[(Math.floor(mid[1] * info.height) * info.width + Math.floor(mid[0] * info.width)) * 4 + 3];
  // (the eyepiece's panes, a flat one and a domed one outside it: 23 mm across, 4 cm up, within the tube's rim, which is at +x as it comes)
  const eye = c.every((v) => v[0] > 0.0655 && Math.hypot(v[1] - 0.0401, v[2] - 0.0001) < 0.01165);
  (eye || (clear > 200 && clear < 240) ? glass : body).push(...tri);
}
const buffer = doc.getRoot().listBuffers()[0], index = (list) => doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)).setBuffer(buffer);
const pane = p.clone().setIndices(index(glass)).setMaterial(doc.createMaterial('acog_lens').setBaseColorFactor([0.012, 0.016, 0.024, 1]).setRoughnessFactor(0.08).setMetallicFactor(0));
p.setIndices(index(body));
mesh.addPrimitive(pane);
await fs.mkdir(path.join(SRC, 'incoming/acog'), { recursive: true });
await io.write(path.join(SRC, 'incoming/acog/acog.glb'), doc);
// (its licence goes with it: the pack step reads whose it is there)
await fs.copyFile(path.join(SRC, 'models/acog_scope/license.txt'), path.join(SRC, 'incoming/acog/license.txt'));
console.log(body.length / 3, 'triangles of body,', glass.length / 3, 'of glass');
