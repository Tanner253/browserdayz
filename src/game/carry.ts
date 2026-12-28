// What a thing held in the hand does because it has weight and somebody is walking with it: it trails the eye through a
// turn and swings on after it, no two steps carry it quite the same, a run throws it from side to side with the arms, it
// rides up off the ground and sinks as the feet come down. The guns have all of this in WeaponSystem.animate; tools and
// knives had a small bob and nothing else, and stood in the picture as if they were nailed to the eye.

import * as THREE from 'three';
import { wander } from './weapon-feel';
import type { Player } from './player';

export type Carried = {
  /** a turn of the head as the spring has it (x across, y up), and how heavy the thing is: 0.25 a knife, 1.2 a sledgehammer */
  turn: THREE.Vector3; heft: number;
  /** how much of a run it is carried at, and how much of any of this is let through (less in a blow, none at a saw) */
  run: number; free: number;
  rest: { pos: THREE.Vector3; rot: THREE.Vector3 };
};

export class Carry {
  readonly pos = new THREE.Vector3();
  /** turned about the fist, 'XYZ': muzzle up, over to the left, top to the left */
  readonly rot = new THREE.Euler();
  private air = 0;
  private land = 0;
  private was = true;

  step(dt: number, p: Player, o: Carried) {
    const ph = p.bobPhase, amp = p.movingSmooth * (p.grounded ? 1 : 0) * o.free, run = o.run * amp, walk = amp * (1 - o.run);
    const each = 1 + 0.28 * wander(ph / Math.PI, 21), aside = wander(ph / (Math.PI * 1.7), 22);
    // (a heavy thing is carried lower and later in the step, and swings further once it is going)
    const late = 0.25 + 0.35 * o.heft, big = 0.8 + 0.4 * o.heft;
    if (p.grounded && !this.was) this.land = Math.min(1, 0.4 + 0.5 * this.air);
    this.was = p.grounded;
    this.air += ((p.grounded ? 0 : 1) - this.air) * (1 - Math.exp(-7 * dt));
    this.land *= Math.exp(-7 * dt);
    const calm = o.free * (1 - 0.6 * amp), trail = 3.2 * (0.7 + 0.5 * o.heft) * o.free, t = o.turn;
    this.pos.set(
      (Math.cos(ph) * 0.003 * each + 0.003 * aside) * walk + Math.cos(ph - late) * 0.026 * each * big * run + o.rest.pos.x * calm + t.x * (0.12 + 0.16 * o.heft) * o.free - p.strafe * 0.006 * o.free,
      (Math.sin(ph * 2 - 0.5 - late) * 0.016 * big - 0.004) * each * run + o.rest.pos.y * calm - t.y * (0.08 + 0.1 * o.heft) * o.free + (0.014 * this.air - 0.035 * this.land * big) * o.free,
      Math.sin(ph * 2 + 0.6) * 0.01 * run + o.rest.pos.z * calm,
    );
    this.rot.set(
      Math.sin(ph * 2 - 0.7 - late) * (0.008 * walk + 0.05 * big * run) * each + t.y * trail + o.rest.rot.x * calm + (0.07 * this.air - 0.1 * this.land) * o.free,
      Math.cos(ph - 0.35 - late) * 0.075 * each * big * run + t.x * trail + o.rest.rot.y * calm,
      Math.cos(ph - 0.2 - late) * (0.006 * walk + 0.07 * big * run) * each + t.x * trail * (0.35 + 0.4 * o.heft) + o.rest.rot.z * calm - p.strafe * 0.045 * o.free,
    );
  }
}
