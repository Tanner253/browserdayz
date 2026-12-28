// Gives captured arms a living elbow: node scripts/elbows.mjs <in.glb> <out.glb> [clip...] (every clip when none is named)
// The captured standing, half the walk and the drink hold an elbow locked, even past straight: 4 degrees the wrong way,
// so a sleeve broke forward at the elbow (the owner, 2026-12-28, over a drawing of it: "looks like the lbows are
// backwards"). A hanging arm is bent some 15 degrees. What is bent less than FREE is brought up smoothly to between
// LEAST and FREE about the elbow's own hinge, and the upper arm is turned back by as much as keeps the hand on its line.
import * as THREE from 'three'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const LEAST = 15, FREE = 34, LOW = -6, D = Math.PI / 180;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [from, to, ...only] = process.argv.slice(2), doc = await io.read(from), root = doc.getRoot(), node = new Map(root.listNodes().map((n) => [n.getName(), n])), buf = root.listBuffers()[0];
const rest = (n) => { const m = new THREE.Matrix4().fromArray(node.get(n).getWorldMatrix()), p = new THREE.Vector3(), q = new THREE.Quaternion(); m.decompose(p, q, new THREE.Vector3()); return { p, q }; };
// (the hinge, in the upper arm's own space: square to the arm and to the way its elbow points as the skeleton rests)
const arms = ['l', 'r'].map((s) => { const [a, b, c] = [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], A = rest(a), B = rest(b), C = rest(c), u = B.p.clone().sub(A.p), f = C.p.clone().sub(B.p), h = u.clone().cross(f).normalize(); return { a, b, hinge: h.applyQuaternion(A.q.clone().invert()), up: new THREE.Vector3(...node.get(b).getTranslation()), fore: new THREE.Vector3(...node.get(c).getTranslation()) }; });
let done = 0;
for (const clip of root.listAnimations()) {
  if (only.length && !only.includes(clip.getName())) continue;
  const track = (n) => clip.listChannels().find((c) => c.getTargetNode() === node.get(n) && c.getTargetPath() === 'rotation'), keys = (n) => { const c = track(n); if (!c) return null; const t = [...c.getSampler().getInput().getArray()]; return { t, q: t.map((_, i) => new THREE.Quaternion(...c.getSampler().getOutput().getElement(i, [])).normalize()) }; };
  const own = (n, k, at) => { if (!k) return new THREE.Quaternion(...node.get(n).getRotation()); let i = 0; while (i < k.t.length - 2 && k.t[i + 1] < at) i++; return k.q[i].clone().slerp(k.q[Math.min(i + 1, k.t.length - 1)], k.t.length > 1 ? Math.min(1, Math.max(0, (at - k.t[i]) / (k.t[i + 1] - k.t[i]))) : 0); };
  for (const arm of arms) {
    const ka = keys(arm.a), kb = keys(arm.b), all = root.listAnimations().length && Math.max(0, ...clip.listSamplers().map((s) => s.getInput().getArray().at(-1))), times = [...new Set([...(ka?.t ?? [0]), ...(kb?.t ?? [0]), all].map((x) => +x.toFixed(4)))].sort((x, y) => x - y), qa = [], qb = []; let worst = 0;
    for (const at of times) {
      const a = own(arm.a, ka, at), b = own(arm.b, kb, at), u = arm.up.clone().normalize(), f = arm.fore.clone().applyQuaternion(b).normalize(), flat = f.clone().addScaledVector(arm.hinge, -f.dot(arm.hinge)), bend = Math.atan2(u.clone().cross(flat).dot(arm.hinge), u.dot(flat)) / D;
      const want = bend >= FREE ? bend : LEAST + (FREE - LEAST) * Math.max(0, (bend - LOW) / (FREE - LOW)), more = (want - bend) * D; worst = Math.max(worst, want - bend);
      if (more > 1e-4) { const was = arm.up.clone().add(arm.fore.clone().applyQuaternion(b)); b.premultiply(new THREE.Quaternion().setFromAxisAngle(arm.hinge, more)); const now = arm.up.clone().add(arm.fore.clone().applyQuaternion(b)); a.multiply(new THREE.Quaternion().setFromUnitVectors(now.normalize(), was.normalize())); }
      qa.push(a); qb.push(b);
    }
    if (worst < .5) continue; done++; console.log(clip.getName(), arm.b, 'bent by up to', worst.toFixed(0));
    for (const [n, q] of [[arm.a, qa], [arm.b, qb]]) { for (let i = 1; i < q.length; i++) if (q[i].dot(q[i - 1]) < 0) q[i].set(-q[i].x, -q[i].y, -q[i].z, -q[i].w); const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buf)).setOutput(doc.createAccessor().setType('VEC4').setArray(new Float32Array(q.flatMap((v) => v.toArray()))).setBuffer(buf)); clip.addSampler(s); const c = track(n); if (c) c.setSampler(s); else clip.addChannel(doc.createAnimationChannel().setTargetNode(node.get(n)).setTargetPath('rotation').setSampler(s)); }
  }
}
for (const a of root.listAnimations()) for (const s of a.listSamplers()) if (!a.listChannels().some((c) => c.getSampler() === s)) { a.removeSampler(s); s.dispose(); }
for (const a of root.listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
await io.write(to, doc); console.log(done, 'arms mended');
