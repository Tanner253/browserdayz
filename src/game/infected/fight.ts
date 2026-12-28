// How one of the infected that this game moves comes at somebody: the start as it knows them, the run at them, which
// blow and when, and what stops it. (The owner, 2026-12-27: "their hitting animations are low quality and delayed it
// feels lioke sometimes".) A blow is begun on the run, as far off as it can be carried in from by the time it lands,
// and lands on whoever is in front of the hand at that moment and nobody else: src/sim/infected-blows.ts has the
// figures, src/game/avatar/husk.ts the body that goes with them.

import * as THREE from 'three';
import { audio } from '../../core/audio';
import { INFECTED, I_ALERT, I_ATTACK, I_CHASE, P_POUND, P_TRIP } from '../../sim/infected';
import { BLOWS, BLOW_AT, blowOf, lands, nextBlow, pickBlow } from '../../sim/infected-blows';
import type { Infected, Person } from '../infected';
import type { HitZone } from '../weapons';

export const turnTo = (a: number, b: number, max: number) => a + THREE.MathUtils.clamp(wrap(b - a), -max, max);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** what it beats on a door with, one after another */
const DOOR = ['zClub', 'zCuffR', 'zClub', 'zCuffL'].map(blowOf);

export const fightMethods = {
  /** it has just known of somebody: a start, turned to them, and a scream, before it comes (none of it for one already on the move, or upon them) */
  wake(this: Infected, d: number) {
    this.wakeT = d < 4 ? 0.12 : (d < 10 ? 0.45 : 0.85) * (this.mode === I_ALERT ? 0.5 : 1);
  },

  chase(this: Infected, dt: number, now: number, quarry: Person | null) {
    const I = INFECTED, seen = now - this.seenAt;
    const at = quarry?.alive && seen < 900 ? quarry.pos : this.lastSeen;
    const dx = at.x - this.pos.x, dz = at.z - this.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz);
    if (this.wakeT > 0) {
      this.wakeT -= dt;
      this.yaw = turnTo(this.yaw, to, dt * 5.5);
      return;
    }
    const by = quarry?.alive && seen < 500 && Math.abs(quarry.pos.y - this.pos.y) < 1.4;
    // (upon them, and seeing them, it goes round them to a place of its own at arm's length: `roundSpot`)
    const spot = by && d < 2.5 ? this.horde.roundOf(this, quarry.pos) : null;
    const off = spot ? Math.hypot(spot[0] - this.pos.x, spot[1] - this.pos.z) : 0;
    // (it strikes what it can see: not through a wall it happens to be standing against)
    if (by && !(quarry.seated && quarry.speed > 2.5) && d < 2.8) {
      if (now >= this.strikeAt && Math.abs(wrap(to - this.yaw)) < 0.7) {
        const of = this.avatar.husk!.blows;
        // (which it means to throw is settled on the way: whichever reaches furthest was thrown every time, the first it came within reach for)
        if (this.next < 0) this.next = nextBlow(of, this.lastBlow, Math.random);
        const b = BLOWS[this.next];
        if (d <= b.far) {
          const k = d >= b.near && (!b.run || this.gait > 2.3) ? this.next : pickBlow(of, d, this.gait, this.lastBlow, Math.random);
          if (k >= 0) return this.throwBlow(k, now);
        }
      }
      if (d < 1.45) {
        // between one blow and the next it does not stand like a post: it keeps its face to them, and keeps at them
        if (spot && off > 0.15) this.walk(spot[0], spot[1], I.wander, dt);
        else if (!spot && d > 1.0) this.walk(quarry.pos.x, quarry.pos.z, I.wander, dt);
        this.yaw = turnTo(this.yaw, to, dt * 5);
        return;
      }
    }
    // (its run is no even one: it loses ground as it stumbles, and makes it up after)
    const pace = I.chase * 1.05 * (1 - 0.34 * (this.drawn ? this.avatar.husk!.stumble : 0));
    if (spot && now < this.strikeAt) {
      if (off > 0.15) this.walk(spot[0], spot[1], pace, dt);
    } else if (d > 0.4) this.goTo(at, pace, dt);
  },

  /** the arm goes back: from here to its landing is the blow's own time, and everybody is told at once */
  throwBlow(this: Infected, k: number, now: number) {
    this.mode = I_ATTACK;
    this.blow = this.lastBlow = k;
    this.part = k + 1;
    this.next = -1;
    this.strikeT = 0;
    this.strikeAt = now + INFECTED.swing * 1000;
    this.struck = false;
    this.way = null;
    this.avatar.claw(k);
    audio.infected('attack', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    this.dirty = this.urgent = true;
  },

  strike(this: Infected, dt: number, quarry: Person | null) {
    const B = BLOWS[this.blow];
    if (!B) return this.leave();
    const dx = quarry ? quarry.pos.x - this.pos.x : 0, dz = quarry ? quarry.pos.z - this.pos.z : 0, d = quarry ? Math.hypot(dx, dz) : 0, left = B.windup - this.strikeT;
    if (quarry) {
      // (it comes round with them while the arm goes back, and hardly any more once it is on its way: a step aside then is a step out of it)
      this.yaw = turnTo(this.yaw, Math.atan2(-dx, -dz), dt * (left > B.windup * 0.35 ? 6 : 1.4));
      // It is carried in to where its hand will meet them as the blow lands, on the pace it had; past that it only runs down.
      const want = left > 0 && d > BLOW_AT ? Math.min(B.lunge, (d - BLOW_AT) / Math.max(0.08, left)) : 0;
      this.gait += THREE.MathUtils.clamp(want - this.gait, -7 * dt, 14 * dt);
      this.stepped = true;
      if (this.gait > 0.05 && d > 0.75) this.tryAt(this.pos.x - Math.sin(this.yaw) * this.gait * dt, this.pos.z - Math.cos(this.yaw) * this.gait * dt);
    }
    this.strikeT += dt;
    if (!this.struck && this.strikeT >= B.windup) {
      this.struck = true;
      // it lands on whoever is still in front of it when it comes down
      if (quarry?.alive && Math.abs(quarry.pos.y - this.pos.y) < 1.6 && lands(dx, dz, this.yaw)) this.horde.strike(this, quarry);
    }
    // (it is after them again once it has its balance, sooner if they are getting away: when it may strike next is another matter)
    if (this.strikeT >= B.dur || (this.struck && this.strikeT > B.windup + 0.4 && d > 1.8)) this.leave();
  },

  /** done with a blow, or stopped in it */
  leave(this: Infected) {
    this.mode = I_CHASE;
    this.part = 0;
    this.blow = -1;
    this.dirty = true;
  },

  /** at a door that is shut: it beats on it, which everything near can hear (`at` the middle of it) */
  pound(this: Infected, dt: number, at: { x: number; y: number; z: number }, what: 'wood' | 'metal') {
    if ((this.poundT -= dt) > 0) return;
    this.poundT = 1.5 + Math.random() * 0.8;
    this.pounding = { x: at.x, y: at.y, z: at.z, what };
    this.avatar.claw(DOOR[this.pounds++ % DOOR.length]);
    this.part = P_POUND;
    this.partT = 0.4;
    this.dirty = true;
  },

  /**
   * Struck by something going `x, z` in the world, so hard (1 a rifle's round): shoved back by it, and in the legs at a
   * run brought down on its hands. (Only by the game that moves it: where it is, is that game's to say.)
   */
  knock(this: Infected, x: number, z: number, how: number, zone: HitZone, now: number) {
    if (this.dead || !this.mine || !this.ready) return;
    const k = 1.7 * how * this.avatar.husk!.gives;
    this.shove.x += x * k;
    this.shove.z += z * k;
    const v = Math.hypot(this.shove.x, this.shove.z);
    if (v > 3.2) (this.shove.x *= 3.2 / v), (this.shove.z *= 3.2 / v);
    this.gait *= 1 - Math.min(0.5, 0.3 * how);
    if (zone !== 'legs' || this.gait < 1.2 || now - this.trippedAt < INFECTED.tripAgain * 1000 || (this.mode === I_ATTACK && this.struck)) return;
    this.trippedAt = now;
    this.stopT = this.partT = INFECTED.trip;
    this.mode = this.mode === I_ATTACK ? I_CHASE : this.mode;
    this.blow = -1;
    this.part = P_TRIP;
    // (it goes down the way it was going, on the pace it had)
    this.gait = Math.max(this.gait, 2.4);
    this.dirty = this.urgent = true;
  },

  /** what it has been given to go on with, whatever it is at: a shove running out, a stumble's last strides */
  carried(this: Infected, dt: number) {
    if (this.partT > 0 && (this.partT -= dt) <= 0 && this.mode !== I_ATTACK) (this.part = 0), (this.dirty = true);
    const s = this.shove;
    if (Math.abs(s.x) + Math.abs(s.z) > 0.05) {
      this.tryAt(this.pos.x + s.x * dt, this.pos.z + s.z * dt);
      const k = Math.exp(-9 * dt);
      s.x *= k;
      s.z *= k;
    }
    if (this.part !== P_TRIP) return;
    this.gait = Math.max(0, this.gait - 3.2 * dt);
    this.stepped = true;
    if (this.gait > 0.05) this.tryAt(this.pos.x - Math.sin(this.yaw) * this.gait * dt, this.pos.z - Math.cos(this.yaw) * this.gait * dt);
  },
};
