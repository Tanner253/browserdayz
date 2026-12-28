// Eating, drinking and looking through a pair of glasses: when the thing is at the mouth and how it is turned there, for
// one's own hands (weapons.ts) and for the arms everybody else sees (avatar/gestures.ts) alike. Food and drink bobbed
// about a hand's length out in front of the face, tipped at nobody, on a beat that was not the sound's (2026-12-27).

import * as THREE from 'three';

/** the first bite or gulp is heard this far into it, and one more each time so long after (frame.ts plays them) */
export const BITE = { first: 0.55, every: 1.05, last: 0.4 };

/** out of a tin: tipped to the lips, as nobody has a spoon */
const TINS = new Set(['beans', 'tomatoes', 'sprats', 'condensed', 'sardines']);

const ss = THREE.MathUtils.smoothstep;

export interface Mouth {
  /** how near the mouth it is, 0 where it is held, 1 there */
  near: number;
  /** how far up its bottom is tipped, radians over level (a bottle's and a tin's); null for what is bitten into */
  tip: number | null;
  /** a bite being torn off, 0..1 */
  tug: number;
}

/** `t` seconds into eating or drinking something, `dur` of them in all */
export function atMouth(kind: 'eat' | 'drink', id: string, t: number, dur: number): Mouth {
  const over = 1 - ss(t, dur - 0.42, dur - 0.06);
  if (kind === 'drink') {
    // up to the lips and kept there, higher as it empties, a nod of it to each gulp
    const near = ss(t, 0.08, 0.5) * over, g = (t - BITE.first) / 0.25;
    return { near, tip: THREE.MathUtils.lerp(-0.02, 0.34, ss(t, 0.4, dur)) + (g > 0 ? 0.035 * Math.sin(g * Math.PI * 2) * over : 0), tug: 0 };
  }
  // a bite, and let down while it is chewed; the next
  let bite = 0, tug = 0;
  for (let at = BITE.first; at < Math.max(BITE.first + 0.01, dur - BITE.last); at += BITE.every) {
    bite = Math.max(bite, ss(t, at - 0.32, at - 0.02) * (1 - ss(t, at + 0.2, at + 0.52)));
    tug = Math.max(tug, ss(t, at, at + 0.1) * (1 - ss(t, at + 0.16, at + 0.4)));
  }
  const up = ss(t, 0.05, 0.45) * over;
  return { near: up * (0.22 + 0.78 * bite), tip: TINS.has(id) ? -0.12 + 0.3 * bite : null, tug };
}

/** where the lips are from the eye, and how far to the right what is tipped to them points */
const LIPS = { sip: new THREE.Vector3(0.004, -0.072, -0.062), bite: new THREE.Vector3(0.008, -0.088, -0.135), aside: 0.24 };

/** a pair of glasses at the eyes, in the eye's space */
export const atEyes = (size: THREE.Vector3) => new THREE.Vector3(0, 0.012, -(size.z / 2 + 0.016));

/** what of a shape is not its strap: each piece of it that hangs together, but the ones nearly as long as the whole (the strap 23 cm of 29, both barrels 15) */
function strapless(geo: THREE.BufferGeometry, whole: number): THREE.BufferGeometry {
  const at = geo.getAttribute('position'), idx = geo.index;
  if (!idx) return geo;
  const seen = new Map<string, number>(), up = new Int32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    const key = `${Math.round(at.getX(i) * 2e4)},${Math.round(at.getY(i) * 2e4)},${Math.round(at.getZ(i) * 2e4)}`, had = seen.get(key);
    up[i] = had ?? i;
    if (had === undefined) seen.set(key, i);
  }
  const top = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < idx.count; i += 3) for (const j of [1, 2]) up[top(idx.getX(i + j))] = top(idx.getX(i));
  const box = new Map<number, THREE.Box3>(), v = new THREE.Vector3();
  for (let i = 0; i < idx.count; i++) {
    const n = idx.getX(i), t = top(n);
    let b = box.get(t);
    if (!b) box.set(t, (b = new THREE.Box3()));
    b.expandByPoint(v.fromBufferAttribute(at, n));
  }
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const s = box.get(top(idx.getX(i)))!.getSize(v);
    if (Math.max(s.x, s.y, s.z) < whole * 0.7) keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
  }
  if (!keep.length || keep.length === idx.count) return geo;
  const out = new THREE.BufferGeometry();
  // (its points are the ones it had; only which of them are drawn is its own)
  for (const n of Object.keys(geo.attributes)) out.setAttribute(n, geo.getAttribute(n));
  out.setIndex(keep);
  const b = (out.boundingBox = new THREE.Box3());
  for (const n of keep) b.expandByPoint(v.fromBufferAttribute(at, n));
  out.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  return out;
}

const BARE = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** a pair of glasses as they are held: their strap round the neck and not in the hands (its loop lay out flat, as on a table), standing on their middle; and how big they are without it */
export function glasses(model: THREE.Object3D): { obj: THREE.Group; size: THREE.Vector3 } {
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let bare = BARE.get(m.geometry);
    if (!bare) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const s = m.geometry.boundingBox!.getSize(new THREE.Vector3());
      BARE.set(m.geometry, (bare = strapless(m.geometry, Math.max(s.x, s.y, s.z))));
    }
    m.geometry = bare;
  });
  const box = new THREE.Box3().setFromObject(model), mid = box.getCenter(new THREE.Vector3());
  model.position.sub(mid.setY(box.min.y));
  const obj = new THREE.Group();
  obj.add(model);
  return { obj, size: box.getSize(new THREE.Vector3()) };
}

const _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

/** in one's own hands: `pos` and `quat` (where it is held, in the eye's space) carried to the mouth */
export function toMouth(m: Mouth, size: THREE.Vector3, pos: THREE.Vector3, quat: THREE.Quaternion) {
  const turn = new THREE.Quaternion(), to = new THREE.Vector3();
  if (m.tip !== null) {
    // (its top at the lips, the rest of it out ahead and a little to the right, its bottom as high as it is tipped)
    turn.setFromAxisAngle(_y, -LIPS.aside).multiply(_q.setFromAxisAngle(_x, Math.PI / 2 + m.tip));
    to.copy(LIPS.sip).addScaledVector(_v.set(0, 1, 0).applyQuaternion(turn), -size.y / 2);
  } else {
    // (its near side at the teeth, turned a little about as a bite is torn off)
    turn.setFromAxisAngle(_x, 0.5 + 0.3 * m.tug).multiply(_q.setFromAxisAngle(_y, -0.35 - 0.3 * m.tug));
    to.copy(LIPS.bite).addScaledVector(_v.set(0, -0.35, -1), Math.min(size.y, size.z) * 0.5);
    to.y -= 0.014 * m.tug;
    to.z -= 0.012 * m.tug;
  }
  // (round the front of the chin and up to it, not straight through the picture)
  pos.lerp(to, m.near);
  pos.y -= 0.03 * Math.sin(Math.PI * m.near);
  quat.slerp(turn, m.near);
}
