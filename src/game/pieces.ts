import * as THREE from 'three';

/**
 * Of a model that comes as one mesh, the pieces wanted: each part of it that hangs together (points in one place taken as
 * one) is asked about by its box, and a shape of only those is given back, drawn from the very points it had. Null: none
 * of them, or all.
 */
export function pieces(geo: THREE.BufferGeometry, want: (box: THREE.Box3) => boolean): THREE.BufferGeometry | null {
  const at = geo.getAttribute('position'), idx = geo.index;
  if (!idx) return null;
  const seen = new Map<string, number>(), up = new Int32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    const key = `${Math.round(at.getX(i) * 2e4)},${Math.round(at.getY(i) * 2e4)},${Math.round(at.getZ(i) * 2e4)}`, had = seen.get(key);
    up[i] = had ?? i;
    if (had === undefined) seen.set(key, i);
  }
  const top = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < idx.count; i += 3) for (const j of [1, 2]) up[top(idx.getX(i + j))] = top(idx.getX(i));
  const box = new Map<number, THREE.Box3>(), v = new THREE.Vector3();
  for (let i = 0; i < idx.count; i++) {
    const n = idx.getX(i), t = top(n);
    let b = box.get(t);
    if (!b) box.set(t, (b = new THREE.Box3()));
    b.expandByPoint(v.fromBufferAttribute(at, n));
  }
  const wanted = new Set<number>();
  for (const [t, b] of box) if (want(b)) wanted.add(t);
  if (!wanted.size || wanted.size === box.size) return null;
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) if (wanted.has(top(idx.getX(i)))) keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  const out = new THREE.BufferGeometry();
  for (const n of Object.keys(geo.attributes)) out.setAttribute(n, geo.getAttribute(n));
  out.setIndex(keep);
  const b = (out.boundingBox = new THREE.Box3());
  for (const n of keep) b.expandByPoint(v.fromBufferAttribute(at, n));
  out.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  return out;
}
