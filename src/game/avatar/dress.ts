// What the body wears and carries: slung guns, worn gear, the dog tag, and what is on the face that a stock goes round.
// (Methods of Avatar cut out of avatar.ts whole on 2026-10-24, so that they can be read and worked on alone: put back on
// Avatar.prototype as the file loads. Nothing in them was changed but `this: Avatar` said as the first parameter.)

import * as THREE from 'three';
import { POSE } from './pose';
import { WORN, GEAR, hangFit, placeWorn } from './gear';
import { bend, rebend } from './bend';
import { _k6, _m1, _m2, Avatar } from '../avatar';
import { Floors, underFoot } from './feet';
import { proportion, type BodyFit, type Bulk, type Lengths } from '../survivors';
import { BODY_SCALE } from '../avatar';

/** how far behind the spine's own mark a clothed back is at the shoulder blades, metres (measured: a shirt 0.063, a parka 0.071) */
const ON_BACK = 0.052;
/** that mark itself, behind the body's middle (make.ts) */
const SLUNG_AT = 0.16;
const _bx = new THREE.Box3(), _bm = new THREE.Matrix4();
/** the box of what is drawn of a thing (what is put away on a gun, its scope or its long magazine, is not) */
function shownBox(o: THREE.Object3D, box = new THREE.Box3()): THREE.Box3 {
  o.updateMatrixWorld(true);
  const inv = o.parent ? _bm.copy(o.parent.matrixWorld).invert() : _bm.identity();
  o.traverseVisible((m) => {
    const g = (m as THREE.Mesh).isMesh ? (m as THREE.Mesh).geometry : null;
    if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(_bx.copy(g.boundingBox!).applyMatrix4(m.matrixWorld).applyMatrix4(inv));
  });
  return box;
}

export const dressMethods = {
  /** where a thing hung on this body goes on it, by its own head and chest (see hangFit in ./gear) */
  gearFit(this: Avatar, g: { bone: string; pack?: boolean }, inv: THREE.Matrix4): THREE.Matrix4 {
    return hangFit(this.bodyFit, g, inv, this.wornBulk);
  },

  /** how far what is worn stands off the body (Wardrobe): what is hung over it hung again, that much further out */
  setBulk(this: Avatar, bulk: Bulk) {
    this.wornBulk = bulk;
    for (const p of this.gearPlaced) {
      p.holder.matrix.copy(p.rest.inv).multiply(this.gearFit(p.g, p.rest.inv)).multiply(p.m);
      rebend(p.holder, p.rest.inv);
    }
  },

  /**
   * A survivor's own bone lengths (src/game/survivors.ts, proportion): on the skeleton the clips play on and the one
   * drawn, which takes its places from it; and the arms' reach, which their hold on a weapon is worked out by.
   */
  proportion(this: Avatar, lengths: Lengths | null, scale: number | null, fit: BodyFit | null = null, skin: THREE.SkinnedMesh | null = null) {
    proportion(this.drive.flatMap(([from, to]) => [from, to]), lengths);
    // (and stood on its own feet: see underFoot)
    this.legs.forEach((L, i) => {
      L.made ??= { heel: L.heel, pad: L.pad, up: L.up, tip: undefined };
      Object.assign(L, L.made, skin && underFoot(skin, 'lr'[i]));
    });
    this.floors = new Floors(this.root, this.legs, skin?.geometry.uuid ?? '');
    this.feet?.reset();
    // (and what is hung on the head and the chest hung by this body's own: see gearFit)
    this.bodyFit = fit;
    for (const p of this.gearPlaced) {
      p.holder.matrix.copy(p.rest.inv).multiply(this.gearFit(p.g, p.rest.inv)).multiply(p.m);
      rebend(p.holder, p.rest.inv);
    }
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
   * against the back, and a second crossing it, up over the right. (2026-12-27: they stood edge on to the back and half
   * in it, the second leaning 45 degrees off it: each is laid by its own thickness now, its near side on the shoulder
   * blades, leaning out at the head as a back does.)
   */
  /** @param late which of them is in the hands still, being put there: not seen on the back until it is (see stow.ts) */
  setSlung(this: Avatar, objs: THREE.Object3D[] | THREE.Object3D | null, late = -1) {
    this.slung.clear();
    const list = !objs ? [] : Array.isArray(objs) ? objs : [objs];
    let over = 0;
    list.slice(0, 2).forEach((obj, k) => {
      const c = new THREE.Group(), thing = obj.clone();
      thing.traverse((o) => (o.layers.mask = this.layerMask));
      thing.rotation.set(0, 0, Math.PI * (k ? 0.36 : 0.64));
      c.add(thing);
      const box = shownBox(thing), deep = box.max.z - box.min.z;
      // (its middle on the spine, whatever its own origin is: a gun's is by its grip)
      thing.position.set(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z);
      c.rotation.x = 0.05;
      c.userData.over = over;
      c.userData.late = k === late;
      c.visible = !(c.userData.late && this.nextHeld);
      c.position.set(k ? 0.02 : -0.02, 0.03, ON_BACK + this.packOut + over);
      over += deep;
      this.slung.add(c);
    });
    if (this.slung.children.length) Avatar.onDressed([...this.slung.children]);
  },

  /** Hat, vest, pack: whatever of it is drawn (see GEAR). The models are this body's to keep. */
  setGear(this: Avatar, items: { id: string; obj: THREE.Object3D }[]) {
    for (const o of this.gearObjs) o.removeFromParent();
    this.gearObjs = [];
    this.gearPlaced = [];
    this.packOut = 0;
    this.packWorn = items.some(({ id }) => GEAR[id]?.pack);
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
      holder.add(obj);
      if (g.bone === 'spine_03' && !g.pack) chest.push({ obj, rest: _m1.clone() });
      ((g.pack && this.packLean?.group) || rest.bone).add(holder);
      if (g.bone === 'spine_03' && !g.pack) bend(id, holder, this.gearRest);
      this.gearObjs.push(holder);
      // (what is slung rides on the pack's own back, whichever pack: a flat 20 cm left a gun hanging in the air behind a small one)
      if (g.pack) this.packOut = Math.max(0, shownBox(obj).applyMatrix4(this.gearFit(g, rest.inv).multiply(_m1)).max.z - SLUNG_AT - ON_BACK);
    }
    for (const c of this.slung.children) c.position.z = ON_BACK + this.packOut + (c.userData.over ?? 0);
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
