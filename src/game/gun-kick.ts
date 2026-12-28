// How a gun jumps in the hands with a shot, over what its pack has drawn. The packs draw a rifle's shot as a shove straight
// back, five centimetres and no climb: from behind it nothing was seen to happen but the flash ("muzzle animations on
// weapon is bad etc needs a lot more polish"). A gun turns about the shoulder it is held to: its muzzle goes up, a little to
// one side, and comes down past where it was before it is still. (What the shot does to the aim is `kickOf`, in the sim:
// this moves no round.)

import * as THREE from 'three';

/** how far each muzzle climbs with a shot, degrees, on top of its pack's own; and how much of a pack's drawing is taken where
 * that is one pistol's flip played on them all, a .45's: on the 9 mm it is less, and on a gun that fires thirteen a second a
 * third of it (the MPA30 shook ten degrees up and down) */
const CLIMB: Record<string, number> = {
  mosin: 3.2, mosin9130: 3.5, sniper50: 4.4, barrett: 3.6, vssk: 2.4, benelli: 4, m32: 3, db12: 1.5,
  ak: 1.5, a91: 1.4, aks74u: 0.7, ar15: 0.9, mpa: 0.5, scorpion: 0.3, mp7a1: 0.4,
  deagle: 7, colt: 1.5, flare_gun: 3,
};
const DRAWN: Record<string, number> = { mpa: 0.35, m9: 0.8 };
/** at the sights the cheek goes with the stock: this much of the climb, and of a pack's shove at the eye, is left */
const AIMED = { climb: 0.3, shove: 0.3 };

/** a spring stepped short enough to stay stable whatever the frame */
class Turn {
  x = 0;
  v = 0;
  step(dt: number, k: number, d: number) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-k * this.x - d * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export class GunKick {
  private up = new Turn();
  private side = new Turn();
  private roll = new Turn();
  private heavy = false;

  /** the shot of this gun */
  fire(id: string, heavy: boolean) {
    const deg = CLIMB[id] ?? 0;
    if (!deg) return;
    this.heavy = heavy;
    const { k } = this.spring();
    // (a push of v takes such a spring to 0.53 of v over its own rate)
    const push = (THREE.MathUtils.degToRad(deg) * Math.sqrt(k)) / 0.53, one = Math.random() < 0.62 ? 1 : -1;
    // (what is left of the last shot's climb is carried on from, not stacked up: a string held open sits a little high and shakes)
    this.up.v = Math.max(this.up.v, 0) * 0.3 + push * (0.88 + Math.random() * 0.24);
    this.side.v += push * one * (0.1 + Math.random() * 0.16);
    this.roll.v -= push * one * (0.12 + Math.random() * 0.2);
  }

  /** a heavy one is slower up and slower home */
  private spring() {
    return this.heavy ? { k: 210, damp: 16.5 } : { k: 420, damp: 23 };
  }

  /** this frame's: laid over the turn the gun stands in (radians: muzzle up, to the left, top to the left), about the shoulder */
  step(dt: number, ads: number, pos: THREE.Vector3, rot: THREE.Euler) {
    const { k, damp } = this.spring(), part = 1 - (1 - AIMED.climb) * ads;
    const up = this.up.step(dt, k, damp) * part, side = this.side.step(dt, k, damp) * part, roll = this.roll.step(dt, k * 0.8, damp) * part;
    rot.x += up;
    rot.y += side;
    rot.z += roll;
    // (the shoulder: a hand under the eye and a little behind it, and off to the right from the hip)
    const y = pos.y + 0.16 - 0.06 * ads, z = pos.z - 0.05, x = pos.x - 0.1 * (1 - ads);
    pos.y -= z * up;
    pos.z += y * up - x * side;
    pos.x += z * side;
  }

  still() {
    for (const t of [this.up, this.side, this.roll]) t.x = t.v = 0;
  }
}

/** how much of its pack's drawing of a shot is played for this gun */
export const drawnShot = (id: string | undefined) => DRAWN[id ?? ''] ?? 1;
/** how much of what a pack shoves a gun back at the eye is taken off again, by how far the sights are up: through a ring twelve
 * centimetres off, five more were half the picture */
export const shoveTaken = (ads: number) => (1 - AIMED.shove) * ads;

/**
 * A pair of guns lies low across the picture, and each comes up to fire: raised in this long, held up after its last shot, let
 * down in this long, seconds (each was up in one frame and down in one frame). And this much of the way its pack has it: all
 * of it stood the gun's back plate over the horizon, a third of the picture high.
 */
export const PAIR_UP = { raise: 0.075, hold: 0.6, lower: 0.45, part: 0.55 };
/** where one of a pair throws its cases from: over the magazine, on the right of it, in the gun's own metres (neither model has its port as a piece) */
export const PAIR_PORT = new THREE.Vector3(0.06, 0.072, 0.02);
