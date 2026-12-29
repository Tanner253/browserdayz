import type { Physics } from '../core/physics';
import type { Ears } from '../core/weather-sound';

const WAYS = 8, STEPS = [1, 2, 3.2, 4.8, 7];

/**
 * Whether there is a roof over the eye, and how near the nearest way out from under it. Asked some six times a second: a ray
 * up, and under a roof two of the eight ways round besides, each looked along for the first place with nothing over it.
 */
export class Shelter implements Ears {
  roof = false;
  height = 12;
  open = 0;
  side = 0;
  forest = false;
  under = 0;
  private readonly ways = new Float32Array(WAYS);
  private next = 0;

  /** @param right the way that is right of where one looks */
  look(physics: Physics, eye: { x: number; y: number; z: number }, right: { x: number; z: number }, skip?: Parameters<Physics['raycast']>[4]) {
    const up = { x: 0, y: 1, z: 0 }, over = physics.raycast(eye, up, 12, undefined, skip);
    this.roof = over !== null;
    this.height = over?.toi ?? 12;
    if (!over) {
      this.ways.fill(0);
      this.open = this.side = 0;
      return;
    }
    for (let k = 0; k < 2; k++, this.next = (this.next + 1) % WAYS) {
      const a = (this.next / WAYS) * 2 * Math.PI, dir = { x: Math.cos(a), y: 0, z: Math.sin(a) };
      const clear = physics.raycast(eye, dir, STEPS[STEPS.length - 1] + 0.3, undefined, skip)?.toi ?? Infinity;
      const out = STEPS.find((d) => d < clear - 0.2 && !physics.raycast({ x: eye.x + dir.x * d, y: eye.y, z: eye.z + dir.z * d }, up, 12, undefined, skip));
      this.ways[this.next] = out === undefined ? 0 : 1 - (0.85 * (out - STEPS[0])) / (STEPS[STEPS.length - 1] - STEPS[0]);
    }
    let all = 0, to = 0;
    this.open = 0;
    this.ways.forEach((w, i) => {
      const a = (i / WAYS) * 2 * Math.PI;
      this.open = Math.max(this.open, w);
      all += w;
      to += w * (Math.cos(a) * right.x + Math.sin(a) * right.z);
    });
    this.side = all > 0 ? (0.45 * to) / all : 0;
  }
}
