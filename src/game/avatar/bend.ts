// A vest is one stiff piece hung on the upper back, and a body is not: shouldering a rifle turns the chest a quarter of the
// way out of line with the belly, and the whole rig went with it, its pouches swung out before the waist and a strap
// standing over the shoulder (the owner, 2026-12-28: "the body armor on the attacker doesnt look very good here"). The
// model stays as it came and lies where GEAR lays it on a body at rest; what is new is that its lower part keeps to the
// small of the back, its upper to the chest and its straps, in part, to the collar bones.
import * as THREE from 'three';

type Rest = Map<string, { bone: THREE.Object3D; inv: THREE.Matrix4 }>;
const BONES = ['spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'];
const step = THREE.MathUtils.smoothstep;
/** the shapes with their shares of each bone, once for each shape and thing worn */
const made = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
const v = new THREE.Vector3(), m = new THREE.Matrix4();

/** @param to from the shape's own measure to the body at rest: x to its right, y up, metres */
function shared(id: string, geo: THREE.BufferGeometry, to: THREE.Matrix4): THREE.BufferGeometry {
  const of = made.get(geo) ?? new Map<string, THREE.BufferGeometry>();
  made.set(geo, of);
  const had = of.get(id);
  if (had) return had;
  const g = new THREE.BufferGeometry(), P = geo.getAttribute('position'), n = P.count;
  for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
  g.setIndex(geo.index);
  for (const p of geo.groups) g.addGroup(p.start, p.count, p.materialIndex);
  const bones = new Uint8Array(n * 4), share = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(to);
    const low = 1 - step(v.y, 1.06, 1.34), collar = 0.55 * step(v.y, 1.3, 1.44) * step(Math.abs(v.x), 0.02, 0.09);
    for (let k = 0; k < 4; k++) bones[i * 4 + k] = k;
    share.set([low, 1 - low - collar, v.x < 0 ? collar : 0, v.x < 0 ? 0 : collar], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4));
  // (its reach, a third over: it bends out of its own)
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  g.boundingSphere = geo.boundingSphere!.clone();
  g.boundingSphere.radius *= 1.3;
  of.set(id, g);
  return g;
}

/** Its pieces made to bend with the back. `holder` carries them on the chest; called once it is hung and placed. */
export function bend(id: string, holder: THREE.Object3D, rest: Rest): void {
  const bones = BONES.map((b) => rest.get(b));
  if (bones.some((b) => !b)) return;
  const skeleton = new THREE.Skeleton(bones.map((b) => b!.bone as THREE.Bone), bones.map((b) => b!.inv));
  const stiff: THREE.Mesh[] = [];
  holder.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) stiff.push(o as THREE.Mesh);
  });
  holder.updateMatrixWorld(true);
  const chest = rest.get('spine_03')!, home = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  for (const o of stiff) {
    const local = new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld);
    // (the holder's matrix is the chest's inverse at rest and the placing: the inverse taken off again leaves the placing)
    m.copy(chest.inv).invert().multiply(holder.matrix).multiply(local);
    const s = new THREE.SkinnedMesh(shared(id, o.geometry, m), o.material);
    s.name = o.name;
    s.userData = { ...o.userData, bendAt: local };
    s.layers.mask = o.layers.mask;
    s.castShadow = o.castShadow;
    s.receiveShadow = o.receiveShadow;
    s.renderOrder = o.renderOrder;
    s.visible = o.visible;
    s.position.copy(o.position);
    s.quaternion.copy(o.quaternion);
    s.scale.copy(o.scale);
    s.matrixAutoUpdate = o.matrixAutoUpdate;
    s.matrix.copy(o.matrix);
    s.boundingSphere = s.geometry.boundingSphere!;
    s.bind(skeleton, m.clone());
    const p = o.parent!, at = p.children.indexOf(o);
    for (const c of [...o.children]) s.add(c);
    p.add(s);
    p.children.splice(at, 1, p.children.pop()!);
    o.parent = null;
  }
}

/** The thing put otherwise on the body (more or less worn under it): what it bends from said again. */
export function rebend(holder: THREE.Object3D, chestInv: THREE.Matrix4): void {
  holder.traverse((o) => {
    const at = o.userData.bendAt as THREE.Matrix4 | undefined, s = o as THREE.SkinnedMesh;
    if (at && s.isSkinnedMesh) s.bindMatrix.copy(chestInv).invert().multiply(holder.matrix).multiply(at);
  });
}
