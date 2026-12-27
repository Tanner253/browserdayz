// The fuel drums (see src/sim/barrels.ts): one shot or caught in a blast goes up, sets off the next one along a moment
// later, and is stood up again after a while. Online the server stands them up; playing alone, this does.

import * as THREE from 'three';
import { BARREL } from '../sim/barrels';
import type { Barrel } from '../world/vegetation';

export interface DrumsHost {
  all(): readonly (Barrel | undefined)[];
  feet(): THREE.Vector3;
  online(): boolean;
  /** the server told that this drum has gone up */
  tell(i: number): void;
  boom(at: THREE.Vector3, mine: boolean, skip: Barrel['collider']): void;
}

const middle = (b: Barrel) => new THREE.Vector3(b.x, b.y + BARREL.centre, b.z);

export class Drums {
  /** the ones a blast of ours has reached and that are about to go up */
  fuses: { i: number; t: number }[] = [];
  /** playing alone: the ones that are gone, and when each is stood up again */
  drumsBack: { i: number; t: number }[] = [];

  constructor(private h: DrumsHost) {}

  /** @param mine this player's doing: the server is told, and whoever it hurts is their hit */
  blow(i: number, mine: boolean) {
    const b = this.h.all()[i];
    if (!b?.there) return;
    b.setThere(false);
    // (the server has to hear that it went up before it hears who was hurt)
    if (mine) this.h.tell(i);
    if (!this.h.online()) this.drumsBack.push({ i, t: BARREL.respawn });
    this.h.boom(middle(b), mine, b.collider);
  }

  /** the next drum along goes up a moment later: every one standing within reach of a blast, with nothing between */
  chain(at: THREE.Vector3, radius: number, reach: (to: THREE.Vector3, short: number) => number) {
    for (const b of this.h.all()) {
      if (!b?.there || this.fuses.some((f) => f.i === b.i)) continue;
      const c = middle(b);
      // (the look stops short of the drum's own sides, which are in the way of its middle)
      if (c.distanceTo(at) < radius * BARREL.chainReach && reach(c, 0.5) > 0) this.fuses.push({ i: b.i, t: BARREL.chainDelay + Math.random() * 0.15 });
    }
  }

  /** as the server has them, on coming in: these are gone, the rest stand, and nothing is about to go up */
  set(gone: readonly number[] | undefined) {
    this.fuses.length = this.drumsBack.length = 0;
    for (const b of this.h.all()) b?.setThere(!gone?.includes(b.i));
  }

  update(dt: number) {
    for (let k = this.fuses.length - 1; k >= 0; k--) {
      const f = this.fuses[k];
      if ((f.t -= dt) > 0) continue;
      this.fuses.splice(k, 1);
      this.blow(f.i, true);
    }
    for (let k = this.drumsBack.length - 1; k >= 0; k--) {
      const f = this.drumsBack[k], b = this.h.all()[f.i]!, feet = this.h.feet();
      // (never stood up round somebody's legs)
      if ((f.t -= dt) > 0 || Math.hypot(b.x - feet.x, b.z - feet.z) < BARREL.clear) continue;
      this.drumsBack.splice(k, 1);
      b.setThere(true);
    }
  }
}
