// What the body wears and carries: slung guns, worn gear, the dog tag, and what is on the face that a stock goes round.
// (Methods of Avatar cut out of avatar.ts whole on 2026-10-24, so that they can be read and worked on alone: put back on
// Avatar.prototype as the file loads. Nothing in them was changed but `this: Avatar` said as the first parameter.)

import * as THREE from 'three';
import { POSE } from './pose';
import { WORN, GEAR, hangFit, placeWorn } from './gear';
import { SLUNG_FROM, _k6, _m1, _m2, _v1, Avatar } from '../avatar';
import { proportion, type BodyFit, type Bulk, type Lengths } from '../survivors';
import { BODY_SCALE } from '../avatar';

/** how far off upright a slung gun hangs, radians */
const SLUNG_TILT = 0.4;
/** how far each body's back comes out behind that frame, by its skin */
const BACKS = new WeakMap<THREE.BufferGeometry, number>();

export const dressMethods = {
  /** where a thing hung on this body goes on it, by its own head and chest (see hangFit in ./gear) */
  gearFit(this: Avatar, g: { bone: string; pack?: boolean }, inv: THREE.Matrix4): THREE.Matrix4 {
    return hangFit(this.bodyFit, g, inv, this.wornBulk);
  },

  /** how far what is worn stands off the body (Wardrobe): what is hung over it hung again, that much further out */
  setBulk(this: Avatar, bulk: Bulk) {
    this.wornBulk = bulk;
    for (const p of this.gearPlaced) p.holder.matrix.copy(p.rest.inv).multiply(this.gearFit(p.g, p.rest.inv)).multiply(p.m);
    this.layBack();
  },

  /**
   * A survivor's own bone lengths (src/game/survivors.ts, proportion): on the skeleton the clips play on and the one
   * drawn, which takes its places from it; and the arms' reach, which their hold on a weapon is worked out by.
   */
  proportion(this: Avatar, lengths: Lengths | null, scale: number | null, fit: BodyFit | null = null) {
    proportion(this.drive.flatMap(([from, to]) => [from, to]), lengths);
    // (and what is hung on the head and the chest hung by this body's own: see gearFit)
    this.bodyFit = fit;
    for (const p of this.gearPlaced) p.holder.matrix.copy(p.rest.inv).multiply(this.gearFit(p.g, p.rest.inv)).multiply(p.m);
    // (and as tall as that survivor stands: the whole body drawn bigger or smaller, so that the clips' hips still stand
    // its feet on the ground; what is in its hands keeps its own size, see Avatar.hold)
    this.stature = (scale ?? BODY_SCALE) / BODY_SCALE;
    this.modelRoot?.parent?.scale.setScalar(BODY_SCALE * this.stature);
    for (const r of [this.armR, this.armL]) {
      if (!r) continue;
      const own = (b: THREE.Object3D) => (b.userData.ownPlace as THREE.Vector3 | undefined)?.length() ?? b.position.length();
      r.la0 ??= r.la;
      r.lb0 ??= r.lb;
      r.la = ((r.la0 * r.fore.position.length()) / own(r.fore)) * this.stature;
      r.lb = ((r.lb0 * r.hand.position.length()) / own(r.hand)) * this.stature;
    }
  },

  /**
   * Puts copies of what is slung on the back there: the first with its muzzle up over the left shoulder, flat
   * against the back, and a second crossing it, up over the right. Each is laid on its flat side, whichever that is,
   * and put out until it touches: set by one figure for every gun, they stood edge-on and sank into the body
   * (2026-12-27: only an AK's magazine was seen).
   */
  setSlung(this: Avatar, objs: THREE.Object3D[] | THREE.Object3D | null) {
    this.slung.clear();
    const list = !objs ? [] : Array.isArray(objs) ? objs : [objs];
    /** how far out the next of them lies: over the one before */
    let under = 0;
    list.slice(0, 2).forEach((obj, k) => {
      const c = obj.clone(), laid = new THREE.Group(), turned = new THREE.Group();
      c.traverse((o) => (o.layers.mask = this.layerMask));
      // (along its own x, as every gun is made; its flat side to the back)
      c.position.set(0, 0, 0);
      c.quaternion.identity();
      turned.add(c);
      const flat = new THREE.Box3().setFromObject(turned).getSize(_v1);
      if (flat.y < flat.z) turned.rotation.x = Math.PI / 2;
      laid.add(turned);
      const [s, u] = [Math.sin(SLUNG_TILT), Math.cos(SLUNG_TILT)];
      laid.quaternion.setFromRotationMatrix(_m1.makeBasis(new THREE.Vector3(k ? s : -s, u, 0), new THREE.Vector3(k ? -u : u, s, 0), new THREE.Vector3(0, 0, k ? 1 : -1)));
      const box = new THREE.Box3().setFromObject(laid), half = (box.max.y - box.min.y) / 2;
      // (its middle at the small of the back, a long one higher, so that its butt is not at the knee)
      const mid = Math.max(1.22, 0.74 + half) - SLUNG_FROM.y;
      laid.position.set(-(box.min.x + box.max.x) / 2, mid - (box.min.y + box.max.y) / 2, 0);
      laid.userData.over = under - box.min.z;
      under += Math.min(box.max.z - box.min.z, 0.06);
      this.slung.add(laid);
    });
    this.layBack();
    if (this.slung.children.length) Avatar.onDressed([...this.slung.children]);
  },

  /** what is slung put out from the back as far as the body and its pack are */
  layBack(this: Avatar) {
    for (const c of this.slung.children) c.position.z = this.backOut() + (this.packOut || (this.wornBulk?.chest?.[1] ?? 0) * BODY_SCALE) + ((c.userData.over as number) ?? 0);
  },

  /** how far behind the frame things are slung in (make.ts) this body's back is, between its shoulder blades: measured once for each body's skin */
  backOut(this: Avatar): number {
    const g = this.skin?.geometry, at = this.gearRest.get('spine_03');
    if (!g || !at || !this.skin) return 0;
    let out = BACKS.get(g);
    if (out === undefined) {
      const i = this.skin.skeleton.bones.indexOf(at.bone as THREE.Bone), P = g.getAttribute('position');
      out = 0;
      if (i >= 0) {
        const m = new THREE.Matrix4().copy(at.inv).invert().multiply(this.skin.skeleton.boneInverses[i]).multiply(this.skin.bindMatrix);
        let far = -Infinity;
        for (let k = 0; k < P.count; k++) {
          _v1.fromBufferAttribute(P, k).applyMatrix4(m);
          if (Math.abs(_v1.x) < 0.13 && _v1.y > 1.05 && _v1.y < 1.45) far = Math.max(far, _v1.z);
        }
        if (far > -Infinity) out = far - SLUNG_FROM.z + 0.015;
      }
      BACKS.set(g, out);
    }
    return out;
  },

  /** Hat, vest, pack: whatever of it is drawn (see GEAR). The models are this body's to keep. */
  setGear(this: Avatar, items: { id: string; obj: THREE.Object3D }[]) {
    for (const o of this.gearObjs) o.removeFromParent();
    this.gearObjs = [];
    this.gearPlaced = [];
    this.packOut = 0;
    for (const p of this.pieces.values()) p.visible = false;
    // (and what is worn as clothes: a hat sits on a balaclava's knit, see placeWorn)
    const ids = [...items.map(({ id }) => id), ...(this.wardrobe?.wornIds() ?? [])];
    const chest: { obj: THREE.Object3D; rest: THREE.Matrix4 }[] = [];
    for (const { id, obj } of items) {
      for (const name of WORN[id] ?? []) {
        const p = this.pieces.get(name);
        if (p) p.visible = true;
      }
      const g = GEAR[id];
      const rest = g && this.gearRest.get(g.bone);
      if (!g || !rest) continue;
      obj.traverse((o) => {
        o.layers.mask = this.layerMask;
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = true;
      });
      const holder = new THREE.Group();
      holder.layers.mask = this.layerMask;
      holder.matrixAutoUpdate = false;
      // (a helmet over a mask: the mask goes under it, cut where the helmet covers it, and the helmet may sit a
      // little otherwise for it: see OVER_MASK)
      placeWorn(id, obj, ids, _m1);
      holder.matrix.copy(rest.inv).multiply(this.gearFit(g, rest.inv)).multiply(_m1);
      this.gearPlaced.push({ holder, rest, m: _m1.clone(), g });
      // (what is slung rides as far out as the pack itself comes, and no more)
      if (g.pack) this.packOut = Math.max(0.05, new THREE.Box3().setFromObject(obj).applyMatrix4(_m2.multiplyMatrices(this.gearFit(g, rest.inv), _m1)).max.z - SLUNG_FROM.z - this.backOut());
      holder.add(obj);
      if (g.bone === 'spine_03' && !g.pack) chest.push({ obj, rest: _m1.clone() });
      rest.bone.add(holder);
      this.gearObjs.push(holder);
    }
    this.layBack();
    // (the tag laid on what is worn over the chest now: the vest hung on the body, or the suit's own plate carrier)
    const at = this.gearRest.get('spine_03');
    if (this.tag && at) this.tag.fit(at.bone, at.inv, chest, ids.flatMap((id) => WORN[id] ?? []));
    if (this.gearObjs.length) Avatar.onDressed(this.gearObjs);
  },

  wearTag(this: Avatar, kind: 'steel' | 'gold' | null) {
    this.tag?.wear(kind);
  },

  /**
   * Puts a weapon in the hands (null = empty hands). `obj` is the weapon body in its own
   * model space, the same space the grips are written in.
   */
  /**
   * Where the end of the barrel in its hands is, in the world, and which way the barrel
   * points: for the flash of a shot. Null if it holds no gun, or one whose barrel is not known.
   */
  muzzle(this: Avatar, pos = new THREE.Vector3(), dir = new THREE.Vector3()): { pos: THREE.Vector3; dir: THREE.Vector3 } | null {
    const obj = this.held?.obj, at = obj?.userData.muzzle as number[] | undefined;
    if (!obj || !at || !this.root.visible) return null;
    obj.updateWorldMatrix(true, false);
    pos.set(at[0], at[1], at[2]).applyMatrix4(obj.matrixWorld);
    // (the gun lies along its own x)
    dir.set(at[0] + 1, at[1], at[2]).applyMatrix4(obj.matrixWorld).sub(pos).normalize();
    return { pos, dir };
  },

  /**
   * What is worn on the head that a stock brought to the cheek has to go round, measured off the worn things
   * themselves in the body's resting frame as the head carries it (once for each change of gear):
   *   under: the lowest point of anything that stands off the face beside the cheek or out in front of it (a
   *          visor that is down, a filter at the cheek): a stock goes under that, and null if there is none;
   *   cheek: how far out anything lying ON the cheek comes (a mask's rubber): a stock goes beside that.
   * (Called with the body's places in the world up to date.)
   */
  faceGear(this: Avatar) {
    if (this.faceOf === this.gearObjs) return this.face;
    this.faceOf = this.gearObjs;
    const rest = this.gearRest.get('Head'), eye = POSE.hold.cheek.eye[1];
    let under = Infinity, cheek = 0;
    if (rest) {
      // (the head and what is on it made current first: see setWorldQuat)
      rest.bone.updateWorldMatrix(true, false);
      _m1.multiplyMatrices(rest.bone.matrixWorld, rest.inv).invert();
      for (const holder of this.gearObjs) {
        if (holder.parent !== rest.bone) continue;
        // (forced: a holder's own matrix is set once, and it is worked out only when told to be)
        holder.updateWorldMatrix(false, true, true);
        holder.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const P = m.geometry.getAttribute('position');
          _m2.multiplyMatrices(_m1, m.matrixWorld);
          for (let i = 0; i < P.count; i++) {
            const { x, y, z } = _k6.fromBufferAttribute(P, i).applyMatrix4(_m2);
            if (y > eye || y < eye - 0.2 || z > 0 || z < -0.25 || x < 0.045 || x > 0.2) continue;
            if (x > 0.1 || z < -0.135) under = Math.min(under, y);
            else if (y > eye - 0.12 && y < eye - 0.03 && z < -0.01) cheek = Math.max(cheek, x);
          }
        });
      }
    }
    this.face = { under: under < Infinity ? under : null, cheek };
    return this.face;
  },
};
