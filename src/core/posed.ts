import * as THREE from 'three';

/**
 * Where a bent body's points are, worked out all at once (2026-12-27, a play session timed frame by frame). three asks
 * each point of a body of its bones anew: four matrices multiplied together for every corner of every triangle, and for
 * a ray at the chest, five times over: the dog tag's resting place was found so on every new sort of survivor, half a
 * second in which nothing moved, and a body's bounds the same way, 50 to 100 ms each. The same sums here: each bone's
 * matrix once, each point once, read straight from the shape's arrays. A body is one or two milliseconds.
 */
interface Reader { a: ArrayLike<number>; stride: number; off: number; k: number; low: number }
function reader(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Reader {
  const inter = (at as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (at as THREE.InterleavedBufferAttribute) : null;
  const a = inter ? inter.data.array : (at as THREE.BufferAttribute).array;
  // (a number kept as a whole one of so many bits, as three reads it)
  const most = !at.normalized ? 1 : a instanceof Int16Array ? 32767 : a instanceof Uint16Array ? 65535 : a instanceof Int8Array ? 127 : a instanceof Uint8Array ? 255 : a instanceof Int32Array ? 2147483647 : a instanceof Uint32Array ? 4294967295 : 1;
  return { a, stride: inter ? inter.data.stride : at.itemSize, off: inter ? inter.offset : 0, k: 1 / most, low: at.normalized ? -1 : -Infinity };
}

/** every point of a shape put through one matrix that turns, moves and scales, x y z after one another */
export function pointsThrough(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4): Float64Array {
  const { a, stride, off, k, low } = reader(at), n = at.count, out = new Float64Array(n * 3), e = m.elements;
  for (let i = 0; i < n; i++) {
    const o = i * stride + off, x = Math.max(a[o] * k, low), y = Math.max(a[o + 1] * k, low), z = Math.max(a[o + 2] * k, low);
    out[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  return out;
}

let into = new Float32Array(0), bones = new Float64Array(0);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();

/** whether its points can be had here: not one that changes its shape by targets as well */
export const posable = (m: THREE.Mesh) => !(m.geometry.morphAttributes.position && m.morphTargetInfluences) && !!m.geometry.attributes.position;

/**
 * Every point of a mesh as it stands now, in its own space (`getVertexPosition`, all of them) or, with `world`, in the
 * world. In a buffer used again by the next asking.
 */
export function posedPoints(mesh: THREE.Mesh, world = false): Float32Array {
  const g = mesh.geometry, P = reader(g.attributes.position), n = g.attributes.position.count, sk = mesh as THREE.SkinnedMesh;
  if (into.length < n * 3) into = new Float32Array(n * 3);
  const out = into;
  const last = (sk.isSkinnedMesh ? (world ? _m.multiplyMatrices(mesh.matrixWorld, sk.bindMatrixInverse) : _m.copy(sk.bindMatrixInverse)) : world ? _m.copy(mesh.matrixWorld) : _m.identity()).elements;
  const l0 = last[0], l1 = last[1], l2 = last[2], l4 = last[4], l5 = last[5], l6 = last[6], l8 = last[8], l9 = last[9], l10 = last[10], l12 = last[12], l13 = last[13], l14 = last[14];
  let I: Reader | null = null, W: Reader | null = null;
  if (sk.isSkinnedMesh) {
    I = reader(g.attributes.skinIndex);
    W = reader(g.attributes.skinWeight);
    // (each bone's matrix with the bind's folded in: a point goes through one matrix a bone)
    const s = sk.skeleton, b = new THREE.Matrix4();
    if (bones.length < s.bones.length * 12) bones = new Float64Array(s.bones.length * 12);
    for (let i = 0; i < s.bones.length; i++) {
      const e = b.multiplyMatrices(s.bones[i].matrixWorld, s.boneInverses[i]).multiply(sk.bindMatrix).elements;
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) bones[i * 12 + c * 3 + r] = e[c * 4 + r];
    }
  }
  for (let i = 0; i < n; i++) {
    let o = i * P.stride + P.off;
    let x = Math.max(P.a[o] * P.k, P.low), y = Math.max(P.a[o + 1] * P.k, P.low), z = Math.max(P.a[o + 2] * P.k, P.low);
    if (I && W) {
      let tx = 0, ty = 0, tz = 0;
      const oi = i * I.stride + I.off;
      o = i * W.stride + W.off;
      for (let c = 0; c < 4; c++) {
        const w = W.a[o + c] * W.k;
        if (w === 0) continue;
        const b = I.a[oi + c] * 12;
        tx += w * (bones[b] * x + bones[b + 3] * y + bones[b + 6] * z + bones[b + 9]);
        ty += w * (bones[b + 1] * x + bones[b + 4] * y + bones[b + 7] * z + bones[b + 10]);
        tz += w * (bones[b + 2] * x + bones[b + 5] * y + bones[b + 8] * z + bones[b + 11]);
      }
      x = tx;
      y = ty;
      z = tz;
    }
    out[i * 3] = l0 * x + l4 * y + l8 * z + l12;
    out[i * 3 + 1] = l1 * x + l5 * y + l9 * z + l13;
    out[i * 3 + 2] = l2 * x + l6 * y + l10 * z + l14;
  }
  return out;
}

/** a body's own bounds, as three works them out, from its points had all at once */
export function quickBounds() {
  const P = THREE.SkinnedMesh.prototype, box = P.computeBoundingBox, ball = P.computeBoundingSphere;
  P.computeBoundingBox = function (this: THREE.SkinnedMesh) {
    if (!posable(this)) return box.call(this);
    const p = posedPoints(this), b = (this.boundingBox ??= new THREE.Box3()).makeEmpty();
    for (let i = 0, n = this.geometry.attributes.position.count; i < n; i++) b.expandByPoint(_p.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
  };
  P.computeBoundingSphere = function (this: THREE.SkinnedMesh) {
    if (!posable(this)) return ball.call(this);
    const p = posedPoints(this), s = (this.boundingSphere ??= new THREE.Sphere()).makeEmpty();
    for (let i = 0, n = this.geometry.attributes.position.count; i < n; i++) s.expandByPoint(_p.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
  };
}

/**
 * The nearest point of these on a line going straight along +z at (x, y), for each y asked, no nearer than `from` and no
 * further than `to`: what a ray there would hit, each paint's faces seen from the side it shows. NaN where there is none.
 * Null if one of them is not to be had here (its shape changes by targets, or it has several paints): ask it by a ray.
 */
export function nearestAlongZ(objs: THREE.Object3D[], x: number, ys: number[], from: number, to: number): number[] | null {
  const out = ys.map(() => NaN), lo = Math.min(...ys), hi = Math.max(...ys);
  for (const o of objs) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !posable(m) || Array.isArray(m.material)) return null;
  }
  for (const o of objs) {
    const m = o as THREE.Mesh, side = (m.material as THREE.Material).side, p = posedPoints(m, true), idx = m.geometry.index;
    // (which way round a face seen from its front goes: the other way for a mirrored thing, and for a paint of backs)
    const turn = (side === THREE.BackSide ? -1 : 1) * (m.matrixWorld.determinant() < 0 ? -1 : 1);
    const all = idx ? idx.count : m.geometry.attributes.position.count, range = m.geometry.drawRange;
    const a0 = Math.max(0, range.start), a1 = Math.min(all, range.start + range.count), I = idx?.array;
    for (let t = a0; t + 2 < a1; t += 3) {
      const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
      const ax = p[a] - x, bx = p[b] - x, cx = p[c] - x;
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const ay = p[a + 1], by = p[b + 1], cy = p[c + 1];
      if ((ay > hi && by > hi && cy > hi) || (ay < lo && by < lo && cy < lo)) continue;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area === 0 || (side !== THREE.DoubleSide && area * turn > 0)) continue;
      for (let k = 0; k < ys.length; k++) {
        const y = ys[k], u = (bx * (cy - y) - (by - y) * cx) / area, v = (cx * (ay - y) - (cy - y) * ax) / area, w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = u * p[a + 2] + v * p[b + 2] + w * p[c + 2];
        if (z >= from && z <= to && !(z >= out[k])) out[k] = z;
      }
    }
  }
  return out;
}
