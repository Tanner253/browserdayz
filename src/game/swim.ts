// Swimming (2026-12-28; the owner, of the lake: "need to polish fishing and swimming and drowing"). Deep water was an
// edge that stopped a walker dead. Now, as in DayZ: past the chest the feet leave the bed and the body floats, its head
// out; a slow stroke, a quicker one with Shift for as long as the breath lasts; the hands are at it, and what was in
// them is put away; a river carries whoever is in it. What is carried is what drowns people: it takes breath with every
// stroke, and past a point even to stay up, and whoever has none left goes under until some is back. Space pulls the
// body out onto a jetty or a bank. The figures are src/sim/water.ts's (SWIM).

import * as THREE from 'three';
import { audio } from '../core/audio';
import { PLAYER_GROUPS, SHOT_GROUPS, physics } from '../core/physics';
import type { MoveInput } from '../core/input';
import type { Player } from './player';
import { SWIM, WADE, strokeCost } from '../sim/water';
import { paceOf } from '../sim/load';

const _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Swimming {
  on = false;
  /** seconds the head has been under, and since the last hurt of it */
  under = 0;
  private hurt = 0;
  /** how far below where it floats the body has gone, for want of breath (m) */
  private sunk = 0;
  /** where in its stroke it is, in strokes, and the clock the water moves by */
  private stroke = 0;
  private t = 0;
  /** being pulled out: from where, to where, how far through */
  private haul: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  /** begun or ended; gone under for want of breath, or up again */
  onChange: (on: boolean) => void = () => {};
  onUnder: (under: boolean) => void = () => {};
  /** the hands have come down on the water, there */
  onStroke: (x: number, y: number, z: number, hard: number) => void = () => {};

  constructor(private p: Player) {}

  /** set down somewhere else, or dead */
  end() {
    if (this.on) {
      this.on = false;
      this.p.kcc?.enableSnapToGround(0.45);
      this.onChange(false);
    }
    this.haul = null;
    // (whoever drowned, or was moved with their head under, kept the water over their eyes until they next went under)
    if (this.under > 0.4) this.onUnder(false);
    this.under = this.hurt = this.sunk = 0;
  }

  /** A step of the simulation in the water: false when the body is not swimming, and walks as it always has. */
  step(h: number, input: MoveInput): boolean {
    const p = this.p, w = p.water(p.pos.x, p.pos.z), hang = w ? w.surface - p.pos.y : 0;
    // (the head under, however it got there: a body lying down in the shallows drowns as well)
    this.breathe(h, !!w && p.pos.y + p.eye < w.surface - 0.03);
    if (p.dead) return this.on;
    if (this.haul) return this.pulled(h);
    const on = !!w && w.depth > SWIM.stands && hang > (this.on ? SWIM.stands : WADE.deep);
    if (on !== this.on) {
      if (!on) this.end();
      else {
        if (p.prone) p.setProne(false);
        if (p.crouched) p.setCrouch(false);
        this.on = true;
        // (snapped to the ground, it was pulled down to a bed just under its feet with every step)
        p.kcc.disableSnapToGround();
        this.onChange(true);
      }
    }
    if (!on || !w) return false;
    this.t += h;
    const v = p.vitals, fwd = (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0), str = (input.held('KeyD') ? 1 : 0) - (input.held('KeyA') ? 1 : 0), going = !!(fwd || str);
    if (input.pressedFixed('Space') && this.reach(w.surface)) return true;
    p.catchBreath();
    const fast = input.held('ShiftLeft') && fwd > 0 && !p.outOfBreath && !p.faint;
    let pace = (fast ? SWIM.fast : SWIM.pace) * paceOf(p.weightKg) * (fwd > 0 ? 1 : 0.7) * (v.health < 30 ? 0.8 : 1) * (v.broken ? 0.8 : 1);
    if (p.outOfBreath) pace *= 0.55;
    // (it goes by strokes: on with each, and a little less between)
    this.stroke += h * (going ? (fast ? 0.95 : 0.62) : 0.4);
    pace *= 1 + 0.24 * Math.sin(this.stroke * Math.PI * 2);
    _w.set(str, 0, -fwd);
    if (going) _w.normalize().applyAxisAngle(UP, p.yaw).multiplyScalar(pace);
    _w.x += w.flow[0] * w.flow[2] * SWIM.carried;
    _w.z += w.flow[1] * w.flow[2] * SWIM.carried;
    const k = 1 - Math.exp(-2.6 * h);
    p.vel.x += (_w.x - p.vel.x) * k;
    p.vel.z += (_w.z - p.vel.z) * k;
    // up to where it floats, or down for want of breath; and whoever jumped in goes down first
    this.sunk += THREE.MathUtils.clamp((p.outOfBreath ? SWIM.sinks : 0) - this.sunk, -0.5 * h, 0.22 * h);
    const float = w.surface - SWIM.hang - this.sunk + 0.022 * Math.sin(this.t * 1.8) + (going ? 0.02 * Math.sin(this.stroke * Math.PI * 2) : 0);
    p.vel.y += (THREE.MathUtils.clamp((float - p.pos.y) * 4, -1.2, 1.7) - p.vel.y) * (1 - Math.exp(-(p.vel.y < -2 ? 5 : 8) * h));

    const at = p.body.translation(), want = { x: p.vel.x * h, y: p.vel.y * h, z: p.vel.z * h };
    p.kcc.computeColliderMovement(p.collider, want, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, PLAYER_GROUPS, physics.through(at.x, at.z, at.y));
    const mv = p.kcc.computedMovement(), hs = Math.hypot(mv.x, mv.z) / h;
    p.floated({ x: at.x + mv.x, y: at.y + mv.y, z: at.z + mv.z }, hs, h, w.surface - p.pos.y);

    // breath: every stroke takes it, and what is carried takes more; still, with little on, it comes back
    p.spendBreath(strokeCost(p.weightKg, going, fast), h);
    const was = this.stroke - h * (going ? (fast ? 0.95 : 0.62) : 0.4);
    if (Math.floor(was) !== Math.floor(this.stroke)) {
      audio.footstep('water', going ? (fast ? 3.4 : 2) : 0.8, undefined, p.weightKg);
      if (going) this.onStroke(p.pos.x - Math.sin(p.yaw) * 0.95, w.surface, p.pos.z - Math.cos(p.yaw) * 0.95, fast ? 1 : 0.5);
    }
    return true;
  }

  /** In a seat: nothing is swum, and a car on the bed of a lake drowns whoever stays in it. */
  carried(h: number) {
    const p = this.p, w = p.water(p.pos.x, p.pos.z);
    this.breathe(h, !!w && p.pos.y + 1.15 < w.surface);
  }

  /** the breath held while the head is under, and then what the water does */
  private breathe(h: number, under: boolean) {
    const p = this.p, was = this.under > 0.4;
    this.under = under && !p.dead ? this.under + h : Math.max(0, this.under > SWIM.air ? SWIM.air : this.under - 3 * h);
    if (was !== this.under > 0.4) this.onUnder(!was);
    if (this.under <= SWIM.air) return void (this.hurt = 0);
    this.hurt += h;
    if (this.hurt < 1) return;
    this.hurt -= 1;
    p.damage(SWIM.drowns, 'drowning');
  }

  /** Something to be pulled out onto within reach ahead (a jetty, a bank, a boat's side), clear to stand on: the pull begun. */
  private reach(surface: number): boolean {
    const p = this.p, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), Y = THREE.Object3D.DEFAULT_UP;
    if (p.vitals.stamina < SWIM.pull) return false;
    for (const d of [0.55, 0.8, 1.05]) {
      const x = p.pos.x + fx * d, z = p.pos.z + fz * d, down = physics.raycast({ x, y: surface + SWIM.reach + 0.05, z }, { x: 0, y: -1, z: 0 }, SWIM.reach + 0.35, PLAYER_GROUPS, p.collider);
      if (!down || down.toi < 0.02 || down.normal.y < 0.65) continue;
      const top = down.point.y;
      if (physics.raycast({ x, y: top + 0.1, z }, Y, 1.65, SHOT_GROUPS, p.collider)) continue;
      if (physics.raycast({ x: p.pos.x, y: top + 0.9, z: p.pos.z }, { x: fx, y: 0, z: fz }, d + 0.2, SHOT_GROUPS, p.collider)) continue;
      this.haul = { from: p.pos.clone(), to: new THREE.Vector3(x, top + 0.02, z), t: 0 };
      p.spendBreath(SWIM.pull, 1);
      audio.footstep('water', 4, undefined, p.weightKg);
      return true;
    }
    return false;
  }

  /** over the edge: up first, then on */
  private pulled(h: number): boolean {
    const p = this.p, H = this.haul!;
    H.t = Math.min(1, H.t + h / 0.95);
    const up = THREE.MathUtils.smoothstep(H.t, 0, 0.72), on = THREE.MathUtils.smoothstep(H.t, 0.42, 1), lift = p.lift();
    const x = H.from.x + (H.to.x - H.from.x) * on, y = H.from.y + (H.to.y - H.from.y) * up, z = H.from.z + (H.to.z - H.from.z) * on;
    p.vel.set(0, 0, 0);
    p.floated({ x, y: y + lift, z }, 0, h, 0);
    if (H.t >= 1) this.end();
    return true;
  }
}
