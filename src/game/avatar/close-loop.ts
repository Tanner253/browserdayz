import * as THREE from 'three';

const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _e = new THREE.Quaternion(), _i = new THREE.Quaternion();
const closed = new WeakSet<THREE.AnimationClip>();

/**
 * A movement played round and round whose end is not its beginning ("party" was 16 degrees out at the join): over its last
 * `over` seconds each joint is brought to where it begins. One that closes already (to within a degree and a half, a
 * centimetre) is left exactly as it was captured. Done once to a clip, which every body shares.
 */
export function closeLoop(clip: THREE.AnimationClip, over = 0.5) {
  if (closed.has(clip)) return clip;
  closed.add(clip);
  const from = clip.duration - Math.min(over, clip.duration * 0.3);
  for (const t of clip.tracks) {
    const n = t.getValueSize(), v = t.values, last = v.length - n, quat = n === 4;
    if (last <= 0) continue;
    if (quat) {
      _a.fromArray(v, 0);
      _b.fromArray(v, last);
      if (_a.angleTo(_b) < 0.026) continue;
      _e.copy(_b).invert().multiply(_a);
      if (_e.w < 0) _e.set(-_e.x, -_e.y, -_e.z, -_e.w);
    } else if (Math.hypot(...Array.from({ length: n }, (_, k) => v[k] - v[last + k])) < 0.01) continue;
    const off = Array.from({ length: n }, (_, k) => v[k] - v[last + k]);
    for (let i = 0; i < t.times.length; i++) {
      const k = THREE.MathUtils.smoothstep(t.times[i], from, clip.duration);
      if (k <= 0) continue;
      if (quat) _a.fromArray(v, i * 4).multiply(_i.identity().slerp(_e, k)).toArray(v, i * 4);
      else for (let j = 0; j < n; j++) v[i * n + j] += off[j] * k;
    }
  }
  return clip;
}
