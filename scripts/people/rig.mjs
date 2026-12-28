// A person's mesh and joints set on the game's skeleton. The mesh stays in the pose it was made in; each bone is given
// where it lies in that mesh (M), and the file's inverse bindings are those: nothing is posed twice, nothing is lost.
import * as THREE from 'three'; import { smooth } from './base.mjs';
export const V = (a) => new THREE.Vector3(...a);
/** @param T the game's own joints, name -> { at: Vector3, q: Quaternion (world), parent } at rest, metres */
export function rig(B, T) {
  const J = (n) => V(B.joints[n].head), d = (a, b) => J(a).distanceTo(J(b)), t = (n) => T.get(n).at;
  const sc = (t('thigh_l').distanceTo(t('calf_l')) + t('calf_l').distanceTo(t('foot_l'))) / (d('thigh_l', 'calf_l') + d('calf_l', 'foot_l'));
  const hip = J('thigh_l').add(J('thigh_r')).multiplyScalar(.5), hipT = t('thigh_l').clone().add(t('thigh_r')).multiplyScalar(.5), neckY = (J('neck_01').y - hip.y) * sc + hipT.y;
  // into the game's size, the hips on the game's hips, the back leant to stand as the skeleton's does
  const lean = t('neck_01').z - ((J('neck_01').z - hip.z) * sc + hipT.z), ankle = (J('foot_l').y - hip.y) * sc + hipT.y, sole = (0 - hip.y) * sc + hipT.y;
  const into = (p) => { const q = p.clone().sub(hip).multiplyScalar(sc).add(hipT); q.z += lean * Math.min(1, Math.max(0, (q.y - hipT.y) / (neckY - hipT.y))); if (q.y < ankle) q.y = ankle - (ankle - q.y) * (ankle / (ankle - sole)); return q; };
  const P = new Map(Object.keys(B.joints).map((n) => [n === 'head' ? 'Head' : n, into(J(n))]));
  const M = new Map(), Q = new Map(), S = new Map(), id = new THREE.Quaternion(), turn = (a, b) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
  // (Q: how the bone is turned from the game's rest to the mesh's own pose, in the world)
  const place = (n, p, q) => { M.set(n, p.clone()), Q.set(n, q.clone()); }, dirT = (a, b) => t(b).clone().sub(t(a)), dirP = (a, b) => P.get(b).clone().sub(P.get(a));
  for (const n of ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03']) { const p = t(n).clone(), k = (neckY - hipT.y) / (t('neck_01').y - hipT.y); if (p.y > hipT.y) p.y = hipT.y + (p.y - hipT.y) * k; place(n, p, id); }
  place('neck_01', new THREE.Vector3(0, neckY, t('neck_01').z), id); place('Head', new THREE.Vector3(0, P.get('Head').y - .02, t('Head').z), id);
  const twist = {};
  for (const s of ['l', 'r']) {
    const x = (n) => `${n}_${s}`;
    { // (the collar bone's joint is set where the game's own lies from the shoulder, in front, at the breastbone, and not where MakeHuman has it, by the
      // spine: the clips' turns of it are made for that, and from the other place a shoulder that is to drop is lifted: everybody shrugged)
      const c = dirT(x('clavicle'), x('upperarm')), k = (Math.abs(P.get(x('upperarm')).x) - .031) / Math.abs(c.x); P.set(x('clavicle'), P.get(x('upperarm')).clone().addScaledVector(c, -k)); place(x('clavicle'), P.get(x('clavicle')), id); }
    const up = turn(dirT(x('upperarm'), x('lowerarm')), dirP(x('upperarm'), x('lowerarm'))); place(x('upperarm'), P.get(x('upperarm')), up);
    const fT = dirT(x('lowerarm'), x('hand')).applyQuaternion(up), fore = turn(fT, dirP(x('lowerarm'), x('hand'))).multiply(up);
    // the hand by its whole frame: along to the middle knuckle, across the knuckles
    const frame = (a, b, c) => { const X = b.clone().normalize(), Z = b.clone().cross(c).normalize(), Y = Z.clone().cross(X); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
    const hT = frame(0, dirT(x('hand'), x('middle_01')), dirT(x('index_01'), x('pinky_01'))), hP = frame(0, dirP(x('hand'), x('middle_01')), dirP(x('index_01'), x('pinky_01'))), hand = hP.multiply(hT.invert());
    // (how the hand is rolled against the forearm as the mesh stands: the forearm takes half, so that the wrist does not wring)
    const rel = fore.clone().invert().multiply(hand), ax = dirT(x('lowerarm'), x('hand')).normalize(), a = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w), roll = Math.atan2(Math.sin(a), Math.cos(a)); twist[s] = +(roll * 57.3).toFixed(1);
    fore.multiply(new THREE.Quaternion().setFromAxisAngle(ax, roll * .5)); place(x('lowerarm'), P.get(x('lowerarm')), fore); place(x('hand'), P.get(x('hand')), hand);
    for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) { let q = hand; for (const k of ['01', '02', '03']) { const n = `${f}_${k}_${s}`, nx = k === '03' ? `${f}_04_leaf_${s}` : `${f}_0${+k + 1}_${s}`, to = k === '03' ? into(V(B.joints[n].tail)) : P.get(nx); q = turn(dirT(n, nx).applyQuaternion(q), to.clone().sub(P.get(n))).multiply(q); place(n, P.get(n), q); if (k === '03') place(nx, to, q); } }
    const th = turn(dirT(x('thigh'), x('calf')), dirP(x('thigh'), x('calf'))); place(x('thigh'), P.get(x('thigh')), th); S.set(x('thigh'), [dirT(x('thigh'), x('calf')).normalize(), d(x('thigh'), x('calf')) * sc / dirT(x('thigh'), x('calf')).length()]);
    const ca = turn(dirT(x('calf'), x('foot')).applyQuaternion(th), dirP(x('calf'), x('foot'))).multiply(th); place(x('calf'), P.get(x('calf')), ca); S.set(x('calf'), [dirT(x('calf'), x('foot')).normalize(), d(x('calf'), x('foot')) * sc / dirT(x('calf'), x('foot')).length()]);
    // a foot stands flat: turned out, never tipped
    const flat = (v) => new THREE.Vector3(v.x, 0, v.z), fo = turn(flat(dirT(x('foot'), x('ball'))), flat(dirP(x('foot'), x('ball')))), fp = P.get(x('foot')); place(x('foot'), fp, fo); const b = P.get(x('ball')); b.y = t(x('ball')).y;
    // (the toes: standing, walking and running, every movement holds them 20 degrees down from the game's rest (scripts/_footpitch.mjs), so it is
    // there that they lie flat. Bound flat at the rest, toes and boots dipped at the front and the heels stood up)
    const toe = fo.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 20.5 / 57.3)); place(x('ball'), b, toe); place(x('ball_leaf'), b.clone().add(new THREE.Vector3(0, 0, .075).applyQuaternion(fo)), fo);
  }
  // the file's joints: each where it lies on the one above it, in that one's own frame, as the game's rest turns it
  const rest = new Map(); // name -> world position at rest
  const local = new Map();
  const walk = (n) => { if (rest.has(n)) return rest.get(n); const p = T.get(n).parent; if (!p || !M.has(p) || !M.has(n)) { rest.set(n, t(n).clone()); return rest.get(n); } const off = M.get(n).clone().sub(M.get(p)).applyQuaternion(Q.get(p).clone().invert()); const s = S.get(p); if (s) off.addScaledVector(s[0], off.dot(s[0]) * (1 / s[1] - 1)); const w = walk(p).clone().add(off); rest.set(n, w); local.set(n, off.clone().applyQuaternion(T.get(p).q.clone().invert())); return w; };
  for (const n of T.keys()) walk(n);
  // the binding: mesh point -> bone: M = move(at) · turn(Q) · stretch along it · the bone's own rest turn
  const bind = new Map(); for (const n of T.keys()) { if (!M.has(n)) continue; const m = new THREE.Matrix4().makeTranslation(M.get(n)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q.get(n))), s = S.get(n); if (s) { const [a, k] = s, e = k - 1; m.multiply(new THREE.Matrix4().set(1 + e * a.x * a.x, e * a.x * a.y, e * a.x * a.z, 0, e * a.x * a.y, 1 + e * a.y * a.y, e * a.y * a.z, 0, e * a.x * a.z, e * a.y * a.z, 1 + e * a.z * a.z, 0, 0, 0, 0, 1)); } m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(T.get(n).q)); bind.set(n, m); }
  return { into, M, Q, bind, rest, local, twist, sc, lean, P };
}
/** the weights a point has, on the game's bones: the back's shared out by the heights the game's own back joints stand at */
export function weigh(list, y, R) {
  const o = {}; let back = 0; for (const [b, w] of list) { if (b === 'Root') continue; if (/^spine_0/.test(b)) back += w; else o[b === 'head' ? 'Head' : b] = (o[b === 'head' ? 'Head' : b] ?? 0) + w; }
  if (back) { const j = (n) => R.M.get(n).y, a = smooth(y, j('spine_02') - .07, j('spine_02') + .07), c = smooth(y, j('spine_03') - .09, j('spine_03') + .07); o.spine_01 = back * (1 - a); o.spine_02 = back * a * (1 - c); o.spine_03 = back * a * c; }
  const l = Object.entries(o).filter(([, w]) => w > .004).sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((q, [, w]) => q + w, 0); return l.map(([b, w]) => [b, w / s]);
}
/** which part of the body a point is (REGION in src/sim/survivor.ts), by the bone it hangs on most and how far down it */
export function regionOf(w, p, R, crown) {
  const [bone] = w[0], side = bone.match(/_[lr]$/)?.[0] ?? '', b = side ? bone.slice(0, -2) : bone, along = (a, c) => { const A = R.M.get(a + side), ab = R.M.get(c + side).clone().sub(A); return p.clone().sub(A).dot(ab) / ab.lengthSq(); }, head = R.M.get('Head');
  if (b === 'Head') return p.y > head.y + .62 * (crown - head.y) || (p.z < head.z - .04 && p.y > head.y + .35 * (crown - head.y)) ? 0 : 1;
  if (b === 'neck_01') return 2; if (/^(spine_0[23]|clavicle)$/.test(b)) return 3; if (b === 'spine_01') return 4; if (b === 'pelvis') return 5; if (b === 'upperarm') return along('upperarm', 'lowerarm') < .5 ? 6 : 7; if (b === 'lowerarm') return 8; if (b === 'thigh') return along('thigh', 'calf') < .5 ? 10 : 11; if (b === 'calf') return 12; if (b === 'foot' || b === 'ball') return p.y > R.M.get('foot' + side).y + .004 ? 12 : 13; return 9;
}

/**
 * The weights evened out over the skin itself, round the armpits and the elbows (the owner, 2026-12-28: "some streetching
 * under the arms"): MakeHuman changes from chest to arm within a point or two there, so with the arm up those few faces
 * took all of the stretch, or came apart. Each round gives a point the mean of what lies about it; how many there are
 * follows from how far apart the points lie, so that a coarse shirt and a fine skin give the same slope.
 */
export function evened(W, P, faces, R) {
  // (points lying on one another are one: a seam must not open)
  const key = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 2000)).join(), one = new Map(), of = P.map((p, i) => { const k = key(p); if (!one.has(k)) one.set(k, i); return one.get(k); }), nb = new Map();
  for (const f of faces) f.v.forEach((a, i) => { const x = of[a], y = of[f.v[(i + 1) % f.v.length]]; if (x === y) return; (nb.get(x) ?? nb.set(x, new Set()).get(x)).add(y); (nb.get(y) ?? nb.set(y, new Set()).get(y)).add(x); });
  const at = [['upperarm', .21, .075], ['lowerarm', .13, .05]].flatMap(([n, far, wide]) => ['l', 'r'].map((s) => ({ p: R.M.get(n + '_' + s), far, wide }))), here = P.map((p) => { let k = 0; at.forEach((a, i) => { const d = p.distanceTo(a.p), s = smooth(a.far - d, 0, a.far * .45); if (s > (k ? k.s : 0)) k = { s, i }; }); return k; });
  let w = W.map((l) => new Map(l)); const step = at.map((_, i) => { const l = []; for (const [a, n] of nb) if (here[a] && here[a].i === i) for (const b of n) l.push(P[a].distanceTo(P[b])); l.sort((a, b) => a - b); return l[l.length >> 1] ?? .02; }), rounds = at.map((a, i) => Math.min(60, Math.round((a.wide / step[i]) ** 2)));
  for (let r = 0; r < Math.max(...rounds); r++) w = w.map((m, i) => { const h = here[i], n = h && r < rounds[h.i] && nb.get(of[i]); if (!n || of[i] !== i) return m; const o = new Map(); for (const [b, v] of m) o.set(b, v * (1 - .5 * h.s)); for (const j of n) for (const [b, v] of w[j]) o.set(b, (o.get(b) ?? 0) + v * .5 * h.s / n.size); return o; });
  return w.map((m, i) => { const l = [...(of[i] === i ? m : w[of[i]])].filter(([, v]) => v > .004).sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((q, [, v]) => q + v, 0); return l.map(([b, v]) => [b, v / s]); });
}

/** The cloth itself eased in the armpit (a man's shirt drawn onto a slighter body lay folded over itself there, and with the arm up the fold stood open as a slit): each point toward the middle of those about it, most in the pit. */
export function eased(P, faces, R) {
  const nb = P.map(() => new Set()); for (const f of faces) f.v.forEach((a, i) => { const b = f.v[(i + 1) % f.v.length]; nb[a].add(b); nb[b].add(a); });
  const pit = ['l', 'r'].map((s) => R.M.get('upperarm_' + s).clone().add(new THREE.Vector3(s === 'l' ? -.015 : .015, -.085, 0))), k = P.map((p, i) => (nb[i].size ? smooth(.085 - Math.min(...pit.map((q) => p.distanceTo(q))), 0, .045) : 0));
  let Q = P; for (let r = 0; r < 14; r++) Q = Q.map((p, i) => { if (!k[i]) return p; const m = new THREE.Vector3(); for (const j of nb[i]) m.add(Q[j]); return p.clone().lerp(m.divideScalar(nb[i].size), .5 * k[i]); }); return Q;
}
