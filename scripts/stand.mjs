// Straightens how somebody stands in a captured clip: node scripts/stand.mjs <moves.glb in> <out> <clip>=<back>,<neck>,<head>,<collar> ...
// The captured idle leans the upper back 14 degrees behind the hips, so everybody stood with their shoulders 6 cm back
// (the owner, 2026-12-27: "why are the hsoulders so far back"). Each part is turned forward, as seen from outside, by the
// degrees given (the back's shared up its three joints); the collar bones forward round the ribs; the arms hang as they
// did, or they would swing out in front with the chest.
import * as THREE from 'three'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [from, to, ...asks] = process.argv.slice(2), doc = await io.read(from), root = doc.getRoot(), D = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), q = (v, a) => new THREE.Quaternion().setFromAxisAngle(v, a * D);
const node = new Map(root.listNodes().map((n) => [n.getName(), n]));
for (const ask of asks) {
  const [name, v] = ask.split('='), [back, neck, head, collar] = v.split(',').map(Number), clip = root.listAnimations().find((a) => a.getName() === name);
  const turn = { spine_01: q(X, back * .35), spine_02: q(X, back * .7), spine_03: q(X, back), neck_01: q(X, neck), Head: q(X, head), clavicle_l: q(Y, -collar).multiply(q(X, back)), clavicle_r: q(Y, collar).multiply(q(X, back)), upperarm_l: q(X, back * .15), upperarm_r: q(X, back * .15) };
  const tracks = new Map(); let T = 0; for (const c of clip.listChannels()) if (c.getTargetPath() === 'rotation') { const s = c.getSampler(), t = [...s.getInput().getArray()], o = t.map((_, i) => new THREE.Quaternion(...s.getOutput().getElement(i, [])).normalize()); T = Math.max(T, t.at(-1)); tracks.set(c.getTargetNode().getName(), { t, o, c }); }
  const own = (n, at) => { const k = tracks.get(n); if (!k) return new THREE.Quaternion(...node.get(n).getRotation()); let i = 0; while (i < k.t.length - 2 && k.t[i + 1] < at) i++; const u = k.t.length > 1 ? Math.min(1, Math.max(0, (at - k.t[i]) / (k.t[i + 1] - k.t[i]))) : 0; return k.o[i].clone().slerp(k.o[Math.min(i + 1, k.o.length - 1)], u); };
  const world = (n, at) => { const p = node.get(n).getParentNode(); return p ? world(p.getName(), at).multiply(own(n, at)) : own(n, at); };
  // (a part not turned here is carried by the one it hangs on)
  const turned = (n, at) => { if (turn[n]) return turn[n].clone().multiply(world(n, at)); const p = node.get(n).getParentNode(); return p ? turned(p.getName(), at).multiply(own(n, at)) : own(n, at); };
  const made = Object.keys(turn).map((n) => { const k = tracks.get(n), times = [...new Set([...(k?.t ?? []), ...Array.from({ length: Math.ceil(T / .25) + 1 }, (_, i) => Math.min(T, i * .25))].map((x) => +x.toFixed(4)))].sort((a, b) => a - b), p = node.get(n).getParentNode().getName(); let last = null; const out = times.flatMap((t) => { const r = turned(p, t).invert().multiply(turned(n, t)).normalize(); if (last && last.dot(r) < 0) r.set(-r.x, -r.y, -r.z, -r.w); last = r.clone(); return r.toArray().map((x) => Math.round(x * 32767)); }); return { n, times, out }; });
  const buf = root.listBuffers()[0]; for (const { n, times, out } of made) { const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buf)).setOutput(doc.createAccessor().setType('VEC4').setNormalized(true).setArray(new Int16Array(out)).setBuffer(buf)); clip.addSampler(s); const k = tracks.get(n); if (k) k.c.setSampler(s); else clip.addChannel(doc.createAnimationChannel().setTargetNode(node.get(n)).setTargetPath('rotation').setSampler(s)); }
  console.log(name, 'stands: back', back, 'neck', neck, 'head', head, 'collar', collar);
}
for (const a of root.listAnimations()) for (const s of a.listSamplers()) if (!a.listChannels().some((c) => c.getSampler() === s)) { a.removeSampler(s); s.dispose(); }
for (const a of root.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
await io.write(to, doc);
