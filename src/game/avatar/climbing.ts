// A body on a ladder: the captured climb, played by how high it has got, its hands and feet then put on the rungs
// themselves (src/game/rungs.ts). Nothing is sent for it: whoever is hung before a ladder's rungs is climbing it
// (LadderView.under).

import * as THREE from 'three';
import { UP, _aimQ, _fwd, settle, type Avatar } from '../avatar';
import { Climb, type Rungs } from '../rungs';
import { PALM_BACK } from '../in-fist';
import { reachTo } from './feet';

const _p = new THREE.Vector3(), _out = new THREE.Vector3(), _q = new THREE.Quaternion();
/** a fist round a rung */
const FIST: [number, number, number, number] = [1.2, 1.28, 1.34, 1.4];

export const climbingMethods = {
  /** on this ladder, or on none */
  setRungs(this: Avatar, on: Rungs | null) {
    if (!on) {
      if (this.climb) this.setStay(null);
      this.climb = null;
    } else if (this.deeds && (!this.climb || this.climb.on.x !== on.x || this.climb.on.z !== on.z || this.climb.on.y0 !== on.y0)) {
      this.climb = new Climb(on);
      this.setStay('ladder', 0);
    }
  },

  /** the way it faces: the ladder, once it is on it */
  facing(this: Avatar, yaw: number): number {
    const c = this.climb;
    if (!c) return yaw;
    const d = Math.atan2(c.on.nx, c.on.nz) - yaw;
    return yaw + Math.atan2(Math.sin(d), Math.cos(d)) * THREE.MathUtils.smoothstep(this.stayT, 0, 0.8);
  },

  /** its hands and feet on the rungs, once the rest of it is posed */
  holdRungs(this: Avatar, firstPerson: boolean) {
    const c = this.climb, w = THREE.MathUtils.smoothstep(this.stayT, 0.1, 0.9);
    if (!c || w < 0.01) return;
    settle(this.root);
    _out.set(c.on.nx, 0, c.on.nz);
    const aimQ = _aimQ.setFromAxisAngle(UP, Math.atan2(c.on.nx, c.on.nz));
    for (const side of [0, 1] as const) {
      const L = this.legs[side];
      if (!L) continue;
      // (the ball of the foot on it, the ankle over and behind)
      const off = c.limb('foot', side, _p);
      _p.addScaledVector(_out, 0.115 + off).y += 0.115;
      L.foot.getWorldPosition(_fwd);
      reachTo(L, _p.sub(_fwd).multiplyScalar(w).add(_fwd), L.foot.getWorldQuaternion(_q));
    }
    if (firstPerson) return;
    for (const side of [0, 1] as const) {
      const r = side ? this.armR : this.armL;
      if (!r) continue;
      const off = c.limb('hand', side, _p), F = new THREE.Vector3().copy(_out).multiplyScalar(-0.72).addScaledVector(UP, 0.69), N = new THREE.Vector3().copy(_out).multiplyScalar(-0.69).addScaledVector(UP, -0.72);
      _p.addScaledVector(_out, off).addScaledVector(N, -0.028).addScaledVector(F, -PALM_BACK);
      this.reach(r, _p, F, N, off > 0.02 ? [0.7, 0.75, 0.8, 0.85] : FIST, aimQ, w);
    }
  },
};
