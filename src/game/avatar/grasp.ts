// A body's hands closed on the gun it really holds (2026-12-28, the owner's marks on a picture of the AK and the AR-15: the
// fingers stood curled in the air beside the fore-end). Where each hand goes was one set of figures for every gun, read
// off the first-person arms' hands, which are other hands. Now, once for each gun and size of hand, the palm is laid on the
// gun's own surface, each joint of each finger is closed until that finger touches, and the thumb goes round the other side.

import * as THREE from 'three';
import { breathe } from '../../core/breathe';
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

/** the squares of a centimetre round a hand: how many each way, and which is the first (a little more than BOX, for rounding) */
const [NX, NY, NZ, X0, Y0, Z0] = [38, 28, 26, -13, -11, -13];

/** the gun's skin near a hand as a cloud of points 2.5 mm apart, in the hand's own three ways (along the fingers, out of the palm, across), kept by the centimetre */
class Skin {
  at = new Float64Array(3 << 14);
  /** how many points there are */
  n = 0;
  /** the last point put in each square, and for each point the one in its square before it */
  private last = new Int32Array(NX * NY * NZ).fill(-1);
  private before = new Int32Array(1 << 14);
  add(x: number, y: number, z: number) {
    const i = this.n++;
    if (i === this.before.length) {
      const at = new Float64Array(this.at.length * 2), before = new Int32Array(this.before.length * 2);
      at.set(this.at), before.set(this.before), (this.at = at), (this.before = before);
    }
    (this.at[i * 3] = x), (this.at[i * 3 + 1] = y), (this.at[i * 3 + 2] = z);
    const c = ((Math.floor(x * 100) - X0) * NY + Math.floor(y * 100) - Y0) * NZ + Math.floor(z * 100) - Z0;
    (this.before[i] = this.last[c]), (this.last[c] = i);
  }
  /** is any of it nearer this than `r` (a centimetre and a bit at most) */
  near(p: THREE.Vector3, r: number): boolean {
    const { at, last, before } = this, { x, y, z } = p, rr = r * r;
    for (let a = -1; a <= 1; a++) {
      const i = Math.floor((x + a * 0.01) * 100) - X0;
      if (i < 0 || i >= NX) continue;
      for (let b = -1; b <= 1; b++) {
        const j = Math.floor((y + b * 0.01) * 100) - Y0;
        if (j < 0 || j >= NY) continue;
        for (let c = -1; c <= 1; c++) {
          const k = Math.floor((z + c * 0.01) * 100) - Z0;
          if (k < 0 || k >= NZ) continue;
          for (let q = last[(i * NY + j) * NZ + k]; q >= 0; q = before[q]) if ((at[q * 3] - x) ** 2 + (at[q * 3 + 1] - y) ** 2 + (at[q * 3 + 2] - z) ** 2 < rr) return true;
        }
      }
    }
    return false;
  }
}

/** the `k`th smallest of these (from nought), without putting all of them in order: they are left in another */
function nth(v: Float64Array, k: number): number {
  for (let lo = 0, hi = v.length - 1; lo < hi; ) {
    const pivot = v[(lo + hi) >> 1];
    let i = lo, j = hi;
    while (i <= j) {
      while (v[i] < pivot) i++;
      while (v[j] > pivot) j--;
      if (i <= j) {
        const t = v[i];
        (v[i++] = v[j]), (v[j--] = t);
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  return v[k];
}

const BOX = new THREE.Box3(new THREE.Vector3(-0.1, -0.08, -0.1), new THREE.Vector3(0.22, 0.14, 0.1));

/** this many triangles and points are gone through before whoever works a hold out may stop for breath: about a millisecond */
const PIECE = 12_000;

/** (The sums are three's own done on bare numbers, every corner turned once: 110 ms of a hand's 200 was these points, 2026-12-28.) */
function* skinOf(gun: THREE.Object3D, toHand: THREE.Matrix4, but?: (m: THREE.Mesh) => boolean): Generator<void, Skin> {
  // (where every piece is to the hand, all read now: the gun moves on between two breaths, and its later pieces were measured
  // from where it had been, which laid the AK's forward hand open in the air, 2026-12-28)
  const skin = new Skin(), toGun = toHand.clone().multiply(gun.matrixWorld.clone().invert()), meshes: { m: THREE.Mesh; e: number[] }[] = [];
  gun.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry?.getAttribute('position') && !(m.material as THREE.Material).transparent && !but?.(m)) meshes.push({ m, e: toGun.clone().multiply(m.matrixWorld).elements });
  });
  const { min: lo, max: hi } = BOX;
  let left = PIECE;
  for (const { m, e } of meshes) {
    const pos = m.geometry.getAttribute('position'), ix = m.geometry.index, n = ix ? ix.count : pos.count;
    const V = new Float64Array(pos.count * 3).fill(NaN);
    /** where a corner is in `V`, turned to the hand's three ways the first time it is asked for */
    const corner = (i: number) => {
      const at = (ix ? ix.getX(i) : i) * 3;
      if (V[at] !== V[at]) {
        const x = pos.getX(at / 3), y = pos.getY(at / 3), z = pos.getZ(at / 3), w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
        V[at] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
        V[at + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
        V[at + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
      }
      return at;
    };
    for (let i = 0; i + 2 < n; i += 3) {
      if (--left < 0) yield, (left = PIECE);
      const A = corner(i), B = corner(i + 1), C = corner(i + 2);
      const ax = V[A], ay = V[A + 1], az = V[A + 2], bx = V[B], by = V[B + 1], bz = V[B + 2], cx = V[C], cy = V[C + 1], cz = V[C + 2];
      if (Math.max(ax, bx, cx) < lo.x || Math.min(ax, bx, cx) > hi.x || Math.max(ay, by, cy) < lo.y || Math.min(ay, by, cy) > hi.y || Math.max(az, bz, cz) < lo.z || Math.min(az, bz, cz) > hi.z) continue;
      const far = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
      const k = Math.min(120, Math.ceil(Math.max(far(ax - bx, ay - by, az - bz), far(bx - cx, by - cy, bz - cz), far(cx - ax, cy - ay, cz - az)) / 0.0025));
      if (!k) continue;
      left -= (k * k) >> 1;
      for (let u = 0; u <= k; u++) {
        const a = u / k, xa = ax * a, ya = ay * a, za = az * a;
        for (let v = 0; v <= k - u; v++) {
          const b = v / k, c = 1 - a - b, x = xa + bx * b + cx * c, y = ya + by * b + cy * c, z = za + bz * b + cz * c;
          if (x > lo.x && x < hi.x && y > lo.y && y < hi.y && z > lo.z && z < hi.z) skin.add(x, y, z);
        }
      }
    }
  }
  return skin;
}

const P = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
/** the gun hand: its fingers forward across the grip and a little down it, its palm on the grip's right side; its first finger in to the trigger */
const GUN_HAND = { fingers: new THREE.Vector3(0.97, -0.1, -0.16).normalize(), palm: new THREE.Vector3(0.12, -0.03, -1), first: [0.2, 0.75, 0.35] as [number, number, number] };
/** from the trigger to the wrist where a gun's trigger is not known, as weapons.ts has it */
const BEHIND = new THREE.Vector3(0.095, 0.005, -0.028);

/**
 * @param foot the trigger's own lower end, where it is a piece of its own
 * How far below the middle of the trigger the first finger goes: just over the guard, so that the next lies under it.
 * (Two centimetres for every gun was under the 9A-91's guard, which hangs close: its finger ran along outside, 2026-12-28.)
 */
function underTrigger(gun: THREE.Object3D, t: THREE.Vector3, foot: number): number {
  let guard = Infinity;
  // (every edge of the gun that crosses the upright plane at the trigger's front: a guard is long strips, with no corner near)
  const x = t.x + 0.006, M = new THREE.Matrix4(), inv = gun.matrixWorld.clone().invert(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  gun.traverseVisible((o) => {
    const m = o as THREE.Mesh, ix = m.isMesh ? m.geometry.index : null, pos = m.isMesh && !/^(trigger|mag|bullet)/i.test(m.name) && m.geometry.getAttribute('position');
    if (!pos) return;
    M.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0, n = ix ? ix.count : pos.count; i + 2 < n; i += 3) {
      for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, ix ? ix.getX(i + j) : i + j).applyMatrix4(M);
      for (let j = 0; j < 3; j++) {
        const a = v[j], b = v[(j + 1) % 3], u = (x - a.x) / (b.x - a.x);
        if (!(u >= 0 && u <= 1)) continue;
        const y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u;
        if (Math.abs(z - t.z) < 0.012 && y < t.y - 0.008 && y > t.y - 0.045) guard = Math.min(guard, y);
      }
    }
  });
  // (none there: a guard hangs about 6 mm clear of the trigger's own lower end)
  if (guard === Infinity) guard = foot - 0.006;
  return guard === Infinity ? 0.019 : THREE.MathUtils.clamp(t.y - guard - 0.011, 0.004, 0.019);
}

/**
 * One hand on the gun.
 * (What it needs of the hand is read before it first stops for breath: the body moves on meanwhile.)
 * @param how 'fore' under a fore-end, 'post' round an upright foregrip, 'grip' round a pistol grip (its first finger as it was told: it is for the trigger)
 * @param under how much bigger what the gun is about to be hung under is (1 where it hangs there)
 */
function* close(r: ArmRig, gun: THREE.Object3D, grip: HandGrip, how: 'fore' | 'post' | 'grip', under: number): Generator<void, HandGrip> {
  r.hand.updateWorldMatrix(true, true);
  const s = new THREE.Vector3().setFromMatrixScale(r.hand.matrixWorld).x / (new THREE.Vector3().setFromMatrixScale(gun.matrixWorld).x * under);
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
  const root0 = r.thumb.length === 4 ? inHand(place(r.thumb[0])) : null, len = r.thumb.slice(1).map((b) => b.position.length() * s);
  const knuckle = open[1][0].x, k = knuckle / FLESH.knuckle, toIndex = Math.sign(open[0][0].z - open[3][0].z);
  /** where a finger's tip is, its joints turned so */
  const tip = (f: number, a: number[]) => {
    const p = open[f][0].clone();
    for (let j = 0, turn = 0; j < 3; j++) p.add(open[f][j + 1].clone().sub(open[f][j]).applyAxisAngle(Z, (turn += a[j])));
    return p;
  };
  if (how === 'grip') {
    // (put by the trigger: the first finger's tip on the lower half of it, so that the next goes under the guard and not into it)
    // (the trigger itself, where the gun has it as a piece of its own)
    let foot = Infinity;
    gun.traverseVisible((o) => {
      if (!(o as THREE.Mesh).isMesh || !/^trigger/i.test(o.name)) return;
      const g = (o as THREE.Mesh).geometry;
      g.computeBoundingBox();
      grip.trigger = gun.worldToLocal(g.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld));
      foot = gun.worldToLocal(o.localToWorld(g.boundingBox!.min.clone())).y;
    });
    const t = (grip.trigger ??= grip.pos.clone().add(BEHIND)).clone(), p = tip(0, GUN_HAND.first).addScaledVector(P.set(1, 0, 0), -0.008 * k), under = underTrigger(gun, t, foot);
    grip.pos = t.addScaledVector(F, -p.x).addScaledVector(N, -p.y).addScaledVector(S, -p.z - under * k * toIndex);
  }
  const toHand = new THREE.Matrix4().makeBasis(F, N, S).setPosition(grip.pos).invert();
  // (the gun hand closes as if a magazine ahead of the trigger were not there: its fingers, laid out open first, met it on
  // the way in and stayed so, flat along the 9A-91's and the Barrett's, 2026-12-28. One in the grip itself is held with it.)
  const ahead = (m: THREE.Mesh) => {
    if (how !== 'grip' || !grip.trigger) return false;
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().copy(gun.matrixWorld).invert().multiply(m.matrixWorld));
    // (any piece all ahead of it as well: the drum of the grenade launcher)
    return b.min.x > grip.trigger.x + 0.012 || (/^(mag|bullet)/i.test(m.name) && (b.min.x + b.max.x) / 2 > grip.trigger.x);
  };
  const skin = yield* skinOf(gun, toHand, ahead), pts = skin.at, all = skin.n * 3;
  yield;
  const off = new THREE.Vector3(), trig = (grip.trigger ?? grip.pos).clone().applyMatrix4(toHand);
  let thick = 0.034, past = Infinity;
  const mid = (open[0][0].z + open[3][0].z) / 2, half = Math.abs(open[0][0].z - open[3][0].z) / 2 + 0.006;
  /** room for one number of every point, used over */
  const rooms: Float64Array[] = [], room = (k: number) => (rooms[k] ??= new Float64Array(skin.n));
  // where the gun's skin is over the palm: the nearest to it of what lies across the hand's width, from `a` to `b` along it
  const over = (a: number, b: number) => {
    const ys = room(0);
    let n = 0;
    for (let i = 0; i < all; i += 3) if (pts[i] > a && pts[i] < b && Math.abs(pts[i + 2] - mid) < half && pts[i + 1] > -0.05) ys[n++] = pts[i + 1];
    return n > 20 ? nth(ys.subarray(0, n), Math.floor(n * 0.01)) : null;
  };
  let low = over(how === 'grip' ? knuckle * 0.3 : -0.02, knuckle * 1.05), near = 0;
  if (low === null) return grip;
  if (how === 'fore') {
    // (the knuckles at the fore-end's far edge, so that the fingers go up its far side and the heel of the hand is under it)
    let n = 0;
    for (let i = 0; i < all; i += 3) if (Math.abs(pts[i + 2] - mid) < half && pts[i + 1] < low + 0.035) room(0)[n++] = pts[i];
    const xs = room(0).subarray(0, n);
    off.x = nth(xs, Math.floor(n * 0.94)) + 0.002 - knuckle;
    near = nth(xs, Math.floor(n * 0.06));
    low = over(off.x + knuckle * 0.25, off.x + knuckle) ?? low;
  } else if (how === 'grip') {
    // (the grip itself, below the guard: from its back forward to the first gap wider than two centimetres, which is where
    // a magazine or nothing comes next. The fingers' middle joints go just past its front, so that they turn round it: laid
    // by the trigger alone they reached 4 cm past it and closed on air. A stock with no grip of its own runs on: by the trigger.)
    // (looked for from the third finger down: a small hand's second is level with the guard, and the guard was taken for the grip)
    const zs = [open[2][0].z - 0.003 * toIndex, open[3][0].z - 0.012 * toIndex], a = Math.min(...zs), b = Math.max(...zs), inRow = (i: number) => pts[i + 2] > a && pts[i + 2] < b && pts[i] > knuckle * 0.25 && pts[i + 1] < low! + 0.05;
    let n = 0, m = 0;
    for (let i = 0; i < all; i += 3) if (inRow(i)) room(0)[n++] = pts[i];
    const row = room(0).subarray(0, n).sort();
    let front = row[0] ?? 1;
    for (const x of row) if (x - front > 0.022) break; else front = x;
    if (front < trig.x + 0.004) {
      past = front + 0.012;
      off.x = THREE.MathUtils.clamp(front + FLESH.finger[1] * k + 0.003 - open[2][1].x, -0.045, 0.03);
      for (let i = 0; i < all; i += 3) if (inRow(i) && pts[i] <= front) room(1)[m++] = pts[i + 1];
      thick = nth(room(1).subarray(0, m), Math.floor(m * 0.97)) - low;
    }
    // (and never so far back that the first finger, all but straight, is short of the trigger: a stock with a wrist and no grip)
    off.x = Math.max(off.x, trig.x + 0.008 - tip(0, [0.2, 0.6, 0.3]).x);
    low = over(off.x + knuckle * 0.4, off.x + knuckle) ?? low;
  }
  off.y = low - FLESH.palm * k;
  yield;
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
        // (what is a gap ahead of the grip stops no finger on its way round it: a launcher's drum)
        for (let q = j ? 0.2 : 0.35; q <= 1; q += 0.2) if (P.copy(p).addScaledVector(v, q).x - rad < past && skin.near(P, rad)) return j;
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
  yield;
  if (root0) {
    const root = root0.add(off), long = len[0] + len[1] + len[2], rad = FLESH.thumb * k;
    const wish = how === 'fore' ? new THREE.Vector3(near - rad, low + 0.024, root.z + 0.05 * toIndex) : new THREE.Vector3(off.x + open[1][0].x - 0.012, low + thick + rad, open[1][0].z - 0.004 * toIndex);
    const away = how === 'fore' ? new THREE.Vector3(-1, 0.1, 0) : new THREE.Vector3(-0.5, 0.6, 0.6 * toIndex);
    let best = Infinity;
    const p = new THREE.Vector3();
    for (let a = -0.05; a <= 0.05; a += 0.01) for (let b = -0.05; b <= 0.05; b += 0.01) for (let c = -0.03; c <= 0.03; c += 0.015) {
      p.copy(wish).add(P.set(a, b, c));
      const d = p.distanceTo(root);
      if (d > long * 0.97 || d < long * 0.6 || skin.near(p, rad * 0.9)) continue;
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

const done = new WeakMap<HandGrip, Map<string, HandGrip>>(), coming = new WeakMap<HandGrip, Map<string, Promise<unknown>>>();
type Hand = [arm: ArmRig, grip: HandGrip, how: 'fore' | 'post' | 'grip'];
const mapOf = <T>(all: WeakMap<HandGrip, Map<string, T>>, g: HandGrip) => all.get(g) ?? all.set(g, new Map()).get(g)!;
/**
 * What a hold is kept by, of one gun: the size of the hand, by the bones of two of its fingers; and which magazine is in
 * the gun. (By the hand alone, whoever was seen first with a gun and no magazine in it had every later one of that gun held
 * so, the fingers closed where the magazine is, 2026-12-28.)
 */
const keyOf = (arm: ArmRig, gun: THREE.Object3D) => [arm.fingers[1][0], arm.fingers[1][1], arm.fingers[3][0]].map((b) => (b.position.length() * 1000).toFixed(0)).join() + (gun.userData.mag ?? '');
const handR = (r: ArmRig, g: Grips): Hand | null => g.right && [r, g.right, 'grip'];
// (a palm facing up is under a fore-end, one facing across is round a foregrip)
const handL = (l: ArmRig, g: Grips): Hand | null => g.left && [l, g.left, g.left.palm.y > 0.6 ? 'fore' : 'post'];

/** A long gun's holds as this body's own hands have them (one working out for each gun, its magazine in it or not, and size of hand). */
export function fitted(r: ArmRig, l: ArmRig, gun: THREE.Object3D, grips: Grips): Grips {
  let fresh = false;
  const on = (h: Hand | null) => {
    if (!h) return null;
    const [arm, grip, how] = h, at = mapOf(done, grip), key = keyOf(arm, gun);
    let g = at.get(key);
    if (!g) {
      if (!fresh) gun.updateWorldMatrix(true, true), (fresh = true);
      const work = close(arm, gun, grip, how, 1);
      let step = work.next();
      while (!step.done) step = work.next();
      at.set(key, (g = step.value));
    }
    return g;
  };
  return { ...grips, right: on(handR(r, grips)), left: on(handL(l, grips)) };
}

/**
 * The same worked out before the gun is in the hands, a little at a time, for whoever then takes it up finds it done:
 * all in the frame a gun was first held it was 200 to 430 ms with nothing drawn, for one's own and for the gun of
 * everybody who came into sight with one not seen yet (2026-12-28).
 * @returns nothing where there is nothing to wait for
 */
export function readyHold(body: { armR?: ArmRig; armL?: ArmRig; heldPivot: THREE.Object3D }, gun: THREE.Object3D, grips: Grips, kind = 'rifle'): Promise<unknown> | void {
  const { armR, armL } = body;
  if (kind === 'pistol' || kind === 'melee' || grips.pair || !armR || !armL) return;
  const work = [handR(armR, grips), handL(armL, grips)].filter((h): h is Hand => !!h && !mapOf(done, h[1]).has(keyOf(h[0], gun)));
  if (!work.length) return;
  return Promise.all(
    work.map(([arm, grip, how]) => {
      const key = keyOf(arm, gun), on = mapOf(coming, grip), had = on.get(key);
      if (had) return had;
      const all = (async () => {
        await breathe();
        gun.updateWorldMatrix(true, true);
        const step = close(arm, gun, grip, how, gun.parent ? 1 : new THREE.Vector3().setFromMatrixScale(body.heldPivot.matrixWorld).x);
        for (let s = step.next(); ; s = step.next()) {
          // (taken up meanwhile, and so worked out at once)
          if (mapOf(done, grip).has(key)) return;
          if (s.done) return void mapOf(done, grip).set(key, s.value);
          await breathe();
        }
      })().finally(() => on.delete(key));
      on.set(key, all);
      return all;
    }),
  );
}
