// Something put away and something else taken out, as everybody else sees it (the owner, 2026-12-27: "nothing robotic").
// A gun was let go of in the air in front of the chest and faded out there, and what came next was in the hands the frame
// after; a tool was in the fist from nothing. Now what is held goes where it is kept, a long thing up over the right
// shoulder to the back, a short one down to the right hip, with the hand still on it; the hand goes on to where the next
// thing is kept, and comes away with it.

import * as THREE from 'three';
import { UP, settle, type Avatar } from '../avatar';
import type { Stance } from './pose';

/** a gun's own origin as it is let go of there, from the point between the shoulders (as POSE.hold), and how it is turned */
export const STOWED: Record<'long' | 'pistol', Stance> = {
  long: { p: [0.26, 0.1, -0.05], r: [1.95, -0.2, 0] },
  pistol: { p: [0.2, -0.5, -0.1], r: [-1.35, 0, 0] },
};
/** where the right wrist goes for a thing kept on the back and at the hip (from the right shoulder: right, up, back), its fingers and its palm */
const KEPT = {
  back: { at: [0.05, 0.1, 0.07], fingers: [-0.25, -0.5, 1], palm: [-1, 0, -0.2] },
  hip: { at: [0.06, -0.5, 0.05], fingers: [0, -1, -0.15], palm: [-1, 0, 0.1] },
} as const;
/** how quickly the hand goes there and comes away, a second */
const QUICK = 15, AWAY = 8;

export type Kept = 'back' | 'hip';

const _to = new THREE.Vector3(), _from = new THREE.Vector3();

export const stowMethods = {
  /** where a thing is kept: a long gun and a long tool on the back */
  keptAt(this: Avatar, obj: THREE.Object3D | null, kind: 'rifle' | 'pistol' | 'auto' | 'melee'): Kept {
    if (!obj || kind === 'pistol') return 'hip';
    if (kind !== 'melee') return 'back';
    const s = new THREE.Box3().setFromObject(obj).getSize(_to);
    return Math.max(s.x, s.y, s.z) > 0.6 ? 'back' : 'hip';
  },

  /** the changing of what is held, a step of it: true once the next thing may be taken up (see update) */
  change(this: Avatar, dt: number, seen: boolean): boolean {
    const next = this.nextHeld;
    // (what is being put on the back is on it once it has left the hands)
    for (const c of this.slung.children) if (c.userData.late) c.visible = !next || (!this.held && !this.inHand);
    if (!next) {
      this.grabT = Math.max(0, this.grabT - this.grabT * (1 - Math.exp(-AWAY * dt)) - 0.2 * dt);
      return false;
    }
    if (!this.root.visible) return true;
    if (!seen) return !this.held || this.holdT <= 0.06;
    const was = this.held ? (this.held.long ? 'back' : 'hip') : null;
    if (was) {
      // (the hand is on it all the way there, and is there when it is gone)
      if (this.holdT > 0.06) return false;
      this.grabT = 1;
      this.grabTo = was === 'back' ? 1 : 0;
      this.takeUp(null, null, 'rifle');
    }
    const at = this.inHand ? this.keptAt(this.inHand.obj, 'melee') : next.obj ? this.keptAt(next.obj, next.kind) : null;
    if (!at) return true;
    const to = at === 'back' ? 1 : 0, k = 1 - Math.exp(-QUICK * dt);
    if (this.grabT < 0.05) this.grabTo = to;
    this.grabTo += (to - this.grabTo) * k;
    this.grabT += (1.04 - this.grabT) * k;
    if (this.grabT < 0.9 || Math.abs(this.grabTo - to) > 0.12) return false;
    if (this.inHand) {
      // (put there: and on to where the next one is, if there is one)
      this.takeUp(null, null, 'rifle');
      return !next.obj;
    }
    return true;
  },

  /** the right hand on its way there or back, laid over whatever the arm was doing */
  grab(this: Avatar) {
    if (this.grabT < 0.01 || !this.armR) return;
    settle(this.root);
    const k = THREE.MathUtils.smoothstep(this.grabT, 0, 0.95), b = KEPT.back, h = KEPT.hip, t = this.grabTo, aim = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw);
    const between = (x: readonly number[], y: readonly number[]) => new THREE.Vector3(x[0], x[1], x[2]).lerp(new THREE.Vector3(y[0], y[1], y[2]), t);
    const at = between(h.at, b.at);
    // (from the one to the other round in front of the shoulder, not through it)
    at.z -= 0.22 * Math.sin(Math.PI * t);
    at.x += 0.06 * Math.sin(Math.PI * t);
    this.armR.arm.getWorldPosition(_from);
    const elbow = new THREE.Vector3(0.55, -0.1, 0.8).lerp(new THREE.Vector3(0.6, 0.55, -0.6), t);
    this.reach(this.armR, at.applyQuaternion(aim).add(_from), between(h.fingers, b.fingers).applyQuaternion(aim), between(h.palm, b.palm).applyQuaternion(aim), this.inHand?.curl ?? [0.8, 0.85, 0.9, 0.95], aim, k, elbow);
  },
};
