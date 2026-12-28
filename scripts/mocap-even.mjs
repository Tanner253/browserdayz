// A walk or a run whose left and right steps are one step (the owner, 2026-12-28, of a walk behind a gun: "looks like hes
// limping"). Captured, people favour a leg: the walk's left foot reached 70 cm ahead and its right 62, and over and over on
// a loop that is a limp. Each moment is brought half way to what the other side does half a loop later, seen in a mirror.
import * as THREE from 'three';
import { readClip, writeClip } from './mocap-pose.mjs';

const at = (m) => new THREE.Vector3().setFromMatrixPosition(m), turn = (m) => { const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
const flip = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

/** how far each foot reaches ahead of the hips and behind, metres: [left ahead, left behind, right ahead, right behind] */
export function reach(doc, sk, name) {
  const c = readClip(doc, sk, name), P = sk.index('pelvis'), out = [];
  for (const s of ['l', 'r']) {
    const z = Array.from({ length: c.frames }, (_, f) => { const W = sk.pose(c.qAt(f), c.tAt(f)); return at(W[sk.index(`ball_${s}`)]).z - at(W[P]).z; });
    out.push(+Math.max(...z).toFixed(2), +Math.min(...z).toFixed(2));
  }
  return out;
}

export function even(doc, sk, name) {
  const clip = readClip(doc, sk, name), n = clip.frames, was = reach(doc, sk, name), P = sk.index('pelvis');
  const names = sk.J.map((j) => j.getName()), twin = names.map((k) => { const i = names.indexOf(k.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l'))); return i < 0 ? names.indexOf(k) : i; });
  const rest = sk.pose([], null), rq = rest.map(turn), depth = (i) => (sk.parent[i] < 0 ? 0 : 1 + depth(sk.parent[i])), order = names.map((_, i) => i).sort((a, b) => depth(a) - depth(b));
  // every joint's turn in the world and the hips' place, between two frames where half a loop falls between them
  const seen = (f) => {
    const a = Math.floor(f) % n, b = (a + 1) % n, u = f - Math.floor(f), A = sk.pose(clip.qAt(a), clip.tAt(a));
    if (u < 1e-6) return { q: A.map(turn), p: at(A[P]) };
    const B = sk.pose(clip.qAt(b), clip.tAt(b));
    return { q: A.map((m, i) => turn(m).slerp(turn(B[i]), u)), p: at(A[P]).lerp(at(B[P]), u) };
  };
  const Q = [], T = [];
  for (let f = 0; f <= n; f++) {
    const me = seen(f % n), other = seen((f % n) + n / 2), W = [], q = clip.qAt(f % n);
    for (const i of order) {
      const t = twin[i], mirrored = flip(other.q[t].clone().multiply(rq[t].clone().invert())).multiply(rq[i]);
      W[i] = me.q[i].clone().slerp(mirrored, 0.5);
      // (a joint the movement does not turn rests on the one above it, wherever that went)
      const up = sk.parent[i] < 0 ? null : W[sk.parent[i]];
      if (!q[i]) W[i] = up ? up.clone().multiply(sk.restQ[i]) : me.q[i].clone();
      else q[i] = (up ? up.clone().invert() : turn(rest[i]).multiply(sk.restQ[i].clone().invert()).invert()).multiply(W[i]).normalize();
    }
    const p = me.p.clone().add(new THREE.Vector3(-other.p.x, other.p.y, other.p.z)).multiplyScalar(0.5);
    const above = sk.parent[P] < 0 ? null : sk.pose(q, clip.tAt(f % n))[sk.parent[P]];
    Q.push(q);
    T.push(above ? p.applyMatrix4(above.clone().invert()) : p);
  }
  // (turns kept to the near way round from one frame to the next)
  for (let f = 1; f <= n; f++) for (let i = 0; i < names.length; i++) if (Q[f][i] && Q[f][i].dot(Q[f - 1][i]) < 0) { const k = Q[f][i]; k.set(-k.x, -k.y, -k.z, -k.w); }
  writeClip(doc, clip, Q, T, clip.dur);
  return { was, now: reach(doc, sk, name) };
}
