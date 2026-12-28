// The Mosin's clip going in (2026-12-28). Its reload was the bolt drawn back, held back for two seconds by the pack's own
// hand, and run home: no pack we have draws a clip, and nothing was seen to go into the rifle. So with the bolt open our
// right hand is led by our own way of it: down for the clip, up with its five rounds standing one on another, set in the
// open action, pushed down into the magazine under the thumb, and back to the bolt the pack then closes.
// The rounds are the rifle's own round; the strip of steel that holds them is not in the model and is not drawn.
import * as THREE from 'three';
import type { HandsOn } from './hands-on';
import type { FpHold } from './fp-hold';

/** the hand at the open action, its thumb on the top round (the gun's own space, as in ./fp-hold.ts) */
export const CLIP_HOLD: FpHold = {
  at: [-0.262, 0.112, 0.052], fingers: [0.93, -0.32, -0.18], palm: [-0.12, -0.2, -0.97],
  curl: [[0.55, 0.75, 0.4], [0.75, 0.9, 0.5], [0.95, 1.1, 0.6], [1.05, 1.15, 0.65]], thumb: [0.082, 0.058, 0.03], bow: [-0.3, 0.2, 0.93],
};
/** where the middle of the lowest round stands set in the action, how far apart they stand, how far down they are pushed, and where the hand goes for them */
const CLIP = { x: -0.166, y: 0.058, z: -0.015, step: 0.0128, push: 0.062, pocket: [-0.1, -0.34, 0.1] as const };
/** the bolt is right back at the one, and starts home at the other from the end (see poseAct) */
export const CLIP_TIMES = { open: 0.55, shut: 0.5 };
const span = THREE.MathUtils.smoothstep;
/** how far through the hand's way it is at `t`: it begins as the bolt comes to a stop, and is done as the bolt starts home */
const START = CLIP_TIMES.open - 0.08;
const way = (dur: number) => Math.max(0.1, dur - CLIP_TIMES.shut - START);
/** when each of the rounds is heard to go down */
export const clipHeard = (dur: number, n: number) => Array.from({ length: n }, (_, k) => START + way(dur) * (0.6 + (0.22 * (k + 0.5)) / n));

export class ClipLoad {
  readonly rounds = new THREE.Group();
  private off = new THREE.Vector3();

  /** @param round the gun's own round, as it is hung on `on`, the body */
  constructor(private hands: HandsOn, on: THREE.Object3D, round: THREE.Object3D) {
    hands.lead('R', on, CLIP_HOLD);
    const box = new THREE.Box3(), at = new THREE.Vector3();
    round.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox!).getCenter(at);
      for (let k = 0; k < 5; k++) {
        const one = new THREE.Mesh(m.geometry, m.material);
        one.position.set(-at.x, k * CLIP.step - at.y, -at.z);
        one.userData.nth = k;
        one.castShadow = false;
        this.rounds.add(one);
      }
    });
    this.rounds.visible = false;
    on.add(this.rounds);
  }

  /** Where it is this far into a reload that takes `dur`, with `n` rounds in the clip; called with no time, put away. Before the arms are posed. */
  pose(t = -1, dur = 0, n = 5) {
    const k = (t - START) / way(dur);
    if (t < 0 || k <= 0 || k >= 1) {
      this.rounds.visible = false;
      this.hands.led('R', 0);
      return;
    }
    // (away down to the pocket, up over the action and set in it, a beat, and down: pushed harder at the end of it)
    const away = span(k, 0, 0.22) * (1 - span(k, 0.24, 0.5)), push = span(k, 0.56, 0.84);
    const held = span(k, 0, 0.14) * (1 - span(k, 0.87, 1));
    // (it comes over the top of the action and is let down into it, not in through its side)
    const over = span(k, 0.24, 0.42) * (1 - span(k, 0.44, 0.52));
    this.off.set(...CLIP.pocket).multiplyScalar(away);
    this.off.y += 0.03 * over - CLIP.push * push + 0.03 * span(k, 0.86, 0.95);
    this.hands.led('R', held, this.off);
    this.rounds.visible = k > 0.23 && k < 0.88;
    this.rounds.position.set(CLIP.x + this.off.x, CLIP.y + this.off.y, CLIP.z + this.off.z);
    for (const o of this.rounds.children) o.visible = o.userData.nth >= 5 - n;
  }
}
