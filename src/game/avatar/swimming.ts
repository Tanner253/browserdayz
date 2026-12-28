// A body afloat: the captured strokes (deeds.ts: `tread` upright in the water, `swim` stretched out on it), the one going
// into the other as it gets under way, and the body laid where the water has it. Nothing is sent for it: whoever is told
// to stand deeper in the water than anybody wades is swimming (WaterPlay.afloat).

import * as THREE from 'three';
import type { Avatar } from '../avatar';

/** the body's root over where the player's feet are, upright and stretched out, and how far back of there: the head stays at the player's eyes (m) */
const LIE = { tread: 0.06, swim: 0.97, back: 0.62, backOwn: 0.8 };
/** under way past this (m/s), and no longer under this */
const GOING = [0.5, 0.28];

export const swimmingMethods = {
  /** afloat, or not */
  setAfloat(this: Avatar, on: boolean) {
    if (!this.deeds || (on && this.husk)) return;
    if (!on) {
      if (this.afloat) this.setStay(null);
      this.afloat = false;
      return;
    }
    this.afloat = true;
    this.strokes = this.speed > GOING[this.strokes ? 1 : 0];
    this.setStay(this.strokes ? 'swim' : 'tread', this.strokes ? THREE.MathUtils.clamp(this.speed / 1.15, 0.75, 1.5) : 1);
  },

  /** both movements over everything else, by how far it is stretched out */
  stroke(this: Avatar, dt: number) {
    this.swimK += ((this.strokes ? 1 : 0) - this.swimK) * (1 - Math.exp(-3.2 * dt));
    this.strokeT += dt * (this.stay?.rate ?? 1);
    for (const [name, k] of [['tread', 1], ['swim', this.swimK]] as const) {
      const a = this.deeds!.get(name), long = a?.getClip().duration ?? 1;
      if (a) this.layer(a, this.strokeT % long, this.stayT * k, 1);
    }
  },

  /** the body put where the water has it */
  layAfloat(this: Avatar, firstPerson: boolean) {
    const k = this.stayT, s = this.swimK, back = (firstPerson ? LIE.backOwn : LIE.back) * s * k;
    this.root.position.x += Math.sin(this.yaw) * back;
    this.root.position.z += Math.cos(this.yaw) * back;
    this.root.position.y += (LIE.tread + (LIE.swim - LIE.tread) * s) * k;
  },
};
