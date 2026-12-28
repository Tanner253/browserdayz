// How a gun is held up to be loaded, in one's own hands. The packs draw the hand going to the magazine and back, but the
// long guns are held so low that all of it went on under the picture: a rifle hung there for two seconds and was loaded.
// So the gun is brought up a little, its muzzle raised, and rolled onto its side about its own barrel, what it is loaded
// through toward the eye; and put back in time to be aimed. Looks only: how long a reload takes is the movement's own.

import * as THREE from 'three';

/** metres (right, up, toward the eye) and radians (muzzle up, muzzle to the left, top over to the left) */
export type Show = { at: [number, number, number]; turn: [number, number, number] };
const LONG: Show = { at: [-0.035, 0.05, 0], turn: [0.1, 0.06, -0.34] };
export const LOAD_SHOW: Record<string, Show> = {
  mosin: LONG, sniper50: LONG, barrett: LONG, vssk: LONG, m32: LONG,
  // (rolled further than the rest: its port is under it, and the shells were not seen going in)
  benelli: { at: [-0.045, 0.07, 0], turn: [0.12, 0.06, -0.85] },
  ak: { at: [-0.02, 0.035, 0], turn: [0.06, 0.03, -0.22] },
  a91: { at: [-0.02, 0.04, 0], turn: [0.06, 0.03, -0.24] },
  ar15: { at: [-0.02, 0.02, 0], turn: [0.05, 0.03, -0.18] },
};

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
/**
 * `pos` and `rot` moved by how far into it the loading is: up in a third of a second, down over the last half. Turned about
 * the line of the barrel (through the muzzle, in the gun's own space, a forearm behind it), not about the eye the packs are hung from.
 */
export function showLoading(id: string, t: number, dur: number, muzzle: THREE.Vector3, pos: THREE.Vector3, rot: THREE.Euler): number {
  const s = LOAD_SHOW[id];
  if (!s) return 0;
  const w = THREE.MathUtils.smoothstep(t, 0, 0.34) * (1 - THREE.MathUtils.smoothstep(t, dur - 0.5, dur - 0.04));
  if (w <= 0) return 0;
  _e.set(s.turn[0] * w, s.turn[1] * w, s.turn[2] * w);
  _v.set(muzzle.x, muzzle.y, Math.min(-0.3, muzzle.z + 0.4));
  pos.add(_v).sub(_v.applyQuaternion(_q.setFromEuler(_e)));
  pos.x += s.at[0] * w;
  pos.y += s.at[1] * w;
  pos.z += s.at[2] * w;
  rot.x += _e.x;
  rot.y += _e.y;
  rot.z += _e.z;
  return w;
}
