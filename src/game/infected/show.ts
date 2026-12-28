// What is seen and heard of one of the infected, in every game alike, from what each is told of it (its mode and what it
// is at: `modeOf`, `partOf`): who it has its eyes on, its scream as it knows them, its blows and what they land on, its
// steps, and where it is between one report of it and the next.

import * as THREE from 'three';
import { audio } from '../../core/audio';
import { physics, SOLID_GROUPS, type Surface } from '../../core/physics';
import { I_ALERT, I_ATTACK, I_CHASE, I_WANDER, P_POUND, P_TRIP, modeOf, partOf, type IState } from '../../sim/infected';
import { BLOWS, lands } from '../../sim/infected-blows';
import type { Infected } from '../infected';

/**
 * How far in the past one moved by another game is drawn, milliseconds. (Its owner reports every 125 to 150: at 150
 * there was 17 to spare, and any report later than that left it standing for a frame and then hopping on.) In a blow it
 * is reported twice as often, and drawn as near to now as that lets it be: the arm and whoever it hurts are then
 * seen together.
 */
const BEHIND = 210, BEHIND_STRIKING = 95;

const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export const showMethods = {
  /** where its owner says it is */
  push(this: Infected, s: IState, now: number) {
    // (where it is, for when its body is to be made)
    if (!this.ready) this.pos.set(s[0], s[1], s[2]);
    this.snaps.push({ t: now, s });
    if (this.snaps.length > 16) this.snaps.shift();
    // (a blow, or a fall on its hands, is begun as the word of it comes, not when the place it was said from is come to)
    if (this.ready && !this.dead) this.isAt(modeOf(s[4]), partOf(s[4]));
  },

  /** its owner says it is at this now */
  isAt(this: Infected, mode: number, part: number) {
    if (part === this.heardPart && (mode === I_ATTACK) === (this.mode === I_ATTACK)) return;
    this.heardPart = part;
    if (mode === I_ATTACK) {
      this.blow = part - 1;
      this.mode = mode;
      this.avatar.claw(this.blow);
      audio.infected('attack', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    } else if (part === P_POUND) this.avatar.claw(this.pounds++ % 2 ? 2 : 4);
    this.part = part;
  },

  /** moved by another game: put where it was a moment ago, by what that game has said */
  follow(this: Infected, dt: number, now: number, eye: THREE.Vector3) {
    if (!this.snaps.length) return;
    const last = this.snaps[this.snaps.length - 1], striking = modeOf(last.s[4]) === I_ATTACK;
    this.behind += THREE.MathUtils.clamp((striking ? BEHIND_STRIKING : BEHIND) - this.behind, -420 * dt, 120 * dt);
    const t = now - this.behind;
    let a = this.snaps[0], b = last;
    for (let k = this.snaps.length - 1; k > 0; k--) {
      if (this.snaps[k - 1].t <= t) {
        a = this.snaps[k - 1];
        b = this.snaps[k];
        break;
      }
    }
    const u = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
    const x = a.s[0] + (b.s[0] - a.s[0]) * u, z = a.s[2] + (b.s[2] - a.s[2]) * u;
    // (just let go of by this game: where the next one has it is a stride off, and it is brought over, not set down)
    if (this.handed) {
      this.handed = false;
      this.ease.set(this.pos.x - x, 0, this.pos.z - z).clampLength(0, 1.5);
    }
    this.pos.set(x, a.s[1] + (b.s[1] - a.s[1]) * u, z);
    this.yaw = lerpAngle(a.s[3], b.s[3], u);
    // (what it is at is drawn as it is heard of, `isAt`; whom it is after, and its waking to them, with its place)
    const mode = striking ? I_ATTACK : modeOf(b.s[4]);
    if (mode !== this.mode && !(modeOf(b.s[4]) === I_ATTACK && !striking)) {
      if (mode === I_CHASE && this.mode < I_CHASE) audio.infected('alert', this.pos, this.pos.distanceTo(eye), this.i);
      this.mode = mode;
    }
    this.after = b.s[5];
  },

  /** before it is posed: what it has its eyes on, and what it does of its own besides going and striking */
  minded(this: Infected, dt: number) {
    const husk = this.avatar.husk!, was = this.wasMode, still = Math.hypot(this.vel.x, this.vel.z) < 0.25;
    this.wasMode = this.mode;
    // --- its eyes: on whoever it is after; on the way a noise came from; else, now and then, on nothing anybody else can see
    const prey = this.mode >= I_CHASE && this.after ? this.horde.person(this.after) : null;
    if (prey) {
      husk.eyes.set(prey.pos.x, prey.pos.y + (prey.crouched ? 0.9 : 1.5), prey.pos.z);
      husk.look = 1;
    } else if (this.mode >= I_ALERT) {
      if (this.mine) husk.eyes.set(this.goal.x, this.goal.y + 1.4, this.goal.z);
      else husk.eyes.set(this.pos.x - Math.sin(this.yaw) * 8, this.pos.y + 1.4, this.pos.z - Math.cos(this.yaw) * 8);
      husk.look = 0.85;
    } else if ((this.glanceT -= dt) <= 0) {
      const looking = husk.look > 0;
      this.glanceT = looking ? 3 + Math.random() * 9 : 0.8 + Math.random() * 1.6;
      const a = this.yaw + (Math.random() - 0.5) * 2.4;
      husk.eyes.set(this.pos.x - Math.sin(a) * 6, this.pos.y + 0.6 + Math.random() * 2, this.pos.z - Math.cos(a) * 6);
      husk.look = looking ? 0 : 0.7;
    }
    // --- down on its hands
    if (this.part !== this.shownPart) {
      this.shownPart = this.part;
      if (this.part === P_TRIP) {
        husk.perform('zTrip', { over: 0.14, leave: 0.4 });
        audio.infected('hurt', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
      }
    }
    // --- the scream: from its first breath, standing if it stands, over its first strides if it runs
    if (this.mode === I_CHASE && was < I_CHASE && this.part !== P_TRIP) {
      const far = prey ? prey.pos.distanceTo(this.pos) : 9;
      if (far > 4) husk.perform('zScream', { from: 0.35, to: far > 10 ? 2.3 : 1.7, legs: 'go', over: 0.16, leave: 0.4 });
      else husk.start();
    } else if (this.mode === I_ALERT && was < I_ALERT) husk.start();
    else if (this.mode <= I_WANDER && !husk.doing) {
      // a body lying within reach: it goes down on it (looked for twice a second)
      if ((this.lookT -= dt) <= 0) {
        this.lookT = 0.5;
        if (still && this.besideBody()) husk.perform('zEat', { loop: true, over: 0.6, leave: 0.5 });
      }
      if (!husk.doing && still && (this.painT -= dt) <= 0) {
        this.painT = 15 + Math.random() * 35;
        husk.perform('zPain', { from: 0.3, to: 2.6, legs: 0.4, over: 0.35, leave: 0.45 });
      }
    }
    if (husk.doing === 'zEat' && (this.mode > I_WANDER || !still)) husk.drop();
  },

  /** once it is posed: its blow landing, its feet, its breath */
  heard(this: Infected, dt: number, eye: THREE.Vector3) {
    const husk = this.avatar.husk!, d = this.pos.distanceTo(eye), [k, t] = husk.striking;
    if (k >= 0 && d < 45) {
      const B = BLOWS[k], was = this.blowT;
      if (was < B.windup - 0.1 && t >= B.windup - 0.1) audio.whoosh(B.like === 'club' || B.like === 'tackle' ? 0.6 : 0.25, this.pos);
      if (was < B.windup && t >= B.windup) this.landed();
    }
    this.blowT = k >= 0 ? t : -1;
    if (husk.footfall && this.mode >= I_ALERT && d < 26) {
      const hit = physics.raycast({ x: this.pos.x, y: this.pos.y + 0.4, z: this.pos.z }, { x: 0, y: -1, z: 0 }, 1, SOLID_GROUPS);
      audio.footstep((hit?.tag?.surface ?? 'grass') as Surface, Math.hypot(this.vel.x, this.vel.z) * (1 + husk.footfall * 0.3), this.pos);
    }
    // the noises they make when nothing is happening: only the near ones, and not all at once
    if ((this.groanT -= dt) <= 0) {
      const after = this.mode >= I_CHASE;
      this.groanT = after ? 2.5 + Math.random() * 5 : 7 + Math.random() * 16;
      if (d < 45 && husk.striking[0] < 0) audio.infected(after ? 'growl' : 'groan', this.pos, d, this.i);
    }
  },

  /** its hand is as far out as it goes: on a door, or on somebody else (this game's own player is told by `Horde.strike`, or by the server) */
  landed(this: Infected) {
    const p = this.pounding;
    if (p) {
      this.pounding = null;
      const at = new THREE.Vector3(p.x, p.y, p.z);
      return audio.impact(p.what, at, at.distanceTo(this.horde.eye));
    }
    if (this.mode < I_CHASE) return;
    if (this.part === P_POUND) return audio.impact('wood', this.pos, this.pos.distanceTo(this.horde.eye));
    const on = this.after ? this.horde.person(this.after) : null;
    if (!on?.alive || on.id === this.horde.host.me().id || !lands(on.pos.x - this.pos.x, on.pos.z - this.pos.z, this.yaw, 1.9)) return;
    audio.blow(true, on.pos, on.pos.distanceTo(this.horde.eye));
  },

  /** whether a body lies within reach of it: one of its own kind, or a player's */
  besideBody(this: Infected) {
    for (const b of this.horde.all.values()) if (b !== this && b.dead && b.pos.distanceToSquared(this.pos) < 1.6 * 1.6) return true;
    for (const p of this.host.others()) if (!p.alive && p.pos.distanceToSquared(this.pos) < 1.6 * 1.6) return true;
    return false;
  },

  /**
   * Killed at a run it goes on the way it was going, and a hard blow carries it: where it lies is worked out at once, a
   * stride on at most and never into a wall or off an edge, and it is brought there as it falls.
   */
  thrown(this: Infected, x: number, z: number, how: number) {
    const gives = this.avatar.husk?.gives ?? 1, ox = this.pos.x, oz = this.pos.z, y = this.pos.y;
    let vx = this.vel.x * 0.24 + x * how * 0.2 * gives, vz = this.vel.z * 0.24 + z * how * 0.2 * gives;
    const v = Math.hypot(vx, vz), most = 0.75;
    if (v > most) (vx *= most / v), (vz *= most / v);
    if (v > 0.06)
      for (let k = 0; k < 4; k++) {
        const px = this.pos.x, pz = this.pos.z;
        if (!this.tryAt(px + vx / 4, pz + vz / 4)) break;
        if (this.fallTo < y - 0.35) {
          (this.pos.x = px), (this.pos.z = pz);
          break;
        }
      }
    this.fallTo = Math.min(this.pos.y, this.floor(this.pos.x, this.pos.z, this.pos.y));
    this.ease.x += ox - this.pos.x;
    this.ease.z += oz - this.pos.z;
  },
};
