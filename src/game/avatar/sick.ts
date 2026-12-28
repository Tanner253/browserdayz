// The infected's feet kept on the ground, and a joint of theirs turned: what src/game/avatar/husk.ts works them with.
// (Methods of Avatar cut out of avatar.ts whole on 2026-10-24, so that they can be read and worked on alone: put back on
// Avatar.prototype as the file loads. Nothing in them was changed but `this: Avatar` said as the first parameter.)

import * as THREE from 'three';
import { UP, _q1, _q2, _q3, _qa, _qb, _v1, _v2, settle, settleDown, type Avatar } from '../avatar';

export const sickMethods = {
  /** a turn about a world axis that leaves the bones below it to be brought up to date later, all at once */
  lean(this: Avatar, bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
    bone.getWorldQuaternion(_q2).premultiply(_q1.setFromAxisAngle(axis, angle));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(_q3).invert().multiply(_q2));
  },

  /**
   * The infected stand on their feet. Their movements were drawn for other legs than each of
   * these bodies has, and the lean laid over them tips the hips: left alone, the feet hang a
   * hand's breadth off the ground with their toes down. So the whole body is let down (or
   * lifted) until the nearer ankle is as high as it was made to be; and a foot that is down is
   * laid the way it was made to lie, heel and toe on the ground. A foot in the air mid-stride
   * is left to the movement.
   * @param rate how fast it is lifted onto its feet, a second, and `sinks` how fast let down to them
   */
  plant(this: Avatar, dt: number, rate = 14, sinks = rate) {
    const pelvis = this.joints.pelvis;
    if (!pelvis || this.soles.length < 2) return;
    settle(this.root);
    const ground = this.root.position.y;
    let gap = Infinity;
    for (const s of this.soles) gap = Math.min(gap, s.foot.getWorldPosition(_v1).y - ground - s.high);
    // (it comes to its feet over a few frames, not at once: the nearer foot changes as it walks)
    const to = THREE.MathUtils.clamp(gap, -0.15, 0.3);
    this.sunk += (to - this.sunk) * (1 - Math.exp(-(to < this.sunk ? rate : sinks) * dt));
    const up = pelvis.parent!.getWorldScale(_v2).y || 1;
    _v1.set(0, -this.sunk / up, 0).applyQuaternion(pelvis.parent!.getWorldQuaternion(_q3).invert());
    pelvis.position.add(_v1);
    settleDown(pelvis);
    for (const s of this.soles) {
      const at = s.foot.getWorldPosition(_v1), off = at.y - ground - s.high;
      // (over a few frames: at a chase's pace a foot is down and up again in one or two, and flapped 36 to 76 degrees at every stride)
      const down = (s.down += (1 - THREE.MathUtils.smoothstep(off, 0.03, 0.14) - s.down) * (1 - Math.exp(-16 * dt)));
      if (down < 0.02) continue;
      // (and its toes lie on it as they were made: bent up by a movement drawn for a boot, a bare foot is a claw)
      s.ball.quaternion.slerp(s.toe, down);
      // A foot that is down lies level, on the flat of its sole: what was up in it as it was made is up, by the shortest
      // turn there is from how it is held. (Laid by the way its toes point over the ground instead, it was turned right
      // round with its heel up behind it, where they point down and back.)
      const here = s.foot.getWorldQuaternion(_q3);
      const top = _v2.copy(UP).applyQuaternion(_q2.copy(s.made).invert()).applyQuaternion(here);
      here.premultiply(_qa.identity().slerp(_q1.setFromUnitVectors(top, UP), down));
      s.foot.quaternion.copy(s.foot.parent!.getWorldQuaternion(_qb).invert().multiply(here));
      settleDown(s.foot);
    }
  },
};
