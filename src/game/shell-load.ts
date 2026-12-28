// The shotgun loaded a shell at a time (2026-12-28): the pack's magazine movement put an empty hand under the gun once
// for every shell, and none was seen. Our left hand is led by our own way of it (as ./clip-load.ts leads the right one on
// the Mosin): down for a shell, up under the gun with it across the fingers, and its thumb behind it pushing it forward
// into the tube. The shell is the 12 gauge one that lies about as loot.
import * as THREE from 'three';
import type { HandsOn } from './hands-on';
import type { FpHold } from './fp-hold';

/** the hand under the port, a shell by its brass between the thumb and the first two fingers, the rest of it standing out ahead of them where it is seen (the gun's own space, as in ./fp-hold.ts) */
export const SHELL_HOLD: FpHold = {
  at: [-0.173, -0.142, -0.038], fingers: [0.75, 0.55, 0.2], palm: [-0.55, 0.75, 0.2],
  curl: [[0.4, 0.5, 0.35], [0.45, 0.55, 0.35], [0.8, 0.9, 0.5], [1, 1.1, 0.6]], thumb: [0.1, 0.045, 0.012], bow: [-0.2, 0.3, 0.93],
};
/** the middle of the shell as it is offered up to the port, how far it is pushed on from there, and where the hand goes for the next (the same space) */
const PORT = { at: [-0.088, -0.047, -0.006] as const, push: [0.058, 0.028] as const, pocket: [-0.06, -0.26, -0.12] as const };
/** the reload's own times: the first shell, one shell, and the end of it (see Weapons.reload) */
export const SHELL_TIMES = { first: 0.55, each: 0.48, last: 0.5 };
/** when the shell `k` is heard to go in, from the start */
export const shellHeard = (k: number) => SHELL_TIMES.first + (k + 0.62) * SHELL_TIMES.each;
const span = THREE.MathUtils.smoothstep;

export class ShellLoad {
  readonly shell = new THREE.Group();
  private off = new THREE.Vector3();

  /** @param on the gun's body @param shell the shell's own mesh, whichever way it lies */
  constructor(private hands: HandsOn, on: THREE.Object3D, shell: THREE.Mesh) {
    hands.lead('L', on, SHELL_HOLD);
    shell.geometry.boundingBox ?? shell.geometry.computeBoundingBox();
    const one = new THREE.Mesh(shell.geometry, shell.material), box = shell.geometry.boundingBox!, size = box.getSize(new THREE.Vector3());
    one.position.copy(box.getCenter(new THREE.Vector3())).negate();
    one.castShadow = false;
    // (along the barrel, its brass to the thumb)
    if (size.z > size.x) this.shell.rotation.y = -Math.PI / 2;
    this.shell.add(one);
    this.shell.visible = false;
    on.add(this.shell);
  }

  /** Where it is this far into loading `n` of them in `dur`; called with no time, put away. Before the arms are posed. */
  pose(t = -1, dur = 0) {
    const { first, each, last } = SHELL_TIMES, end = dur - last;
    const held = t < 0 ? 0 : span(t, 0.1, 0.36) * (1 - span(t, end + 0.02, end + 0.3));
    if (held <= 0) {
      this.shell.visible = false;
      this.hands.led('L', 0);
      return;
    }
    const p = t < first ? 0 : t >= end ? 1 : ((t - first) / each) % 1;
    const away = t < first ? span(t, 0.12, 0.45) : (1 - span(p, 0, 0.42)) + span(p, 0.76, 1);
    const push = span(p, 0.44, 0.7) * (1 - span(p, 0.78, 1));
    this.off.set(PORT.pocket[0] * away + PORT.push[0] * push, PORT.pocket[1] * away + PORT.push[1] * push * 0.4, PORT.pocket[2] * away);
    this.hands.led('L', held, this.off);
    this.shell.visible = t >= first && t < end && p < 0.74;
    this.shell.position.set(PORT.at[0] + this.off.x, PORT.at[1] + this.off.y + PORT.push[1] * push * 0.6, PORT.at[2] + this.off.z);
  }
}
