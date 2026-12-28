// A top set back over the body it was made on. Meshy's dressed figure does not stand quite as the bare one does: the flannel
// shirt's leaned, its collar 5 cm forward over the wearer's mouth, its front a hand off the belly and its back inside
// theirs, where nothing of it was seen or it was drawn through (2026-12-27).
import * as THREE from 'three';
import { M4 } from './meshy.mjs';

const STEP = 0.02;
/** moves a point of the figure at its rest, and where it was made by the same undone through what carries it there; and how far the trunk holds each */
function mover(D, node) {
  const skin = node.getSkin(), joints = skin.listJoints(), ibm = skin.getInverseBindMatrices(), names = joints.map((j) => j.getName());
  const M = joints.map((j, k) => M4(j.getWorldMatrix()).multiply(M4(ibm.getElement(k, []))));
  const pos = D.prim.getAttribute('POSITION'), ji = D.prim.getAttribute('JOINTS_0'), jw = D.prim.getAttribute('WEIGHTS_0');
  const mine = names.map((n) => (/^(pelvis|spine_|neck|thigh|root|head)/i.test(n) ? 1 : /^clavicle/.test(n) ? 0.8 : 0));
  const a = [], w = [], m = new THREE.Matrix4(), held = D.P.map((_, i) => (ji.getElement(i, a), jw.getElement(i, w), w.reduce((s, v, c) => s + v * mine[a[c]], 0)));
  const move = (i, x, y, z) => {
    if (Math.hypot(x, y, z) < 1e-4) return;
    ji.getElement(i, a), jw.getElement(i, w);
    m.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let c = 0; c < 4; c++) if (w[c] > 0) m.elements.forEach((v, k) => (m.elements[k] += M[a[c]].elements[k] * w[c]));
    const delta = new THREE.Vector3(x, y, z).applyMatrix3(new THREE.Matrix3().setFromMatrix4(m.invert()));
    pos.setElement(i, new THREE.Vector3().fromArray(pos.getElement(i, [])).add(delta).toArray());
    D.P[i].x += x, D.P[i].y += y, D.P[i].z += z;
  };
  return { move, held };
}
/**
 * At each height its front and back are brought to stand as far off the body's front and back as each other, over the
 * trunk and the neck; the arms, which hang from the skeleton's own, are left. In its rest and as it was made alike.
 * @param B, D the body and the dressed figure as `laid` gives them; @param region the body's parts; @param trunk which of them
 * @returns a line for the build
 */
export function setBack(B, D, node, region, trunk) {
  const { move, held } = mover(D, node);
  const bins = (P, ok) => {
    const out = new Map();
    P.forEach((p, i) => ok(i) && Math.abs(p.x) < 0.13 && (out.get(Math.floor(p.y / STEP)) ?? out.set(Math.floor(p.y / STEP), []).get(Math.floor(p.y / STEP))).push(p.z));
    for (const [k, v] of out) v.sort((x, y) => x - y), v.length < 12 ? out.delete(k) : out.set(k, (v[Math.floor(v.length * 0.03)] + v[Math.floor(v.length * 0.97)]) / 2);
    return out;
  };
  const b = bins(B.P, (i) => trunk.has(region.getScalar(i))), d = bins(D.P, (i) => held[i] > 0.6);
  // (up to the collar bones: over them the chin and the nape are measured for the collar, which goes with the chest)
  const collar = new THREE.Vector3().setFromMatrixPosition(M4(node.getSkin().listJoints().find((j) => j.getName() === 'neck_01').getWorldMatrix())).y - 0.06;
  const raw = [...b.keys()].filter((k) => d.has(k) && k * STEP < collar).sort((x, y) => x - y).map((k) => [k * STEP + STEP / 2, b.get(k) - d.get(k)]);
  if (!raw.length) return 'set back: nothing to measure';
  // (smoothly from height to height: 7 cm either side)
  const by = (y) => {
    let s = 0, n = 0;
    for (const [h, v] of raw) { const k = Math.exp(-(((h - y) / 0.07) ** 2)); s += v * k; n += k; }
    return n > 1e-6 ? s / n : y > raw[raw.length - 1][0] ? raw[raw.length - 1][1] : raw[0][1];
  };
  D.P.forEach((p, i) => move(i, 0, 0, by(p.y) * held[i]));
  return `set back over the body: ${raw.filter((_, i) => i % 6 === 0).map(([h, v]) => `${(v * 100).toFixed(1)} cm at ${h.toFixed(2)}`).join(', ')}`;
}

/**
 * What of it still goes into the body in front and behind brought out of it, `off` metres clear, evened over the cloth round
 * it so that its folds stay. (Not at the sides: the bare body's own shirt spreads there as its arms are raised.)
 */
export function pushOut(B, D, node, region, trunk, off = 0.008) {
  const { move, held } = mover(D, node), idx = B.prim.getIndices(), N = B.P.map(() => new THREE.Vector3()), e = new THREE.Vector3(), g = new THREE.Vector3();
  for (let t = 0; t < idx.getCount(); t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => idx.getScalar(t + k));
    e.copy(B.P[b]).sub(B.P[a]).cross(g.copy(B.P[c]).sub(B.P[a]));
    for (const i of [a, b, c]) N[i].add(e);
  }
  // (the body's front and its back as two maps of their depth, 1.5 cm to a place)
  const C = 0.015, key = (x, y) => `${Math.round(x / C)},${Math.round(y / C)}`, front = new Map(), back = new Map();
  B.P.forEach((p, i) => {
    if (!trunk.has(region.getScalar(i))) return;
    const k = key(p.x, p.y);
    front.set(k, Math.max(front.get(k) ?? -Infinity, p.z)), back.set(k, Math.min(back.get(k) ?? Infinity, p.z));
  });
  const around = (map, x, y, pick, none) => {
    let v = none;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) v = pick(v, map.get(key(x + i * C, y + j * C)) ?? none);
    return v;
  };
  // (which way each point of the cloth faces, by its own surface: the front's goes forward, the back's back)
  const cloth = D.prim.getIndices(), F = D.P.map(() => new THREE.Vector3()), next = D.P.map(() => new Set()), at = new Map();
  const one = D.P.map((p, i) => { const k = `${Math.round(p.x * 5000)},${Math.round(p.y * 5000)},${Math.round(p.z * 5000)}`; if (!at.has(k)) at.set(k, i); return at.get(k); });
  for (let t = 0; t < cloth.getCount(); t += 3) {
    const q = [0, 1, 2].map((k) => one[cloth.getScalar(t + k)]);
    e.copy(D.P[q[1]]).sub(D.P[q[0]]).cross(g.copy(D.P[q[2]]).sub(D.P[q[0]]));
    for (const i of q) F[i].add(e), q.forEach((j) => j !== i && next[i].add(j));
  }
  let by = D.P.map((p, i) => {
    if (one[i] !== i || held[i] < 0.6 || Math.abs(p.x) > 0.17) return 0;
    const f = around(front, p.x, p.y, Math.max, -Infinity), b = around(back, p.x, p.y, Math.min, Infinity), n = F[i].z / (F[i].length() || 1);
    if (!Number.isFinite(f) || !Number.isFinite(b)) return 0;
    return n > 0.25 ? Math.min(0.07, Math.max(0, f + off - p.z)) : n < -0.25 ? -Math.min(0.07, Math.max(0, p.z - (b - off))) : 0;
  });
  const most = Math.max(...by.map(Math.abs));
  for (let pass = 0; pass < 14; pass++) {
    const was = by;
    by = by.map((v, i) => {
      if (one[i] !== i || !next[i].size) return v;
      const m = [...next[i]].reduce((s, j) => s + was[j], 0) / next[i].size;
      // (never less than it needs, till the last rounds, which even it)
      return pass < 10 && Math.abs(v) > Math.abs(m) ? v : m;
    });
  }
  let n = 0;
  D.P.forEach((_, i) => { const v = by[one[i]] * Math.min(1, held[i] * 1.2); if (Math.abs(v) > 1e-3) n++; move(i, 0, 0, v); });
  return `brought out of the body: ${n} points, ${(most * 100).toFixed(1)} cm at the most`;
}
