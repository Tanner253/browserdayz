// The walls' box (src/world/box-geo.ts) is the one three made, moved, painted and set in place, to the last bit.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boxGeo } from '../src/world/box-geo';

function asItWas(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, frame: THREE.Matrix4) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    uv.setXY(i, (nx > 0.5 && ny <= 0.5 ? z : x) / tile, (ny > 0.5 ? z : y) / tile);
  }
  return g.applyMatrix4(frame);
}
let seed = 7;
const rnd = (a: number, b: number) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
let off = 0, n = 0;
for (let k = 0; k < 4000; k++) {
  const x = rnd(-9, 9), y = rnd(-3, 9), z = rnd(-9, 9), a = [x, x + rnd(0.004, 6), y, y + rnd(0.004, 3), z, z + rnd(0.004, 6), rnd(0.5, 3)] as const;
  const M = new THREE.Matrix4().compose(new THREE.Vector3(rnd(-1500, 1500), rnd(0, 200), rnd(-1500, 1500)), new THREE.Quaternion().setFromEuler(new THREE.Euler(k % 3 ? 0 : rnd(-1, 1), rnd(-3, 3), k % 5 ? 0 : rnd(-1, 1))), new THREE.Vector3(1, 1, 1));
  const was = asItWas(...a, M), is = boxGeo(...a, M);
  assert.deepEqual([...is.index!.array], [...was.index!.array]);
  for (const at of ['position', 'normal', 'uv']) {
    const p = was.getAttribute(at).array, q = is.getAttribute(at).array;
    assert.equal(q.length, p.length);
    for (let i = 0; i < p.length; i++) n++, p[i] !== q[i] && off++;
  }
}
assert.equal(off, 0, `${off} of ${n} numbers are not what they were`);
console.log(`ok: ${n} numbers of 4000 boxes, every one as it was`);
