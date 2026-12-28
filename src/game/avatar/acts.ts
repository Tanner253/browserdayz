// What the body is told to do: blows, flinches, deaths, gestures, emotes and the wheel's calls, lying, sitting, leaning; and a clip laid over the rest.
// (Methods of Avatar cut out of avatar.ts whole on 2026-10-24, so that they can be read and worked on alone: put back on
// Avatar.prototype as the file loads. Nothing in them was changed but `this: Avatar` said as the first parameter.)

import * as THREE from 'three';
import { ITEMS } from '../../sim/items';
import { POSE, DEATHS, type Gesture, type Move, type Hold, type Clip, CLIPS } from './pose';
import type { SeatPose } from './seated';
import { CUT, _a, _q1, _q2, _q3, emoteClips, type Avatar } from '../avatar';
import { MOVES, type Deed, type Stay } from './deeds';
import { closeLoop } from './close-loop';
import type { Killed } from './husk';

export const actsMethods = {
  /**
   * A blow. With something in the right hand it is swung, overhand; with nothing a punch is
   * thrown from a guard, left and right in turn.
   * @param overhand swing the empty arm all the same (a throw)
   */
  swing(this: Avatar, overhand = false, seconds = 0.62) {
    // (a survivor throws on the motion capture: from the arm drawn back, so the hand comes through as it lets go, a
    // sixth of a second on, which is when the game throws it)
    // (the arms and the chest: the captured throw goes down into a crouch that a body throwing standing does not)
    if (overhand && this.deeds && !this.held) return this.perform('throw', { from: 0.12, to: 0.5, dur: 0.8, legs: 0.25 });
    if (this.inHand && !overhand) {
      // something in the fist to strike with: the blow the library draws
      this.strikeT = 0;
      this.strikeN++;
      this.strikeDur = seconds;
      return;
    }
    if (overhand || this.held) {
      this.swingT = 0;
      return;
    }
    this.punchSide = -this.punchSide;
    this.punchT = 0;
    this.fistsHold = POSE.punch[1];
  },

  /**
   * Something done once on the motion capture, over whatever else the body is doing (a survivor's body only; the
   * infected and a body without it do nothing). `dur` stretches it to the time the game gives it; `legs` how much of
   * the lower body goes with it standing (none while walking: the legs go on walking).
   */
  perform(this: Avatar, name: Deed, o: { dur?: number; legs?: number; k?: number; from?: number; to?: number } = {}) {
    if (!this.deeds) return;
    this.deeds.get(name);
    const from = o.from ?? 0, to = o.to ?? 1;
    this.deed = { name, t: 0, dur: o.dur ?? (MOVES[name]?.dur ?? 1) * (to - from), legs: o.legs ?? (name === 'drink' ? 0 : 1), k: o.k ?? 1, from, to };
  },

  /**
   * Something taken up (the act 'take', seen by everybody): bent right down for it, or a little toward somewhere
   * higher. Which is said by how long it takes, the one number an act carries: a short one is not off the ground.
   */
  pickUp(this: Avatar, dur = 1.4) {
    this.perform('pickUp', { dur, k: dur < 1.2 ? 0.45 : 1 });
  },

  /**
   * Kept up until told otherwise, the whole body: on a ladder, swimming, treading water, asleep in a bedroll. `rate`
   * how fast its movement plays (a ladder climbed faster or down: negative); null stops it.
   */
  setStay(this: Avatar, name: Stay | null, rate = 1) {
    if (!this.deeds) return;
    if (!name) this.stay = null;
    else if (this.stay?.name === name) this.stay.rate = rate;
    else {
      this.deeds.get(name);
      this.stay = { name, t: 0, rate };
    }
  },

  /**
   * A shot or a blow landed: the body jolts (the head snaps back if that is where it landed), and is thrown the way it was
   * going, `along`. (`how` hard, for one of the infected: theirs is all their own, see husk.ts.)
   */
  hit(this: Avatar, head = false, along?: { x: number; z: number }, how = 1) {
    if (this.husk) return this.husk.hit(along?.x ?? Math.sin(this.yaw), along?.z ?? Math.cos(this.yaw), how, head);
    this.hitT = 0;
    if (along) this.weight?.knock(along.x, along.z, head ? 0.7 : 1);
    this.hitClip = head ? 'hitHead' : 'hit';
  },

  /** The infected strike: a blow by its number (src/sim/infected-blows.ts), `late` seconds of it gone; none said, the next of its own. */
  claw(this: Avatar, blow?: number, late = 0) {
    if (!this.sick || !this.husk) return;
    const of = this.husk.blows;
    this.husk.strike(blow ?? of[this.clawed++ % of.length], late);
    this.sick.claw = late;
  },

  /** Which way it goes down the next time it dies: an index into DEATHS. */
  setDeath(this: Avatar, variant: number, how?: Killed) {
    if (this.husk) return this.husk.die(variant, how ?? { going: this.speed > 1.8, hard: false, head: false, roll: Math.random() });
    this.runsDown = false;
    this.deathClip = DEATHS[((variant % DEATHS.length) + DEATHS.length) % DEATHS.length];
  },

  /** A body that was already lying there when we arrived: no fall to watch. */
  layDown(this: Avatar, variant = 0) {
    if (this.husk) return this.husk.lay(variant);
    this.setDeath(variant);
    this.downT = 1e3;
  },

  /** The hands start on something: working the bolt, a reload, eating, dressing a wound. null stops it. */
  act(this: Avatar, kind: Gesture | null, dur = 1) {
    // (the glasses kept at the eyes: said again before the last word of it runs out, they are not raised again)
    if (kind === 'drink' && this.gesture?.kind === kind && this.gesture.stop === undefined && this.used && ITEMS[this.used.id]?.look) return void (this.gesture.dur = this.gesture.t + dur);
    // (round after round into a magazine, each said by itself: the hands stay at it, where they went down and came up again for every one)
    if (kind === 'open' && this.gesture?.kind === kind && this.gesture.stop === undefined) return void (this.gesture.dur = this.gesture.t + dur);
    // (broken off, the hands are not put back where they were in one frame: see `stop`)
    if (kind) this.gesture = { kind, t: 0, dur };
    else if (this.gesture && this.gesture.stop === undefined) this.gesture.stop = this.gesture.t + CUT;
  },

  /** A call from the wheel: what the arms do with it (a wave, a point). null drops them. */
  emote(this: Avatar, kind: Move | null, dur = 1.5) {
    if (kind) this.move = { kind, t: 0, dur };
    else if (this.move && this.move.stop === undefined) this.move.stop = this.move.t + CUT;
  },

  /** Dancing, standing with the hands up, or neither. */
  /**
   * One of the emote pack's movements, danced (with setHold('dance')) in place of the body's own dance; null: the
   * body's own. Played once (`once`) it stops on its last moment and says so (emoteOver).
   */
  setClip(this: Avatar, id: string | null, once = false) {
    if ((this.emo?.id ?? null) === id) return;
    this.emo?.act?.setEffectiveWeight(0);
    this.emoteOver = false;
    this.emo = id ? { id, act: this.emoActs.get(id) ?? null, t: 0, once } : null;
  },

  /** the movement wanted, made an action of this body's own once the pack has come */
  loadEmote(this: Avatar, id: string) {
    this.emoLoading = true;
    void emoteClips()
      .then((lib) => {
        const clip = lib.get(id);
        if (!clip || !this.mixer) return;
        const a = this.mixer.clipAction(this.emo?.id === id && !this.emo.once ? closeLoop(clip) : clip);
        // (scrubbed by hand, as every clip is: see update())
        a.timeScale = 0;
        a.setEffectiveWeight(0);
        a.play();
        this.emoActs.set(id, a);
        if (this.emo?.id === id) this.emo.act = a;
      })
      .catch(() => {})
      .finally(() => (this.emoLoading = false));
  },

  setHold(this: Avatar, hold: Hold | null) {
    this.hold = hold;
  },

  /**
   * Where the body is, in the world, as it stands this frame: the middle of the head, the
   * base of the neck and the hips. Whatever is to be hit is hung on these, so that a shot at
   * the head that is seen is a shot at the head that counts, whatever the body is doing.
   * @returns false until the body has been loaded
   */
  frame(this: Avatar, head: THREE.Vector3, neck: THREE.Vector3, pelvis: THREE.Vector3): boolean {
    const j = this.joints;
    if (!j.head || !j.neck || !j.pelvis) return false;
    j.head.updateWorldMatrix(true, false);
    // (the middle of the head as this body draws it; where that is not known, the joint is at the base of the skull
    // and the middle of the head is a hand's breadth up it)
    if (this.headMid) head.copy(this.headMid).applyMatrix4(j.head.matrixWorld);
    else head.setFromMatrixPosition(j.head.matrixWorld).addScaledVector(_a.setFromMatrixColumn(j.head.matrixWorld, 1).normalize(), 0.097);
    neck.setFromMatrixPosition(j.neck.matrixWorld);
    pelvis.setFromMatrixPosition(j.pelvis.matrixWorld);
    return true;
  },

  /** Lying down, or up again. */
  setProne(this: Avatar, on: boolean) {
    this.prone = on;
  },

  /** Sitting in a jeep's seat (whoever seats it puts it there and turns it with the jeep: see Garage.seatBody). */
  setSeat(this: Avatar, on: boolean, how: SeatPose | null = null) {
    this.seated = on;
    if (on) this.seatHow = how;
  },

  /** Leaning out to one side: -1 all the way left, 1 all the way right, 0 upright. */
  setLean(this: Avatar, lean: number) {
    this.leanT = THREE.MathUtils.clamp(lean, -1, 1);
  },

  /**
   * One clip at one moment, laid over the body as the others have left it: the chest, the
   * arms and the head take it (see LAID), and the legs go on with what they were doing.
   * @param legs 0..1: how far the hips and legs are given over to it as well (the whole body lunges)
   */
  layer(this: Avatar, clip: Clip | THREE.AnimationAction, time: number, weight: number, legs = 0) {
    if (weight <= 0.001) return;
    // (the clip alone on the skeleton the clips play on: the body's own, or a movement of the motion capture's)
    const own = typeof clip === 'string';
    for (const n of CLIPS) this.actions[n].setEffectiveWeight(n === clip ? 1 : 0);
    this.gait?.mute();
    this.deeds?.mute();
    if (own) this.actions[clip].time = THREE.MathUtils.clamp(time, 0, this.dur[clip] - 1e-3);
    else {
      clip.setEffectiveWeight(1);
      clip.time = THREE.MathUtils.clamp(time, 0, clip.getClip().duration - 1e-3);
    }
    this.mixer.update(0);
    // The clip turns its hips as it pleases (a blow is thrown side-on). When the hips are not
    // given over to it, the lowest bone that is has to end up facing the way the CLIP has it
    // face, not that way again from wherever these hips are: so that one is set by where it
    // points from the root, and the ones above it follow from there as the clip has them.
    let seam = legs < 0.999;
    for (const [from, to, share, low] of this.laid) {
      const k = weight * (low ? legs : Math.max(share, legs));
      if (k <= 0.001) continue;
      if (seam && !low) {
        seam = false;
        this.driverRoot.updateWorldMatrix(true, true);
        this.modelRoot.updateWorldMatrix(true, false);
        to.parent!.updateWorldMatrix(true, false);
        const want = this.driverRoot.getWorldQuaternion(_q1).invert().multiply(from.getWorldQuaternion(_q2));
        const have = this.modelRoot.getWorldQuaternion(_q3).invert().multiply(to.parent!.getWorldQuaternion(_q2));
        to.quaternion.slerp(have.invert().multiply(want), k);
        continue;
      }
      to.quaternion.slerp(from.quaternion, k);
      if (low === 2) to.position.lerp(from.position, k);
    }
  },

  /** Development: stand in one clip at one moment, nothing blended. */
  debugPose(this: Avatar, clip: Clip, time: number) {
    for (const n of CLIPS) {
      this.actions[n].setEffectiveWeight(n === clip ? 1 : 0);
      if (n === clip) this.actions[n].time = Math.min(this.dur[n] - 1e-3, time);
    }
    this.mixer.update(0);
    for (const [from, to] of this.drive) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
    }
  },

  clipLength(this: Avatar, clip: Clip) {
    return this.dur[clip];
  },
};
