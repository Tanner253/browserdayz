// Works out a hold for ../game/fp-hold.ts on the gun's own skin (the bench only: `B.close`). Said: which piece, which way
// the hand lies, and where the middle of its palm is along and up the gun. Found: how far the palm is from the skin, how
// far each finger closes before it touches, and where the pad of the thumb rests. As ../game/avatar/grasp.ts does for a
// body seen from outside; written down here and not worked out in the game, so that a hold can be put right by hand.
import * as THREE from 'three';
import { bent } from '../game/arms';
import { type FpHold, type HandPlan, inHand } from '../game/fp-hold';

/** half a finger's thickness, joint by joint, the thumb's, and from the palm's bones to its skin (metres, in the glove) */
const FINGER = [0.0105, 0.0095, 0.0085], THUMB = 0.0112, PALM = 0.018;
const LIMIT = [1.45, 1.75, 1.15], SHARE = [0.8, 1.1, 0.75], STEP = 0.04;

export interface Wish {
  on?: string; fingers: [number, number, number]; palm: [number, number, number];
  /** the middle of the palm, on the gun: only its place across the palm's own way out is searched for */
  mid: [number, number, number];
  /** the trigger the first finger reaches for: not closed on the grip */
  trigger?: [number, number, number];
  /** the thumb: 'over' the near side up and along (a fore-end), 'round' the back of a grip to its far side, 'with' beside the first finger */
  thumb?: 'over' | 'round' | 'with';
  /** a little further off, or into it, metres */
  off?: number;
}

/** the skin near the hand, points 2.5 mm apart by the centimetre, in (along the hand, out of the palm, across) */
class Skin {
  private cells = new Map<number, THREE.Vector3[]>();
  readonly all: THREE.Vector3[] = [];
  private key(x: number, y: number, z: number) { return (Math.floor(x * 100) + 64) * 16384 + (Math.floor(y * 100) + 64) * 128 + Math.floor(z * 100) + 64; }
  add(p: THREE.Vector3) {
    this.all.push(p);
    const k = this.key(p.x, p.y, p.z), c = this.cells.get(k);
    if (c) c.push(p);
    else this.cells.set(k, [p]);
  }
  near(p: THREE.Vector3, r: number) {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (this.cells.get(this.key(p.x + a * 0.01, p.y + b * 0.01, p.z + c * 0.01))?.some((q) => q.distanceToSquared(p) < r * r)) return true;
    return false;
  }
}

function skinOf(gun: THREE.Object3D[], toHand: THREE.Matrix4) {
  const skin = new Skin(), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const box = new THREE.Box3(new THREE.Vector3(-0.12, -0.08, -0.12), new THREE.Vector3(0.24, 0.16, 0.12)), T = new THREE.Box3();
  for (const g of gun) g.traverseVisible((o) => {
    const m = o as THREE.Mesh, pos = m.isMesh ? m.geometry?.getAttribute('position') : null;
    if (!pos || (m as THREE.SkinnedMesh).isSkinnedMesh || (m.material as THREE.Material).transparent || /reticle|flash/.test(m.name)) return;
    M.copy(toHand).multiply(m.matrixWorld);
    const ix = m.geometry.index, n = ix ? ix.count : pos.count, get = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(M);
    for (let i = 0; i + 2 < n; i += 3) {
      get(A, i); get(B, i + 1); get(C, i + 2);
      if (!T.makeEmpty().expandByPoint(A).expandByPoint(B).expandByPoint(C).intersectsBox(box)) continue;
      const k = Math.min(160, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / 0.0025));
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        const p = new THREE.Vector3().addScaledVector(A, u / k).addScaledVector(B, v / k).addScaledVector(C, 1 - (u + v) / k);
        if (box.containsPoint(p)) skin.add(p);
      }
    }
  });
  return skin;
}

/** @param gun every piece the hand may touch, @param on the piece the hold is said on, all standing at rest */
export function closeOn(p: HandPlan, gun: THREE.Object3D[], on: THREE.Object3D, w: Wish): FpHold {
  const Z = new THREE.Vector3(0, 0, 1), s = p.size;
  const flat = (v: THREE.Vector3) => new THREE.Vector3(v.dot(p.F), v.dot(p.N), v.dot(p.A)).multiplyScalar(s);
  const F = new THREE.Vector3(...w.fingers).normalize(), N = new THREE.Vector3(...w.palm);
  N.addScaledVector(F, -N.dot(F)).normalize();
  const A = F.clone().cross(N);
  // the fingers laid straight, each as far out to the side as it is at rest
  const open = p.four.map((c) => {
    const at = c.slice(1).map((o) => flat(inHand(o, p.hand))), end = c[3].children.find((o) => (o as THREE.Bone).isBone || o.type === 'Object3D');
    at.push(end ? flat(inHand(end, p.hand)) : at[2].clone().multiplyScalar(2).sub(at[1]));
    const out = [at[0].clone()];
    for (let j = 0; j < 3; j++) { const d = at[j + 1].clone().sub(at[j]); out.push(out[j].clone().add(new THREE.Vector3(Math.hypot(d.x, d.y), 0, d.z))); }
    return out;
  });
  const knuckle = (open[1][0].x + open[2][0].x) / 2, across = (open[0][0].z + open[3][0].z) / 2;
  const half = Math.abs(open[0][0].z - open[3][0].z) / 2 + 0.008;
  on.updateWorldMatrix(true, false);
  // the wrist, were the middle of the palm on the place said
  const wrist = new THREE.Vector3(...w.mid).addScaledVector(F, -knuckle * 0.62).addScaledVector(A, -across);
  const toHand = new THREE.Matrix4().makeBasis(F, N, A).setPosition(wrist).premultiply(on.matrixWorld).invert(), skin = skinOf(gun, toHand);
  const ys = skin.all.filter((q) => q.x > knuckle * 0.35 && q.x < knuckle * 0.98 && Math.abs(q.z - across) < half && q.y > -0.05).map((q) => q.y).sort((a, b) => a - b);
  const off = (ys.length > 20 ? ys[Math.floor(ys.length * 0.02)] : 0) - PALM + (w.off ?? 0), up = new THREE.Vector3(0, off, 0);
  const touches = (f: number, a: number[], more = 0) => {
    const q = open[f][0].clone().add(up), v = new THREE.Vector3(), t = new THREE.Vector3();
    let turn = 0;
    for (let j = 0; j < 3; j++) {
      turn += a[j];
      v.copy(open[f][j + 1]).sub(open[f][j]).applyAxisAngle(Z, turn);
      for (let u = j ? 0.15 : 0.35; u <= 1; u += 0.17) if (skin.near(t.copy(q).addScaledVector(v, u), FINGER[j] + more)) return j;
      q.add(v);
    }
    return -1;
  };
  const tip = (f: number, a: number[]) => {
    const q = open[f][0].clone().add(up);
    let turn = 0;
    for (let j = 0; j < 3; j++) q.add(open[f][j + 1].clone().sub(open[f][j]).applyAxisAngle(Z, (turn += a[j])));
    return q;
  };
  /** fingers with nothing before them: laid as the one beside them */
  const idle = new Set<number>();
  const curl = open.map((_, f): [number, number, number] => {
    if (f === 0 && w.trigger) {
      const at = new THREE.Vector3(...w.trigger).applyMatrix4(on.matrixWorld).applyMatrix4(toHand);
      let best: [number, number, number] = [0.2, 0.75, 0.35], miss = Infinity;
      for (let u = -0.3; u <= 0.9; u += 0.05) for (let v = 0.1; v <= 1.5; v += 0.05) {
        const t = tip(0, [u, v, v * 0.5]), d = Math.hypot(t.x - at.x - 0.004, t.y - at.y - 0.002);
        if (d < miss) (miss = d), (best = [u, v, v * 0.5]);
      }
      console.log(`[close] first finger ${(miss * 1000).toFixed(1)} mm from the trigger's side, ${((tip(0, best).z - at.z) * 1000).toFixed(1)} above it`);
      return best;
    }
    const a = [-0.1, 0, 0], stop = [false, false, false];
    while (touches(f, a) >= 0 && a[0] > -0.7) a[0] -= 0.05;
    for (let i = 0; i < 120 && !stop.every(Boolean); i++) {
      const was = [...a];
      for (let j = 0; j < 3; j++) if (!stop[j]) { a[j] = Math.min(LIMIT[j], a[j] + STEP * SHARE[j]); if (a[j] >= LIMIT[j]) stop[j] = true; }
      const hit = touches(f, a);
      if (hit < 0) continue;
      a.splice(0, 3, ...was);
      let any = false;
      for (let j = 0; j <= hit; j++) if (!stop[j]) (stop[j] = true), (any = true);
      if (!any) break;
    }
    if (a.every((x, j) => x >= LIMIT[j] - 0.01)) idle.add(f);
    return a as [number, number, number];
  });
  for (const f of [1, 2, 3, 0]) if (idle.has(f)) { const by = [f - 1, f + 1].find((k) => curl[k] && !idle.has(k)); if (by !== undefined) (curl[f] = curl[by].map((x, j) => Math.min(LIMIT[j], x + 0.05)) as [number, number, number]), idle.delete(f); }
  // the thumb: its pad on the skin nearest to where it is wanted, each piece of it clear of the gun
  const J = p.thumb.map((o) => flat(inHand(o, p.hand))), end = p.thumb[2].children.find((o) => (o as THREE.Bone).isBone || o.type === 'Object3D');
  J.push(end ? flat(inHand(end, p.hand)) : J[2].clone().multiplyScalar(2).sub(J[1]));
  const len = [0, 1, 2].map((k) => J[k + 1].distanceTo(J[k])), all = len[0] + len[1] + len[2], root = J[0].clone().add(up), i = p.toIndex;
  const how = w.thumb ?? 'over', far = Math.max(...skin.all.filter((q) => Math.abs(q.z - open[1][0].z) < 0.012 && q.x > knuckle * 0.3 && q.x < knuckle * 1.2).map((q) => q.y), off + PALM);
  const wish = how === 'round' ? new THREE.Vector3(knuckle * 0.95, Math.min(far, off + 0.09) + THUMB, open[0][0].z + 0.002 * i) : how === 'with' ? new THREE.Vector3(knuckle * 1.05, off + 0.03, open[0][0].z + 0.03 * i) : new THREE.Vector3(knuckle * 0.45, off + PALM + 0.03, open[0][0].z + 0.045 * i);
  const bow = how === 'round' ? new THREE.Vector3(-0.5, 0.6, 0.6 * i) : new THREE.Vector3(-0.8, 0.1, 0.5 * i);
  let pad: THREE.Vector3 | null = null, least = Infinity;
  const q = new THREE.Vector3(), t = new THREE.Vector3();
  for (let a = -0.05; a <= 0.05; a += 0.008) for (let b = -0.05; b <= 0.05; b += 0.008) for (let c = -0.04; c <= 0.04; c += 0.01) {
    q.set(wish.x + a, wish.y + b, wish.z + c);
    const d = q.distanceTo(root);
    if (d > all * 0.97 || d < all * 0.6 || skin.near(q, THUMB * 0.9)) continue;
    const j1 = bent(root, q, len[0], (len[1] + len[2]) * 0.96, bow), j2 = bent(j1, q, len[1], len[2], bow);
    let cost = Math.hypot(a, b, c) * 12 + (skin.near(q, THUMB * 1.25) ? 0 : 1);
    for (const [u, v] of [[root, j1], [j1, j2], [j2, q]] as const) for (let k = 0.35; k < 1; k += 0.3) if (skin.near(t.copy(u).lerp(v, k), THUMB * 0.8)) cost += 0.8;
    if (cost < least) (least = cost), (pad = q.clone());
  }
  const r3 = (v: THREE.Vector3): [number, number, number] => v.toArray().map((x) => +x.toFixed(4)) as [number, number, number];
  return {
    ...(w.on ? { on: w.on } : {}), at: r3(wrist.addScaledVector(N, off)), fingers: r3(F), palm: r3(N),
    curl: curl.map((c) => c.map((x) => +x.toFixed(2)) as [number, number, number]),
    ...(pad ? { thumb: r3(pad.sub(up).setZ(pad.z * i)), bow: r3(new THREE.Vector3(bow.x, bow.y, bow.z * i).normalize()) } : {}),
  };
}
