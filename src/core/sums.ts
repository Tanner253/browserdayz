// Three's own sums over a shape's points (its box, its ball, the whole of it moved), done straight on the numbers the points are
// kept in. Three asks for each point's x, y and z by a call of its own, into a vector and out again: of the 1.3 s the stones,
// wrecks and furniture took to be stood behind the menu, a second was that (2026-12-28). The same sums in the same order: every
// number comes out the same to its last bit, which the walls the server holds need (test/sums.test.ts).

import * as THREE from 'three';

type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
interface Laid { src: ArrayLike<number>; step: number; at: number; by: number; signed: boolean }
const plainX = THREE.BufferAttribute.prototype.getX;

/** where the points of an attribute lie, and by what each number is divided; null where it is kept in some way not known here */
function laid(a: Attr): Laid | null {
  const lace = a as THREE.InterleavedBufferAttribute, inter = lace.isInterleavedBufferAttribute === true;
  if (a.itemSize < 3 || (!inter && (a as THREE.BufferAttribute).getX !== plainX)) return null;
  const src = (inter ? lace.data?.array : (a as THREE.BufferAttribute).array) as ArrayLike<number> | undefined;
  if (!src) return null;
  const by = !a.normalized ? 1 : src instanceof Int16Array ? 32767 : src instanceof Uint16Array ? 65535 : src instanceof Int8Array ? 127 : src instanceof Uint8Array ? 255 : 0;
  if (!by) return null;
  return { src, step: inter ? lace.data.stride : a.itemSize, at: inter ? lace.offset : 0, by, signed: by === 32767 || by === 127 };
}

const boxOf = THREE.Box3.prototype.setFromBufferAttribute;
THREE.Box3.prototype.setFromBufferAttribute = function (this: THREE.Box3, a: Attr) {
  const l = laid(a);
  if (!l) return boxOf.call(this, a as THREE.BufferAttribute);
  const { src, step, at, by, signed } = l, n = a.count;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0, o = at; i < n; i++, o += step) {
    const x = src[o], y = src[o + 1], z = src[o + 2];
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
    z1 = Math.max(z1, z);
  }
  // (kept as whole numbers, the smallest of them is the smallest of what they stand for: divided once, at the end)
  if (by !== 1 && n) {
    const say = (v: number) => (signed ? Math.max(v / by, -1) : v / by);
    [x0, y0, z0, x1, y1, z1] = [say(x0), say(y0), say(z0), say(x1), say(y1), say(z1)];
  }
  this.min.set(x0, y0, z0);
  this.max.set(x1, y1, z1);
  return this;
};

const _box = new THREE.Box3();
const ballOf = THREE.BufferGeometry.prototype.computeBoundingSphere;
THREE.BufferGeometry.prototype.computeBoundingSphere = function (this: THREE.BufferGeometry) {
  const a = this.attributes.position as Attr | undefined, l = a && !this.morphAttributes.position && a.count ? laid(a) : null;
  if (!a || !l) return ballOf.call(this);
  const ball = (this.boundingSphere ??= new THREE.Sphere()), { src, step, at, by, signed } = l;
  _box.setFromBufferAttribute(a as THREE.BufferAttribute).getCenter(ball.center);
  const { x: cx, y: cy, z: cz } = ball.center;
  let far = 0;
  for (let i = 0, n = a.count, o = at; i < n; i++, o += step) {
    let x = src[o], y = src[o + 1], z = src[o + 2];
    if (by !== 1) {
      x /= by;
      y /= by;
      z /= by;
      if (signed) {
        x = Math.max(x, -1);
        y = Math.max(y, -1);
        z = Math.max(z, -1);
      }
    }
    const dx = cx - x, dy = cy - y, dz = cz - z;
    far = Math.max(far, dx * dx + dy * dy + dz * dz);
  }
  ball.radius = Math.sqrt(far);
  // (points that are no numbers: three says so, and in its own words)
  if (Number.isNaN(ball.radius)) ballOf.call(this);
};

const plain = (a: THREE.BufferAttribute) => a.array instanceof Float32Array && !a.normalized && a.itemSize >= 3 && a.getX === plainX;

const moved = THREE.BufferAttribute.prototype.applyMatrix4;
THREE.BufferAttribute.prototype.applyMatrix4 = function (this: THREE.BufferAttribute, m: THREE.Matrix4) {
  if (!plain(this)) return moved.call(this, m);
  const p = this.array as Float32Array, step = this.itemSize, e = m.elements;
  const [e0, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e13, e14, e15] = e;
  for (let i = 0, n = this.count, o = 0; i < n; i++, o += step) {
    const x = p[o], y = p[o + 1], z = p[o + 2], w = 1 / (e3 * x + e7 * y + e11 * z + e15);
    p[o] = (e0 * x + e4 * y + e8 * z + e12) * w;
    p[o + 1] = (e1 * x + e5 * y + e9 * z + e13) * w;
    p[o + 2] = (e2 * x + e6 * y + e10 * z + e14) * w;
  }
  return this;
};

/** each point's three numbers turned by nine, and brought to length one */
function turned(a: THREE.BufferAttribute, r0: number, r1: number, r2: number, r3: number, r4: number, r5: number, r6: number, r7: number, r8: number) {
  const p = a.array as Float32Array, step = a.itemSize;
  for (let i = 0, n = a.count, o = 0; i < n; i++, o += step) {
    const x = p[o], y = p[o + 1], z = p[o + 2];
    const tx = r0 * x + r3 * y + r6 * z, ty = r1 * x + r4 * y + r7 * z, tz = r2 * x + r5 * y + r8 * z;
    const by = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1);
    p[o] = tx * by;
    p[o + 1] = ty * by;
    p[o + 2] = tz * by;
  }
  return a;
}

const faced = THREE.BufferAttribute.prototype.applyNormalMatrix;
THREE.BufferAttribute.prototype.applyNormalMatrix = function (this: THREE.BufferAttribute, m: THREE.Matrix3) {
  if (!plain(this)) return faced.call(this, m);
  const e = m.elements;
  return turned(this, e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8]) as THREE.BufferAttribute;
};

const pointed = THREE.BufferAttribute.prototype.transformDirection;
THREE.BufferAttribute.prototype.transformDirection = function (this: THREE.BufferAttribute, m: THREE.Matrix4) {
  if (!plain(this)) return pointed.call(this, m);
  const e = m.elements;
  return turned(this, e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]) as THREE.BufferAttribute;
};
