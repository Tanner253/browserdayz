// A gun held at a wall. It went through whatever stood before it: a rifle is most of a metre from the eye to its muzzle, and
// a doorway, a corner or a door one is about to open is nearer than that. As in DayZ, whoever holds it draws it in and
// turns the muzzle up out of the way, more the nearer the wall. Looks only: a shot leaves the eye as it did, and the gun
// comes down to fire it.

import * as THREE from 'three';
import { physics, SOLID_GROUPS } from '../core/physics';

const _dir = new THREE.Vector3(), _at = new THREE.Vector3();
/** how near the muzzle may come before it is moved, and over how much of a metre it is turned all the way out of the way */
const CLEAR = 0.06, OVER = 0.38;

export class WallShy {
  /** 0 clear of everything, 1 drawn in and up as far as it goes */
  much = 0;
  private v = 0;
  /** how far each gun's muzzle stands from the eye, metres, taken when it was last held still */
  private readonly reach = new WeakMap<object, number>();

  /** the gun at rest in the hands: how far out its muzzle is, along the view */
  measure(gun: object, muzzle: THREE.Object3D, eye: THREE.Camera) {
    if (this.much > 0.01) return;
    muzzle.getWorldPosition(_at).applyMatrix4(eye.matrixWorldInverse);
    if (-_at.z > 0.2 && -_at.z < 2) this.reach.set(gun, -_at.z);
  }

  /** @param free false while the hands are busy with it, or it has just been fired: it is held out as it is for that */
  step(dt: number, gun: object, eye: THREE.Camera, aimed: number, free: boolean) {
    const reach = this.reach.get(gun);
    let want = 0;
    if (reach !== undefined && free && physics.world) {
      const hit = physics.raycast(eye.getWorldPosition(_at), eye.getWorldDirection(_dir), reach + CLEAR, SOLID_GROUPS);
      if (hit) want = Math.min(1, (reach + CLEAR - hit.toi) / OVER) * (1 - aimed);
    }
    // (critically damped, a little over a seventh of a second: pushed there by the wall, not thrown)
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (196 * (want - this.much) - 28 * this.v) * h;
      this.much += this.v * h;
    }
    return this.much;
  }

  /** laid on the gun's place and turn */
  lay(pos: THREE.Vector3, rot: THREE.Euler, small: boolean) {
    const k = this.much;
    if (k < 0.001) return;
    pos.z += (small ? 0.09 : 0.13) * k;
    // (lowered as it is turned up, and kept to its own side: it stood across the middle of the picture)
    pos.y -= (small ? 0.05 : 0.15) * k;
    pos.x += 0.035 * k;
    rot.x += (small ? 0.5 : 0.56) * k;
    rot.y += 0.06 * k;
    rot.z -= 0.12 * k;
  }
}
