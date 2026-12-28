// How one of the infected this game moves gets about: what it stands on, a step into where there is room, and the way to
// somewhere by doors, stairs and the bunker's own. (Cut out of infected.ts on 2026-12-27: nothing in it was changed but
// the beating on a door, which is in fight.ts.)

import * as THREE from 'three';
import { physics, INFECTED_GROUPS } from '../../core/physics';
import { heightAt } from '../../world/worldgen';
import { INFECTED } from '../../sim/infected';
import { paceUp } from '../../sim/slopes';
import { waterAt, wading } from '../../sim/water';
import type { Infected } from '../infected';
import { turnTo } from './fight';

/** the infected do not swim: this deep (m) and no deeper, and whoever swims is out of their reach, as in DayZ */
const WADES = 1.05;

export const wayMethods = {
  /** how deep the water is over a spot of the bed (0: none, or it stands over the water, on boards) */
  depth(this: Infected, x: number, z: number, y: number): number {
    const world = this.host.world(), w = world.water && waterAt(world.water, x, z, (gx, gz) => heightAt(world.heights, gx, gz));
    return w ? Math.max(0, w.surface - y) : 0;
  },

  /** where the floor is at a spot, for something standing at `y` now (null: nothing to stand on within reach) */
  floor(this: Infected, x: number, z: number, y: number): number {
    const world = this.host.world(), ground = heightAt(world.heights, x, z);
    // (whatever a person's feet stand on: the slope laid over a flight of stairs is that and nothing else)
    const hit = physics.raycast({ x, y: y + 1.25, z }, { x: 0, y: -1, z: 0 }, 4.5, INFECTED_GROUPS, this.blocker);
    const f = hit ? y + 1.25 - hit.toi : -1e9;
    if (f > ground + 0.04) return f;
    // (a level under the first, or the mine: all of it is under the map's ground, and what is under the feet is the floor)
    if (hit && (y < ground - 1 || physics.dugOut?.(x, y + 1, z))) return f;
    // Nothing under it but the ground: over the bunker that is its lid, the ground as it is seen, for one that was up
    // on it (the bottom of the hole under the lid is five metres down: at a seam in the lid one fell through it).
    const top = heightAt(world.surface, x, z);
    return top > ground + 0.04 && y > top - 0.6 ? top : ground;
  },

  /** go there if there is room to stand, up no more than a step */
  tryAt(this: Infected, x: number, z: number): boolean {
    // (not into another of them: they go round each other, and wait their turn at a door)
    if (this.horde.crowded(this, x, z)) return false;
    const y = this.floor(x, z, this.pos.y);
    if (y - this.pos.y > 0.6) return false;
    // (out of deep water it may always come)
    const deep = this.depth(x, z, y);
    if (deep > WADES && deep >= this.depth(this.pos.x, this.pos.z, this.pos.y)) return false;
    if (physics.world.intersectionWithShape({ x, y: Math.max(y, this.pos.y - 0.3) + 1.02, z }, { x: 0, y: 0, z: 0, w: 1 }, this.shape, undefined, INFECTED_GROUPS, undefined, this.body, physics.through(x, z, y + 1)) !== null) return false;
    this.pos.x = x;
    this.pos.z = z;
    // (down a drop it falls, it is not set down)
    this.pos.y = y < this.pos.y - 0.4 ? this.pos.y : y;
    this.fallTo = y;
    return true;
  },

  /**
   * Toward a point, by the doors if a wall is in the way: when the point is in a building
   * and it is not (or the other way about, or they are in two), it goes up to a door of that
   * building on its own side, square on, and straight through. A door that is shut it beats
   * on, which everything near can hear. False when it could not move.
   */
  goTo(this: Infected, at: THREE.Vector3, speed: number, dt: number): boolean {
    // In the bunker, or on the way into it or out of it: by its doorways, one after another (see bunkerWays).
    const leg = this.horde.bunkerLeg(this.pos, at);
    if (leg) {
      if (!leg.shut) return this.walk(leg.x, leg.z, speed, dt);
      // its door is shut, and it is at it: it beats on the steel, which everything near can hear
      this.yaw = turnTo(this.yaw, Math.atan2(-(leg.dx - this.pos.x), -(leg.dz - this.pos.z)), dt * 5);
      this.pound(dt, { x: leg.dx, y: this.pos.y + 1.2, z: leg.dz }, 'metal');
      return true;
    }
    // (Under the ground there are no buildings: a plot is only a place on the map, and one over Level 1's west hall drew them off to its door, up on the surface.)
    if (this.horde.below(this.pos)) return this.walk(at.x, at.z, speed, dt);
    const there = this.horde.plotAt(at.x, at.z), here = this.horde.plotAt(this.pos.x, this.pos.z);
    // On another floor of the building it is in: by the stairs, to their near end and then along them.
    // (And upstairs with somewhere to be that is not in this building at all: down them first.)
    const dy = (here === there ? at.y : heightAt(this.host.world().heights, this.pos.x, this.pos.z)) - this.pos.y;
    const other = !!here && Math.abs(dy) > 1.5 && (here === there || dy < 0);
    if (other && !this.onSteps && (!this.steps || this.steps.plot !== here || this.stepsUp !== dy > 0)) {
      const f = this.horde.flight(here, this.pos, dy > 0);
      // the way by it: to its near end, along it, and (at the top) clear of the well it comes up through
      this.steps = f && { plot: f.plot, way: dy > 0 ? [f.foot, f.head, f.off] : [f.off, f.head, f.foot] };
      this.stepsUp = dy > 0;
      this.stepsAt = 0;
    }
    // (once on a flight it goes to the end of it: half way up, whoever it is after is no longer "a floor away")
    if (!other && !this.onSteps) this.steps = null;
    const s = this.steps;
    if (s) {
      const to = s.way[this.stepsAt];
      if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 0.5 && Math.abs(to.y - this.pos.y) < 1) {
        this.stepsAt++;
        this.onSteps = this.stepsAt < s.way.length;
        if (!this.onSteps) this.steps = null;
        return true;
      }
      return this.walk(to.x, to.z, speed, dt);
    }
    this.onSteps = false;
    if (there === here) this.way = null;
    else {
      const plot = (there ?? here)!;
      this.wayT += dt;
      if (!this.way || this.way.plot !== plot || (this.wayStage === 0 && this.wayT > 5)) {
        this.way = this.horde.doorway(plot, this.pos, at);
        this.wayStage = 0;
        this.wayT = 0;
        if (this.way) this.waySide = Math.sign((this.pos.x - this.way.mid.x) * this.way.n.x + (this.pos.z - this.way.mid.z) * this.way.n.z) || 1;
      }
    }
    const w = this.way;
    if (!w) return this.walk(at.x, at.z, speed, dt);
    const k = this.wayStage === 0 ? 1.15 : -1.25;
    const tx = w.mid.x + w.n.x * this.waySide * k, tz = w.mid.z + w.n.z * this.waySide * k;
    const left = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    if (this.wayStage === 0 && left < 0.45) {
      if (w.door.open) this.wayStage = 1;
      else {
        this.yaw = turnTo(this.yaw, Math.atan2(w.n.x * this.waySide, w.n.z * this.waySide), dt * 5);
        this.pound(dt, w.mid, 'wood');
      }
      return true;
    }
    if (this.wayStage === 1 && left < 0.5) {
      this.way = null;
      return true;
    }
    return this.walk(tx, tz, speed, dt);
  },

  /** a step toward a point at a speed; false when it could not move at all */
  walk(this: Infected, tx: number, tz: number, speed: number, dt: number): boolean {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const want = Math.atan2(-dx, -dz);
    this.yaw = turnTo(this.yaw, want, dt * (speed > 3 ? 7 : 3.2));
    // Steep open ground slows it as it slows anybody, by the same figures (src/sim/slopes.ts), and by as much
    // less than a survivor's pace as its own is less on the level. So nobody loses one by taking to a bank it
    // would walk straight up, and nobody is run down by one on a face they could only scramble up themselves.
    const ground = heightAt(this.host.world().heights, this.pos.x, this.pos.z);
    // (Not under the ground: where the slope of the bunker's pit passes the height of a hall's floor it took that for a face to climb, and crawled.)
    if (Math.abs(this.pos.y - ground) < 0.4 && !this.horde.below(this.pos)) {
      const rise = heightAt(this.host.world().heights, this.pos.x + dx / d, this.pos.z + dz / d) - ground, most = paceUp(rise);
      // (a pace along the way up, as a survivor's is: over the ground it is that much less)
      if (most < Infinity) speed = Math.min(speed, (most * (INFECTED.chase / 4)) / Math.hypot(1, rise));
    }
    speed *= wading(this.depth(this.pos.x, this.pos.z, this.pos.y));
    // (it gathers pace over the first second and a bit: from standing to a run is not one step)
    this.stepped = true;
    this.gait += THREE.MathUtils.clamp(speed - this.gait, -8 * dt, 3.2 * dt);
    // (it goes the way it faces, not sideways: it has to come round first, and it does not overshoot)
    const off = Math.abs(Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)));
    const step = Math.min(d, this.gait * dt * Math.max(0.15, 1 - off / 1.6));
    this.sideT -= dt;
    const dirs = this.sideT > 0 ? [this.side * 1.0, 0, this.side * 1.7, -this.side * 1.0, this.side * 2.4] : [0, this.side * 0.95, -this.side * 0.95, this.side * 1.7, -this.side * 1.7];
    for (const a of dirs) {
      const h = this.yaw + a;
      if (!this.tryAt(this.pos.x - Math.sin(h) * step, this.pos.z - Math.cos(h) * step)) continue;
      if (a !== 0 && this.sideT <= 0) {
        // round an obstacle: keep to the side that worked for a moment, or it dithers in front of it
        this.side = Math.sign(a) || this.side;
        this.sideT = 0.7;
      }
      this.stuckT = 0;
      return true;
    }
    this.stuckT += dt;
    if (this.stuckT > 0.8) {
      this.side = -this.side;
      this.sideT = 0;
      this.stuckT = 0.3;
    }
    return false;
  },
};
