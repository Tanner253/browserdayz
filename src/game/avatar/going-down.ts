// Somebody killed at a run, going down with the run still in them (src/sim/run-down.ts): their legs go on under them as
// the fall comes in (deathRun in deeds.ts), and the whole of them on over the ground, ever slower, to where the server
// says the body lies; so what fell is what is searched. The pace it begins at is the pace they were seen to run at.

import * as THREE from 'three';
import { MOVES } from './deeds';

const G = {
  /** how long they go on over the ground, seconds; how much of their pace is the fall's own (its hips go ahead of its feet), m/s */
  secs: 0.85, own: 1,
  /** how soon they face the way they fall, a second */
  faces: 9,
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class GoingDown {
  t = 0;
  private from: THREE.Vector3;
  private to: THREE.Vector3;
  private pow: number;

  private constructor(at: THREE.Vector3, to: THREE.Vector3, private yaw: number, speed: number, private ground: ((x: number, z: number) => number) | null) {
    this.from = at.clone();
    this.to = to;
    this.pow = THREE.MathUtils.clamp(((speed - G.own) * G.secs) / Math.max(0.05, Math.hypot(to.x - at.x, to.z - at.z)), 1.15, 3);
  }

  /**
   * Null where it is no such fall: they were not running, or the body lies behind them (they fell where they stood).
   * `ground` how high the land is: where both ends are on it, they go over it and not through it.
   */
  static of(at: THREE.Vector3, speed: number, lies: { x: number; y: number; z: number; rot: number }, ground: ((x: number, z: number) => number) | null = null): GoingDown | null {
    const run = MOVES.deathRun?.rest, flat = MOVES.deathF?.rest;
    if (!run || !flat || speed < 2.2) return null;
    // (its hips come to lie where those of a body on its face do, laid there: by as much as the two falls differ)
    const s = Math.sin(lies.rot), c = Math.cos(lies.rot), on = flat[0] - run[0], left = flat[1] - run[1];
    const to = new THREE.Vector3(lies.x - s * on - c * left, lies.y, lies.z - c * on + s * left);
    if (-(to.x - at.x) * s - (to.z - at.z) * c < 0.25 || Math.abs(to.y - at.y) > 1.5) return null;
    const lain = (p: THREE.Vector3) => !!ground && Math.abs(ground(p.x, p.z) - p.y) < 0.06;
    return new GoingDown(at, to, lies.rot, speed, lain(at) && lain(to) ? ground : null);
  }

  /** this frame of it: where they are and how fast they go, written; @returns the way they face */
  step(dt: number, pos: THREE.Vector3, vel: THREE.Vector3, yaw: number): number {
    const x = pos.x, z = pos.z;
    this.t += dt;
    const k = 1 - Math.pow(1 - Math.min(1, this.t / G.secs), this.pow);
    pos.lerpVectors(this.from, this.to, k);
    if (this.ground) pos.y = this.ground(pos.x, pos.z);
    vel.set(0, 0, 0);
    if (dt > 0) (vel.x = (pos.x - x) / dt), (vel.z = (pos.z - z) / dt);
    return yaw + wrap(this.yaw - yaw) * (1 - Math.exp(-G.faces * dt));
  }

  /** whether `at` seconds of it went by in this frame (its knees come down, its chest) */
  passed(at: number, dt: number) {
    return this.t >= at && this.t - dt < at;
  }
}
