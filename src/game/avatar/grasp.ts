// A body's hands closed on the gun it really holds (2026-12-28, the owner's marks on a picture of the AK and the AR-15: the
// fingers stood curled in the air beside the fore-end). Where each hand goes was one set of figures for every gun, read
// off the first-person arms' hands, which are other hands. Now, once for each gun and size of hand, the palm is laid on the
// gun's own surface, each joint of each finger is closed until that finger touches, and the thumb goes round the other side.

import * as THREE from 'three';
import type { Curl, Grips, HandGrip } from '../arms';
import { bent } from '../arms';
import type { ArmRig } from '../avatar';

/** metres on a hand 10.5 cm from wrist to middle knuckle (others by their size) */
const FLESH = {
  /** half a finger's thickness, joint by joint, and the thumb's */
  finger: [0.0098, 0.0088, 0.0078], thumb: 0.0105,
  /** from the bones of the palm to its skin */
  palm: 0.017,
  knuckle: 0.105,
};
/** how far each joint goes, and how they share a closing hand's turn */
const LIMIT = [1.45, 1.75, 1.15], SHARE = [0.8, 1.1, 0.75], STEP = 0.045;

/** the gun's skin near a hand as a cloud of points 2.5 mm apart, in the hand's own three ways (along the fingers, out of the palm, across), kept by the centimetre */
class Skin {
  private cells = new Map<number, number[]>();
  readonly at: number[] = [];
  private key(x: number, y: number, z: number) { return (Math.floor(x * 100) + 64) * 16384 + (Math.floor(y * 100) + 64) * 128 + Math.floor(z * 100) + 64; }
  add(x: number, y: number, z: number) {
    const i = this.at.push(x, y, z) - 3, k = this.key(x, y, z), c = this.cells.get(k);
    if (c) c.push(i);
    else this.cells.set(k, [i]);
  }
  /** is any of it nearer this than `r` (a centimetre and a bit at most) */
  near(p: THREE.Vector3, r: number): boolean {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const cell = this.cells.get(this.key(p.x + a * 0.01, p.y + b * 0.01, p.z + c * 0.01));
      if (cell) for (const i of cell) if ((this.at[i] - p.x) ** 2 + (this.at[i + 1] - p.y) ** 2 + (this.at[i + 2] - p.z) ** 2 < r * r) return true;
    }
    return false;
  }
}

const BOX = new THREE.Box3(new THREE.Vector3(-0.1, -0.08, -0.1), new THREE.Vector3(0.22, 0.14, 0.1));

function skinOf(gun: THREE.Object3D, toHand: THREE.Matrix4): Skin {
  const skin = new Skin(), inv = gun.matrixWorld.clone().invert(), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Box3();
  gun.traverseVisible((o) => {
    const m = o as THREE.Mesh, pos = m.isMesh ? m.geometry?.getAttribute('position') : null;
    if (!pos || (m.material as THREE.Material).transparent) return;
    M.copy(toHand).multiply(inv).multiply(m.matrixWorld);
    const ix = m.geometry.index, n = ix ? ix.count : pos.count, get = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(M);
    for (let i = 0; i + 2 < n; i += 3) {
      get(A, i); get(B, i + 1); get(C, i + 2);
      if (!T.makeEmpty().expandByPoint(A).expandByPoint(B).expandByPoint(C).intersectsBox(BOX)) continue;
      const k = Math.min(120, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / 0.0025));
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        const a = u / k, b = v / k, c = 1 - a - b, x = A.x * a + B.x * b + C.x * c, y = A.y * a + B.y * b + C.y * c, z = A.z * a + B.z * b + C.z * c;
        if (x > BOX.min.x && x < BOX.max.x && y > BOX.min.y && y < BOX.max.y && z > BOX.min.z && z < BOX.max.z) skin.add(x, y, z);
      }
    }
  });
  return skin;
}

const P = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
/** the gun hand: its fingers forward across the grip and a little down it, its palm on the grip's right side; its first finger in to the trigger */
const GUN_HAND = { fingers: new THREE.Vector3(0.97, -0.1, -0.16).normalize(), palm: new THREE.Vector3(0.12, -0.03, -1), first: [0.2, 0.75, 0.35] as [number, number, number] };
/** from the trigger to the wrist where a gun's trigger is not known, as weapons.ts has it */
const BEHIND = new THREE.Vector3(0.095, 0.005, -0.028);

/**
 * One hand on the gun.
 * @param how 'fore' under a fore-end, 'post' round an upright foregrip, 'grip' round a pistol grip (its first finger as it was told: it is for the trigger)
 */
function close(r: ArmRig, gun: THREE.Object3D, grip: HandGrip, how: 'fore' | 'post' | 'grip'): HandGrip {
  r.hand.updateWorldMatrix(true, true);
  const s = new THREE.Vector3().setFromMatrixScale(r.hand.matrixWorld).x / new THREE.Vector3().setFromMatrixScale(gun.matrixWorld).x;
  // the hand's three ways, as the hand has them and as the gun has them
  const lf = r.fingersLocal.clone().normalize(), ln = r.palmLocal.clone().addScaledVector(lf, -r.palmLocal.dot(lf)).normalize(), ls = lf.clone().cross(ln);
  if (how === 'grip') grip = { ...grip, fingers: GUN_HAND.fingers.clone(), palm: GUN_HAND.palm.clone() };
  const F = grip.fingers.clone().normalize(), N = grip.palm.clone().addScaledVector(F, -grip.palm.dot(F)).normalize(), S = F.clone().cross(N);
  const inHand = (v: THREE.Vector3) => new THREE.Vector3(v.dot(lf), v.dot(ln), v.dot(ls)).multiplyScalar(s);
  const place = (o: THREE.Object3D) => {
    const p = new THREE.Vector3();
    for (let q: THREE.Object3D | null = o; q && q !== r.hand; q = q.parent) p.applyQuaternion(q.quaternion).add(q.position);
    return p;
  };
  // each finger open: its joints and its tip
  const was = r.fingers.map((c) => c.map((b) => b.quaternion.clone()));
  r.fingers.forEach((c, f) => c.forEach((b, j) => b.quaternion.copy(r.open[f][j])));
  const open = r.fingers.map((c) => {
    const leaf = c[2]?.children.find((o) => (o as THREE.Bone).isBone), at = c.map((b) => inHand(place(b)));
    at.push(leaf ? inHand(place(leaf)) : at[2].clone().multiplyScalar(2).sub(at[1]));
    return at;
  });
  r.fingers.forEach((c, f) => c.forEach((b, j) => b.quaternion.copy(was[f][j])));
  const knuckle = open[1][0].x, k = knuckle / FLESH.knuckle, toIndex = Math.sign(open[0][0].z - open[3][0].z);
  /** where a finger's tip is, its joints turned so */
  const tip = (f: number, a: number[]) => {
    const p = open[f][0].clone();
    for (let j = 0, turn = 0; j < 3; j++) p.add(open[f][j + 1].clone().sub(open[f][j]).applyAxisAngle(Z, (turn += a[j])));
    return p;
  };
  if (how === 'grip') {
    // (put by the trigger: the first finger's tip on the lower half of it, so that the next goes under the guard, which hangs
    // two centimetres below the trigger's middle, and not into it)
    // (the trigger itself, where the gun has it as a piece of its own)
    gun.traverseVisible((o) => {
      if (!(o as THREE.Mesh).isMesh || !/^trigger/i.test(o.name)) return;
      const g = (o as THREE.Mesh).geometry;
      g.computeBoundingBox();
      grip.trigger = gun.worldToLocal(g.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld));
    });
    const t = (grip.trigger ??= grip.pos.clone().add(BEHIND)).clone(), p = tip(0, GUN_HAND.first).addScaledVector(P.set(1, 0, 0), -0.008 * k);
    grip.pos = t.addScaledVector(F, -p.x).addScaledVector(N, -p.y).addScaledVector(S, -p.z - 0.019 * k * toIndex);
  }
  const toHand = new THREE.Matrix4().makeBasis(F, N, S).setPosition(grip.pos).invert(), skin = skinOf(gun, toHand), pts = skin.at;
  const off = new THREE.Vector3(), trig = (grip.trigger ?? grip.pos).clone().applyMatrix4(toHand);
  let thick = 0.034;
  const mid = (open[0][0].z + open[3][0].z) / 2, half = Math.abs(open[0][0].z - open[3][0].z) / 2 + 0.006;
  // where the gun's skin is over the palm: the nearest to it of what lies across the hand's width, from `a` to `b` along it
  const over = (a: number, b: number) => {
    const ys: number[] = [];
    for (let i = 0; i < pts.length; i += 3) if (pts[i] > a && pts[i] < b && Math.abs(pts[i + 2] - mid) < half && pts[i + 1] > -0.05) ys.push(pts[i + 1]);
    ys.sort((x, y) => x - y);
    return ys.length > 20 ? ys[Math.floor(ys.length * 0.01)] : null;
  };
  let low = over(how === 'grip' ? knuckle * 0.3 : -0.02, knuckle * 1.05), near = 0;
  if (low === null) return grip;
  if (how === 'fore') {
    // (the knuckles at the fore-end's far edge, so that the fingers go up its far side and the heel of the hand is under it)
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 2] - mid) < half && pts[i + 1] < low + 0.035) xs.push(pts[i]);
    xs.sort((a, b) => a - b);
    off.x = xs[Math.floor(xs.length * 0.94)] + 0.002 - knuckle;
    near = xs[Math.floor(xs.length * 0.06)];
    low = over(off.x + knuckle * 0.25, off.x + knuckle) ?? low;
  } else if (how === 'grip') {
    // (the grip itself, below the guard: from its back forward to the first gap wider than two centimetres, which is where
    // a magazine or nothing comes next. The fingers' middle joints go just past its front, so that they turn round it: laid
    // by the trigger alone they reached 4 cm past it and closed on air. A stock with no grip of its own runs on: by the trigger.)
    // (looked for from the third finger down: a small hand's second is level with the guard, and the guard was taken for the grip)
    const zs = [open[2][0].z - 0.003 * toIndex, open[3][0].z - 0.012 * toIndex], a = Math.min(...zs), b = Math.max(...zs), row: [number, number][] = [];
    for (let i = 0; i < pts.length; i += 3) if (pts[i + 2] > a && pts[i + 2] < b && pts[i] > knuckle * 0.25 && pts[i + 1] < low + 0.05) row.push([pts[i], pts[i + 1]]);
    row.sort((p, q) => p[0] - q[0]);
    let front = row[0]?.[0] ?? 1;
    for (const [x] of row) if (x - front > 0.022) break; else front = x;
    if (front < trig.x + 0.004) {
      off.x = THREE.MathUtils.clamp(front + FLESH.finger[1] * k + 0.003 - open[2][1].x, -0.045, 0.03);
      const deep = row.filter(([x]) => x <= front).map(([, y]) => y).sort((p, q) => p - q);
      thick = deep[Math.floor(deep.length * 0.97)] - low;
    }
    // (and never so far back that the first finger, all but straight, is short of the trigger: a stock with a wrist and no grip)
    off.x = Math.max(off.x, trig.x + 0.008 - tip(0, [0.2, 0.6, 0.3]).x);
    low = over(off.x + knuckle * 0.4, off.x + knuckle) ?? low;
  }
  off.y = low - FLESH.palm * k;
  // each finger closed joint by joint till it touches: a joint stops when anything beyond it does, and those further out go on
  const curl = open.map((at, f) => {
    if (how === 'grip' && f === 0) {
      // (in as far as the trigger from wherever the palm is laid)
      let best = [...GUN_HAND.first], miss = Infinity;
      for (let u = -0.25; u <= 1; u += 0.05) for (let v = 0.1; v <= 1.5; v += 0.07) {
        const t = tip(0, [u, v, v * 0.5]), d = Math.hypot(t.x + off.x - trig.x - 0.006, t.y + off.y - trig.y);
        if (d < miss) (miss = d), (best = [u, v, v * 0.5]);
      }
      return best as [number, number, number];
    }
    const bones = [0, 1, 2].map((j) => at[j + 1].clone().sub(at[j])), a = [0, 0, 0], stop = [false, false, false];
    const touches = (): number => {
      const p = at[0].clone().add(off);
      let turn = 0;
      for (let j = 0; j < 3; j++) {
        turn += a[j];
        const v = bones[j].clone().applyAxisAngle(Z, turn), rad = FLESH.finger[j] * k;
        for (let q = j ? 0.2 : 0.35; q <= 1; q += 0.2) if (skin.near(P.copy(p).addScaledVector(v, q), rad)) return j;
        p.add(v);
      }
      return -1;
    };
    // (begun a little open, and further if the gun is already in the way)
    a[0] = -0.1;
    while (touches() >= 0 && a[0] > -0.6) a[0] -= 0.05;
    for (let i = 0; i < 90 && !stop.every(Boolean); i++) {
      const before = [...a];
      for (let j = 0; j < 3; j++) if (!stop[j]) { a[j] = Math.min(LIMIT[j], a[j] + STEP * SHARE[j]); if (a[j] >= LIMIT[j]) stop[j] = true; }
      const hit = touches();
      if (hit < 0) continue;
      a.splice(0, 3, ...before);
      let any = false;
      for (let j = 0; j <= hit; j++) if (!stop[j]) (stop[j] = true), (any = true);
      if (!any) break;
    }
    return a as [number, number, number];
  }) as Curl;
  // the thumb: up the near side of a fore-end, along it; round the back of a pistol grip and forward along its far side
  let pad: THREE.Vector3 | undefined, bow: THREE.Vector3 | undefined;
  if (r.thumb.length === 4) {
    const root = inHand(place(r.thumb[0])).add(off), len = r.thumb.slice(1).map((b) => b.position.length() * s), all = len[0] + len[1] + len[2], rad = FLESH.thumb * k;
    const wish = how === 'fore' ? new THREE.Vector3(near - rad, low + 0.024, root.z + 0.05 * toIndex) : new THREE.Vector3(off.x + open[1][0].x - 0.012, low + thick + rad, open[1][0].z - 0.004 * toIndex);
    const away = how === 'fore' ? new THREE.Vector3(-1, 0.1, 0) : new THREE.Vector3(-0.5, 0.6, 0.6 * toIndex);
    let best = Infinity;
    const p = new THREE.Vector3();
    for (let a = -0.05; a <= 0.05; a += 0.01) for (let b = -0.05; b <= 0.05; b += 0.01) for (let c = -0.03; c <= 0.03; c += 0.015) {
      p.copy(wish).add(P.set(a, b, c));
      const d = p.distanceTo(root);
      if (d > all * 0.97 || d < all * 0.6 || skin.near(p, rad * 0.9)) continue;
      // (each piece of it clear of the gun, its pad against it)
      const j1 = bent(root, p, len[0], (len[1] + len[2]) * 0.92, away), j2 = bent(j1, p, len[1], len[2], away);
      let cost = Math.hypot(a, b, c) * 12 + (skin.near(p, Math.min(0.0145, rad * 1.35)) ? 0 : 1);
      for (const [u, v] of [[root, j1], [j1, j2], [j2, p]] as const) for (let q = 0.35; q < 1; q += 0.3) if (skin.near(P.copy(u).lerp(v, q), rad * 0.8)) cost += 0.8;
      if (cost < best) (best = cost), (pad = p.clone());
    }
    const back = (v: THREE.Vector3) => lf.clone().multiplyScalar(v.x).addScaledVector(ln, v.y).addScaledVector(ls, v.z);
    if (pad) (pad = back(pad.sub(off)).divideScalar(s)), (bow = back(away).normalize());
  }
  return { ...grip, pos: grip.pos.clone().addScaledVector(F, off.x).addScaledVector(N, off.y), curl, fitted: true, pad, bow };
}

const done = new WeakMap<HandGrip, Map<string, HandGrip>>();

/** A long gun's holds as this body's own hands have them (one working out for each gun and size of hand). */
export function fitted(r: ArmRig, l: ArmRig, gun: THREE.Object3D, grips: Grips): Grips {
  let fresh = false;
  const on = (arm: ArmRig, grip: HandGrip, how: 'fore' | 'post' | 'grip') => {
    const size = [arm.fingers[1][0], arm.fingers[1][1], arm.fingers[3][0]].map((b) => (b.position.length() * 1000).toFixed(0)).join();
    let at = done.get(grip);
    if (!at) done.set(grip, (at = new Map()));
    let g = at.get(size);
    if (!g) {
      if (!fresh) gun.updateWorldMatrix(true, true), (fresh = true);
      at.set(size, (g = close(arm, gun, grip, how)));
    }
    return g;
  };
  // (a palm facing up is under a fore-end, one facing across is round a foregrip)
  return { ...grips, right: grips.right && on(r, grips.right, 'grip'), left: grips.left && on(l, grips.left, grips.left.palm.y > 0.6 ? 'fore' : 'post') };
}
