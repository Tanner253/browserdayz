// A fishing rod as it is held (2026-12-27; the fishing itself is src/game/fishing.ts): stood on its butt with its own line
// up the middle of the fist and its reel away from the holder, its blank bent toward the reel by what pulls on the line,
// and the place of its tip, which the line runs from. A rod's points stand off its line (the reel, the rings), so where
// the line is cannot be found as a handle's is (handleAt in weapons.ts): it is said here for the one with a reel.

import * as THREE from 'three';

/** where the blank stands in the model (x, z; null: found from its butt), which way its reel hangs, and how far up it begins to bend */
const LINE: Record<string, { at: [number, number] | null; reel: [number, number]; from: number }> = {
  fishing_rod: { at: [0.067, -0.011], reel: [-1, 0], from: 0.42 },
  stick_rod: { at: null, reel: [0, -1], from: 0.3 },
};
/** the found one's blank is a finger thick to its very tip, as no rod's is: what is left of it at the tip */
const THIN = 0.34;
/** how far the tip comes over at a full bend, metres */
const GIVE = 0.62;

export class RodInHand {
  /** the tip in the body's own space, straight and as it is bent now */
  readonly tip = new THREE.Vector3();
  private still = new THREE.Vector3();
  private parts: { mesh: THREE.Mesh; straight: THREE.BufferGeometry; at: number[] }[] = [];
  private bent = 0;
  private tall = 0;
  private spec: (typeof LINE)[string];

  static of(id: string) {
    return id in LINE;
  }

  /** `meshes` as the model has them, its butt at y 0; each is stood here, the line of the rod at x 0, z 0 and its reel to -z */
  constructor(id: string, meshes: THREE.Mesh[], base: number) {
    this.spec = LINE[id];
    const v = new THREE.Vector3(), each = (f: (v: THREE.Vector3) => void) => {
      for (const m of meshes) for (let P = m.geometry.getAttribute('position'), i = 0; i < P.count; i++) f(v.fromBufferAttribute(P, i));
    };
    each((p) => (this.tall = Math.max(this.tall, p.y - base)));
    let [x, z] = this.spec.at ?? [0, 0], n = 0;
    if (!this.spec.at) {
      each((p) => p.y - base < 0.2 && ((x += p.x), (z += p.z), n++));
      (x /= Math.max(1, n)), (z /= Math.max(1, n));
    }
    const turn = Math.atan2(this.spec.reel[0], -this.spec.reel[1]), c = Math.cos(turn), s = Math.sin(turn);
    for (const mesh of meshes) {
      const straight = mesh.geometry, P = straight.getAttribute('position'), at: number[] = [];
      for (let i = 0; i < P.count; i++) {
        const up = P.getY(i) - base - this.spec.from;
        if (up <= 0) continue;
        at.push(i);
        if (!this.spec.at) continue;
        const k = 1 - (1 - THIN) * Math.sqrt(up / (this.tall - this.spec.from));
        P.setX(i, x + (P.getX(i) - x) * k);
        P.setZ(i, z + (P.getZ(i) - z) * k);
      }
      // (its own copy to bend: everybody else's rod is the straight one)
      if (at.length) {
        mesh.geometry = straight.clone();
        (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        this.parts.push({ mesh, straight, at });
      }
      mesh.rotation.y = turn;
      mesh.position.set(-(x * c + z * s), -base, -(-x * s + z * c));
    }
    // (the tip: the middle of what is within three centimetres of the top)
    n = 0;
    each((p) => p.y - base > this.tall - 0.03 && (this.still.add(p), n++));
    this.still.multiplyScalar(1 / Math.max(1, n));
    this.still.set((this.still.x - x) * c + (this.still.z - z) * s, this.tall, -(this.still.x - x) * s + (this.still.z - z) * c);
    this.tip.copy(this.still);
  }

  /** the blank bent by so much (0 straight, 1 a good fish) */
  bend(much: number) {
    if (Math.abs(much - this.bent) < 0.004) return;
    this.bent = much;
    const { reel, from } = this.spec, over = much * GIVE, long = this.tall - from;
    for (const { mesh, straight, at } of this.parts) {
      const P = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, S = straight.getAttribute('position'), base = -mesh.position.y;
      for (const i of at) {
        // (most of it near the tip, and what goes over comes down)
        const u = (S.getY(i) - base - from) / long, d = over * u * u;
        P.setXYZ(i, S.getX(i) + reel[0] * d, S.getY(i) - d * d * 0.55, S.getZ(i) + reel[1] * d);
      }
      P.needsUpdate = true;
    }
    this.tip.set(this.still.x, this.still.y - over * over * 0.55, this.still.z - over);
  }

  /** a copy of the body for somebody else's hands: the straight rod */
  straighten(copy: THREE.Object3D) {
    copy.traverse((o) => {
      const m = o as THREE.Mesh, p = m.isMesh && this.parts.find((q) => q.mesh.geometry === m.geometry);
      if (p) m.geometry = p.straight;
    });
    return copy;
  }
}
