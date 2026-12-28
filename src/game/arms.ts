// First-person arms, for everything that is held and has no hands of its own: a hatchet,
// a tin of beans, bare fists. They are posed every frame with analytic two-bone IK so the
// hands sit on the grip points of whatever is held, with palm orientation and finger curl
// per hand. Because the targets live in the held thing's space, hands follow every bob,
// swing and kick automatically.
//
// The arms themselves are the submachine gun's pack's, the pair every gun is held in (hands-on.ts), so the hands on
// an axe are the hands on the rifle (the owner, 2026-10-17: "the hands should not change"; until 2026-12-28 these were
// the old rifle's pack's, in other sleeves and other gloves). (Where the game has no pack they are cut out of the
// survivor's own body, as they used to be.) The guns out of the packs are not held by
// these: they bring the same arms already moving.

import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadCharacter, lookPatch, lookUniforms, setLookUniforms, type Look } from './look';
import { assets } from '../core/assets';
import { gunStuff } from './rig';

/** the weapon pack whose arms these are */
const ARMS_PACK = 'smg_fp';
/**
 * Every hold here was set by eye on the arms these replaced: the wrist said for one hand is this much further from the
 * middle of the thing held than the other's, along the hand (metres; the palms are then in one place).
 */
const PALM_ON = 0;

/** A hand placement in weapon (model) space: wrist position, finger direction, palm normal. */
/** how far a finger is closed: all of it by one figure, or each of its three joints by its own, knuckle first */
export type FingerCurl = number | [number, number, number];
export type Curl = [FingerCurl, FingerCurl, FingerCurl, FingerCurl];
/** a finger's three joints, however it was said (one figure closes them as a fist closes) */
export const joints = (c: FingerCurl): [number, number, number] => (typeof c === 'number' ? [c * 0.8, c * 1.1, c * 0.8] : c);
/** part of the way from one closing of a finger to another */
export function mixCurl(a: FingerCurl, b: FingerCurl, w: number): FingerCurl {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * w;
  const ja = joints(a), jb = joints(b);
  return [ja[0] + (jb[0] - ja[0]) * w, ja[1] + (jb[1] - ja[1]) * w, ja[2] + (jb[2] - ja[2]) * w];
}

export interface HandGrip {
  pos: THREE.Vector3;
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  /** curl (radians) per joint for [index, middle, ring, pinky]; thumb separately */
  /** how far each finger is closed, first to little: one figure for the whole finger, or one for each of its three joints (radians) */
  curl: Curl;
  thumb: number;
  /** 0..1: fold the thumb across the curled fingers (a closed fist) */
  tuck?: number;
  /** how far out from the first finger the thumb stands, 1 as it comes (less for a hand at rest, its thumb in beside the finger) */
  spread?: number;
  /** how the curl is shared between a finger's three joints, knuckle first (0.8, 1.1, 0.8 when not given) */
  fold?: [number, number, number];
  /**
   * Where the elbow is, in the same space as `pos`: the forearm is laid from there to the wrist
   * (as near there as its length lets it be). Without it the elbow is wherever the shoulder
   * and the reach put it, which is right for a hand that holds something and no use for an
   * arm that is itself the thing being shown.
   */
  elbow?: THREE.Vector3;
  /** the elbow sent another way than a gun's hold has it (as `reach` takes it: right, up, back), by so much */
  bend?: { to: THREE.Vector3; k: number };
  /** closed on the thing itself (avatar/grasp.ts): the joints are said from an open hand; where the thumb's pad is and which way it bows, in the hand's own frame */
  fitted?: boolean;
  /** where a gun's trigger is, for the hand whose finger is on it */
  trigger?: THREE.Vector3;
  pad?: THREE.Vector3;
  bow?: THREE.Vector3;
  /** something long that is carried, when nothing is being done with it, laid back on the shoulder (a bat) */
  shoulder?: boolean;
  /** held up before the chest, the forearm raised, what is in the fist standing up and a little out (a torch) */
  raise?: boolean;
  /** a knife, carried ready: held low in front, the elbow bent (READY in avatar.ts) */
  ready?: boolean;
}

export interface Grips {
  right: HandGrip | null;
  left: HandGrip | null;
  /**
   * Where on a long gun the hands go to work it, for whoever is seen doing so (wrists, in the gun's own space):
   * the right one at its bolt handle; the left one under where it is fed, a magazine or, into a `tube`, a shell
   * at a time.
   */
  work?: { bolt?: THREE.Vector3; feed?: THREE.Vector3; tube?: boolean };
  /** how long its reload takes, seconds: with a round still in it, and run dry (0: it has no other) */
  takes?: [number, number];
  /** a pair, one in each hand */
  pair?: boolean;
  /**
   * How it is carried at a run by whoever is seen with it, where that is not how its kind is: where the gun's own
   * origin sits from the point between the shoulders (x right, y up, z back) and how it is turned ([nose up, nose
   * left, roll], radians). `free`: the other hand lets go of it then, and swings as the body runs.
   */
  carry?: { p: [number, number, number]; r: [number, number, number]; free?: boolean };
  /** and how it is stood with and aimed, likewise (a long gun with no stock is not held with its butt in the shoulder) */
  stand?: { ready: { p: [number, number, number]; r: [number, number, number] }; aim: { p: [number, number, number]; r: [number, number, number] } };
  /** the forward hand closed round the foregrip, when one is fitted (the AR-15's) */
  foregrip?: HandGrip;
}

interface Arm {
  arm: THREE.Bone;
  fore: THREE.Bone;
  hand: THREE.Bone;
  la: number;
  lb: number;
  /** wrist to middle knuckle */
  lh: number;
  fingersLocal: THREE.Vector3;
  palmLocal: THREE.Vector3;
  fingers: THREE.Bone[][]; // [index, middle, ring, pinky] each 3 joints
  thumb: THREE.Bone[];
  /** toward the thumb side of the hand, in the hand's own space */
  radialLocal: THREE.Vector3;
  pole: THREE.Vector3; // elbow hint in camera space
  /** virtual shoulder in camera space (upper arms are not rendered, so this is free) */
  shoulder: THREE.Vector3;
  /** the forearm's end, where the hand is not hung on it */
  end?: THREE.Bone;
  /** the forearm's twist joints, how much of the hand's turn each takes, and how the forearm has the hand with nothing wrung */
  twist: { n: THREE.Bone; w: number }[];
  handOn: THREE.Quaternion;
}

/** the bones of one arm, whatever the skeleton calls them */
interface ArmBones {
  arm: THREE.Bone;
  fore: THREE.Bone;
  hand: THREE.Bone;
  /** [index, middle, ring, pinky], each from the knuckle out */
  fingers: THREE.Bone[][];
  /** from its root out; the last is only the tip, to aim the last joint at */
  thumb: THREE.Bone[];
  /** the forearm's end, where the hand is not hung on it, and its twist joints, elbow first */
  end?: THREE.Bone;
  twist?: THREE.Bone[];
  /** how the hand lies on the end of the forearm as the skin was bound, nothing wrung */
  handOn?: THREE.Quaternion;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();

/** the arms are a little smaller than life: at this distance from the lens full size fills the screen */
const ARM_SCALE = 0.86;
/**
 * The thumb of a closed fist (kept where the dev harness can reach it while looking).
 * rests: how far the middle of the thumb is from the middle of a finger it lies on, metres
 * (measured off the gloves: a finger is 1.0 cm thick to its middle, the end of the thumb 1.2);
 * across: how far over from the first finger to the second its pad lies; straight: how nearly
 * straight its last two bones are (1 is a line); proud: how much its knuckle stands toward
 * the palm's side of the hand, not out to the thumb's.
 */
export const FIST_THUMB = { rests: 0.022, across: 0.6, straight: 0.8, proud: 0 };

/**
 * Where the joint between two bones goes: `la` from `from`, `lb` from `to` (or as near as their
 * lengths let it be), bent out toward `side`.
 */
export function bent(from: THREE.Vector3, to: THREE.Vector3, la: number, lb: number, side: THREE.Vector3) {
  const dir = to.clone().sub(from);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(la - lb) + 1e-4, (la + lb) * 0.999);
  dir.normalize();
  const cos = (la * la + d * d - lb * lb) / (2 * la * d);
  const perp = side.clone().addScaledVector(dir, -side.dot(dir)).normalize();
  return from.clone().addScaledVector(dir, la * cos).addScaledVector(perp, la * Math.sqrt(Math.max(0, 1 - cos * cos)));
}

export class FPArms {
  root = new THREE.Group();
  private model!: THREE.Object3D;
  private bones = new Map<string, THREE.Bone>();
  private rest = new Map<THREE.Bone, { p: THREE.Vector3; q: THREE.Quaternion }>();
  private right!: Arm;
  private left!: Arm;
  private meshes: THREE.SkinnedMesh[] = [];
  /** the upper arms: drawn for bare hands only, where a thrown punch shows the whole arm */
  private upper: THREE.SkinnedMesh[] = [];
  private uniforms = lookUniforms();

  async load() {
    if (assets.manifest.models[ARMS_PACK]?.rig) return this.loadPack();
    const gltf = await loadCharacter();
    this.model = SkeletonUtils.clone(gltf.scene);
    // the model faces +Z, the camera -Z; its head sits just behind the eye
    this.model.rotation.y = Math.PI;
    this.model.position.set(0, -1.6, 0.06);
    this.model.scale.multiplyScalar(ARM_SCALE);
    this.root.add(this.model);

    this.model.traverse((o) => {
      const b = o as THREE.Bone;
      if (b.isBone) this.bones.set(b.name, b);
    });
    // the model is stored at rest in a T-pose: arms out, palms down
    for (const b of this.bones.values()) this.rest.set(b, { p: b.position.clone(), q: b.quaternion.clone() });

    // keep only the forearm + hand triangles of the body mesh
    const wholeArms: [THREE.SkinnedMesh, THREE.BufferGeometry][] = [];
    this.model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (!(o as THREE.Mesh).isMesh) return;
      if (!sm.isSkinnedMesh || sm.name !== 'body') {
        sm.visible = false;
        return;
      }
      const armSet = new Set<number>();
      const upperSet = new Set<number>();
      sm.skeleton.bones.forEach((b, i) => {
        // upper arms sit right against the lens and read as blobs: holding a weapon they are left out
        if (/^(lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(b.name)) armSet.add(i);
        else if (/^upperarm_/.test(b.name)) upperSet.add(i);
      });
      const g = sm.geometry.clone();
      const gu = sm.geometry.clone();
      const si = g.getAttribute('skinIndex');
      const sw = g.getAttribute('skinWeight');
      const dominant = (v: number) => {
        let best = 0, bi = -1;
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(v, k);
          if (w > best) {
            best = w;
            bi = si.getComponent(v, k);
          }
        }
        return bi;
      };
      const src = g.index!.array;
      const keep: number[] = [];
      const keepUpper: number[] = [];
      for (let t = 0; t < src.length; t += 3) {
        const d = [dominant(src[t]), dominant(src[t + 1]), dominant(src[t + 2])];
        if (d.every((b) => armSet.has(b))) keep.push(src[t], src[t + 1], src[t + 2]);
        else if (d.every((b) => armSet.has(b) || upperSet.has(b))) keepUpper.push(src[t], src[t + 1], src[t + 2]);
      }
      g.setIndex(keep);
      // The upper arm follows the arm's own bones and nothing else: whatever pull its skin
      // had from the shoulder and chest would string it back to where the body stands, a
      // metre and a half below the lens.
      const iu = gu.getAttribute('skinIndex'), wu = gu.getAttribute('skinWeight');
      for (const v of new Set(keepUpper)) {
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const b = iu.getComponent(v, k);
          if (!armSet.has(b) && !upperSet.has(b)) wu.setComponent(v, k, 0);
          sum += wu.getComponent(v, k);
        }
        for (let k = 0; k < 4; k++) wu.setComponent(v, k, wu.getComponent(v, k) / sum);
      }
      gu.setIndex(keepUpper);
      wholeArms.push([sm, gu]);
      sm.geometry = g;
      sm.frustumCulled = false;
      sm.castShadow = false;
      // the same jacket sleeves and skin as this player's body
      const mat = (sm.material as THREE.MeshStandardMaterial).clone();
      const uniforms = this.uniforms;
      mat.onBeforeCompile = (shader) => lookPatch(shader, uniforms);
      mat.customProgramCacheKey = () => 'fp-arms';
      sm.material = mat;
      this.meshes.push(sm);
    });
    for (const [sm, gu] of wholeArms) {
      const up = new THREE.SkinnedMesh(gu, sm.material);
      up.bind(sm.skeleton, sm.bindMatrix);
      up.frustumCulled = false;
      up.castShadow = false;
      up.visible = false;
      sm.parent!.add(up);
      this.upper.push(up);
    }

    const of = (side: 'l' | 'r'): ArmBones => {
      const B = (n: string) => this.bones.get(`${n}_${side}`)!;
      // the last entry is only the thumb's tip, to aim the last joint at
      const thumb = [1, 2, 3].map((i) => B(`thumb_0${i}`)).filter(Boolean);
      const tip = B('thumb_04_leaf');
      if (tip) thumb.push(tip);
      return { arm: B('upperarm'), fore: B('lowerarm'), hand: B('hand'), fingers: ['index', 'middle', 'ring', 'pinky'].map((f) => [1, 2, 3].map((i) => B(`${f}_0${i}`)).filter(Boolean)), thumb };
    };
    this.right = this.makeArm(of('r'), 'r', new THREE.Vector3(0.75, -1, 0.35), new THREE.Vector3(0.26, -0.4, 0.12));
    this.left = this.makeArm(of('l'), 'l', new THREE.Vector3(-0.9, -0.8, 0.15), new THREE.Vector3(-0.22, -0.36, -0.12));
    this.root.visible = false;
  }

  /**
   * The arms out of a weapon pack. Only the arms are kept of it; they are stood as their
   * skeleton was bound (hands open, which is what the curl of each grip is counted from),
   * and from there reached out like any others.
   */
  private async loadPack() {
    const entry = assets.manifest.models[ARMS_PACK];
    const gltf = await assets.gltfOf(ARMS_PACK);
    const scene = SkeletonUtils.clone(gltf.scene);
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.fromArray(entry.rig!.view);
    holder.add(scene);
    this.model = holder;
    this.root.add(holder);
    let arms: THREE.SkinnedMesh | null = null;
    scene.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (!(o as THREE.Mesh).isMesh) return;
      if (!sm.isSkinnedMesh) {
        o.visible = false;
        return;
      }
      arms = sm;
      sm.frustumCulled = false;
      sm.castShadow = false;
      const mat = (sm.material as THREE.MeshStandardMaterial).clone();
      sm.material = gunStuff(mat);
      this.meshes.push(sm);
    });
    if (!arms) throw new Error(`${ARMS_PACK} has no arms`);
    const sk = (arms as THREE.SkinnedMesh).skeleton;
    const p = new THREE.Vector3(), sc = new THREE.Vector3();
    sk.bones.forEach((b, i) => {
      this.bones.set(b.name, b);
      const pi = sk.bones.indexOf(b.parent as THREE.Bone);
      // (what moves no skin was bound anyhow, and that says nothing: the arms as the file has them, the hands alone as bound,
      // which is open and flat)
      if (pi < 0 || !/^Bone_[LR]\d+_\d+$/.test(b.name)) {
        this.rest.set(b, { p: b.position.clone(), q: b.quaternion.clone() });
        return;
      }
      // where it was bound, against where its parent was
      const q = new THREE.Quaternion();
      _m1.copy(sk.boneInverses[pi]).multiply(_m2.copy(sk.boneInverses[i]).invert()).decompose(p, q, sc);
      this.rest.set(b, { p: p.clone(), q });
    });
    const of = (s: 'R' | 'L'): ArmBones => {
      const B = (re: string) => [...this.bones.values()].find((b) => new RegExp(`^${re}(_|$)`).test(b.name))!;
      // (fingers of a bone in the palm and three joints, numbered as their maker numbered them, and a thumb of three with
      // its end; which finger is which by where they are, the one whose knuckle is nearest the thumb first)
      const chain = (from: number, n: number) => Array.from({ length: n }, (_, k) => B(`Bone_${s}0${String(from + k).padStart(2, '0')}`));
      const thumb = chain(20, 3), fingers = [5, 9, 13, 17].map((k) => chain(k, 3));
      thumb.push(B(`Bone_${s}022_end`));
      this.resetPose();
      this.model.updateMatrixWorld(true);
      const by = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).distanceTo(thumb[0].getWorldPosition(_v3));
      fingers.sort((a, b) => by(a[0]) - by(b[0]));
      const bound = (b: THREE.Bone) => sk.boneInverses[sk.bones.indexOf(b)], hand = B(`Hand_${s}`), handOn = new THREE.Quaternion();
      _m1.copy(bound(B(`BoneTwist_01${s}`))).multiply(_m2.copy(bound(hand)).invert()).decompose(p, handOn, sc);
      return { arm: B(`UpArm_${s}`), fore: B(`Forearm_${s}`), hand, fingers, thumb, handOn, end: B(`BoneTwist_01${s}_end`), twist: [3, 2, 1].map((k) => B(`BoneTwist_0${k}${s}`)) };
    };
    this.right = this.makeArm(of('R'), 'r', new THREE.Vector3(0.5, -1, 0.35), new THREE.Vector3(0.26, -0.42, 0.12));
    this.left = this.makeArm(of('L'), 'l', new THREE.Vector3(-0.45, -1, 0.3), new THREE.Vector3(-0.24, -0.42, 0.02));
    this.root.visible = false;
  }

  /** Sleeves and skin of this player (see look.ts). */
  setLook(look: Look) {
    setLookUniforms(this.uniforms, look);
  }

  private makeArm(b: ArmBones, side: 'l' | 'r', pole: THREE.Vector3, shoulder: THREE.Vector3): Arm {
    const { arm, fore, hand, fingers, thumb, end, handOn, twist = [] } = b;
    const [index, middle, , pinky] = fingers;
    this.resetPose();
    this.model.updateMatrixWorld(true);
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const pa = at(arm), pf = at(fore), ph = at(hand), pm = at(middle[0]), pe = end ? at(end) : ph;
    // hand frame in its own local space: along the fingers, and out of the palm (from the
    // hand's own shape: across the knuckles, index to pinky)
    const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    const fingersW = pm.clone().sub(ph).normalize();
    const palmW = new THREE.Vector3().crossVectors(fingersW, at(pinky[0]).sub(at(index[0]))).normalize();
    if (side === 'l') palmW.negate();
    const radialLocal = at(index[0]).sub(at(pinky[0])).normalize().applyQuaternion(hq);
    const fingersLocal = fingersW.applyQuaternion(hq);
    const palmLocal = palmW.applyQuaternion(hq);
    return { radialLocal, arm, fore, hand, la: pa.distanceTo(pf), lb: pf.distanceTo(pe), lh: pm.distanceTo(ph), fingersLocal, palmLocal, fingers, thumb, pole: pole.normalize(), shoulder, end, handOn: handOn ?? new THREE.Quaternion(), twist: twist.map((n, k) => ({ n, w: (k + 1) / twist.length })) };
  }

  private resetPose() {
    // forEach avoids allocating an [entry] tuple per bone every frame
    this.rest.forEach((r, b) => {
      b.position.copy(r.p);
      b.quaternion.copy(r.q);
    });
  }

  /** rotate a bone (in world space) so its child moves from `from` toward `to` */
  private aim(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, origin: THREE.Vector3) {
    _v1.copy(from).sub(origin).normalize();
    _v2.copy(to).sub(origin).normalize();
    _q1.setFromUnitVectors(_v1, _v2);
    bone.getWorldQuaternion(_q2);
    _q2.premultiply(_q1);
    this.setWorldQuat(bone, _q2);
  }

  private setWorldQuat(bone: THREE.Bone, world: THREE.Quaternion) {
    const pq = bone.parent!.getWorldQuaternion(_q3);
    bone.quaternion.copy(pq.invert().multiply(world));
    bone.updateMatrixWorld(true);
  }

  private solve(a: Arm, grip: HandGrip, weapon: THREE.Object3D, camQ: THREE.Quaternion) {
    weapon.updateMatrixWorld(true);
    // move the shoulder joint to its camera-space anchor
    const target = grip.pos.clone().addScaledVector(_v1.copy(grip.fingers).normalize(), PALM_ON).applyMatrix4(weapon.matrixWorld);
    const sw = this.root.localToWorld(a.shoulder.clone());
    // upper arms are never drawn, so slide the virtual shoulder in when the grip is out
    // of reach: the hand always lands on the gun and the forearm keeps its entry angle
    const reach = (a.la + a.lb) * 0.93;
    // (a forearm that is asked for: the shoulder, which is not drawn either, goes to wherever that leaves it)
    const bend = grip.elbow ? grip.elbow.clone().applyMatrix4(weapon.matrixWorld).sub(target).setLength(a.lb).add(target) : null;
    if (bend) sw.sub(bend).setLength(a.la).add(bend);
    else if (sw.distanceTo(target) > reach) {
      // (from below, the further it is out of reach the more: brought straight along the arm, the cut top of the sleeve
      // came into the picture behind a punch)
      const over = sw.distanceTo(target) - reach;
      sw.sub(target).add(_v3.set(0, -1, 0.7).applyQuaternion(camQ).multiplyScalar(over * 3)).setLength(reach).add(target);
    }
    a.arm.position.copy(a.arm.parent!.worldToLocal(sw));
    a.arm.updateMatrixWorld(true);
    const wq = weapon.getWorldQuaternion(new THREE.Quaternion());
    const A = a.arm.getWorldPosition(new THREE.Vector3());
    // two-bone IK: elbow on the plane spanned by shoulder->target and the pole hint
    const toT = target.clone().sub(A);
    const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a.la - a.lb) + 1e-3, (a.la + a.lb) * 0.999);
    const dir = toT.normalize();
    const cosA = (a.la * a.la + d * d - a.lb * a.lb) / (2 * a.la * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const pole = a.pole.clone().applyQuaternion(camQ);
    const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const elbow = bend ?? A.clone().addScaledVector(dir, a.la * cosA).addScaledVector(perp, a.la * sinA);
    const handPos = bend ? target : A.clone().addScaledVector(dir, d);

    this.aim(a.arm, a.fore.getWorldPosition(_v3).clone(), elbow, A);
    const E = a.fore.getWorldPosition(new THREE.Vector3());
    this.aim(a.fore, (a.end ?? a.hand).getWorldPosition(_v3).clone(), handPos, E);
    // (a hand that is not hung on the forearm: put on the end of it)
    if (a.end) a.hand.position.copy(a.hand.parent!.worldToLocal(_v3.copy(handPos))), a.hand.updateMatrixWorld(true);

    // palm / finger orientation: map the hand's local frame onto the grip frame
    const F = grip.fingers.clone().applyQuaternion(wq).normalize();
    const N = grip.palm.clone().applyQuaternion(wq);
    N.sub(F.clone().multiplyScalar(N.dot(F))).normalize();
    const Lf = a.fingersLocal, Lp = a.palmLocal.clone().sub(a.fingersLocal.clone().multiplyScalar(a.palmLocal.dot(a.fingersLocal))).normalize();
    _m1.makeBasis(Lf, Lp, new THREE.Vector3().crossVectors(Lf, Lp));
    _m2.makeBasis(F, N, new THREE.Vector3().crossVectors(F, N));
    const handWorld = new THREE.Quaternion().setFromRotationMatrix(_m2.multiply(_m1.transpose()));
    this.setWorldQuat(a.hand, handWorld);
    // the hand's turn about the forearm shared down its twist joints, or the sleeve is wrung at the wrist
    if (a.twist.length) {
      const foreQ = a.fore.getWorldQuaternion(new THREE.Quaternion()), rel = handWorld.clone().multiply(foreQ.clone().multiply(a.handOn).invert());
      const axis = handPos.clone().sub(E).normalize(), v = axis.multiplyScalar(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z);
      const tw = new THREE.Quaternion(v.x, v.y, v.z, rel.w).normalize();
      if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
      for (const t of a.twist) this.setWorldQuat(t.n, new THREE.Quaternion().slerp(tw, t.w).multiply(foreQ));
    }

    // finger curl toward the palm
    // rotating the finger direction about (fingers x palm) swings fingertips toward the palm side
    const curlAxis = new THREE.Vector3().crossVectors(Lf, Lp).applyQuaternion(handWorld).normalize();
    a.fingers.forEach((chain, fi) => {
      const c = grip.curl[fi];
      chain.forEach((bone, j) => {
        const ang = typeof c === 'number' ? c * (grip.fold?.[j] ?? (j === 0 ? 0.8 : j === 1 ? 1.1 : 0.8)) : c[j] ?? 0;
        bone.getWorldQuaternion(_q2);
        _q2.premultiply(_q1.setFromAxisAngle(curlAxis, ang));
        this.setWorldQuat(bone, _q2);
      });
    });
    // The thumb is laid out from the hand's own shape rather than turned from wherever the
    // rig leaves it: out to the side of the index finger, swung toward the palm by the grip,
    // each joint a little further round and a little more along the fingers.
    const Fh = Lf.clone().applyQuaternion(handWorld), Nh = Lp.clone().applyQuaternion(handWorld);
    const R = a.radialLocal.clone().applyQuaternion(handWorld);
    R.sub(Fh.clone().multiplyScalar(R.dot(Fh))).sub(Nh.clone().multiplyScalar(R.dot(Nh))).normalize();
    for (let j = 0; j < a.thumb.length - 1; j++) {
      const along = (0.95 - j * 0.22) * (grip.spread ?? 1), round = grip.thumb * (1.1 + j * 0.5);
      const want = Fh.clone().multiplyScalar(Math.cos(along)).addScaledVector(R, Math.sin(along) * Math.cos(round)).addScaledVector(Nh, Math.sin(along) * Math.sin(round));
      const o = a.thumb[j].getWorldPosition(new THREE.Vector3());
      this.aim(a.thumb[j], a.thumb[j + 1].getWorldPosition(new THREE.Vector3()), o.clone().add(want), o);
    }
    if (grip.tuck && a.thumb.length === 4) {
      // A closed fist. The pad of the thumb lies on the backs of the middle bones of the first
      // two fingers, wherever the curl has put them, and the thumb comes to it the way a thumb
      // does: its knuckle out to the side of the first finger, the joint after it standing
      // off the fingers, bent a little and never through them. (Each joint used to be turned
      // part of the way toward a spot on the fingers, which leaves a thumb where no thumb is:
      // half way there, inside them.)
      const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
      const [t1, t2, t3, tip] = a.thumb;
      const laid = [t1, t2, t3].map((b) => b.quaternion.clone());
      const outs: THREE.Vector3[] = [];
      const back = (f: number) => {
        const pip = at(a.fingers[f][1]), dip = at(a.fingers[f][2]);
        // (the back of that bone of the finger: square to it, on the side it does not close to)
        const out = dip.clone().sub(pip).cross(curlAxis).normalize();
        outs.push(out);
        return pip.lerp(dip, 0.5).addScaledVector(out, FIST_THUMB.rests);
      };
      const pad = back(0).lerp(back(1), FIST_THUMB.across);
      const off = outs[0].add(outs[1]).normalize();
      const c = at(t1), l1 = c.distanceTo(at(t2)), l2 = at(t2).distanceTo(at(t3)), l3 = at(t3).distanceTo(at(tip));
      // the knuckle: as far from the pad as leaves the two bones after it nearly straight, and out on the thumb's side of the hand
      const knuckle = bent(c, pad, l1, (l2 + l3) * FIST_THUMB.straight, R.clone().addScaledVector(Nh, FIST_THUMB.proud));
      const joint = bent(knuckle, pad, l2, l3, off);
      this.aim(t1, at(t2), knuckle, c);
      this.aim(t2, at(t3), joint, at(t2));
      this.aim(t3, at(tip), pad, at(t3));
      // (less than a whole fist: that much of the way from where the thumb lay)
      if (grip.tuck < 1) {
        [t1, t2, t3].forEach((b, j) => {
          _q1.copy(b.quaternion);
          b.quaternion.copy(laid[j]).slerp(_q1, grip.tuck!);
        });
        t1.updateMatrixWorld(true);
      }
    }
  }

  /**
   * Pose the arms onto `weapon` (the object whose local space the grips are written in).
   * @param whole draw the upper arms too (bare hands)
   */
  update(weapon: THREE.Object3D | null, grips: Grips | null, camQ: THREE.Quaternion, visible: boolean, whole = false) {
    this.root.visible = visible && !!weapon && !!grips;
    for (const m of this.upper) m.visible = whole;
    if (!this.root.visible || !weapon || !grips) return;
    this.resetPose();
    this.model.updateMatrixWorld(true);
    // arms not holding anything drop out of view
    if (grips.right) this.solve(this.right, grips.right, weapon, camQ);
    else this.hide(this.right);
    if (grips.left) this.solve(this.left, grips.left, weapon, camQ);
    else this.hide(this.left);
  }

  /** an arm that holds nothing: all of it well under the picture (the hand has a place of its own, it is not carried by the arm) */
  private hide(a: Arm) {
    const down = _v2.set(0, -3, 0.5).applyQuaternion(this.root.getWorldQuaternion(_q2));
    for (const b of a.end ? [a.arm, a.hand] : [a.arm]) {
      b.position.copy(b.parent!.worldToLocal(b.getWorldPosition(_v3).add(down)));
      b.updateMatrixWorld(true);
    }
  }
}
