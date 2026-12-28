// A gun being loaded, as everybody else sees it (the owner, 2026-12-27: "really work on animations quality here please").
// Of nineteen guns, sixteen were loaded with nothing to see: the hands had been told where three of them are fed. Now
// every gun says it itself, by its own pieces: the left hand goes to the magazine, takes it down to the belt, comes back
// up with one, and drives it home; a gun that had run dry has its bolt or its slide drawn after. The moments are those
// its holder sees and everybody hears (weapons.ts reload), found again from how long the reload is said to take.

import * as THREE from 'three';
import type { HandGrip, Grips } from '../arms';
import { ITEMS } from '../../sim/items';
import { UP, settle, type Avatar, type ArmRig } from '../avatar';

interface Piece { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion }

/** the pieces of a gun that are worked, where they rest, and where they are, in the gun's own space (x to its muzzle, y up, z to its right) */
export interface Works {
  mags: Piece[];
  /** a magazine of its own that is not in it now */
  spare: boolean;
  mag: THREE.Box3 | null;
  bolts: Piece[];
  /** the end of the bolt's handle, or of the slide */
  knob: THREE.Vector3 | null;
  /** barrels that break open, the shells that go with them, and their hinge */
  barrels: Piece[];
  hinge: THREE.Vector3 | null;
  moved: boolean;
}

const piece = (o: THREE.Object3D): Piece => ({ o, p: o.position.clone(), q: o.quaternion.clone() });
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);

/** every point of some pieces, in the space of the gun */
function points(gun: THREE.Object3D, list: Piece[], each: (v: THREE.Vector3) => void) {
  _m.copy(gun.matrixWorld).invert();
  for (const { o } of list) o.traverse((c) => {
    const g = (c as THREE.Mesh).isMesh ? (c as THREE.Mesh).geometry.getAttribute('position') : null;
    if (!g) return;
    _n.multiplyMatrices(_m, c.matrixWorld);
    // (a few hundred of them say as much as all)
    for (let i = 0, step = Math.max(1, Math.floor(g.count / 400)); i < g.count; i += step) each(_v.fromBufferAttribute(g, i).applyMatrix4(_n));
  });
}

export function worksOf(gun: THREE.Object3D): Works {
  gun.updateWorldMatrix(true, true);
  const named = (is: (n: string) => boolean) => gun.children.filter((c) => is(c.name));
  const all = named((n) => n === 'mag' || !!ITEMS[n]?.mag), seen = all.filter((c) => c.visible), spare = !seen.length;
  const mags = (spare ? all.filter((c) => c.name === 'mag') : seen).map(piece);
  const mag = mags.length ? new THREE.Box3() : null;
  points(gun, mags, (v) => mag!.expandByPoint(v));
  const bolts = named((n) => n === 'slide' || n === 'bolt').map(piece), pistol = bolts.some((b) => b.o.name === 'slide');
  // (the handle is what stands out of the side of it furthest; a slide is taken at its back end)
  let knob: THREE.Vector3 | null = null;
  points(gun, bolts, (v) => {
    if (!knob) knob = v.clone();
    else if (pistol ? v.x - v.y * 0.5 < knob.x - knob.y * 0.5 : Math.abs(v.z) > Math.abs(knob.z)) knob.copy(v);
  });
  const barrels = named((n) => n === 'barrels' || n === 'shells').map(piece), box = new THREE.Box3();
  points(gun, barrels, (v) => box.expandByPoint(v));
  return { mags, spare, mag: mag?.isEmpty() ? null : mag, bolts, knob, barrels, hinge: barrels.length ? new THREE.Vector3(box.min.x + 0.02, box.min.y, 0) : null, moved: false };
}

/** every piece back where it belongs */
export function rested(w: Works) {
  if (!w.moved) return;
  w.moved = false;
  for (const { o, p, q } of [...w.mags, ...w.bolts, ...w.barrels]) o.position.copy(p), o.quaternion.copy(q);
  for (const { o } of w.mags) o.visible = !w.spare;
}

/** when, in the whole of it: the magazine out, the next one in, and the bolt drawn (weapons.ts reload says the same) */
const WHEN = {
  auto: { out: 0.28, in: 0.66, dry: 0.5, rack: 0.8, from: 0.38 },
  pistol: { out: 0.12, in: 0.48, dry: 0.36, rack: 0.7, from: 0.22 },
  rifle: { out: 0.28, in: 0.62, dry: 0.62, rack: 0.8, from: 0.38 },
};

/** What the hands and the gun do at a moment of it, to be laid on the hold. */
export interface Loading {
  left: HandGrip | null;
  right: HandGrip | null;
  /** the gun brought up in front of the chest to be worked (0..1), and rolled over to the hand */
  up: number;
  /** a pair tipped over to one side (the left gun low) and the other, -1..1 */
  tip?: number;
  /** looked down at */
  look: number;
  /** a magazine in the hand: carried by it, from where the hand has it in the gun */
  carried: HandGrip | null;
}

const ss = THREE.MathUtils.smoothstep;
const mix = (a: HandGrip, b: { pos: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3; curl: HandGrip['curl']; bend?: HandGrip['bend'] }, k: number): HandGrip => ({
  ...a,
  pos: a.pos.clone().lerp(b.pos, k),
  fingers: a.fingers.clone().normalize().lerp(b.fingers.clone().normalize(), k),
  palm: a.palm.clone().normalize().lerp(b.palm.clone().normalize(), k),
  curl: k > 0.5 ? b.curl : a.curl,
  bend: b.bend && { to: b.bend.to, k: b.bend.k * k },
});
const _F = new THREE.Vector3();
const BACK = new THREE.Vector3(-0.3, -0.5, 0.85);

export const loadingMethods = {
  /**
   * @param t seconds into it, of `dur`; `live` how much of it is left if it was broken off
   * @param pos the gun as it is held this frame (its matrix made current)
   */
  loading(this: Avatar, t: number, dur: number, live: number, gun: THREE.Object3D, grips: Grips, works: Works, kind: 'auto' | 'pistol' | 'rifle'): Loading | null {
    const L = grips.left, R = grips.right;
    if (!L || !R || !this.armL) return null;
    const begin = ss(t, 0, 0.22) * live;
    // (a pair: neither hand has the other free for it; both are brought down, one put to the belt and then the other, and back up)
    if (grips.pair) return { left: L, right: R, tip: Math.sin((Math.PI * 2 * t) / dur) * begin * (1 - ss(t, dur - 0.35, dur)), up: -1.1 * begin * (1 - ss(t, dur - 0.35, dur)), look: begin * (1 - ss(t, dur - 0.4, dur - 0.1)), carried: null };
    // the belt: a pouch at the front of the left hip (lying, the chest, by the shoulder)
    const hips = this.joints.pelvis!.getWorldPosition(new THREE.Vector3()), aim = _q.setFromAxisAngle(UP, this.yaw), low = this.proneT;
    const pouch = new THREE.Vector3(-0.2, 0.05, -0.16).applyQuaternion(aim).add(hips);
    if (low > 0.01) pouch.lerp(new THREE.Vector3(-0.12, -0.12, -0.2).applyQuaternion(aim).add(this.armL.arm.getWorldPosition(new THREE.Vector3())), low);
    const inGun = gun.getWorldQuaternion(new THREE.Quaternion()).invert();
    const belt = { pos: gun.worldToLocal(pouch), fingers: new THREE.Vector3(0.25, -1, -0.35).applyQuaternion(aim).applyQuaternion(inGun), palm: new THREE.Vector3(0.5, 0, 1).applyQuaternion(aim).applyQuaternion(inGun), curl: [0.9, 0.95, 1, 1.05] as HandGrip['curl'] };

    const work = grips.work;
    if (work?.tube && work.feed) return this.feeding(t, dur, live, work.feed, L, R, works, belt);
    if (works.barrels.length && works.hinge) {
      // broken open, two shells from the belt, and shut with a snap
      const k = t / dur, open = ss(k, 0.08, 0.2) * (1 - ss(k, 0.84, 0.9)) * live, away = ss(k, 0.22, 0.36) * (1 - ss(k, 0.42, 0.54)), at = ss(k, 0.1, 0.24) * (1 - ss(k, 0.7, 0.82)) * live;
      works.moved = true;
      _q.setFromAxisAngle(_z, -0.62 * open);
      for (const b of works.barrels) b.o.position.copy(b.p).sub(works.hinge).applyQuaternion(_q).add(works.hinge), b.o.quaternion.copy(b.q).premultiply(_q);
      const breech = { pos: works.hinge.clone().add(_v.set(-0.12, 0.09, -0.08)), fingers: new THREE.Vector3(0.85, -0.2, 0.5), palm: new THREE.Vector3(0.1, -0.9, 0.5), curl: [0.8, 0.85, 0.9, 0.95] as HandGrip['curl'] };
      return { left: mix(L, { ...mix({ ...L, ...breech }, belt, away), bend: { to: BACK, k: away } }, at), right: R, up: ss(k, 0, 0.12) * (1 - ss(k, 0.86, 1)) * live, look: at, carried: null };
    }
    if (!works.mag) return null;

    const T = WHEN[kind], takes = grips.takes ?? [dur, 0], near = (a: number, b: number) => Math.abs(a - b) < 0.03;
    const dry = takes[1] > 0 && !near(dur, takes[0]) && (near(dur, takes[1]) || near(dur, takes[1] * (1 - T.from))), whole = takes[dry ? 1 : 0];
    const from = !near(dur, whole) && near(dur, whole * (1 - T.from)) ? T.from : 0;
    const u = from + (1 - from) * (t / dur), out = T.out, home = dry ? T.dry : T.in, gap = home - out;
    // the hand on the magazine: its palm to the left side of it, a third of the way up, the fingers round the front
    const b = works.mag, F = new THREE.Vector3(0.72, 0.42, 0.5).normalize(), N = new THREE.Vector3(-0.42, 0, 1);
    N.addScaledVector(F, -N.dot(F)).normalize();
    const held = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + (b.max.y - b.min.y) * (kind === 'pistol' ? 0.05 : 0.28), b.min.z);
    const onMag: HandGrip = { ...L, pos: held.addScaledVector(F, -0.088).addScaledVector(N, -0.03), fingers: F, palm: N, curl: [0.85, 0.95, 1, 1.05] };
    const mid = out + gap * 0.5, gone = ss(u, out + gap * 0.1, out + gap * 0.42) * (1 - ss(u, out + gap * 0.58, home - gap * 0.12));
    // (drawn straight out first, and driven straight in last)
    const push = THREE.MathUtils.clamp((u - (home - gap * 0.12)) / (gap * 0.12), 0, 1), below = u < mid ? ss(u, out, out + gap * 0.16) : 1 - push * push;
    const path = mix({ ...onMag, pos: onMag.pos.clone().add(_v.set(-0.02, -1, 0).multiplyScalar((kind === 'pistol' ? 0.1 : 0.13) * below)) }, belt, gone);
    path.pos.z -= 0.09 * Math.sin(Math.PI * gone);
    const at = ss(u, out - (kind === 'pistol' ? 0.1 : 0.17), out - 0.02) * (1 - ss(u, home + 0.04, home + 0.2)) * begin;
    // (its elbow drops back behind it on the way down to the belt: held out as it is under a gun, it stuck up like a wing)
    path.bend = { to: BACK, k: gone };
    let left = mix(L, path, from ? Math.max(at, begin * (1 - ss(u, home + 0.04, home + 0.2))) : at), right: HandGrip = R;
    // in the hand from when it is drawn until it is in the pouch, and the next from when that is out of it until it is home
    works.moved = true;
    const stowed = u > out + gap * 0.44 && u < out + gap * 0.56, first = u <= mid, inHand = u > out && u < home && live > 0.5;
    for (const m of works.mags) m.o.visible = inHand ? !stowed && !(first && works.spare) : !works.spare || u >= home;

    if (dry && works.knob && works.bolts.length) {
      const r = T.rack, back = ss(u, r - 0.05, r) * (1 - ss(u, r + 0.02, r + 0.05)) * live, on = ss(u, r - 0.16, r - 0.06) * (1 - ss(u, r + 0.05, r + 0.17)) * live;
      const travel = kind === 'pistol' ? 0.035 : 0.075;
      for (const s of works.bolts) s.o.position.copy(s.p).add(_v.set(-travel * back, 0, 0));
      const k = works.knob;
      // (a slide by the left hand over the top of it; a bolt's handle by the hand on that side of the gun)
      if (kind === 'pistol') left = mix(left, { pos: k.clone().add(_v.set(-0.03 - travel * back, 0.05, -0.085)), fingers: new THREE.Vector3(0.35, -0.25, 0.9), palm: new THREE.Vector3(0.05, -1, -0.2), curl: [1.1, 1.15, 1.2, 1.25] }, on);
      else if (k.z < -0.02) left = mix(left, { pos: k.clone().add(_v.set(-0.075 - travel * back, 0.015, -0.045)), fingers: new THREE.Vector3(0.9, 0.05, 0.3), palm: new THREE.Vector3(0.1, -0.4, 1), curl: [1.1, 1.2, 1.3, 1.35] }, on);
      else right = mix(R, { pos: k.clone().add(_v.set(-0.075 - travel * back, 0.015, 0.045)), fingers: new THREE.Vector3(0.9, 0.05, -0.3), palm: new THREE.Vector3(0.1, -0.4, -1), curl: [1.1, 1.2, 1.3, 1.35] }, on);
    }
    return { left, right, up: ss(u, from, from + 0.14) * (1 - ss(u, 0.86, 1)) * begin, look: ss(u, out - 0.12, out) * (1 - ss(u, home, home + 0.12)) * begin, carried: inHand && !stowed ? onMag : null };
  },

  /**
   * A gun fed a round at a time (weapons.ts: 0.55 s, 0.48 s a round, 0.5 s): the left hand down to the belt and up with a
   * few, each pushed in as it is heard, part of the way back between them and all but down again for the next few. (It
   * dipped a hand's breadth under the port and fetched nothing.) A bolt is drawn before it and run home after.
   */
  feeding(this: Avatar, t: number, dur: number, live: number, port: THREE.Vector3, L: HandGrip, R: HandGrip, works: Works, belt: Parameters<typeof mix>[1]): Loading {
    const n = Math.max(1, Math.round((dur - 1.05) / 0.48)), end = 0.55 + (n - 1) * 0.48, over = works.bolts.length > 0, top = port.y > 0;
    const F = (top ? _F.set(0.3, -0.55, 0.8) : Math.abs(port.z) > 0.06 ? _F.set(0.75, 0.05, 0.6) : _F.set(0.9, 0.2, 0.4)).clone().normalize();
    const N = (top ? _F.set(0.1, -0.85, -0.5) : Math.abs(port.z) > 0.06 ? _F.set(-0.6, 0.2, 0.75) : _F.set(-0.15, 0.95, -0.3)).clone();
    const ph = THREE.MathUtils.clamp((t - 0.55) / 0.48, 0, n - 1), round = Math.min(n - 1, Math.floor(ph)), between = 0.5 - 0.5 * Math.cos((ph - Math.floor(ph)) * Math.PI * 2);
    const push = 1 - between, off = Math.max(1 - ss(t, 0.3, 0.55), between * (round % 3 === 2 ? 0.8 : 0.36));
    const at = ss(t, 0.02, 0.26) * (1 - ss(t, end + 0.1, end + 0.44)) * live;
    const feed = { ...L, pos: port.clone().addScaledVector(F, -0.105 + 0.03 * push).addScaledVector(N, -0.035), fingers: F, palm: N, curl: [0.75, 0.85, 0.95, 1] as HandGrip['curl'] };
    const left = mix(L, { ...mix(feed, belt, off), bend: { to: BACK, k: off } }, at);
    let right = R;
    if (over && works.knob) {
      works.moved = true;
      const open = ss(t, 0.16, 0.32) * (1 - ss(t, dur - 0.36, dur - 0.2)), on = Math.max(ss(t, 0, 0.12) * (1 - ss(t, 0.34, 0.5)), ss(t, dur - 0.54, dur - 0.38) * (1 - ss(t, dur - 0.18, dur - 0.02))) * live;
      for (const s of works.bolts) s.o.position.copy(s.p).add(_v.set(-0.08 * open * live, 0, 0));
      right = mix(R, { pos: works.knob.clone().add(_v.set(-0.075 - 0.08 * open, 0.015, 0.045)), fingers: new THREE.Vector3(0.9, 0.05, -0.3), palm: new THREE.Vector3(0.1, -0.4, -1), curl: [1.1, 1.2, 1.3, 1.35] }, on);
    }
    const up = ss(t, 0, 0.3) * (1 - ss(t, dur - 0.34, dur)) * live;
    return { left, right, up: up * (top ? 0.5 : 1), look: up, carried: null };
  },

  /** the magazine put where the hand that carries it has it */
  carry(this: Avatar, gun: THREE.Object3D, works: Works, on: HandGrip | null) {
    if (!on || !this.armL) {
      for (const { o, p, q } of works.mags) o.position.copy(p), o.quaternion.copy(q);
      return;
    }
    settle(this.armL.arm);
    const r = this.armL, turned = gun.getWorldQuaternion(new THREE.Quaternion());
    const F = on.fingers.clone().applyQuaternion(turned), N = on.palm.clone().applyQuaternion(turned);
    // (hand now, from hand as it has the magazine in the gun: carried over to the magazine as it rests in it)
    const was = new THREE.Matrix4().compose(on.pos.clone().applyMatrix4(gun.matrixWorld), palmTurn(r, F, N, new THREE.Quaternion()), _one).invert();
    const by = _n.compose(r.hand.getWorldPosition(_v), r.hand.getWorldQuaternion(_q), _one).multiply(was);
    by.premultiply(_m.copy(gun.matrixWorld).invert()).multiply(gun.matrixWorld);
    for (const { o, p, q } of works.mags) new THREE.Matrix4().compose(p, q, o.scale).premultiply(by).decompose(o.position, o.quaternion, _s);
  },
};

/** how a hand is turned, in the world, with its fingers along `F` and its palm facing `N` */
export function palmTurn(r: ArmRig, F: THREE.Vector3, N: THREE.Vector3, out: THREE.Quaternion) {
  F.normalize();
  N.addScaledVector(F, -N.dot(F)).normalize();
  const Lf = r.fingersLocal, Lp = r.palmLocal.clone().addScaledVector(Lf, -r.palmLocal.dot(Lf)).normalize();
  const local = new THREE.Matrix4().makeBasis(Lf, Lp, new THREE.Vector3().crossVectors(Lf, Lp)).transpose();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, N, new THREE.Vector3().crossVectors(F, N)).multiply(local));
}
