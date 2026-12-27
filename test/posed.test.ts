// A body's points worked out all at once (src/core/posed.ts) are where three has them one at a time: its bounds, and what a ray at the chest meets.
import * as THREE from 'three';
import { nearestAlongZ, posedPoints, quickBounds } from '../src/core/posed';
let bad = 0;
const ok = (is: boolean, what: string) => { if (!is) bad++; console.log(`${is ? 'ok  ' : 'BAD '} ${what}`); };
let s = 7;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
const body = (side: THREE.Side, mirrored = false) => {
  const g = new THREE.SphereGeometry(0.3, 24, 18), n = g.attributes.position.count, P = g.attributes.position;
  const q = new Int16Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n * 3; i++) q[i] = Math.round((P.array[i] as number) * 32767);
  for (let i = 0; i < n; i++) { const w = Math.floor(rnd() * 256); si.set([i % 3, (i + 1) % 3, 0, 0], i * 4); sw.set([w, 255 - w, 0, 0], i * 4); }
  g.setAttribute('position', new THREE.BufferAttribute(q, 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  const bones = [0, 1, 2].map((i) => { const b = new THREE.Bone(); b.position.set(0, i * 0.05, 0); return b; });
  bones[0].add(bones[1]); bones[1].add(bones[2]);
  const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ side })), root = new THREE.Group();
  root.position.set(0.02, 1.2, 0.05); root.rotation.y = 0.4; root.scale.set(mirrored ? -1.1 : 1.1, 1.1, 1.1);
  root.add(bones[0], m); root.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton(bones));
  bones[1].rotation.x = 0.3; bones[2].rotation.z = -0.4; root.updateMatrixWorld(true);
  return m;
};
for (const [side, mirrored] of [[THREE.FrontSide, false], [THREE.DoubleSide, false], [THREE.BackSide, false], [THREE.FrontSide, true]] as [THREE.Side, boolean][]) {
  const m = body(side, mirrored), v = new THREE.Vector3(), n = m.geometry.attributes.position.count;
  let off = 0;
  const own = posedPoints(m).slice(0, n * 3);
  for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); off = Math.max(off, Math.abs(v.x - own[i * 3]), Math.abs(v.y - own[i * 3 + 1]), Math.abs(v.z - own[i * 3 + 2])); }
  ok(off < 1e-5, `points, side ${side}: at most ${off.toExponential(1)} m apart`);
  const ys = [1.0, 1.1, 1.2, 1.3, 1.36, 3], got = nearestAlongZ([m], 0, ys, -1, 1)!, ray = new THREE.Raycaster();
  const want = ys.map((y) => { ray.set(new THREE.Vector3(0, y, -1), new THREE.Vector3(0, 0, 1)); ray.far = 2; return ray.intersectObjects([m], false)[0]?.point.z ?? NaN; });
  ok(want.some((w) => !Number.isNaN(w)) && want.every((w, i) => (Number.isNaN(w) ? Number.isNaN(got[i]) : Math.abs(w - got[i]) < 1e-5)), `ray, side ${side}${mirrored ? ' mirrored' : ''}: ${want.map((w) => w.toFixed(4))} | ${got.map((w) => w.toFixed(4))}`);
  const a = body(side, mirrored), b = body(side, mirrored);
  a.computeBoundingBox(); a.computeBoundingSphere();
  const was = [THREE.SkinnedMesh.prototype.computeBoundingBox, THREE.SkinnedMesh.prototype.computeBoundingSphere] as const;
  quickBounds();
  s = 7; b.geometry = a.geometry; b.computeBoundingBox(); b.computeBoundingSphere();
  [THREE.SkinnedMesh.prototype.computeBoundingBox, THREE.SkinnedMesh.prototype.computeBoundingSphere] = was;
  ok(a.boundingBox!.min.distanceTo(b.boundingBox!.min) < 1e-5 && Math.abs(a.boundingSphere!.radius - b.boundingSphere!.radius) < 1e-5, 'bounds');
}
process.exit(bad ? 1 : 0);
