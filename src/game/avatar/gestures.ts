// The arms at the things they do of their own: fists up on guard and a punch thrown from it, the hands at work on
// something that is not a weapon (food, a drink, a dressing), and the wheel's calls (a wave, a point, hands up). Laid
// over the body after its clips and its gun, each frame (see update.ts).

import * as THREE from 'three';
import { POSE, type Gesture, type Move } from './pose';
import { CUT, UP, _aimQ, _fwd, _head, _right, _v2, settle, type Avatar, type ArmRig } from '../avatar';
import { jabAt } from '../held-mocap';
import { atMouth } from '../held-mouth';
import { MOCAP_HANDS } from '../mocap-switch';
import { LOOK_BACK, PALM_BACK } from '../in-fist';
import { ITEMS, isBag } from '../../sim/items';
import { KITS } from '../held-kit';

/**
 * Where a thing being used goes, from the head (ahead, up, right; metres): held before the chest, its top at the lips,
 * a bag held up over the shoulder; the left wrist with its forearm held out for a shot or a drip, and how far out
 * from that forearm's middle its skin is.
 */
const USE = { rest: [0.3, -0.42, 0.1], lips: [0.1, -0.03, 0], sip: 0.035, eyes: [0.1, 0.07], bag: [0.22, 0.1, 0.24], arm: [0.3, -0.27, 0.12], skin: 0.04 };

/** how much of a movement of the hands is left, if it was broken off: 1 until then */
const left = (m: { t: number; stop?: number } | null) => (m?.stop === undefined ? 1 : 1 - THREE.MathUtils.smoothstep(m.t, m.stop - CUT, m.stop));

/** how often a round is pressed into a magazine, as others see it (the game's own pace: Game.ROUND_IN) */
const ROUND = 0.68;
/** the right hand's round from a wound to the kit: in it (1) or at the wound (0) */
const into = (k: number) => THREE.MathUtils.smoothstep(k, 0.05, 0.28) * (1 - THREE.MathUtils.smoothstep(k, 0.42, 0.68));

export const gesturesMethods = {
  gestures(this: Avatar, dt: number, dead: boolean, using: boolean, ges: { kind: Gesture; t: number; dur: number; stop?: number } | null, mv: { kind: Move; t: number; dur: number; stop?: number } | null, pitch: number) {
      // --- bare hands: a guard, the left leading, and a punch thrown from it
      if (this.fistsT > 0.02 && this.armR && this.armL && this.neck.length) {
        let out = 0, wind = 0;
        if (this.punchT >= 0) {
          this.punchT += dt;
          const k = this.punchT / POSE.punch[0];
          if (k >= 1) this.punchT = -1;
          else {
            // the same shape as the first-person arms throw: drawn back, out fast, held, home slower
            wind = Math.sin(Math.PI * Math.min(1, k / 0.14));
            const go = THREE.MathUtils.clamp((k - 0.06) / 0.22, 0, 1);
            out = (1 - Math.pow(1 - go, 3)) * (1 - THREE.MathUtils.smootherstep(k, 0.42, 1));
            // (or the motion capture's jab: see src/game/mocap-switch.ts)
            if (MOCAP_HANDS) ({ out, wind } = jabAt(this.punchSide > 0 ? 1 : -1, k));
          }
        }
        const side = this.punchT >= 0 ? this.punchSide : 0;
        // the shoulder goes in behind the punch
        if (this.chest) this.turn(this.chest, UP, side * (side > 0 ? 0.38 : 0.26) * out - side * 0.08 * wind * (1 - out));
        settle(this.root);
        const aimQ = _aimQ.setFromAxisAngle(UP, this.yaw);
        const fwd = _fwd.set(0, 0, -1).applyQuaternion(aimQ);
        _right.set(1, 0, 0).applyQuaternion(aimQ);
        const head = this.neck[this.neck.length - 1].getWorldPosition(_head);
        const at = (f: number, u: number, r: number) => new THREE.Vector3().copy(head).addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        const dirOf = (f: number, u: number, r: number) => new THREE.Vector3().addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        for (const s of [1, -1] as const) {
          const strike = s === side ? out : 0;
          // the right fist by the chin, the left a hand's length out in front of it
          const guard = s > 0 ? at(0.2, -0.2, 0.13) : at(0.3, -0.16, -0.11);
          const end = s > 0 ? at(0.64, -0.13, 0.02) : at(0.62, -0.11, -0.03);
          const to = guard.lerp(end, strike);
          if (s === side) to.addScaledVector(fwd, -0.05 * wind * (1 - out));
          // palms in toward each other in the guard; the fist turns over, palm down, as it goes out
          const F = dirOf(0.5, 0.8, -s * 0.2).lerp(dirOf(1, 0.1, -s * 0.15), strike);
          const N = dirOf(-0.3, -0.1, -s).lerp(dirOf(0, -1, -s * 0.2), strike);
          this.reach(s > 0 ? this.armR : this.armL, to, F, N, [1.7, 1.72, 1.74, 1.76], aimQ, this.fistsT);
        }
      }

      // --- hands busy with something that is not a weapon (and a saw at a log, a charge armed: what they hold stays in
      // the fist for those, so they are not `using`, but the arms are at the work all the same. Kept out of this, the saw
      // stood still in the hand while a log was sawn: the owner, 2026-10-26)
      if (ges && (using || ges.kind === 'saw' || ges.kind === 'arm') && this.armR && this.armL && this.neck.length) {
        settle(this.root);
        const aimQ = _aimQ.setFromAxisAngle(UP, this.yaw);
        const fwd = _fwd.set(0, 0, -1).applyQuaternion(aimQ);
        _right.set(1, 0, 0).applyQuaternion(aimQ);
        const head = this.neck[this.neck.length - 1].getWorldPosition(_head);
        const wgt = THREE.MathUtils.smoothstep(ges.t, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(ges.t, ges.dur - 0.25, ges.dur)) * left(ges);
        // a point measured from the head: ahead of it, above it, to its right
        const at = (f: number, u: number, r: number) => new THREE.Vector3().copy(head).addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        const dirOf = (f: number, u: number, r: number) => new THREE.Vector3().addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        // (No hand is sent further than its arm goes with a bend left in it. These places are measured from the head,
        // and crouched the head is further from the shoulders: the arms went out dead straight and stopped short.)
        const near = (to: THREE.Vector3, r: ArmRig) => {
          const from = r.arm.getWorldPosition(_v2), d = to.distanceTo(from), most = (r.la + r.lb) * 0.93;
          return d > most ? to.sub(from).multiplyScalar(most / d).add(from) : to;
        };
        // What is being used, in the right fist (useThing): the hand is set by where the thing is to be and which way
        // its top points, not the other way about. Everybody saw an empty fist bob to the chin before, 2026-11-11 (the
        // owner: "the first person as well as 3rd perosn interactions for som eitems are not looking very good, or
        // realistic").
        const thing = this.used?.fist.visible ? this.used : null, R = this.armR, L = this.armL;
        const use = thing ? ITEMS[thing.id]?.use : undefined;
        /** the right hand round the thing, its middle at `c`, its top along `u`, the fingers round it toward `f` */
        const palmed = (c: THREE.Vector3, u: THREE.Vector3, f: THREE.Vector3) => {
          u.normalize();
          const F = f.addScaledVector(u, -f.dot(u)).normalize(), N = new THREE.Vector3().crossVectors(u, F);
          const wrist = c.clone().addScaledVector(N, -(0.012 + thing!.size.x / 2)).addScaledVector(F, -PALM_BACK);
          this.reach(R, near(wrist, R), F, N, thing!.curl, aimQ, wgt);
        };
        /** the left forearm held out across the front, palm down, for the right to work on: its middle, and up off it */
        const forearm = () => {
          this.reach(L, near(at(USE.arm[0], USE.arm[1], USE.arm[2]), L), dirOf(0.35, -0.05, 1), dirOf(0, -1, 0), [0.35, 0.4, 0.45, 0.5], aimQ, wgt);
          const elbow = L.fore.getWorldPosition(new THREE.Vector3()), wrist = L.hand.getWorldPosition(new THREE.Vector3());
          const way = wrist.clone().sub(elbow).normalize(), up = UP.clone().addScaledVector(way, -UP.dot(way)).normalize();
          return { mid: elbow.lerp(wrist, 0.55), up };
        };
        const sip = MOCAP_HANDS && !thing && (ges.kind === 'eat' || ges.kind === 'drink') ? this.deeds?.get('drink') : undefined;
        if (sip) {
          // (on the motion capture: the arms and the chest of somebody drinking, a sip after a sip: see src/game/mocap-switch.ts)
          this.layer(sip, ges.t % sip.getClip().duration, wgt, 0);
        } else if (thing && ITEMS[thing.id]?.look) {
          // a pair of glasses held to the eyes in both hands
          const c = at(0.34, -0.28, 0.05).lerp(at(USE.eyes[0] + thing.size.z / 2, USE.eyes[1], 0), THREE.MathUtils.smoothstep(ges.t, 0.02, 0.32));
          palmed(c.clone(), UP.clone(), fwd.clone());
          this.reach(L, near(c.addScaledVector(_right, -(0.012 + thing.size.x / 2)).addScaledVector(fwd, -LOOK_BACK), L), fwd.clone(), _right.clone(), thing.curl, aimQ, wgt);
        } else if (thing && (ges.kind === 'eat' || ges.kind === 'drink')) {
          // Up from the chest to the lips when their own hands have it there (held-mouth.ts): a bottle or a tin tipped up
          // at them, the hand under it and its fingers over the top; what is bitten into, in a hand turned to the face.
          const { near: m, tip, tug } = atMouth(ges.kind, thing.id, ges.t, ges.dur), sip = tip !== null;
          const u = dirOf(0.15, 1, 0).lerp(sip ? dirOf(-Math.cos(tip), -Math.sin(tip), -0.1) : dirOf(-0.3, 1, 0.2 * tug), m).normalize();
          const lips = at(USE.lips[0] + 0.012 * tug, USE.lips[1] - 0.012 * tug + (sip ? USE.sip : 0), USE.lips[2]);
          const c = at(USE.rest[0], USE.rest[1], USE.rest[2]).lerp(sip ? lips.addScaledVector(u, -thing.size.y / 2) : lips.addScaledVector(fwd, Math.min(thing.size.x, thing.size.z) * 0.45), m);
          palmed(c, u, dirOf(1, 0, -0.3).lerp(sip ? dirOf(0.1, 0.9, -0.4) : dirOf(0.25, 0.25, -1), m));
          // (and the head goes to it: down to a bite, back as the last of it is drunk)
          for (const b of this.neck) this.turn(b, _right, ((sip ? 0.5 * Math.max(0, tip) : -0.16) * m * wgt) / this.neck.length);
        } else if (thing && ges.kind === 'bandage' && KITS[thing.id]) {
          // a kit open on the left hand; the right goes into it, and to the wound in the side, and back for more
          const m = into(ges.t % 1.5 / 1.5);
          for (const b of this.neck) this.turn(b, _right, (-0.5 * wgt) / this.neck.length);
          this.reach(L, near(at(0.34, -0.5, -0.1), L), dirOf(1, 0.02, 0.3), dirOf(0, 1, 0), thing.curl, aimQ, wgt);
          const c = 0.9 - 0.3 * m;
          this.reach(R, near(at(0.2, -0.52, 0.17).lerp(at(0.35, -0.35 + thing.size.y, -0.02), m), R), dirOf(0.15, 0.05, -1).lerp(dirOf(0.55, -0.8, -0.35), m), dirOf(-1, -0.1, 0).lerp(dirOf(-0.7, -0.6, 0), m), [c, c + 0.05, c + 0.1, c + 0.15], aimQ, wgt);
        } else if (thing?.id === 'splint' && this.legs[1]) {
          // the tape bound round the leg, over the knee, the body bent down to it (update.ts BOW)
          const leg = this.legs[1], hip = leg.thigh.getWorldPosition(new THREE.Vector3()), down = leg.calf.getWorldPosition(new THREE.Vector3()).sub(hip);
          const on = hip.clone().addScaledVector(down, 0.8);
          down.normalize();
          // (round the front of it from the outside to the inside, and back over what is on)
          const turn = -0.15 + 1.05 * Math.sin(ges.t * 3.6), out = dirOf(Math.cos(turn), 0, Math.sin(turn));
          out.addScaledVector(down, -out.dot(down)).normalize();
          const side = new THREE.Vector3().crossVectors(down, out);
          const c = on.clone().addScaledVector(out, 0.1 + thing.size.x / 2).addScaledVector(down, 0.02 * Math.sin(ges.t * 1.1));
          const F = side.clone(), N = out.clone().negate();
          this.reach(R, near(c.addScaledVector(N, -0.05).addScaledVector(F, -PALM_BACK), R), F, N, thing.curl, aimQ, wgt);
          this.reach(L, near(on.clone().addScaledVector(down, -0.11).addScaledVector(fwd, 0.1).addScaledVector(_right, -0.12), L), dirOf(0.1, -0.35, 1), dirOf(-1, -0.3, 0), [0.45, 0.5, 0.55, 0.6], aimQ, wgt);
        } else if (thing && ges.kind === 'bandage' && isBag(thing.id)) {
          // a bag held up over the shoulder to run into the left forearm held out
          forearm();
          palmed(at(USE.bag[0], USE.bag[1] + Math.sin(ges.t * 1.3) * 0.01, USE.bag[2]), UP.clone(), fwd.clone());
        } else if (thing && ges.kind === 'bandage' && use?.sound === 'inject') {
          // a shot into the left forearm held out: the injector stood on it, pressed, held while it empties, let go
          const f = forearm(), dur = ges.dur;
          const press = THREE.MathUtils.smoothstep(ges.t, 0.45, 0.7) * (1 - THREE.MathUtils.smoothstep(ges.t, dur - 0.5, dur - 0.25));
          palmed(f.mid.clone().addScaledVector(f.up, USE.skin + thing.size.y / 2 + 0.04 * (1 - press)), f.up.clone().negate(), fwd.clone());
        } else if (thing && ges.kind === 'open' && thing.id === 'keycard') {
          // a card looked at, held out to the reader and pushed home
          const k = THREE.MathUtils.smoothstep(ges.t / ges.dur, 0.3, 0.52), push = THREE.MathUtils.smoothstep(ges.t / ges.dur, 0.54, 0.66);
          palmed(at(0.3, -0.24, 0.08).lerp(at(0.42 + 0.06 * push, -0.3, 0.1), k), dirOf(0.5, 0.8, -0.2).lerp(dirOf(1, 0.05, 0), k), dirOf(0.7, 0.2, -0.7));
        } else if (thing && ges.kind === 'open') {
          // What the hands are at is in the left before the belly, its top up; the right goes from the pouch at the belt to
          // the top of it and presses, a round at a time (or a strip torn off), the head bent to it.
          for (const b of this.neck) this.turn(b, _right, (-0.42 * wgt) / this.neck.length);
          const c = at(0.3, -0.42, -0.03), u = dirOf(0.32, 1, 0.12).normalize(), F = dirOf(0.85, 0, 0.5);
          F.addScaledVector(u, -F.dot(u)).normalize();
          const N = new THREE.Vector3().crossVectors(F, u);
          this.reach(L, near(c.clone().addScaledVector(N, -(0.012 + thing.size.x / 2)).addScaledVector(F, -PALM_BACK), L), F, N, thing.curl, aimQ, wgt);
          const p = (ges.t % ROUND) / ROUND, on = THREE.MathUtils.smoothstep(p, 0.08, 0.4) * (1 - THREE.MathUtils.smoothstep(p, 0.72, 0.98)), press = THREE.MathUtils.smoothstep(p, 0.42, 0.56) * (1 - THREE.MathUtils.smoothstep(p, 0.6, 0.74));
          const top = c.clone().addScaledVector(u, thing.size.y / 2 + 0.05 - 0.022 * press).addScaledVector(_right, 0.075).addScaledVector(fwd, -0.03);
          this.reach(R, near(at(0.2, -0.56, 0.2).lerp(top, on), R), dirOf(0.55, 0.1, -0.85).lerp(dirOf(0.35, -0.2, -0.9), on), dirOf(0, -1, -0.15), [0.8, 0.95, 1.05, 1.1], aimQ, wgt);
        } else if (ges.kind === 'eat' || ges.kind === 'drink') {
          // up to the mouth and back down, once a bite or a gulp
          const period = ges.kind === 'eat' ? 0.95 : 1.25;
          const cyc = 0.5 - 0.5 * Math.cos((Math.max(0, ges.t - 0.3) / period) * Math.PI * 2);
          const m = ges.kind === 'drink' ? Math.pow(cyc, 0.6) : cyc;
          this.reach(this.armR, near(at(0.3, -0.36, 0.12).lerp(at(0.17, -0.06, 0.05), m), this.armR), dirOf(-0.2 * m, 0.8, -0.5), dirOf(-1, 0, -0.4), [1.0, 1.05, 1.1, 1.15], aimQ, wgt);
        } else if (ges.kind === 'saw') {
          // a log sawn at the feet: the left hand braced on it, the right and its saw drawn forward and back (the owner,
          // 2026-10-25: "sawing animation is moving the hand and arm forweward and backward with the saw attached")
          // (crouched over it: the head is under a metre up, the log's top a fifth of one)
          this.reach(this.armL, near(at(0.42, -0.72, -0.18), this.armL), dirOf(1, -0.3, 0.2), dirOf(0, -1, 0), [0.5, 0.55, 0.6, 0.65], aimQ, wgt);
          const r = at(0.5 + Math.sin((ges.t * Math.PI * 2) / 0.7) * 0.14, -0.62, 0.16);
          // (the fingers pointed down at the log: the blade runs on from them a little above, teeth to the wood)
          this.reach(this.armR, near(r, this.armR), dirOf(1, -0.95, 0), dirOf(-0.2, 0, -1), [1.4, 1.45, 1.5, 1.5], aimQ, wgt);
        } else if (ges.kind === 'arm') {
          // a charge armed in front of the chest: in the right hand, its keys pressed by the left's first finger a beat at
          // a time (the owner, 2026-10-25: "touching the c4 multiple times like input buttons")
          const r = near(at(0.34, -0.42, 0.08), this.armR);
          this.reach(this.armR, r, dirOf(0.5, 0.1, -1), dirOf(0, 1, 0), [1.0, 1.05, 1.1, 1.15], aimQ, wgt);
          const p = (ges.t % 0.34) / 0.34, down = Math.sin(Math.min(1, p / 0.5) * Math.PI);
          const l = r.clone().addScaledVector(UP, 0.09 - down * 0.03).addScaledVector(_right, -0.05 + Math.sin(ges.t * 3.1) * 0.02);
          this.reach(this.armL, near(l, this.armL), dirOf(0.35, -0.85, 0.4), dirOf(0.2, -0.6, 0.75), [0.05, 1.3, 1.4, 1.45], aimQ, wgt);
        } else {
          // both hands in front of the belly: the left held still, the right working round it
          const l = near(at(0.28, -0.4, -0.07), this.armL);
          this.reach(this.armL, l, dirOf(1, 0, 0.6), dirOf(0, 1, 0), [0.5, 0.55, 0.6, 0.65], aimQ, wgt);
          const a = ges.t * (ges.kind === 'bandage' ? 5.5 : 9);
          const r = l.clone().addScaledVector(_right, 0.08).addScaledVector(UP, 0.05 + Math.cos(a) * 0.045).addScaledVector(fwd, 0.02 + Math.sin(a) * 0.045);
          this.reach(this.armR, near(r, this.armR), dirOf(0.4, 0, -1), dirOf(0, -1, 0), [0.9, 0.95, 1, 1.05], aimQ, wgt);
        }
      }

      // --- a call from the wheel, or the hands kept up: the arms say it as well
      if (!dead && (mv || this.handsT > 0.02) && this.armR && this.armL && this.neck.length) {
        settle(this.root);
        const aimQ = _aimQ.setFromAxisAngle(UP, this.yaw);
        const fwd = _fwd.set(0, 0, -1).applyQuaternion(aimQ);
        _right.set(1, 0, 0).applyQuaternion(aimQ);
        const head = this.neck[this.neck.length - 1].getWorldPosition(_head);
        const at = (f: number, u: number, r: number) => new THREE.Vector3().copy(head).addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        const dirOf = (f: number, u: number, r: number) => new THREE.Vector3().addScaledVector(fwd, f).addScaledVector(UP, u).addScaledVector(_right, r);
        const open: [number, number, number, number] = [0.12, 0.1, 0.12, 0.18];
        const R = this.armR, L = this.armL;
        const arm = (s: number) => (s > 0 ? R : L);
        // hands up beside the head, palms out, and kept there
        if (this.handsT > 0.02) {
          const tire = Math.sin(this.clock * 1.3) * 0.012;
          for (const s of [1, -1]) this.reach(arm(s), at(0.1, 0.2 + tire * s, s * 0.34), dirOf(0, 1, s * 0.12), dirOf(1, 0, 0), open, aimQ, this.handsT);
        }
        if (mv) {
          const k = mv.t;
          const wgt = THREE.MathUtils.smoothstep(k, 0, 0.22) * (1 - THREE.MathUtils.smoothstep(k, mv.dur - 0.3, mv.dur)) * (1 - this.handsT) * left(mv);
          if (mv.kind === 'wave') {
            // a hand up beside the head, waved from the elbow
            const s = Math.sin(k * 16);
            this.reach(R, at(0.14, 0.3, 0.33 + s * 0.11), dirOf(0, 1, s * 0.45), dirOf(1, 0, 0), open, aimQ, wgt);
          } else if (mv.kind === 'beckon') {
            // the whole arm over the head, swung wide and slow: made to be seen from a long way off
            const s = Math.sin(k * 10.5);
            this.reach(R, at(0.06, 0.46, 0.2 + s * 0.24), dirOf(0, 1, s * 0.6), dirOf(1, 0, 0), open, aimQ, wgt);
          } else if (mv.kind === 'distress') {
            // both arms over the head, crossing and parting
            const s = Math.sin(k * 11);
            for (const side of [1, -1]) this.reach(arm(side), at(0.06, 0.44, side * (0.24 + s * 0.2)), dirOf(0, 1, side * s * 0.5), dirOf(1, 0, 0), open, aimQ, wgt);
          } else if (mv.kind === 'palms') {
            // both hands shown, open and empty, in front of the shoulders
            const s = Math.sin(k * 9) * 0.02;
            for (const side of [1, -1]) this.reach(arm(side), at(0.3, -0.12 + s, side * 0.3), dirOf(0.2, 1, side * 0.15), dirOf(1, 0, 0), open, aimQ, wgt);
          } else if (mv.kind === 'point') {
            // the arm out straight the way they are looking, one finger along it
            const up = Math.sin(pitch);
            this.reach(R, at(0.6, -0.22 + up * 0.5, 0.2), dirOf(1, up, 0), dirOf(0, -1, 0), [0.05, 1.5, 1.6, 1.7], aimQ, wgt);
          } else if (mv.kind === 'nod' || mv.kind === 'shake') {
            // yes and no: the head, twice over (the hands left where they are)
            const headBone = this.neck[this.neck.length - 1];
            const s = Math.sin(k * (mv.kind === 'nod' ? 11 : 13));
            this.turn(headBone, mv.kind === 'nod' ? _right : UP, (mv.kind === 'nod' ? -0.24 : 0.36) * s * wgt);
          } else if (mv.kind === 'halt') {
            // wait: the right hand held up and out, palm to whoever it is said to
            this.reach(R, at(0.42, -0.04, 0.2), dirOf(0.15, 1, 0), dirOf(1, 0, 0), open, aimQ, wgt);
          } else if (mv.kind === 'down') {
            // get down: both hands out low, palms down, pressed down twice
            const s = Math.abs(Math.sin(k * 7)) * 0.07;
            for (const side of [1, -1]) this.reach(arm(side), at(0.34, -0.42 - s, side * 0.26), dirOf(1, 0, side * 0.15), dirOf(0, -1, 0), open, aimQ, wgt);
          } else if (mv.kind === 'back') {
            // behind you: the right thumb jerked back over the shoulder
            const s = Math.sin(k * 9) * 0.04;
            this.reach(R, at(0.08 + s, -0.02, 0.34), dirOf(-1, 0.35, 0.2), dirOf(0, 0, 1), [0.9, 1.4, 1.5, 1.6], aimQ, wgt);
          } else {
            // two fingers to the brow, and away
            const out = THREE.MathUtils.smoothstep(k, mv.dur * 0.45, mv.dur * 0.75);
            this.reach(R, at(0.13, 0.03, 0.17).lerp(at(0.34, 0.08, 0.36), out), dirOf(0.1, 0.5, -0.85).lerp(dirOf(0.6, 0.7, -0.2), out), dirOf(0.3, -0.9, 0), [0.1, 0.12, 1.4, 1.5], aimQ, wgt);
          }
        }
      }
  },
};
