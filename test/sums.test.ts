// The quick sums over a shape's points (src/core/sums.ts) come out as three's own do, to the last bit.
import * as THREE from 'three';

const P = { box: THREE.Box3.prototype.setFromBufferAttribute, ball: THREE.BufferGeometry.prototype.computeBoundingSphere, four: THREE.BufferAttribute.prototype.applyMatrix4, face: THREE.BufferAttribute.prototype.applyNormalMatrix, dir: THREE.BufferAttribute.prototype.transformDirection };
await import('../src/core/sums');
const Q = { box: THREE.Box3.prototype.setFromBufferAttribute, ball: THREE.BufferGeometry.prototype.computeBoundingSphere, four: THREE.BufferAttribute.prototype.applyMatrix4, face: THREE.BufferAttribute.prototype.applyNormalMatrix, dir: THREE.BufferAttribute.prototype.transformDirection };
const use = (w: typeof P) => {
  THREE.Box3.prototype.setFromBufferAttribute = w.box;
  THREE.BufferGeometry.prototype.computeBoundingSphere = w.ball;
  THREE.BufferAttribute.prototype.applyMatrix4 = w.four;
  THREE.BufferAttribute.prototype.applyNormalMatrix = w.face;
  THREE.BufferAttribute.prototype.transformDirection = w.dir;
};
let seed = 7, bad = 0;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = 5000;
const kinds: Record<string, () => THREE.BufferAttribute | THREE.InterleavedBufferAttribute> = {
  float: () => new THREE.BufferAttribute(Float32Array.from({ length: N * 3 }, (_, i) => (i % 97 ? (rnd() - 0.5) * 60 : 0)), 3),
  four: () => new THREE.BufferAttribute(Float32Array.from({ length: N * 4 }, () => rnd() - 0.5), 4),
  short: () => new THREE.BufferAttribute(Int16Array.from({ length: N * 3 }, () => rnd() * 65535 - 32768), 3, true),
  byte: () => new THREE.BufferAttribute(Int8Array.from({ length: N * 3 }, () => rnd() * 255 - 128), 3, true),
  whole: () => new THREE.BufferAttribute(Uint16Array.from({ length: N * 3 }, () => rnd() * 65535), 3, true),
  laced: () => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(Int16Array.from({ length: N * 4 }, () => rnd() * 65535 - 32768), 4), 3, 0, true),
  half: () => new THREE.Float16BufferAttribute(Uint16Array.from({ length: N * 3 }, () => THREE.DataUtils.toHalfFloat(rnd() * 40 - 20)), 3),
};
const mats = [new THREE.Matrix4().makeTranslation(1.37, -20.1, 0.003), new THREE.Matrix4().compose(new THREE.Vector3(3, 2, 1), new THREE.Quaternion(0.1, 0.7, -0.2, 0.67).normalize(), new THREE.Vector3(0.013, 1.7, -2.2)), new THREE.Matrix4()];
const all = (w: typeof P, make: () => THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4, s: number) => {
  seed = s;
  use(w);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', make());
  if (make === kinds.float) {
    g.setAttribute('normal', kinds.float());
    g.setAttribute('tangent', kinds.four());
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const say = () => [...g.boundingBox!.min.toArray(), ...g.boundingBox!.max.toArray(), ...g.boundingSphere!.center.toArray(), g.boundingSphere!.radius];
  const out = say();
  if (make === kinds.float) g.applyMatrix4(m);
  out.push(...say());
  for (const a of Object.values(g.attributes)) out.push(...((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? [] : Array.from(a.array)));
  return out;
};
for (const [name, make] of Object.entries(kinds)) for (const [k, m] of mats.entries()) {
  const a = all(P, make, m, 11 + k), b = all(Q, make, m, 11 + k), same = a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  if (!same) bad++;
  if (!same || !k) console.log(same ? 'ok  ' : 'BAD ', name, a.length, 'numbers');
}
const big = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(900000).map(() => Math.random()), 3));
for (const [name, w] of [['three', P], ['ours', Q]] as const) {
  use(w);
  const t = performance.now();
  for (let i = 0; i < 5; i++) big.applyMatrix4(mats[1]), big.computeBoundingBox(), big.computeBoundingSphere();
  console.log(`     ${name}: ${((performance.now() - t) / 5).toFixed(1)} ms for 300 000 points moved and measured`);
}
if (bad) process.exit(1);
