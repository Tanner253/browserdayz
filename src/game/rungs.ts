// Hands and feet on a ladder: which rung each has hold of, from how high the body has got. A body went up a ladder standing
// to attention with its rifle in front of it, and in one's own view there were no hands on it at all. Worked out from the
// height and nothing else, so it is the same up, down and stopped half way, for the body others see and for one's own hands.

import * as THREE from 'three';
import type { Grips, HandGrip } from './arms';

/** a ladder's line in the world: where it stands, the way out from its rungs to whoever climbs it, its foot and top; and how far out from that line its rungs are */
export interface Rungs { x: number; z: number; nx: number; nz: number; y0: number; y1: number; proud?: number }

/**
 * `apart`: from rung to rung (as they are all built: src/sim/build/solids.ts, src/world/kupol.ts, pump-works.ts). `round`:
 * how far up one round of both hands and both feet takes a body. Each limb: when in the round it takes hold (the left, the
 * right: a hand with the other side's foot, where the captured climb takes hold), for how much of the round it keeps it,
 * how high over the soles that is, how far out from the ladder's middle, and how far off the rungs it comes on its way.
 */
export const LADDER = {
  apart: 0.3, round: 1.2,
  hand: { at: [0.81, 0.31], keep: 0.62, up: 1.62, wide: 0.17, off: 0.09 },
  foot: { at: [0.31, 0.81], keep: 0.56, up: 0.55, wide: 0.1, off: 0.13 },
};

export class Climb {
  /** how settled it is: moving 0, stopped (every limb on a rung) 1 */
  private still = 1;
  private was: number | null = null;
  up = 0;
  constructor(readonly on: Rungs) {}

  step(dt: number, feet: number) {
    const v = this.was === null || dt <= 0 ? 0 : Math.abs(feet - this.was) / dt;
    this.was = feet;
    this.up = feet - this.on.y0;
    this.still += ((v > 0.12 ? 0 : 1) - this.still) * (1 - Math.exp(-(v > 0.12 ? 14 : 9) * dt));
  }

  /** the share of a round it is at (the captured climb is played by it) */
  get round() {
    return this.up / LADDER.round;
  }

  /** where a limb is (`side` 0 the left, 1 the right): its rung's middle, or on its way to the next; @returns how far off the rungs */
  limb(what: 'hand' | 'foot', side: 0 | 1, out: THREE.Vector3): number {
    const L = LADDER[what], c = this.on, p = this.round - L.at[side], n = Math.floor(p), f = p - n;
    const top = Math.floor((c.y1 - c.y0 - 0.05) / LADDER.apart);
    const rung = (i: number) => THREE.MathUtils.clamp(Math.round(((i + L.at[side]) * LADDER.round + L.up) / LADDER.apart), what === 'foot' ? 0 : 1, what === 'foot' ? top : top + 1) * LADDER.apart;
    const go = f < L.keep ? 0 : THREE.MathUtils.smootherstep(f, L.keep, 1), here = go < 0.5 ? rung(n) : rung(n + 1);
    const out0 = c.proud ?? 0, y = THREE.MathUtils.lerp(THREE.MathUtils.lerp(rung(n), rung(n + 1), go), here, this.still), s = (side ? 1 : -1) * L.wide;
    // (the climber's right, facing the ladder)
    out.set(c.x + c.nz * s + c.nx * out0, c.y0 + y, c.z - c.nx * s + c.nz * out0);
    return Math.sin(Math.PI * go) * L.off * (1 - this.still);
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
/**
 * One's own two hands on the rungs, in the eye's space. `k`: how much wider the world is seen than the hands are (they are
 * drawn through a longer lens): put as far off again they are where the rungs are drawn. `w`: how far up they have come.
 */
export function handsOnRungs(c: Climb, eye: THREE.Vector3, turned: THREE.Quaternion, k: number, w: number): Grips {
  const inv = _q.copy(turned).invert(), grip = (side: 0 | 1): HandGrip => {
    const off = c.limb('hand', side, _p), o = c.on, open = off > 0.02 ? 0.5 : 0;
    const fingers = new THREE.Vector3(-0.72 * o.nx, 0.69, -0.72 * o.nz).applyQuaternion(inv), palm = new THREE.Vector3(-0.69 * o.nx, -0.72, -0.69 * o.nz).applyQuaternion(inv);
    const pos = _p.clone().sub(eye).add(new THREE.Vector3(o.nx * off, 0, o.nz * off)).applyQuaternion(inv);
    pos.z *= k;
    pos.addScaledVector(palm, -0.03).addScaledVector(fingers, -0.085);
    pos.y -= (1 - w) * 0.6;
    return { pos, fingers, palm, curl: [1.25 - open, 1.3 - open, 1.35 - open, 1.4 - open], thumb: 0.7, tuck: open ? 0 : 0.6 };
  };
  return { left: grip(0), right: grip(1) };
}
