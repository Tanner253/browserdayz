// Tracers: one round in four of an automatic's, one in five of a rifle's, none from a pistol, a shotgun or anything quieted
// (the owner's navigator, 2026-12-27). Thin and brief: what is seen is the way a round went in the last sixtieth of a second,
// drawn by the card that draws the sparks (effects/bit-shade.ts), and nothing of it is a light. Looks only: the round flies as it did.
import * as THREE from 'three';
import { ITEMS } from '../sim/items';
import { shotOf } from '../sim/gunplay';

/** a stretch of a round's way, to be drawn this frame */
export interface Streak { p: THREE.Vector3; way: THREE.Vector3; size: number; glow: number }

/** what a round that is seen carries: how far its muzzle was from the line it is flown on, and how far out it is first seen */
export interface Trace { off: THREE.Vector3; from: number }

const EXPOSURE = 1 / 60, HOT = new THREE.Color(6.2, 3.5, 0.45);
const _dir = new THREE.Vector3(), _head = new THREE.Vector3(), _to = new THREE.Vector3();

export class Tracers {
  /** rounds fired by each hand, for which of them is the one seen */
  private readonly fired = new WeakMap<object, number>();
  private readonly pool: Streak[] = [];
  private used = 0;
  readonly colour = HOT;

  /** @returns whether this round of theirs is one that is seen, or null */
  next(who: object, weapon: string, quiet: boolean, off: THREE.Vector3, own: boolean): Trace | null {
    const w = ITEMS[weapon]?.weapon;
    if (!w || quiet || w.launches || w.kind === 'pistol' || shotOf(weapon).pellets > 1) return null;
    const n = (this.fired.get(who) ?? 0) + 1;
    this.fired.set(who, n);
    if (n % (w.kind === 'auto' ? 4 : 5)) return null;
    // (the one firing sees it from a little way out: at the muzzle the flame hides it, and a line begun at one's own eye is a bar across the picture)
    return { off: off.clone(), from: own ? 14 : 1 };
  }

  /**
   * A round has come to `at`, going `vel`, `flown` metres from where it was fired. Its line is drawn from the muzzle's side of
   * the aim to the aim itself over the first sixty metres, as it is seen to leave the barrel and lands where it was aimed.
   */
  seen(t: Trace, at: THREE.Vector3, vel: THREE.Vector3, flown: number, moved: number, eye: THREE.Vector3) {
    const speed = vel.length();
    let long = Math.min(flown - t.from, Math.max(moved, speed * EXPOSURE));
    if (long < 0.5 || speed < 60) return;
    _dir.copy(vel).divideScalar(speed);
    _head.copy(at).addScaledVector(t.off, Math.max(0, 1 - flown / 60));
    _to.copy(_head).sub(eye);
    // (a card is laid out from its middle: one that runs away from the eye is held short enough for that to be true of its ends)
    const far = _to.length(), sees = Math.abs(_to.dot(_dir)) / Math.max(1, far);
    long = Math.min(long, (0.62 * far) / Math.max(0.12, sees));
    const s = (this.pool[this.used] ??= { p: new THREE.Vector3(), way: new THREE.Vector3(), size: 0, glow: 0 });
    this.used++;
    s.p.copy(_head).addScaledVector(_dir, -long / 2);
    s.way.copy(_dir).multiplyScalar(long);
    // (the card three pixels wide wherever it is, its bright middle about one: at one pixel for the card nothing was seen
    // of it at all. Far off it is the fainter for it)
    s.size = Math.max(0.035, far * 0.0034);
    s.glow = Math.min(1, 0.45 + 24 / (24 + far)) * Math.min(1, (flown - t.from) / 12);
  }

  /** what is to be drawn this frame, and gone after it */
  take(draw: (s: Streak) => void) {
    for (let i = 0; i < this.used; i++) draw(this.pool[i]);
    this.used = 0;
  }
}
