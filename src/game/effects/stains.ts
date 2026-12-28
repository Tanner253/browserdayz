// Effects: what stays on the ground and the walls: blood, pools of it, and bullet holes.
// (Methods of Effects cut out of effects.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// Effects.prototype as the file loads. Nothing in them was changed but `this: Effects` said as the first parameter.)

import * as THREE from 'three';
import { physics, SOLID_GROUPS } from '../../core/physics';
import { type HoleKind, HOLE_SIZE } from '../marks';
import { BLOOD_CELL, MARK_LIFE, MAX_BLOOD, MAX_DECALS, _DOWN, _UP, _Z, type BloodKind, type Effects } from '../effects';

export const stainsMethods = {
  /**
   * A body was hit. A puff of red at the wound, drops thrown on through with the bullet and
   * a few back toward the shooter, and whatever was behind (and the ground underneath) spattered.
   * @param dir the way the bullet or the blow was travelling
   * @param power 1 = a rifle round, less for a pistol, a blade or a fist
   * @param self it is the player's own body: no cloud of it in front of the eyes
   */
  bleed(this: Effects, point: THREE.Vector3, dir: THREE.Vector3, power = 1, self = false) {
    const d = dir.clone().normalize();
    const far = THREE.MathUtils.clamp(point.distanceTo(this.eye) / 22, 1, 4);
    const rand = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    const red = () => new THREE.Color(0.1 + Math.random() * 0.05, 0.004, 0.003);
    // the puff: hangs at the wound for a moment, then thins
    const mist = self ? 0 : Math.round(3 + power * 4);
    for (let i = 0; i < mist; i++) {
      const out = i % 3 === 0 ? -0.9 : 1.2;
      this.spawn({ p: point.clone().addScaledVector(d, out > 0 ? 0.12 : -0.05), v: d.clone().multiplyScalar(out * (0.5 + Math.random())).add(rand().multiplyScalar(0.9)), max: 0.2 + Math.random() * 0.22, size: 0.045 * far, grow: (0.3 + power * 0.26) * far, color: red(), alpha: 0.55, gravity: 1.2, drag: 4.4, drawn: 'dust', shutter: 0.03 });
    }
    // drops: most carry on with the bullet, some come back out of the entry
    const drops = Math.round(10 + power * 18);
    for (let i = 0; i < drops; i++) {
      const back = i % 4 === 0;
      const v = d.clone().multiplyScalar(back ? -(1 + Math.random() * 2) : 2 + Math.random() * 5.5 * power).add(rand().multiplyScalar(back ? 2.4 : 3));
      v.y += 0.8 + Math.random() * 1.4;
      this.spawn({ p: point.clone().addScaledVector(d, back ? -0.04 : 0.14), v, max: 0.5 + Math.random() * 0.4, size: (0.008 + Math.random() * Math.random() * 0.026) * Math.sqrt(far), grow: 0, color: red(), alpha: 1, gravity: 9.8, drag: 0.5, shutter: 0.012 });
    }
    // a fist draws a little blood, not a spray of it
    if (power < 0.4) return;
    // what was behind them
    const through = d.clone();
    through.y -= 0.12;
    through.normalize();
    const wall = physics.raycast(point.clone().addScaledVector(d, 0.3), through, 2.6 + power * 1.6, SOLID_GROUPS);
    if (wall && wall.toi > 0.02) {
      const n = new THREE.Vector3(wall.normal.x, wall.normal.y, wall.normal.z);
      const upright = Math.abs(n.y) < 0.6;
      this.bloodDecal(new THREE.Vector3(wall.point.x, wall.point.y, wall.point.z), n, upright ? 0 : 1, (0.4 + Math.random() * 0.3) * (0.7 + power * 0.5), upright ? _UP : through);
    }
    // and the ground under and beyond them
    const n0 = Math.round(1 + power * 2);
    for (let i = 0; i < n0; i++) {
      const reach = i === 0 ? 0.15 : 0.5 + Math.random() * (0.8 + power * 1.4);
      const from = point.clone().addScaledVector(d, reach).add(rand().multiplyScalar(i === 0 ? 0.2 : 0.5));
      from.y = point.y + 0.1;
      const g = physics.raycast(from, _DOWN, 3, SOLID_GROUPS);
      if (!g || g.toi < 0.02) continue;
      const gn = new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z);
      if (gn.y < 0.5) continue;
      this.bloodDecal(new THREE.Vector3(g.point.x, g.point.y, g.point.z), gn, i === 0 ? 2 : 0, (i === 0 ? 0.3 : 0.38) + Math.random() * 0.26 * power, d);
    }
  },

  /** drops off an open wound: a few fall, and one lands */
  drip(this: Effects, from: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      this.spawn({ p: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1)), v: new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.4, (Math.random() - 0.5) * 0.3), max: 0.55, size: 0.028, grow: 0, color: new THREE.Color(0.5, 0.012, 0.008), alpha: 1, gravity: 9.8, drag: 0.2 });
    }
    const g = physics.raycast(from, _DOWN, 2.5, SOLID_GROUPS);
    if (!g || g.toi < 0.02) return;
    const gn = new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z);
    if (gn.y > 0.5) this.bloodDecal(new THREE.Vector3(g.point.x + (Math.random() - 0.5) * 0.16, g.point.y, g.point.z + (Math.random() - 0.5) * 0.16), gn, 3, 0.15 + Math.random() * 0.13);
  },

  /** a pool spreading under a body */
  pool(this: Effects, x: number, y: number, z: number) {
    // (on what is under the place, however far down that is: with nothing found near, it was drawn where it was asked for, in the air)
    const g = physics.raycast({ x, y: y + 0.6, z }, _DOWN, 60, SOLID_GROUPS);
    if (!g || g.toi <= 0.02) return;
    this.bloodDecal(new THREE.Vector3(g.point.x, g.point.y, g.point.z), new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z), 1, 0.95 + Math.random() * 0.3);
  },

  /**
   * @param along world direction the shape's "up" is turned toward (the way the blood was thrown); random if not given
   */
  bloodDecal(this: Effects, point: THREE.Vector3, normal: THREE.Vector3, kind: BloodKind, size: number, along?: THREE.Vector3) {
    this._q.setFromUnitVectors(_Z, normal);
    let spin = Math.random() * Math.PI * 2;
    if (along) {
      // the plane's +Y after facing the normal, and where the throw direction falls on the surface
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this._q);
      const flat = along.clone().addScaledVector(normal, -along.dot(normal));
      if (flat.lengthSq() > 1e-4) {
        flat.normalize();
        spin = Math.atan2(new THREE.Vector3().crossVectors(up, flat).dot(normal), up.dot(flat)) + (Math.random() - 0.5) * 0.5;
      }
    }
    this._q.multiply(new THREE.Quaternion().setFromAxisAngle(_Z, spin));
    this._s.setScalar(size);
    this._m.compose(point.clone().addScaledVector(normal, 0.006), this._q, this._s);
    const i = this.bloodIdx;
    this.bloodIdx = (i + 1) % MAX_BLOOD;
    this.blood.setMatrixAt(i, this._m);
    this.bloodCell.setXY(i, BLOOD_CELL[kind][0], BLOOD_CELL[kind][1]);
    this.bloodBorn.setX(i, this.clock);
    this.blood.count = Math.min(MAX_BLOOD, this.blood.count + 1);
    this.blood.instanceMatrix.needsUpdate = true;
    this.bloodCell.needsUpdate = true;
    this.bloodBorn.needsUpdate = true;
  },

  /** blood gone out of sight is shrunk to nothing, so that the card draws none of it (once a second) */
  sweepBlood(this: Effects) {
    let changed = false;
    const born = this.bloodBorn.array as Float32Array, mats = this.blood.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.blood.count; i++) {
      if (this.clock - born[i] < MARK_LIFE || (mats[i * 16] === 0 && mats[i * 16 + 5] === 0 && mats[i * 16 + 10] === 0)) continue;
      mats.fill(0, i * 16, i * 16 + 16);
      changed = true;
    }
    if (changed) this.blood.instanceMatrix.needsUpdate = true;
  },

  decal(this: Effects, point: THREE.Vector3, normal: THREE.Vector3, kind: HoleKind, attachTo?: THREE.Object3D, scale = 1) {
    const size = HOLE_SIZE[kind] * (0.85 + Math.random() * 0.35) * scale;
    this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    // wood splinters follow the (vertical) grain; others get a random spin
    const spin = kind === 'wood' ? 0 : Math.random() * Math.PI * 2;
    this._q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
    this._s.setScalar(size);
    this._m.compose(point.clone().addScaledVector(normal, 0.004), this._q, this._s);
    if (attachTo) {
      const hole = new THREE.Mesh(this.holeGeo, this.decalMats.get(kind)!);
      attachTo.updateMatrixWorld(true);
      hole.applyMatrix4(new THREE.Matrix4().copy(attachTo.matrixWorld).invert().multiply(this._m));
      hole.renderOrder = 3;
      attachTo.add(hole);
      // (a door's hinge that held nothing is kept out of the world until something hangs on it: see Door)
      if (!attachTo.parent) this.scene.add(attachTo);
      this.attached.push(hole);
      if (this.attached.length > 60) this.attached.shift()!.removeFromParent();
      return;
    }
    const d = this.decals.get(kind)!;
    d.mesh.setMatrixAt(d.idx, this._m);
    d.idx = (d.idx + 1) % MAX_DECALS;
    d.mesh.count = Math.min(MAX_DECALS, d.mesh.count + 1);
    d.mesh.instanceMatrix.needsUpdate = true;
  },
};
