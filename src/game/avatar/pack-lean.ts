// A pack hangs from the shoulders and lies on the small of the back. Hung on the chest alone it went where the chest went,
// and whoever crouched or knelt had its lower end standing off behind them (seen in the trailer's first cut, 2026-12-28).
// So everything carried on the back tips about the shoulders by what the small of the back has moved, seen from the chest.
import * as THREE from 'three';

type Rest = { bone: THREE.Object3D; inv: THREE.Matrix4 };
/** the shoulders and the small of the back at rest, on the back's own surface, metres (the back is at +z) */
const TOP = new THREE.Vector3(0, 1.36, 0.1), LOW = new THREE.Vector3(0, 1.0, 0.1);
/** how much of it a pack follows (a bent back is round, and the pack lies on its middle too), and the most it tips, forward and back */
const SHARE = 0.8, MOST = [0.6, 0.35] as const;
const at = new THREE.Matrix4(), up = new THREE.Matrix4(), p = new THREE.Vector3();

export class PackLean {
  /** what is carried on the back hangs in this, on the chest */
  readonly group = new THREE.Group();
  private readonly rest: THREE.Matrix4;
  private readonly low: THREE.Vector3;
  private tipped = 0;

  constructor(private readonly chest: Rest, private readonly loin: Rest) {
    this.group.matrixAutoUpdate = false;
    this.rest = chest.inv.clone().invert();
    this.low = LOW.clone().applyMatrix4(loin.inv);
    chest.bone.add(this.group);
  }

  /** @param on something stiff is carried on the back. Reads the bones' own turns, so it needs nothing worked out in the world. */
  update(on: boolean): void {
    let tip = 0;
    if (on) {
      at.identity();
      for (let b: THREE.Object3D | null = this.chest.bone; b && b !== this.loin.bone; b = b.parent) at.premultiply(up.compose(b.position, b.quaternion, b.scale));
      p.copy(this.low).applyMatrix4(at.invert()).applyMatrix4(this.rest).sub(TOP);
      tip = -SHARE * THREE.MathUtils.clamp(Math.atan2(p.z, -p.y), -MOST[0], MOST[1]);
    }
    if (Math.abs(tip - this.tipped) < 0.002) return;
    this.tipped = tip;
    // (about the shoulders, in the body's resting frame, handed to the chest)
    this.group.matrix.copy(this.chest.inv).multiply(at.makeTranslation(TOP)).multiply(up.makeRotationX(tip)).multiply(at.makeTranslation(-TOP.x, -TOP.y, -TOP.z)).multiply(this.rest);
    this.group.matrixWorldNeedsUpdate = true;
  }
}
