// A body sat in a vehicle: put on the cushion by its hips, laid back against the seat, its head kept under the roof with
// whatever it wears on it, its feet on the floor and its hands at the wheel, whoever it is and however tall. (It was the
// library's sitting on a chair, set down by eye for the old suit: 2026-12-28, the survivors sat through the backs of the
// jeep's seats with their feet under its floor, and out through the police car's roof. The owner: "need to make sure our
// new player models fit in vehicles now, and dont protrude from them".) Worked in the vehicle's own frame, level: whoever
// seats the body turns it with the vehicle after (Garage.seatBody, RemotePlayer).

import * as THREE from 'three';
import { UP, _aimQ, settle, type Avatar } from '../avatar';
import { PALM_BACK } from '../in-fist';
import type { Curl } from '../arms';
import { reachTo } from './feet';
import { GEAR } from './gear';

/** one seat, as its vehicle's model has it (src/game/garage/seats.ts), in the vehicle's own frame, metres and radians */
export interface SeatPose {
  /** where the body's root is put for it */
  from: [number, number, number];
  /** its middle, the top of its cushion, and how far back its back is there */
  seat: [number, number, number];
  /** how far its back lies back */
  lean: number;
  /** the underside of the roof over the head */
  roof: number;
  /** the heels: how far either side of its middle, the floor, how far back; and how far the toes are up, on a pedal */
  feet: { apart: number; y: number; z: number; up: number };
  /** how far the knees fall apart, about the line from hip to ankle */
  knees: number;
  /** how big a body is drawn in it (1): a cabin made smaller than people are (see the jeep's) */
  size?: number;
  /** the wheel the hands are on: its middle, its rim's radius, how far its top is laid ahead, and how far round from its top they are, each way. Or a stick in the right hand. Or neither: on the thighs */
  wheel?: { at: [number, number, number]; r: number; tilt: number; hands: number };
  stick?: [number, number, number];
}

/** the hips' joint in a body of the usual size: over the cushion it presses into, and ahead of the seat's back */
const HIPS = { up: 0.045, ahead: 0.15 };
/** the top of a bare head over its joint, how near the roof it may come, and the furthest a body lies back past its seat to keep under it */
const CROWN = 0.175, CLEAR = 0.015, SLOUCH = 0.45;
/** a shoe's sole under the foot it is on */
const SOLE = 0.02;
/** the hands on a wheel: how far the fingers lie along its rim, and not straight across it */
const ALONG = 0.6;
const ROUND: Curl = [1.15, 1.22, 1.28, 1.34], LAID: Curl = [0.22, 0.26, 0.3, 0.36];

/** how high what is on the head stands over its joint, by the things hung on the body (setGear makes the list anew) */
const hats = new WeakMap<object, number>();

const _p = new THREE.Vector3(), _r = new THREE.Vector3(), _h = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _s = new THREE.Vector3(), _b = new THREE.Box3();

/** the body's own frame, at the size of the world whatever size it is drawn */
const level = (a: Avatar) => new THREE.Matrix4().compose(a.root.getWorldPosition(new THREE.Vector3()), a.root.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1));

export const seatedMethods = {
  /** the top of the head, with the hat or helmet on it, over the head's joint */
  crown(this: Avatar): number {
    let most = hats.get(this.gearObjs);
    if (most === undefined) {
      most = CROWN;
      for (const p of this.gearPlaced) {
        if (p.g.bone !== 'Head') continue;
        // (its top as the head stands at rest, whichever way it is held now)
        p.holder.updateWorldMatrix(true, true);
        const rest = p.rest.inv.clone().invert(), stood = rest.clone().multiply(p.holder.matrix), inv = p.holder.matrixWorld.clone().invert();
        p.holder.traverseVisible((o) => {
          const g = (o as THREE.Mesh).geometry;
          if (!g) return;
          if (!g.boundingBox) g.computeBoundingBox();
          most = Math.max(most!, _b.copy(g.boundingBox!).applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(stood).max.y - rest.elements[13]);
        });
      }
      hats.set(this.gearObjs, most);
    }
    return most * this.stature * this.root.scale.y;
  },

  /** the body on its seat, its legs under it; `k`: how far into sitting it has got */
  sitDown(this: Avatar, k: number) {
    const how = this.seatHow, pelvis = this.joints.pelvis, neck = this.joints.neck, head = this.joints.head;
    if (!how || !pelvis || !neck || !head || k < 0.01) return;
    // (its own size again as it gets out: packsAway)
    if (this.seated && how.size) this.root.scale.setScalar(how.size);
    settle(this.root);
    const R = level(this), size = this.stature * (how.size ?? 1), right = _r.setFromMatrixColumn(R, 0).normalize().clone();
    const inv = _l.copy(R).invert().clone(), local = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const place = (x: number, y: number, z: number) => new THREE.Vector3(x - how.from[0], y - how.from[1], z - how.from[2]).applyMatrix4(R);
    // laid back, the hips with the back, and the head brought up again most of the way: its eyes are on the road
    const lay = (by: number) => {
      this.turn(pelvis, right, by * 0.6);
      for (const b of this.spine) this.turn(b, right, (by * 0.4) / this.spine.length);
      for (const b of this.neck) this.turn(b, right, (-by * 0.85) / this.neck.length);
    };
    const lies = () => {
      const a = local(pelvis), b = local(neck);
      return { a: Math.atan2(b.z - a.z, b.y - a.y), long: a.distanceTo(b) };
    };
    lay((how.lean - lies().a) * k);
    const crown = this.crown(), top = how.roof - how.from[1] - CLEAR, up = how.seat[1] - how.from[1] + HIPS.up * size, back = how.seat[2] - how.from[2] - HIPS.ahead * size;
    let slid = 0;
    for (let i = 0; i < 5; i++) {
      // (under a low roof further back than the seat is, the hips slid ahead so that the shoulders still lie on it)
      const { a, long } = lies(), over = up + local(head).y - local(pelvis).y + crown - top;
      slid = Math.max(0, Math.sin(a) - Math.sin(how.lean)) * long * 0.6;
      const left = how.lean + SLOUCH - a;
      if (k < 0.5 || over < 0.004 || left < 0.01) break;
      lay(Math.min(left, 0.25, over / Math.max(0.2, long * Math.sin(a + 0.1))));
    }
    const w = how.wheel, r = this.armR;
    if (w && r) {
      // (whoever's arms are short of the wheel from there has the seat further up, but for the 4 cm a shoulder gives)
      const sh = local(r.arm).sub(local(pelvis)), cos = Math.cos(w.hands) * w.r, palm = PALM_BACK * size * 0.53;
      const dx = w.r * Math.sin(w.hands) - sh.x, dy = w.at[1] - how.from[1] + cos * Math.cos(w.tilt) + palm - up - sh.y;
      const far = Math.sqrt(Math.max(0, ((r.la + r.lb) * (how.size ?? 1) * 0.97) ** 2 - dx * dx - dy * dy));
      slid += THREE.MathUtils.clamp(back - slid + sh.z - (w.at[2] - how.from[2] - cos * Math.sin(w.tilt) + palm + far) - 0.04, 0, 0.05);
    }
    const to = _p.set(how.seat[0] - how.from[0], up, back - slid).applyMatrix4(R).clone(), at = pelvis.getWorldPosition(new THREE.Vector3());
    to.sub(at).multiplyScalar(k).add(at);
    pelvis.position.copy(pelvis.parent!.worldToLocal(to));
    pelvis.updateWorldMatrix(false, true);
    this.legs.forEach((L, i) => {
      if (!L?.heel || !L.pad || !L.up) return;
      const s = i ? 1 : -1, F = how.feet;
      // the foot flat on the floor, or its toes up on a pedal, pointed a little out: from its own lines (feet.ts)
      const up0 = L.up.clone().normalize(), on = L.pad.clone().sub(L.heel).addScaledVector(up0, -L.pad.clone().sub(L.heel).dot(up0)).normalize();
      const f = new THREE.Vector3(0.14 * s, 0, -1).normalize().applyAxisAngle(_h.set(1, 0, 0), F.up).transformDirection(R), side = new THREE.Vector3().crossVectors(f, _h.set(0, 1, 0).applyAxisAngle(_s.set(1, 0, 0), F.up).transformDirection(R)).normalize();
      _q.setFromRotationMatrix(_m.makeBasis(f, new THREE.Vector3().crossVectors(side, f), side).multiply(_l.makeBasis(on, up0, new THREE.Vector3().crossVectors(on, up0)).transpose()));
      const turn = _q.clone(), ankle = place(how.seat[0] + F.apart * s, F.y + SOLE, F.z).sub(L.heel.clone().multiply(L.foot.getWorldScale(_s)).applyQuaternion(turn));
      const was = L.foot.getWorldPosition(new THREE.Vector3());
      turn.slerp(L.foot.getWorldQuaternion(new THREE.Quaternion()), 1 - k);
      reachTo(L, ankle.sub(was).multiplyScalar(k).add(was), turn);
      // (the knees fallen apart: the whole leg about the line from the hip to the ankle, which stays where it is)
      this.turn(L.thigh, L.foot.getWorldPosition(_p).sub(L.thigh.getWorldPosition(_h)).normalize(), how.knees * s * k);
      this.setWorldQuat(L.foot, turn);
    });
  },

  /** the hands: on the wheel, on the stick, or laid on the thighs. Not while they are at something else (gestures.ts) */
  handsAtWheel(this: Avatar, k: number) {
    const how = this.seatHow;
    if (!how || k < 0.01) return;
    settle(this.root);
    const R = level(this), aimQ = _aimQ.setFromAxisAngle(UP, this.root.rotation.y), dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().transformDirection(R);
    for (const s of [-1, 1] as const) {
      const r = s > 0 ? this.armR : this.armL, L = this.legs[s > 0 ? 1 : 0], w = how.wheel;
      if (!r) continue;
      const P = new THREE.Vector3(), F = new THREE.Vector3(), N = new THREE.Vector3();
      let curl = ROUND, off = 0.028;
      if (w) {
        // (the rim's top laid ahead by `tilt`: `up` along the wheel, `to` out of it at the driver)
        const up = new THREE.Vector3(0, Math.cos(w.tilt), -Math.sin(w.tilt)), to = new THREE.Vector3(0, Math.sin(w.tilt), Math.cos(w.tilt));
        const out = new THREE.Vector3(s * Math.sin(w.hands), 0, 0).addScaledVector(up, Math.cos(w.hands)), round = new THREE.Vector3(-s * Math.cos(w.hands), 0, 0).addScaledVector(up, Math.sin(w.hands));
        P.set(w.at[0] - how.from[0], w.at[1] - how.from[1], w.at[2] - how.from[2]).addScaledVector(out, w.r).applyMatrix4(R);
        N.copy(out).multiplyScalar(-0.75).addScaledVector(to, -0.66).normalize();
        F.copy(out).multiplyScalar(0.66).addScaledVector(to, -0.75).multiplyScalar(Math.cos(ALONG)).addScaledVector(round, Math.sin(ALONG)).normalize();
        N.transformDirection(R), F.transformDirection(R);
      } else if (how.stick && s > 0) {
        P.set(how.stick[0] - how.from[0], how.stick[1] - how.from[1], how.stick[2] - how.from[2]).applyMatrix4(R);
        F.copy(dir(-0.35, 0.15, -1)), N.copy(dir(-1, 0, 0.35));
      } else if (L) {
        // (over the thigh, two thirds of the way to the knee, turned in a little)
        const hip = L.thigh.getWorldPosition(new THREE.Vector3()), along = L.calf.getWorldPosition(new THREE.Vector3()).sub(hip), up = _h.set(0, 1, 0).transformDirection(R);
        P.copy(hip).addScaledVector(along, 0.66);
        F.copy(along).normalize().addScaledVector(dir(-s, 0, 0), 0.3).normalize();
        N.copy(up).multiplyScalar(-1).addScaledVector(F, up.dot(F)).normalize();
        curl = LAID;
        off = 0.112;
      }
      N.addScaledVector(F, -N.dot(F)).normalize();
      // (the arms as long as they are drawn here)
      const { la, lb } = r, size = how.size ?? 1;
      r.la *= size;
      r.lb *= size;
      this.reach(r, P.addScaledVector(N, -off * size).addScaledVector(F, -PALM_BACK * size), F, N, curl, aimQ, k, _p.set(s * 0.55, -0.8, 0.25).clone());
      r.la = la;
      r.lb = lb;
    }
  },

  /**
   * What is on the back while sat: put away. In a seat there is no room for it between the body and the seat, and a
   * rifle over the shoulder went out through the roof (as in DayZ, where a pack and slung guns are not seen on whoever
   * sits in a car). Back on it as they get out.
   */
  packsAway(this: Avatar, away: boolean) {
    if (!away && !this.packed) return;
    if (!away) this.root.scale.setScalar(1);
    this.packed = away;
    this.slung.visible = !away;
    for (const p of this.gearPlaced) if (p.g.pack || p.g === GEAR.hip_pack || p.g === GEAR.field_bag) p.holder.visible = !away;
    // (and a pack's straps, which are drawn on the body itself: straps.ts)
    for (const s of (this as { straps?: THREE.Object3D[] }).straps ?? []) s.visible = !away;
  },
};
