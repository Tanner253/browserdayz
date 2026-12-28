// What was in the hands of somebody going down (the owner, 2026-12-27: "nothing robotic"). A gun was gone out of them on
// the frame they died. Now it goes on in the right hand while the hand still has it, is let go of as the body gives, and
// drops: turning as it was turned, down on whichever end is lowest, over onto its side, and lies there until the body is
// the server's to be searched, which has it.

import * as THREE from 'three';
import { settle, type Avatar } from '../avatar';

const D = {
  /** how long the hand still has it, seconds */
  has: 0.13,
  /** thrown a little out to its own side, clear of the body coming down, m/s; the fastest it is let go of at, and upward, m/s, and radians a second */
  out: 0.7, fast: 2.2, up: 0.4, turning: 4,
  fall: 13.2,
  /** how quickly it goes over onto its side once an end of it is down, and is stopped by the ground, a second */
  over: 11, rubs: 9,
};

export interface Lost {
  t: number;
  /** the gun from the hand, and the corners of the box round it, in its own space */
  rel: THREE.Matrix4;
  corners: THREE.Vector3[];
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
  v: THREE.Vector3;
  w: THREE.Vector3;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _s = new THREE.Vector3(), _z = new THREE.Vector3(), _y = new THREE.Vector3();

export const dyingMethods = {
  /** the gun as the hand had it when they were last alive: asked before anything of this frame has moved them */
  hadIt(this: Avatar) {
    if (!this.held || !this.armR || !this.heldPivot.visible) return;
    const obj = this.held.obj;
    settle(this.armR.hand);
    obj.updateWorldMatrix(true, true);
    const inv = _m.copy(obj.matrixWorld).invert(), box = new THREE.Box3(), at = new THREE.Matrix4(), all = new THREE.Box3();
    obj.traverseVisible((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      all.union(box.copy(g.boundingBox!).applyMatrix4(at.multiplyMatrices(inv, o.matrixWorld)));
    });
    if (all.isEmpty()) return;
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? all.max.x : all.min.x, i & 2 ? all.max.y : all.min.y, i & 4 ? all.max.z : all.min.z));
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    obj.matrixWorld.decompose(p, q, s);
    this.lost = { t: 0, rel: this.armR.hand.matrixWorld.clone().invert().multiply(obj.matrixWorld), corners, p, q, s, v: new THREE.Vector3(), w: new THREE.Vector3() };
  },

  /** where it is now: laid over what the hold made of it; `floor` the height it comes to rest on */
  letGo(this: Avatar, dt: number, floor: number) {
    const L = this.lost, obj = this.held?.obj;
    if (!L || !obj || !this.armR) return;
    L.t += dt;
    if (L.t < D.has) {
      settle(this.armR.hand);
      _m.multiplyMatrices(this.armR.hand.matrixWorld, L.rel).decompose(_p, _q, _s);
      if (dt > 0) {
        L.v.copy(_p).sub(L.p).divideScalar(dt).clampLength(0, D.fast);
        _r.copy(L.q).invert().premultiply(_q);
        if (_r.w < 0) _r.set(-_r.x, -_r.y, -_r.z, -_r.w);
        L.w.set(_r.x, _r.y, _r.z).multiplyScalar(2 / dt).clampLength(0, D.turning);
      }
      L.p.copy(_p);
      L.q.copy(_q);
      L.v.y = Math.min(L.v.y, D.up);
      if (L.t + dt >= D.has) L.v.x += Math.cos(this.yaw) * D.out, (L.v.z -= Math.sin(this.yaw) * D.out);
    } else {
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 90) {
        const h = Math.min(left, 1 / 90);
        L.v.y -= D.fall * h;
        L.p.addScaledVector(L.v, h);
        const turn = L.w.length();
        if (turn > 1e-4) L.q.premultiply(_r.setFromAxisAngle(_z.copy(L.w).divideScalar(turn), turn * h)).normalize();
        let low = Infinity;
        for (const c of L.corners) low = Math.min(low, _y.copy(c).multiply(L.s).applyQuaternion(L.q).y);
        const under = floor + 0.004 - (L.p.y + low);
        if (under < 0) continue;
        L.p.y += under;
        L.v.y = Math.max(0, -L.v.y * 0.18);
        const rub = Math.exp(-D.rubs * h);
        L.v.x *= rub;
        L.v.z *= rub;
        L.w.multiplyScalar(rub * rub);
        // (whichever side of it is nearer the ground)
        _z.set(0, 0, 1).applyQuaternion(L.q);
        _r.setFromUnitVectors(_z, _y.set(0, _z.y < 0 ? -1 : 1, 0));
        L.q.premultiply(_q.identity().slerp(_r, 1 - Math.exp(-D.over * h))).normalize();
      }
    }
    // (it hangs from the pivot by the place in it the hold gave it: the pivot put where that brings it here)
    const pivot = this.heldPivot, at = _m.compose(L.p, L.q, L.s);
    obj.updateMatrix();
    pivot.parent!.updateWorldMatrix(true, false);
    at.multiply(new THREE.Matrix4().copy(obj.matrix).invert()).premultiply(new THREE.Matrix4().copy(pivot.parent!.matrixWorld).invert());
    at.decompose(pivot.position, pivot.quaternion, _s);
    pivot.visible = true;
  },
};
