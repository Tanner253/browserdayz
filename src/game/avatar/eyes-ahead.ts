// The head held to the way the body looks, whatever the movement under it does with it. Two of the captures look
// elsewhere: the walk behind a gun is an archer's, who looks along the bow, and everybody who walked with a gun in
// their hands looked 50 degrees off to their left; flat out, the head swung 25 degrees to either side with the shoulders
// at every step, and looked at the ground (measured 2026-12-28, progress/people-tools/yaw-probe.js). A runner's
// shoulders turn under a head that does not: the eyes are on what is ahead.
import * as THREE from 'three';
import type { Avatar } from '../avatar';

/** how much of a movement's own turning of the head is taken out; how far down it may look of itself (radians), and how much of what is past that is taken out */
const AHEAD = { turn: 0.9, down: 0.1, lift: 0.7 };
const UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), way = new THREE.Vector3(), right = new THREE.Vector3(), m = new THREE.Matrix4();

/** @param k how much of it (none lying dead, dancing, sitting) */
export function eyesAhead(a: Avatar, k: number) {
  const face = a.gearRest.get('Head'), n = a.neck.length;
  if (!face || !n || k < 0.01) return;
  face.bone.updateWorldMatrix(true, false);
  at.set(0, 0, -1).transformDirection(m.multiplyMatrices(face.bone.matrixWorld, face.inv));
  way.set(0, 0, -1).applyQuaternion(a.root.quaternion);
  const off = Math.atan2(at.x, at.z) - Math.atan2(way.x, way.z), turn = Math.atan2(Math.sin(off), Math.cos(off));
  const down = Math.min(0, Math.asin(THREE.MathUtils.clamp(at.y, -1, 1)) + AHEAD.down);
  if (Math.abs(turn) < 0.01 && down > -0.01) return;
  right.crossVectors(way, UP).normalize();
  // (half of it the neck's, half the head's own)
  for (const b of a.neck) {
    a.turn(b, UP, (-turn * AHEAD.turn * k) / n);
    if (down) a.turn(b, right, (-down * AHEAD.lift * k) / n);
  }
}
