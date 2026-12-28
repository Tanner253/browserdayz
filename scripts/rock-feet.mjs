// node scripts/rock-feet.mjs <model id ...>: a boulder's outline where it comes out of the ground, for FEET in
// server/replan.ts (the server has no models, and a boulder is no oval: taken for one, 15 places in a hundred that were
// inside it were called clear). Of the copy the game makes solid (its far one), all that is above the third of it that
// is in the ground (SEAT.rock, src/world/seat.ts), seen from above: the hull of it, x and z in metres at its own size, from the
// middle of its box, which is where the game stands a model (groundParts, src/core/gltf-utils.ts).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), models = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8')).models;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const id of process.argv.slice(2)) {
  const m = models[id], doc = await io.read(path.join(ROOT, 'public', m.lods?.[0]?.url ?? m.url)), all = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(), M = node.getWorldMatrix();
    for (const prim of mesh?.listPrimitives() ?? []) {
      const at = prim.getAttribute('POSITION'), p = [0, 0, 0];
      for (let i = 0; i < at.getCount(); i++) {
        at.getElement(i, p);
        all.push([0, 1, 2].map((r) => M[r] * p[0] + M[4 + r] * p[1] + M[8 + r] * p[2] + M[12 + r]));
      }
    }
  }
  const lo = [0, 1, 2].map((r) => all.reduce((l, p) => Math.min(l, p[r]), Infinity)), hi = [0, 1, 2].map((r) => all.reduce((l, p) => Math.max(l, p[r]), -Infinity));
  const pts = all.filter((p) => p[1] - lo[1] > (hi[1] - lo[1]) / 3).map((p) => [p[0] - (lo[0] + hi[0]) / 2, p[2] - (lo[2] + hi[2]) / 2]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  let hull = [...half(pts), ...half(pts.slice().reverse())];
  // (corners that stand out by less than three centimetres are left out)
  for (let gone = true; gone && hull.length > 6; ) {
    const out = hull.map((p, i) => { const a = hull.at(i - 1), b = hull[(i + 1) % hull.length]; return Math.abs(turn(a, p, b)) / Math.hypot(b[0] - a[0], b[1] - a[1]); });
    const k = out.indexOf(Math.min(...out));
    gone = out[k] < 0.03;
    if (gone) hull.splice(k, 1);
  }
  console.log(`  ${id}: [${hull.map(([x, z]) => `[${+x.toFixed(2)}, ${+z.toFixed(2)}]`).join(', ')}],`);
}
