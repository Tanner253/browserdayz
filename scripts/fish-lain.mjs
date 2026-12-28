// A caught fish lying down (2026-12-27). Both came upright and stiff, their fins spread as they swim: laid on its side, one
// stood on the tip of its lower fin with its tail in the air. So the fin under it is pressed flat against it, the one on
// top droops, and its tail hangs down to the ground, as a dead one's does.
//   node scripts/fish-lain.mjs          then   node scripts/packs.mjs fish_carp fish_mackerel --force

import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const DIR = path.join(process.env.ASSETS_SRC ?? path.resolve('assets-src'), 'incoming/higgsfield/fishing');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

// (a metre long as they come, nose at z 0.5, tail at -0.5; -x is the side it will lie on, and its body is 0.09 thick there)
const SIDE = -0.088;
for (const name of ['carp', 'mackerel']) {
  const doc = await io.read(path.join(DIR, `${name}.glb`)), P = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION');
  let low = 0;
  for (let k = 0; k < P.getCount(); k++) {
    const v = P.getElement(k, []);
    if (v[0] < SIDE) v[0] = SIDE + (v[0] - SIDE) * 0.08;
    if (v[0] > 0.094) v[0] = 0.094 + (v[0] - 0.094) * 0.3;
    v[0] -= 0.078 * Math.min(1, Math.max(0, -v[2] / 0.5)) ** 2;
    low = Math.min(low, v[0]);
    P.setElement(k, v);
  }
  await io.write(path.join(DIR, `${name}_lain.glb`), doc);
  console.log(`${name}_lain.glb: lies on ${low.toFixed(3)}`);
}
