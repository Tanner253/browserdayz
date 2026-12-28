// What was in the hands of somebody going down (the owner, 2026-12-27: "nothing robotic"). A gun was gone out of them on
// the frame they died. Now it goes on in the right hand while the hand still has it, is let go of as the body gives, and
// drops: turning as it was turned, down on whichever end is lowest, over onto its side, and lies there until the body is
// the server's to be searched, which has it.

import * as THREE from 'three';
import { settle, type Avatar } from '../avatar';
import { bendToes, bendUp } from './feet';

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
  /** the thinnest way through it: which way is up once it lies */
  thin: THREE.Vector3;
  obj: THREE.Object3D;
  /** how it was on what carries it (a tool on the hand's bone), given back if they get up again */
  was: THREE.Matrix4;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
  v: THREE.Vector3;
  w: THREE.Vector3;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _s = new THREE.Vector3(), _z = new THREE.Vector3(), _y = new THREE.Vector3();

/** how thick a body is round its joints, metres: what of it can be the lowest, lying */
const ROUND: [string, number][] = [['pelvis', 0.11], ['spine_02', 0.12], ['spine_03', 0.125], ['Head', 0.09], ['upperarm_l', 0.065], ['upperarm_r', 0.065], ['lowerarm_l', 0.045], ['lowerarm_r', 0.045], ['hand_l', 0.03], ['hand_r', 0.03], ['thigh_l', 0.095], ['thigh_r', 0.095], ['calf_l', 0.062], ['calf_r', 0.062]];

export const dyingMethods = {
  /**
   * Going down and lying, the lowest of the body is on the ground. The falls were captured on somebody of another build and
   * lie as high as that build had them: on their knees they hung eight centimetres over the ground, and lay there ten over it.
   */
  lies(this: Avatar, dt: number, floor: number, k: number) {
    const pelvis = this.joints.pelvis;
    if (!pelvis || k < 0.01) return void (this.fallLow = null);
    this.root.updateMatrixWorld(true);
    this.rounds ??= ROUND.flatMap(([n, r]) => {
      const o = this.modelRoot?.getObjectByName(n);
      return o ? [[o, r] as [THREE.Object3D, number]] : [];
    });
    let low = Infinity;
    for (const [o, r] of this.rounds) low = Math.min(low, o.matrixWorld.elements[13] - r * this.stature);
    for (const L of this.legs) {
      if (L.heel) low = Math.min(low, _p.copy(L.heel).applyMatrix4(L.foot.matrixWorld).y);
      if (L.pad) low = Math.min(low, _p.copy(L.pad).applyMatrix4(L.foot.matrixWorld).y);
    }
    if (!Number.isFinite(low)) return;
    // (a body already lying when it was come upon lies there at once)
    this.fallLow = this.fallLow === null ? (dt > 0 && k < 1 ? 0 : floor - low) : this.fallLow + (floor - low - this.fallLow) * (1 - Math.exp(-40 * dt));
    const up = _s.setFromMatrixScale(pelvis.parent!.matrixWorld).y || 1;
    pelvis.position.add(_y.set(0, (this.fallLow * k) / up, 0).applyQuaternion(pelvis.parent!.getWorldQuaternion(_q).invert()));
    pelvis.updateWorldMatrix(false, true);
    // (and its toes and its fingers bent by the ground, not in it)
    for (const L of this.legs) bendToes(L, floor, k);
    for (const r of [this.armR, this.armL]) {
      const end = r && this.modelRoot?.getObjectByName(r === this.armR ? 'middle_03_r' : 'middle_03_l');
      if (end) bendUp(r.hand, r.hand.worldToLocal(end.getWorldPosition(_p)), floor + 0.015, k);
    }
  },

  /** what they held as the hand had it when they were last alive: asked before anything of this frame has moved them */
  hadIt(this: Avatar) {
    const obj = this.held ? (this.heldPivot.visible ? this.held.obj : null) : this.inHand?.obj.visible ? this.inHand.obj : null;
    if (!obj || !this.armR) return;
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
    const thick = all.getSize(_z), thin = thick.x < thick.y && thick.x < thick.z ? new THREE.Vector3(1, 0, 0) : thick.y < thick.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    obj.updateMatrix();
    this.lost = { t: 0, thin, obj, was: obj.matrix.clone(), rel: this.armR.hand.matrixWorld.clone().invert().multiply(obj.matrixWorld), corners, p, q, s, v: new THREE.Vector3(), w: new THREE.Vector3() };
  },

  /** on their feet again: a tool is back in the fist as it was (a gun is held afresh every frame) */
  gotUp(this: Avatar) {
    const L = this.lost;
    if (L && L.obj === this.inHand?.obj) L.was.decompose(L.obj.position, L.obj.quaternion, L.obj.scale);
    this.lost = null;
  },

  /** where it is now: laid over what the hold made of it; `floor` the height it comes to rest on */
  letGo(this: Avatar, dt: number, floor: number) {
    const L = this.lost, obj = L?.obj;
    if (!L || !obj || !this.armR || (obj !== this.held?.obj && obj !== this.inHand?.obj)) return;
    L.t += dt;
    if (L.t < D.has) {
      settle(this.armR.hand);
      _m.multiplyMatrices(this.armR.hand.matrixWorld, L.rel).decompose(_p, _q, _s);
      if (dt > 0) {
        L.v.copy(_p).sub(L.p).divideScalar(dt).clampLength(0, D.fast + this.speed * 0.5);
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
        _z.copy(L.thin).applyQuaternion(L.q);
        _r.setFromUnitVectors(_z, _y.set(0, _z.y < 0 ? -1 : 1, 0));
        L.q.premultiply(_q.identity().slerp(_r, 1 - Math.exp(-D.over * h))).normalize();
      }
    }
    // (and it is still carried by the pivot, or by the hand's bone: put where it is from there)
    obj.parent!.updateWorldMatrix(true, false);
    _m.compose(L.p, L.q, L.s).premultiply(new THREE.Matrix4().copy(obj.parent!.matrixWorld).invert()).decompose(obj.position, obj.quaternion, obj.scale);
    if (obj === this.held?.obj) this.heldPivot.visible = true;
  },
};
