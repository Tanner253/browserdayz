// What one of the infected's bodies does, frame by frame (the owner, 2026-12-27: "they run to 'normal' and not like
// zombies would run, and their hitting animations are low quality and delayed it feels lioke"; "deep animations quality").
// Its movements (src/game/infected-moves.ts) are played one at a time, never blended half and half: from one to the next
// the body is let go of where it was and brought over to the new one in an eighth to a third of a second, so that a blow
// is under way in the frame it is thrown, a fall begins in the stride it was shot in, and nothing jumps. Over that go
// what no captured movement can know: who it is looking at, how near they are to its hands, and which way it was hit.
// (It has all of Avatar.update's place: nothing of a survivor's posing is gone through for one of these.)

import * as THREE from 'three';
import { Avatar, UP, _aimQ, _fwd, _head, _right, settle, wrap } from '../avatar';
import { BLOWS } from '../../sim/infected-blows';
import { HUSK, type HuskMove, type InfectedMoves } from '../infected-moves';

type Gait = 'idle' | 'walk' | 'hurry' | 'run';
/** something done once, or over and over (`loop`), in place of its gait: from `from` to `to` seconds of its movement; its legs too (1), or only while it stands (`go`) */
interface Act { name: HuskMove; t: number; from: number; to: number; rate: number; legs: number | 'go'; loop: boolean; blow: number; leave: number }

/** over how long the body goes from one thing to the next, seconds */
const OVER = { gait: 0.32, stop: 0.4, blow: 0.13, after: 0.3, hit: 0.07, fall: 0.24 };
/** the falls there are for each way of going down (0 back, 1 forward, 2 aside: `variant`), and those for one that was running, or was struck hard */
const FALLS = [
  // (at a run its weight carries it on, whatever hit it: more go headlong than have their legs run out from under them)
  { still: ['zFallBack'], going: ['zFallRun', 'zFallRun', 'zFallSwept'], hard: ['zFallBlown'], head: ['zFallSack', 'zFallBack'] },
  { still: ['zFallFront'], going: ['zFallRun'], hard: ['zFallRun'], head: ['zFallRun', 'zFallFront'] },
  { still: ['zFallSide'], going: ['zFallRun'], hard: ['zFallSack'], head: ['zFallSack'] },
] as const;
export interface Killed { going: boolean; hard: boolean; head: boolean; roll: number }

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), NONE = new THREE.Quaternion();
const _way = new THREE.Vector3(), _to = new THREE.Vector3(), _f = new THREE.Vector3(), _n = new THREE.Vector3();
const ss = THREE.MathUtils.smoothstep;

/** where the legs are through each gait, a tenth of a second at a time: thighs and shins, four numbers each (see `match`) */
const LEGS = ['thigh_l', 'thigh_r', 'calf_l', 'calf_r'], steps = new Map<string, Float32Array>();
function legsOf(c: THREE.AnimationClip): Float32Array {
  let got = steps.get(c.name);
  if (got) return got;
  const n = Math.max(1, Math.round(c.duration * 10));
  got = new Float32Array(n * 16);
  for (const [j, b] of LEGS.entries()) {
    const t = c.tracks.find((x) => x.name === `${b}.quaternion`);
    if (!t) continue;
    const at = new THREE.QuaternionLinearInterpolant(t.times, t.values, 4, new Float32Array(4)) as unknown as { evaluate(t: number): ArrayLike<number> };
    for (let i = 0; i < n; i++) got.set(Array.from(at.evaluate((i / n) * c.duration)), i * 16 + j * 4);
  }
  steps.set(c.name, got);
  return got;
}

export class Husk {
  private acts = new Map<string, THREE.AnimationAction>();
  private playing: THREE.AnimationAction | null = null;
  /** its bones but the fingers: from the skeleton the movements play on, to its own; `low` 1 the legs, 2 the hips */
  private bones: { from: THREE.Object3D; to: THREE.Object3D; low: number; was: THREE.Quaternion; off: THREE.Quaternion }[] = [];
  private hipsWas = new THREE.Vector3();
  private hipsOff = new THREE.Vector3();
  private over = 0;
  private left = 0;
  private marked = false;
  private made = false;
  gait: Gait = 'idle';
  /** seconds into its gait's movement */
  private t = 0;
  private act: Act | null = null;
  /** killed: the fall it is in, and how far into it */
  fall: HuskMove | null = null;
  private fallT = 0;
  private killed: Killed | null = null;
  private laid = false;
  /** how far over the ground the lowest step of its run has it, metres: its own, by its legs (`lowest`) */
  private low = Infinity;
  /** who or what it has its eyes on, in the world (null: nothing), and how much of that its head does */
  readonly eyes = new THREE.Vector3();
  look = 0;
  private lookK = 0;
  /** when it was last checked by a hit, its body's clock */
  private checked = -9;
  private gaze = new THREE.Vector2();
  /** how near whoever it is after is to its hands: 0 out of reach, 1 upon them */
  private near = 0;
  /** where the face looks from the head's own bone */
  private face = new THREE.Vector3(0, 0, -1);
  /** a knock going through it: bent forward, over to its right and turned to its left, radians, and how fast each is going */
  private bent = [0, 0, 0];
  private fast = [0, 0, 0];
  private twitch = 2;
  /** seconds since a foot last came down, and whether one did in this frame (how hard, 0 none) */
  private up = [false, false];
  footfall = 0;

  private seed: number;

  constructor(private a: Avatar, private m: InfectedMoves) {
    this.seed = m.seed;
    for (const [from, to, , low] of a.laid) if (!/^(thumb|index|middle|ring|pinky)_/.test(to.name)) this.bones.push({ from, to, low, was: new THREE.Quaternion(), off: new THREE.Quaternion() });
    const head = a.gearRest.get('Head');
    if (head) this.face.applyQuaternion(_q.setFromRotationMatrix(head.inv)).normalize();
    this.t = (m.seed * 0.37) % HUSK[m.idle].dur;
  }

  /** its blows, by their numbers */
  get blows() {
    return this.m.blows;
  }
  get gives() {
    return this.m.gives;
  }
  /** the blow it is in the middle of, and how far into it (-1 none) */
  get striking(): [number, number] {
    return this.act && this.act.blow >= 0 ? [this.act.blow, this.act.t] : [-1, -1];
  }
  get doing(): HuskMove | null {
    return this.act?.name ?? null;
  }
  /** how hard its run is stumbling just now, 0..1 (the ground it covers goes by it: Infected.act) */
  get stumble(): number {
    const h = HUSK[this.m.run];
    if (this.gait !== 'run' || !h.trips?.length || !h.strides) return 0;
    const x = (this.t / h.dur) * h.strides;
    return h.trips.reduce((s, [k, w]) => {
      const d = (((x - k) % h.strides!) + h.strides!) % h.strides!;
      return Math.max(s, w * ss(d, 0.05, 0.4) * (1 - ss(d, 0.6, 1.3)));
    }, 0);
  }

  // ------------------------------------------------------------ what it is told to do

  /** a blow, by its number in BLOWS, `late` seconds of it gone already */
  strike(blow: number, late = 0) {
    const b = BLOWS[blow];
    if (!b) return;
    this.begin({ name: b.clip as HuskMove, t: late, from: 0, to: b.dur, rate: 1, legs: b.run ? 1 : 'go', loop: false, blow, leave: 0.34 }, OVER.blow);
  }

  /** broken off: an arm on its way that never lands */
  drop() {
    if (!this.act) return;
    this.act = null;
    this.cut(0.2);
  }

  /** something of its own done: `legs` whether its legs do it too (`go`: as far as it stands still) */
  perform(name: HuskMove, o: { from?: number; to?: number; rate?: number; legs?: number | 'go'; loop?: boolean; leave?: number; over?: number } = {}) {
    if (this.act?.name === name && o.loop) return;
    this.begin({ name, t: 0, from: o.from ?? 0, to: o.to ?? HUSK[name].dur, rate: o.rate ?? 1, legs: o.legs ?? 1, loop: !!o.loop, blow: -1, leave: o.leave ?? OVER.after }, o.over ?? 0.22);
  }

  private begin(act: Act, over: number) {
    if (this.fall) return;
    this.act = act;
    this.cut(over);
  }

  /**
   * Struck: `x, z` the way what struck it was going, in the world, `how` hard (1 a rifle's round). Standing, it is seen
   * in the whole of it; at a run its legs carry it on; in a blow only its chest and head give.
   */
  hit(x: number, z: number, how: number, head: boolean) {
    const s = Math.sin(this.a.yaw), c = Math.cos(this.a.yaw), ahead = -x * s - z * c, right = x * c - z * s;
    this.jolt(ahead * how, right * how, (right || (Math.random() < 0.5 ? -0.5 : 0.5)) * how * (head ? 1.4 : 0.7), head);
    // (its head goes with it: held on its prey throughout, it took a round in the face without a sign)
    this.lookK *= head ? 0.1 : 0.45;
    if (this.fall || (this.act && this.act.blow >= 0) || this.act?.name === 'zTrip') return;
    const going = this.a.speed > 1.4;
    // (its legs run on under it; and out of a burst, one round in a few checks it: it is not held off by every one)
    if (going && this.a.clock - this.checked < 0.8) return;
    this.checked = this.a.clock;
    const o = { from: 0.06, to: going ? 0.42 : undefined, rate: going ? 1.35 : 1.15, legs: going ? 0 : ('go' as const), over: OVER.hit, leave: 0.35 };
    if (head && ahead < 0.2) this.perform('zHitHead', o);
    else if (!head && ahead < 0.35) this.perform('zHitBody', o);
  }

  /** a start: it has heard something, or knows somebody is there */
  start() {
    this.jolt(-0.8, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.4, false);
  }

  private jolt(ahead: number, right: number, turn: number, head: boolean) {
    const k = (head ? 6.5 : 5) * this.m.gives;
    this.fast[0] += ahead * k;
    this.fast[1] += right * k;
    this.fast[2] += turn * k;
    // (its knees give to it as well)
    this.sag = Math.min(0.09, this.sag + 0.035 * Math.hypot(ahead, right) * this.m.gives);
  }
  private sag = 0;

  /** which fall it is to go down in, the next time it dies */
  die(variant: number, how: Killed) {
    const f = FALLS[((variant % 3) + 3) % 3], of = how.head ? f.head : how.hard ? f.hard : how.going ? f.going : f.still;
    this.fall = of[Math.floor(how.roll * of.length)] as HuskMove;
    this.fallT = 0;
    this.killed = how;
    this.laid = false;
    this.act = null;
    this.cut(OVER.fall);
  }

  /** lying there already */
  lay(variant: number) {
    this.die(variant, { going: false, hard: false, head: false, roll: 0 });
    this.laid = true;
    this.left = 0;
    this.marked = false;
  }

  /** alive again, and standing (the menu's scenes, the sandbox) */
  rise() {
    this.fall = this.killed = this.act = null;
    this.laid = false;
    this.cut(0);
  }

  // ------------------------------------------------------------ each frame

  update(dt: number, pos: THREE.Vector3, velocity: THREE.Vector3, facing: number, dead: boolean) {
    const a = this.a, s = a.sick, going = Math.hypot(velocity.x, velocity.z);
    a.speed += (going - a.speed) * (1 - Math.exp(-12 * dt));
    // (it faces the way it goes, but for a step to one side or back; and whoever it is striking at)
    const way = Math.atan2(-velocity.x, -velocity.z), to = going > 0.6 && !(this.act && this.act.blow >= 0) && Math.abs(wrap(way - facing)) < 1.2 ? way : facing;
    if (!a.placed || dead) a.yaw = a.placed ? a.yaw : to;
    else a.yaw += wrap(to - a.yaw) * (1 - Math.exp(-14 * dt));
    a.placed = true;
    a.root.position.copy(pos);
    a.root.rotation.set(0, a.yaw, 0);
    a.heldPivot.visible = false;
    a.clock += dt;
    if (dead) {
      if (!this.fall) this.die(0, { going: false, hard: false, head: false, roll: 0 });
      this.falling(dt);
      return;
    }
    if (this.fall) this.rise();
    // (told from outside to leave off a blow: the films do)
    if (s && this.act && this.act.blow >= 0 && s.claw < 0) this.drop();
    this.step(dt, s?.roused ?? 0);
    if (s) s.claw = this.act && this.act.blow >= 0 ? this.act.t : -1;
    this.settleOver(dt);
    this.carry(dt, s?.roused ?? 0);
    this.stand(dt, pos, velocity);
  }

  private action(name: string): THREE.AnimationAction {
    let got = this.acts.get(name);
    if (!got) {
      const clip = this.m.clips.get(name);
      if (!clip) throw new Error(`the infected have no "${name}"`);
      got = this.a.mixer.clipAction(clip);
      // (scrubbed by hand, as every clip of a body is; made when first wanted: most of them never throw most of these)
      got.timeScale = 0;
      got.setEffectiveWeight(0);
      got.play();
      this.acts.set(name, got);
    }
    return got;
  }

  /** the skeleton the movements play on put in one of them, alone, at this second of it */
  private show(name: HuskMove, t: number) {
    const act = this.action(name);
    if (this.playing !== act) {
      this.playing?.setEffectiveWeight(0);
      act.setEffectiveWeight(1);
      this.playing = act;
    }
    act.time = THREE.MathUtils.clamp(t, 0, act.getClip().duration - 1e-3);
    this.a.mixer.update(0);
  }

  /**
   * How far over the ground a movement has its lower foot where that is lowest. Looked for once, as its first run begins
   * (it is posed anew straight after): found as it went, the first second of every run skimmed its feet along the ground.
   */
  private lowest(clip: HuskMove): number {
    const a = this.a, ground = a.root.position.y;
    let low = Infinity;
    for (let k = 0; k < 24; k++) {
      this.show(clip, (k / 24) * HUSK[clip].dur);
      for (const b of this.bones) {
        b.to.quaternion.copy(b.from.quaternion);
        if (b.low === 2) b.to.position.copy(b.from.position);
      }
      settle(a.root);
      for (const s of a.soles) low = Math.min(low, s.foot.getWorldPosition(_v).y - ground - s.high);
    }
    return low;
  }

  private cut(over: number) {
    this.over = this.left = over;
    this.marked = over > 0;
  }

  private step(dt: number, roused: number) {
    const a = this.a, v = a.speed, was = this.gait, m = this.m;
    // --- which gait. (After somebody it runs from its first step, short ones; else it walks, and hurries to a noise)
    let g: Gait = was;
    if (roused > 0.7) g = v > (was === 'run' ? 1.05 : 1.35) ? 'run' : v > (was === 'hurry' ? 0.75 : 0.95) ? 'hurry' : v > (was === 'idle' ? 0.22 : 0.1) ? 'walk' : 'idle';
    else g = v > (was === 'run' ? 2.1 : 2.4) ? 'run' : v > (was === 'hurry' ? 1.05 : 1.25) ? 'hurry' : v > (was === 'idle' ? 0.2 : 0.1) ? 'walk' : 'idle';
    const clip = g === 'idle' ? m.idle : g === 'walk' ? m.walk : g === 'hurry' ? 'zHurry' : m.run;
    if (g !== was) {
      this.gait = g;
      if (g === 'run' && this.low === Infinity) this.low = this.lowest(clip);
      this.t = g === 'idle' ? (this.t + this.seed) % HUSK[clip].dur : this.match(clip);
      this.cut(Math.max(this.left, g === 'idle' ? OVER.stop : OVER.gait));
    }
    const pace = HUSK[clip].pace ?? 1;
    const rate = g === 'idle' ? 0.85 + ((this.seed * 7) % 5) * 0.06 : THREE.MathUtils.clamp(v / pace, g === 'run' ? 0.62 : 0.45, g === 'run' ? 1.3 : 1.5);
    this.warp = g === 'idle' ? 1 : THREE.MathUtils.clamp(v / (pace * rate), 0.35, 1.5);
    this.t = (this.t + dt * rate) % HUSK[clip].dur;
    // --- what it does in place of it
    const act = this.act;
    if (act) {
      act.t += dt * act.rate;
      const end = act.to - act.from;
      if (act.t >= end) {
        if (act.loop) act.t %= end;
        else (this.act = null), this.cut(act.leave);
      }
    }
    const now = this.act, legs = now ? (now.legs === 'go' ? 1 - ss(v, 0.35, 1.5) : now.legs) : 0;
    this.legs = legs;
    if (!now || legs < 0.999) {
      this.show(clip, this.t);
      for (const b of this.bones) {
        b.to.quaternion.copy(b.from.quaternion);
        if (b.low === 2) b.to.position.copy(b.from.position);
      }
    }
    if (now) {
      this.show(now.name, now.from + now.t);
      this.layOver(legs);
    }
  }
  private warp = 1;
  /** how much of the legs is given to what it is doing */
  private legs = 0;

  /** the movement showing laid over the body: from the waist up all of it, its legs by so much */
  private layOver(legs: number) {
    const a = this.a;
    let seam = legs < 0.999;
    for (const b of this.bones) {
      if (b.low) {
        if (legs <= 0.001) continue;
        b.to.quaternion.slerp(b.from.quaternion, legs);
        if (b.low === 2) b.to.position.lerp(b.from.position, legs);
      } else if (seam) {
        // (the waist is turned as the movement has it turn from the way the body faces, whatever these hips are at)
        seam = false;
        a.driverRoot.updateWorldMatrix(true, true);
        a.modelRoot.updateWorldMatrix(true, false);
        b.to.parent!.updateWorldMatrix(true, false);
        _q.copy(a.driverRoot.getWorldQuaternion(_q2).invert()).multiply(b.from.getWorldQuaternion(_q3));
        _q2.copy(a.modelRoot.getWorldQuaternion(_q3).invert()).multiply(b.to.parent!.getWorldQuaternion(_q3));
        b.to.quaternion.copy(_q2.invert().multiply(_q));
      } else b.to.quaternion.copy(b.from.quaternion);
    }
  }

  /** where in a gait's movement the legs are most nearly as they are now: a run begun out of a walk goes on with the same foot */
  private match(name: HuskMove): number {
    const clip = this.m.clips.get(name)!, at = legsOf(clip), n = at.length / 16, now = LEGS.map((b) => this.bones.find((x) => x.to.name === b)?.was);
    if (!this.made || now.some((q) => !q)) return ((this.seed * 0.61) % 1) * clip.duration;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let j = 0; j < 4; j++) {
        const q = now[j]!, o = i * 16 + j * 4;
        d += 1 - Math.abs(q.x * at[o] + q.y * at[o + 1] + q.z * at[o + 2] + q.w * at[o + 3]);
      }
      if (d < bd) (bd = d), (best = i);
    }
    return (best / n) * clip.duration;
  }

  /** from the last thing it did to this one: what is left of the difference between them, less each frame, laid over it */
  private settleOver(dt: number) {
    if (this.marked && this.made) {
      for (const b of this.bones) {
        b.off.copy(b.was).multiply(_q.copy(b.to.quaternion).invert());
        if (b.off.w < 0) b.off.set(-b.off.x, -b.off.y, -b.off.z, -b.off.w);
        if (b.low === 2) this.hipsOff.copy(this.hipsWas).sub(b.to.position);
      }
    }
    this.marked = false;
    this.left = Math.max(0, this.left - dt);
    const k = this.over > 0 ? 1 - THREE.MathUtils.smootherstep(1 - this.left / this.over, 0, 1) : 0;
    for (const b of this.bones) {
      if (k > 1e-3) {
        b.to.quaternion.premultiply(_q.copy(NONE).slerp(b.off, k));
        if (b.low === 2) b.to.position.addScaledVector(this.hipsOff, k);
      }
      b.was.copy(b.to.quaternion);
      if (b.low === 2) this.hipsWas.copy(b.to.position);
    }
    this.made = true;
  }

  /**
   * What is its own over its movement: a knock going through it, a twitch, its head on whoever it is after, and an arm
   * put out after them as they come near.
   */
  private carry(dt: number, roused: number) {
    const a = this.a, t = a.clock + this.seed;
    const aimQ = _aimQ.setFromAxisAngle(UP, a.yaw), fwd = _fwd.set(0, 0, -1).applyQuaternion(aimQ), right = _right.set(1, 0, 0).applyQuaternion(aimQ);
    // (standing about, something goes through it every few seconds; after somebody, oftener and less of it)
    if ((this.twitch -= dt) <= 0) {
      this.twitch = roused > 0.5 ? 1 + Math.random() * 2.5 : 1.6 + Math.random() * 6;
      const k = roused > 0.5 ? 0.25 : 0.3 + Math.random() * 0.5, r = Math.random() * 6.28;
      this.fast[0] += Math.cos(r) * k * 2;
      this.fast[1] += Math.sin(r) * k * 3;
      this.fast[2] += (Math.random() - 0.5) * k * 7;
    }
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90);
      for (let i = 0; i < 3; i++) {
        this.fast[i] += (-190 * this.bent[i] - 13 * this.fast[i]) * h;
        this.bent[i] = THREE.MathUtils.clamp(this.bent[i] + this.fast[i] * h, -0.7, 0.7);
      }
    }
    this.sag *= Math.exp(-7 * dt);
    settle(a.root);
    const [b, o, y] = this.bent, neck = a.neck[0], head = a.neck[1];
    if (Math.abs(b) + Math.abs(o) + Math.abs(y) > 0.002)
      for (const [i, j] of a.spine.entries()) {
        const k = [0.2, 0.35, 0.45][i];
        a.lean(j, right, -b * k);
        a.lean(j, fwd, o * k);
        a.lean(j, UP, y * k * 0.7);
      }
    if (head && neck) {
      // (the head comes after the chest: thrown the other way first)
      if (Math.abs(b) + Math.abs(o) > 0.002) a.lean(neck, right, b * 0.5), a.lean(neck, fwd, -o * 0.4);
      this.lookK += (this.look - this.lookK) * (1 - Math.exp(-(this.look > this.lookK ? 9 : 3) * dt));
      this.gazeAt(dt, neck, head);
      if (o || y) a.lean(head, fwd, o * 0.9), a.lean(head, UP, y * 0.9);
    }
    this.hands(dt, t, roused, fwd, right, aimQ);
  }

  /** the head turned to what it has its eyes on: as far round as a neck goes, and the chest left to its movement */
  private gazeAt(dt: number, neck: THREE.Object3D, head: THREE.Object3D) {
    if (this.lookK < 0.01) return;
    const a = this.a;
    head.updateWorldMatrix(true, false);
    const at = _v.setFromMatrixPosition(head.matrixWorld), to = _w.copy(this.eyes).sub(at), flat = Math.hypot(to.x, to.z);
    const yaw = THREE.MathUtils.clamp(wrap(Math.atan2(-to.x, -to.z) - a.yaw), -1.25, 1.25), pitch = THREE.MathUtils.clamp(Math.atan2(to.y, Math.max(0.3, flat)), -0.6, 0.5);
    const e = this.gaze.lengthSq() ? 1 - Math.exp(-11 * dt) : 1;
    this.gaze.x += (yaw - this.gaze.x) * e;
    this.gaze.y += (pitch - this.gaze.y) * e;
    const w = a.yaw + this.gaze.x, c = Math.cos(this.gaze.y);
    _u.set(-Math.sin(w) * c, Math.sin(this.gaze.y), -Math.cos(w) * c);
    for (const [bone, share] of [[neck, 0.45], [head, 1]] as const) {
      head.updateWorldMatrix(true, false);
      const now = _w.copy(this.face).applyQuaternion(head.getWorldQuaternion(_q)).normalize();
      _q2.setFromUnitVectors(now, _u);
      const far = 2 * Math.acos(Math.min(1, Math.abs(_q2.w)));
      _q3.copy(NONE).slerp(_q2, Math.min(1, 1.3 / Math.max(far, 1e-3)) * share * this.lookK);
      bone.getWorldQuaternion(_q).premultiply(_q3);
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(_q3).invert().multiply(_q));
      bone.updateWorldMatrix(false, true);
    }
  }

  /** its hands: never fists, hooked once it is after somebody; and one put out at them as it comes up to them, the other after it */
  private hands(dt: number, t: number, roused: number, fwd: THREE.Vector3, right: THREE.Vector3, aimQ: THREE.Quaternion) {
    const a = this.a, head = a.neck[1];
    for (const r of [a.armR, a.armL]) r?.fingers.forEach((chain, f) => chain.forEach((b, j) => b.quaternion.copy(r.open[f][j])));
    const far = Math.hypot(this.eyes.x - a.root.position.x, this.eyes.z - a.root.position.z);
    const want = roused > 0.7 && this.look > 0.5 && !this.act ? 1 - ss(far, 1.8, 4.2) : 0;
    this.near += (want - this.near) * (1 - Math.exp(-(want > this.near ? 5 : 9) * dt));
    const lead = this.seed % 2 < 1 ? 1 : -1, hook = 0.42 + 0.25 * roused + Math.sin(t * 2.3) * 0.08;
    const from = head ? head.getWorldPosition(_head) : null;
    for (const sd of [1, -1] as const) {
      const r = sd > 0 ? a.armR : a.armL;
      if (!r) continue;
      const w = this.near * (sd === lead ? 0.85 : 0.4);
      if (w < 0.02 || !from) {
        a.curl(r, [hook, hook + 0.08, hook + 0.14, hook + 0.2], r.hand.getWorldQuaternion(_q));
        continue;
      }
      settle(a.root);
      const reach = sd === lead ? 0.56 : 0.4, grope = Math.sin(t * 5.3 + sd * 1.7) * 0.05, rise = Math.sin(t * 3.7 + sd) * 0.05;
      _to.copy(from).addScaledVector(fwd, reach + grope).addScaledVector(UP, (sd === lead ? -0.12 : -0.32) + rise).addScaledVector(right, sd * (0.16 + 0.03 * Math.sin(t * 2.9)));
      _f.set(0, 0, 0).addScaledVector(fwd, 1).addScaledVector(UP, 0.05 - grope * 3).addScaledVector(right, -sd * 0.12);
      _n.set(0, 0, 0).addScaledVector(fwd, -0.35).addScaledVector(UP, -1).addScaledVector(right, -sd * 0.2);
      const h = (hook + 0.12) / w;
      a.reach(r, _to, _f, _n, [h, h * 1.1, h * 1.2, h * 1.3], aimQ, w);
    }
  }

  /** on its feet: the height its movement has it at brought to its own legs, and each foot that is down held where it is down */
  private stand(dt: number, pos: THREE.Vector3, velocity: THREE.Vector3) {
    const a = this.a, pelvis = a.joints.pelvis, off = pos.distanceToSquared(Avatar.eye), down = this.act?.name === 'zTrip';
    if (!pelvis) return;
    // (at a run as high as its lowest step has it, and held there: let down at every step, or to the middle of them, it
    // never left the ground nor came down on it, and its feet were pushed along it on their way forward)
    if (!down) a.plant(dt, 14, this.gait === 'run' && this.legs < 0.5 ? this.low : undefined);
    if (this.sag > 0.002) {
      pelvis.position.add(_v.set(0, -this.sag / (pelvis.parent!.getWorldScale(_w).y || 1), 0).applyQuaternion(pelvis.parent!.getWorldQuaternion(_q).invert()));
      pelvis.updateWorldMatrix(false, false);
    }
    const feet = a.feet, G = Avatar.ground, v = a.speed;
    this.footfall = 0;
    if (feet && off < 3600) {
      settle(a.root);
      feet.step(a.legs, pelvis, {
        dt, pos, speed: v, yaw: a.yaw, over: 0, toes: 0, ease: 0, backX: 0, backZ: 0, hold: !down && this.act?.name !== 'zEat' && off < 45 * 45,
        way: v > 0.05 ? _way.set(velocity.x, 0, velocity.z).normalize() : _way.set(0, 0, 0),
        warp: v > 0.3 ? 1 + (this.warp - 1) * (1 - this.legs) : 1,
        ground: G && Math.abs(G(pos.x, pos.z) - pos.y) < 0.15 ? G : null,
      });
      // (a foot come down: heard, see Infected.update)
      for (const [i, L] of a.legs.entries()) {
        if (!L.pad) continue;
        L.foot.updateWorldMatrix(true, false);
        const y = _v.copy(L.pad).applyMatrix4(L.foot.matrixWorld).y - pos.y;
        if (this.up[i] && y < 0.035) (this.up[i] = false), v > 0.4 && (this.footfall = Math.min(1, 0.25 + v * 0.2));
        else if (y > 0.075) this.up[i] = true;
      }
    }
  }

  private falling(dt: number) {
    const name = this.fall!, D = HUSK[name].dur;
    // (what threw it back throws it at once; the rest go at the pace they were captured at)
    this.fallT = this.laid ? D : Math.min(D, this.fallT + dt * (this.killed?.hard ? 1.1 : 1));
    this.show(name, this.fallT);
    for (const b of this.bones) {
      b.to.quaternion.copy(b.from.quaternion);
      if (b.low === 2) b.to.position.copy(b.from.position);
    }
    this.settleOver(dt);
    // (as low as its feet were stood it stays until it is down)
    const a = this.a, pelvis = a.joints.pelvis;
    a.sunk *= Math.exp(-3 * dt);
    if (pelvis && Math.abs(a.sunk) > 0.001) {
      settle(a.root);
      pelvis.position.add(_v.set(0, -a.sunk / (pelvis.parent!.getWorldScale(_w).y || 1), 0).applyQuaternion(pelvis.parent!.getWorldQuaternion(_q).invert()));
    }
    settle(a.root);
    for (const r of [a.armR, a.armL]) if (r) {
      r.fingers.forEach((chain, f) => chain.forEach((b, j) => b.quaternion.copy(r.open[f][j])));
      a.curl(r, [0.35, 0.42, 0.5, 0.58], r.hand.getWorldQuaternion(_q));
    }
  }
}
