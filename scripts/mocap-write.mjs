// A file of movements written from a body they were laid on: the skeleton and the movements, nothing of the body.
// (scripts/mocap.mjs the survivors', scripts/mocap-infected.mjs the infected's.)
import { cloneDocument, prune, resample } from '@gltf-transform/functions';
import { io } from './mocap-carry.mjs';

/** the movements of `doc` whose names `keep` says yes to, to `file` */
export async function writeMoves(doc, keep, file) {
  const out = cloneDocument(doc), r = out.getRoot();
  // (an animation let go of takes its channels and samplers with it, or what they hold is written all the same)
  for (const a of r.listAnimations()) {
    if (keep(a.getName())) continue;
    for (const c of a.listChannels()) c.dispose();
    for (const x of a.listSamplers()) x.dispose();
    a.dispose();
  }
  for (const n of r.listNodes()) {
    n.setMesh(null);
    n.setSkin(null);
  }
  for (const m of r.listMeshes()) m.dispose();
  for (const s of r.listSkins()) s.dispose();
  for (const t of r.listTextures()) t.dispose();
  for (const m of r.listMaterials()) m.dispose();
  // (keys a straight line between their neighbours would give are left out, and every turn is kept in 16 bits, as
  // glTF lets a turn be: the movements in half the bytes, none of it to be seen)
  await out.transform(resample({ tolerance: 2e-3 }), prune({ keepLeaves: true }));
  for (const a of r.listAnimations()) for (const c of a.listChannels()) {
    if (c.getTargetPath() !== 'rotation') continue;
    const acc = c.getSampler().getOutput(), v = acc.getArray();
    if (!(v instanceof Float32Array)) continue;
    acc.setArray(Int16Array.from(v, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))).setNormalized(true);
  }
  // (the relaxed hand is the same in every movement: one key, one accessor a finger joint, shared by all of them)
  const one = out.createAccessor().setType('SCALAR').setArray(new Float32Array([0])), held = new Map();
  for (const a of r.listAnimations()) for (const c of a.listChannels()) {
    const n = c.getTargetNode(), s = c.getSampler();
    if (c.getTargetPath() !== 'rotation' || !/^(thumb|index|middle|ring|pinky)_/.test(n.getName())) continue;
    if (!held.has(n)) held.set(n, out.createAccessor().setType('VEC4').setArray(s.getOutput().getArray().slice(0, 4)).setNormalized(s.getOutput().getNormalized()));
    s.setInput(one).setOutput(held.get(n)).setInterpolation('STEP');
  }
  // (no meshopt: it packs meshes, and laid over movements it gave back their 32 bits)
  await out.transform(prune({ keepLeaves: true }));
  for (const e of r.listExtensionsUsed()) e.dispose();
  await io.write(file, out);
}
