// A body has weight (the owner, 2026-12-27: "we want realism high quality deep animations quality"). The captured
// movements are each of somebody already walking, already running, already stood still, on one line; the game starts, stops
// and turns a body in a tenth of a second. So what the change itself does to a body is laid on them here, from the change
// alone and on springs: set off, it goes ahead of its feet; stopped, it sits back on its heels, the hips going down;
// running round a corner, it lies into it; turned on the spot, the shoulders go first and the hips follow them; and come
// down from a drop, the back gives after the knees do.

import * as THREE from 'three';

const W = {
  /** how long a change of pace is felt, by its rate a second; radians for each m/s of it; the most of it */
  fades: 3.6, lean: 0.05, most: 0.26,
  /** how quickly the body takes it up, a second, and how near to dead beat (under one it goes a little past and comes back) */
  quick: 12, damp: 0.72,
  /** how much of it is at the hips; the rest is up the back, and the head keeps itself up by so much */
  hips: 0.4, level: 0.6,
  /** how far the hips go down for a m/s lost, and for one won; the most, metres */
  sit: 0.017, set: 0.007, low: 0.085,
  /** turned: how quickly the hips follow, standing and going; the furthest they are left behind, radians */
  follow: 5.5, going: 16, behind: 0.6,
  /** a landing: how hard the back is thrown forward by the hardest, radians a second */
  land: 5.2,
  /** a shot landing: how hard the body is thrown the way it was going, radians a second */
  knock: 2.6,
};

const _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Weight {
  private slow = new THREE.Vector2();
  private lean = new THREE.Vector2();
  private leanV = new THREE.Vector2();
  private low = 0;
  private hips = 0;
  private bow = 0;
  private bowV = 0;
  private fresh = true;
  /** how far the hips are behind the way it faces, radians */
  behind = 0;

  reset() {
    this.fresh = true;
  }

  /** come down on its feet, `hard` 0..1 */
  landed(hard: number) {
    this.bowV -= W.land * hard;
  }

  /** struck, a shot or a blow going along x, z: the body goes with it and comes back */
  knock(x: number, z: number, hard: number) {
    const d = Math.hypot(x, z);
    if (d < 1e-3) return;
    this.leanV.x += (x / d) * W.knock * hard;
    this.leanV.y += (z / d) * W.knock * hard;
  }

  /** `k`: how much of it (none lying or sat, less crouched) */
  step(dt: number, v: THREE.Vector3, yaw: number, moving: number) {
    if (this.fresh || dt > 0.25) {
      this.slow.set(v.x, v.z);
      this.lean.set(0, 0);
      this.leanV.set(0, 0);
      this.hips = yaw;
      this.low = this.bow = this.bowV = this.behind = 0;
      this.fresh = false;
    }
    const k = 1 - Math.exp(-W.fades * dt), was = this.slow.length(), now = Math.hypot(v.x, v.z);
    this.slow.x += (v.x - this.slow.x) * k;
    this.slow.y += (v.z - this.slow.y) * k;
    const dx = v.x - this.slow.x, dz = v.z - this.slow.y, d = Math.hypot(dx, dz), a = Math.min(W.most, d * W.lean) / Math.max(1e-6, d);
    // (in short steps: a spring this quick is not to be trusted with a slow frame whole)
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), c = 2 * W.damp * W.quick, s = W.quick * W.quick;
      this.leanV.x += ((dx * a - this.lean.x) * s - this.leanV.x * c) * h;
      this.leanV.y += ((dz * a - this.lean.y) * s - this.leanV.y * c) * h;
      this.lean.addScaledVector(this.leanV, h);
      this.bowV += (-this.bow * s - this.bowV * c) * h;
      this.bow += this.bowV * h;
    }
    this.low += (Math.min(W.low, d * (now < was ? W.sit : W.set)) - this.low) * (1 - Math.exp(-10 * dt));
    this.hips += wrap(yaw - this.hips) * (1 - Math.exp(-(W.follow + (W.going - W.follow) * moving) * dt));
    this.behind = THREE.MathUtils.clamp(wrap(this.hips - yaw), -W.behind, W.behind);
    this.hips = yaw + this.behind;
  }

  /** laid on the hips, the back and the neck; `turn` turns a bone about a line in the world */
  lay(pelvis: THREE.Object3D, spine: THREE.Object3D[], neck: THREE.Object3D[], yaw: number, k: number, turn: (b: THREE.Object3D, axis: THREE.Vector3, by: number) => void) {
    if (k < 0.01) return;
    const n = spine.length, by = this.lean.length() * k;
    if (Math.abs(this.behind) > 0.004) {
      turn(pelvis, UP, this.behind * k);
      for (const b of spine) turn(b, UP, (-this.behind * k) / n);
    }
    if (by > 0.002) {
      _ax.set(this.lean.y, 0, -this.lean.x).normalize();
      turn(pelvis, _ax, by * W.hips);
      for (const b of spine) turn(b, _ax, (by * (1 - W.hips)) / n);
      for (const b of neck) turn(b, _ax, (-by * W.level) / neck.length);
    }
    if (Math.abs(this.bow) > 0.002) {
      _ax.set(Math.cos(yaw), 0, -Math.sin(yaw));
      for (const b of spine) turn(b, _ax, (this.bow * k) / n);
      for (const b of neck) turn(b, _ax, (-this.bow * 0.5 * k) / neck.length);
    }
    if (this.low > 0.001) {
      const p = pelvis.parent!, up = _ax.setFromMatrixScale(p.matrixWorld).y || 1;
      pelvis.position.add(_ax.set(0, (-this.low * k) / up, 0).applyQuaternion(p.getWorldQuaternion(_q).invert()));
      pelvis.updateWorldMatrix(false, true);
    }
  }
}
