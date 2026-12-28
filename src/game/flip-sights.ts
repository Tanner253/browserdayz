// Flip-up sights: the pair the MP7 came with, on the guns that came with a rail and nothing on it (the AR-15, the bolt
// rifle, the .50 and the Barrett). They had a post and a notch made here out of six blocks of steel; the owner's rule is
// "real, downloaded models only, never shapes made by hand for real things". scripts/flip-sights.mjs takes them off the
// MP7's own rail, clamps and all, stood up. On the MP7 itself they stand up when no sight is fitted and lie down under one.

import * as THREE from 'three';
import type { MeshPart } from '../core/gltf-utils';

/** where a pair stands, in the gun's own file: x of each, the top of its rail, the middle of the gun; how big (a .50's rail is
 * a broader one), and whether the gun has clamps of its own for them (the MP7) */
export interface FlipAt { rear: number; front: number; y: number; z: number; size?: number; leaves?: boolean }
export const FLIP_AT: Record<string, FlipAt> = {
  ar15: { rear: -0.166, front: 0.232, y: 0.1049, z: 0.0015 },
  mosin: { rear: -0.187, front: -0.09, y: 0.0907, z: -0.0145 },
  sniper50: { rear: 0.1, front: 0.27, y: 0.1188, z: 0.0008, size: 1.3 },
  barrett: { rear: 0.08, front: 0.5, y: 0.1043, z: 0.0026, size: 1.25 },
  mp7a1: { rear: -0.0885, front: 0.1435, y: 0.1244, z: -0.0073, leaves: true },
};
/** how far ahead of the eye the ring stands, aimed (metres): the eye's own place behind such a ring is nearer still, and there the picture's near edge cuts the gun */
export const RING_NEAR = 0.12;
/** the middle of the ring and the tip of the post, over the rail and ahead of the middle of each clamp, across (as the script prints them) */
const RING = [0.0055, 0.033, -0.0002] as const, POST = [0.005, 0.033, -0.0002] as const;

/** the pair, stood up: one thing named `irons`, and the line through it in the gun's own space */
export function flipSights(parts: MeshPart[], at: FlipAt, look: (m: THREE.Material) => THREE.Material): { irons: () => THREE.Group; notch: THREE.Vector3; post: THREE.Vector3 } {
  const size = at.size ?? 1, stand = (x: number, p: readonly [number, number, number]) => new THREE.Vector3(x + p[0] * size, at.y + p[1] * size, at.z + p[2] * size);
  const paint = parts.length ? look(parts[0].material) : null;
  return {
    irons: () => {
      const g = new THREE.Group();
      g.name = 'irons';
      for (const p of parts) {
        if (at.leaves && !p.name.endsWith('_leaf')) continue;
        const m = new THREE.Mesh(p.geometry, paint!);
        m.name = p.name;
        m.position.set(p.name.startsWith('rear') ? at.rear : at.front, at.y, at.z);
        m.scale.setScalar(size);
        m.castShadow = false;
        g.add(m);
      }
      return g;
    },
    notch: stand(at.rear, RING), post: stand(at.front, POST),
  };
}
