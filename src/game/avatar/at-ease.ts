// Standing as people stand (the owner, 2026-12-28, of a squad stood together: "they look weird and rigid lmao not natural").
// One captured clip stands everybody, its weight dead even on both feet, so three of them side by side were three of the same
// doll. Laid on it here, from the outside alone: the weight goes over one leg and stays there a while, that hip up and out,
// the other knee loose, the shoulders let down the other way; then it changes legs. When and how far is each body's own.
// The feet stay where they are (feet.ts holds them, and bends the legs to where the hips have gone). And a gun nobody is
// aiming comes down out of the shoulder after a while, as in DayZ, up again the moment it is wanted.

import * as THREE from 'three';

const EASE = {
  /** how long after coming to a stand it begins, how long it takes to be all there, seconds */
  after: 0.9, takes: 1.6,
  /** the hips: how far over the leg stood on, how far down, metres; how far tipped and turned, radians */
  over: 0.052, down: 0.016, tip: 0.085, turn: 0.1,
  /** the shoulders against them: of the tip and of the turn; and the slouch of the back, radians */
  back: 1.45, round: 1.5, slouch: 0.055,
  /** how long the weight is on one leg, from and up to, and how long it takes to go over to the other, seconds */
  stays: [7, 17], goes: 1.5,
  /** the gun let down: this long after it was last wanted, and how long that takes, seconds */
  lowers: 3.5, lowering: 1.1,
};

const _x = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class AtEase {
  /** how much of it there is, 0..1; which leg it is on (-1 left, 1 right) and going to; how long till it changes */
  private much = 0;
  private side: number;
  private to: number;
  private left: number;
  private still = 0;
  private idle = 0;
  /** how far the gun is let down, 0..1 */
  low = 0;
  /** this body's own: how much it slouches and leans, 0.7 to 1.2 */
  private own: number;

  constructor(private seed: number) {
    this.own = 0.7 + this.chance() * 0.5;
    this.to = this.side = this.chance() < 0.5 ? -1 : 1;
    this.left = this.chance() * EASE.stays[1];
  }

  private chance() {
    this.seed = (this.seed * 16807 + 11) % 2147483647;
    return (this.seed % 10007) / 10007;
  }

  /** `stood`: upright and still, nothing else being done; `wanted`: the gun is up, or has just been fired */
  step(dt: number, stood: boolean, wanted: boolean) {
    this.still = stood ? this.still + dt : 0;
    this.idle = stood && !wanted ? this.idle + dt : 0;
    const go = (v: number, to: number, takes: number) => THREE.MathUtils.clamp(v + (Math.sign(to - v) * dt) / takes, Math.min(v, to), Math.max(v, to));
    // (gone in a quarter of a second when it sets off, or is wanted: it is never waited for)
    this.much = go(this.much, this.still > EASE.after ? (wanted ? 0.35 : 1) : 0, this.still > EASE.after ? EASE.takes : 0.25);
    this.low = go(this.low, this.idle > EASE.lowers ? 1 : 0, this.idle > EASE.lowers ? EASE.lowering : 0.22);
    if ((this.left -= dt) < 0) {
      this.to = -this.to * (0.75 + this.chance() * 0.35) / Math.max(0.01, Math.abs(this.to));
      this.left = EASE.stays[0] + this.chance() * (EASE.stays[1] - EASE.stays[0]);
    }
    this.side = go(this.side, this.to, EASE.goes / 2);
  }

  /** laid on the hips and the back; `turn` turns a bone about a line in the world */
  lay(pelvis: THREE.Object3D, spine: THREE.Object3D[], neck: THREE.Object3D[], yaw: number, k: number, turn: (b: THREE.Object3D, axis: THREE.Vector3, by: number) => void) {
    const m = THREE.MathUtils.smootherstep(this.much, 0, 1) * k * this.own;
    if (m < 0.01) return;
    const s = Math.sin((THREE.MathUtils.clamp(this.side, -1, 1) * Math.PI) / 2) * m, n = spine.length, cy = Math.cos(yaw), sy = Math.sin(yaw);
    // (ahead of the body is -sin, -cos of its yaw; its right is cos, -sin. The hip stood on goes up: tipped about the way it faces)
    const ahead = _x.set(-sy, 0, -cy);
    turn(pelvis, ahead, -s * EASE.tip);
    for (const b of spine) turn(b, ahead, (s * EASE.tip * EASE.back) / n);
    for (const b of neck) turn(b, ahead, (-s * EASE.tip * (EASE.back - 1)) / neck.length);
    turn(pelvis, UP, s * EASE.turn);
    for (const b of spine) turn(b, UP, (-s * EASE.turn * EASE.round) / n);
    for (const b of neck) turn(b, UP, (s * EASE.turn * (EASE.round - 1)) / neck.length);
    const across = _x.set(cy, 0, -sy);
    for (const b of spine) turn(b, across, (-m * EASE.slouch) / n);
    for (const b of neck) turn(b, across, (m * EASE.slouch * 0.8) / neck.length);
    const p = pelvis.parent!, up = _x.setFromMatrixScale(p.matrixWorld).y || 1;
    pelvis.position.add(_x.set(cy * s * EASE.over, -Math.abs(s) * EASE.down, -sy * s * EASE.over).divideScalar(up).applyQuaternion(p.getWorldQuaternion(_q).invert()));
    pelvis.updateWorldMatrix(false, true);
  }
}
