// What the game does to the water, and it to the game (2026-12-27; the owner: "real water like with physics and
// stuff"): legs wading push rings out before them, a round strikes it and not the bed under it, a thing thrown goes in
// with a splash, an animal or a car at a ford leaves a wake. Only what is drawn: nothing here is a rule. What is thrown
// lies where it lies for everybody (src/sim/throw.ts), and how water slows a walker is src/sim/water.ts's and the player's.
//
// Everything that moves within NEAR metres of the eye is asked, each frame, whether it stands in water (a handful of
// bodies: the rest are not looked at), and dents the moving field of src/world/ripples.ts by how fast it goes. What came
// out of the water drips for a while.

import * as THREE from 'three';
import { Ripples, RIPPLE } from '../world/ripples';
import { SEA_LEVEL } from '../world/worldgen';
import { SWIM, WADE, waterAt, type WaterHere, type Waters } from '../sim/water';
import type { ItemInstance } from '../sim/items';
import type { Game } from './game';

/** how near the eye a thing has to be for its wake to be made: the field's own half width */
const NEAR = RIPPLE.size / 2;

interface Wake { x: number; y: number; z: number; gone: number; seen: number; wet: number }

export class WaterPlay {
  readonly ripples = new Ripples();
  private wakes = new WeakMap<object, Wake>();
  private frame = 0;
  private near = false;
  private nearAt = 0;
  private at = new THREE.Vector3();
  /** how long the player's legs go on dripping (seconds) */
  private drips = 0;
  /** what was in the hands when the water took their owner off their feet: in them again on the way out */
  private had: ItemInstance | null = null;
  private told = 0;
  /** the water over the eyes */
  private veil: HTMLElement | null = null;

  constructor(private g: Game, private waters: Waters | null, private ground: (x: number, z: number) => number) {
    g.water = this;
    g.player.swim.onChange = (on) => this.swims(on);
    // (rings and a few drops only: a splash's spray, that near the eyes, was a wall of grey squares)
    g.player.swim.onStroke = (x, y, z, hard) => {
      const sx = Math.cos(g.player.yaw) * 0.34, sz = -Math.sin(g.player.yaw) * 0.34;
      for (const s of [-1, 1]) {
        this.ripples.stir(x + sx * s, z + sz * s, 0.15, 0.03 + 0.04 * hard);
        for (let i = 0; i < 3 + 5 * hard; i++) g.effects?.droplet(this.at.set(x + sx * s + (Math.random() - 0.5) * 0.3, y + 0.04 + Math.random() * 0.16 * hard, z + sz * s + (Math.random() - 0.5) * 0.3).clone());
      }
    };
    g.player.swim.onUnder = (under) => {
      if (under && !this.veil) document.querySelector('#hud')?.before((this.veil = Object.assign(document.createElement('div'), { className: 'under-water' })));
      this.veil?.classList.toggle('on', under);
      if (under) g.hud.note(g.player.outOfBreath ? 'You are out of breath and going under: lie still, or drop what weighs you down' : 'Your head is under water', 'warn');
    };
  }

  /** The water over a point, the sea among it: its surface, and how deep. */
  over(x: number, z: number): WaterHere | null {
    const w = this.waters && waterAt(this.waters, x, z, this.ground);
    if (w || x > -3560) return w;
    const depth = SEA_LEVEL - this.ground(x, z);
    return depth > 0 ? { surface: SEA_LEVEL, depth, flow: [0, 0, 0], kind: 'lake' } : null;
  }

  /** Whether somebody whose feet are there is deeper in than anybody wades: swimming. */
  afloat(pos: THREE.Vector3) {
    const w = this.waters && waterAt(this.waters, pos.x, pos.z, this.ground);
    return !!w && w.depth > SWIM.stands && w.surface - pos.y > WADE.deep - 0.05;
  }

  /** The player's feet have left the bed, or found it again: the hands emptied for it, and what was in them taken up after. */
  private swims(on: boolean) {
    const g = this.g;
    if (on) {
      this.had = g.inv.held() ?? null;
      if (this.had && !g.player.dead) g.emptyHands();
      if (performance.now() - this.told > 240000) g.hud.note('Swimming: Shift is faster, Space pulls you out onto a bank or a jetty. What you carry tires you', 'info');
      this.told = performance.now();
    } else {
      const it = this.had;
      this.had = null;
      if (it && !g.player.dead && !g.inv.held() && [...g.inv.carried()].includes(it)) g.takeUp(it);
    }
  }

  /** How far above its still level the water stands at a point now, metres: what floats on it rides on this. */
  bob(x: number, z: number, t: number, river: boolean) {
    const k = river ? 1.6 : 1;
    return 0.011 * Math.sin(x * 1.7 + t * 1.9 * k) + 0.008 * Math.sin(z * 2.3 - t * 2.6 * k + 1.3) + 0.005 * Math.sin((x + z) * 4.1 + t * 4.3 * k);
  }

  update(dt: number, eye: THREE.Vector3) {
    // (the game's effects are made after the world's waters are laid)
    if (!this.frame++) this.g.effects.onWater = (at) => this.struck(at);
    // (whether there is any water about: asked five times a second, at the eye and at eight points round it)
    if ((this.nearAt -= dt) < 0) {
      this.nearAt = 0.2;
      this.near = !!this.over(eye.x, eye.z);
      for (let k = 0; k < 8 && !this.near; k++) this.near = !!this.over(eye.x + Math.cos((k * Math.PI) / 4) * 9, eye.z + Math.sin((k * Math.PI) / 4) * 9);
    }
    if (!this.near) return;
    const g = this.g, p = g.player;
    if (g.started && !p.dead && !g.garage.ride) this.wade(p, p.pos, 0.2, dt, 1);
    for (const r of g.remotes.values()) this.wade(r, r.pos, 0.2, dt, 1);
    for (const z of g.horde.all.values()) this.wade(z, z.avatar.root.position, 0.2, dt, 1);
    for (const b of g.wild.beasts.values()) this.wade(b, b.root.position, 0.26, dt, 1.2);
    for (const j of g.garage.jeeps.values()) if (j.vel.lengthSq() > 0.2) this.wade(j, j.pos, 0.8, dt, 2.2);
    for (const f of g.grenades.air) this.falls(f, f.pos, 0.45);
    for (const f of g.throwing.air) this.falls(f, this.at.set(...f.pos), 0.45);
    this.drip(dt);
    this.ripples.update(g.s.r.renderer, dt, eye);
  }

  /** One body in the water: a ring for every stretch of the way it goes, as deep as it is quick. */
  private wade(who: object, pos: THREE.Vector3, r: number, dt: number, much: number) {
    const eye = this.g.s.r.camera.position;
    if (Math.abs(pos.x - eye.x) > NEAR || Math.abs(pos.z - eye.z) > NEAR) return;
    const w = this.over(pos.x, pos.z);
    // (a body on a boardwalk or in a boat is over the water, not in it)
    const depth = w ? w.surface - pos.y : 0;
    let k = this.wakes.get(who);
    if (!k) this.wakes.set(who, (k = { x: pos.x, y: pos.y, z: pos.z, gone: 0, seen: this.frame, wet: 0 }));
    const step = Math.hypot(pos.x - k.x, pos.z - k.z), fresh = this.frame - k.seen > 3 || step > 3;
    k.seen = this.frame;
    const drop = k.y - pos.y;
    [k.x, k.y, k.z] = [pos.x, pos.y, pos.z];
    if (depth < 0.03 || !w) {
      if (k.wet > 0.25 && who === this.g.player) this.drips = 5;
      k.wet = 0;
      return;
    }
    // (jumped or fallen into it: one great dent and a splash of its own)
    if (!fresh && k.wet === 0 && drop / Math.max(dt, 1e-3) > 2.2 && depth > 0.15) this.plunge(pos.x, w.surface, pos.z, Math.min(1, depth) * much);
    k.wet = depth;
    if (fresh) return;
    const pace = step / Math.max(dt, 1e-3), deep = Math.min(1, depth / 0.6);
    k.gone += step;
    if (k.gone > 0.16) {
      k.gone = 0;
      const a = Math.random() * 6.283, off = r * 0.5;
      this.ripples.stir(pos.x + Math.cos(a) * off, pos.z + Math.sin(a) * off, r * (0.6 + 0.3 * deep), Math.min(0.07, 0.014 + 0.018 * pace) * (0.35 + 0.65 * deep) * much);
    } else if (pace < 0.05 && Math.random() < dt * 1.4) {
      // (stood still in it, a body still breathes and shifts)
      this.ripples.stir(pos.x, pos.z, r, 0.004 * much);
    }
    // (a river parts about whoever stands in it)
    if (w.flow[2] > 0.3 && depth > 0.1 && Math.random() < dt * 12) this.ripples.stir(pos.x + w.flow[0] * r, pos.z + w.flow[1] * r, r * 0.7, 0.006 * w.flow[2]);
  }

  /** What flies (a thing thrown, a grenade) going into the water. */
  private falls(key: object, pos: THREE.Vector3, heavy: number) {
    let k = this.wakes.get(key);
    const was = k?.y ?? pos.y;
    if (!k) this.wakes.set(key, (k = { x: pos.x, y: pos.y, z: pos.z, gone: 0, seen: this.frame, wet: 0 }));
    k.y = pos.y;
    if (k.wet || pos.y > was) return;
    const w = this.over(pos.x, pos.z);
    if (!w || pos.y > w.surface || was < w.surface - 0.3) return;
    k.wet = 1;
    this.plunge(pos.x, w.surface, pos.z, heavy);
  }

  /** Something going into the water at a point: a dent, a crown of drops thrown up, and the drops' own rings after. */
  plunge(x: number, y: number, z: number, much = 0.4) {
    this.ripples.stir(x, z, 0.14 + 0.16 * much, 0.05 + 0.09 * much);
    this.g.effects?.splash(this.at.set(x, y, z), much);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.283, d = (0.3 + Math.random() * 0.7) * (0.5 + much);
      setTimeout(() => this.ripples.stir(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.1, 0.012), 260 + Math.random() * 380);
    }
  }

  /** A foot of the player's come down in it (Player.onWade). */
  foot(x: number, y: number, z: number, depth: number) {
    this.g.effects?.splash(this.at.set(x, y, z), Math.min(0.5, depth * 0.5));
    this.ripples.stir(x, z, 0.16, 0.02 + 0.02 * Math.min(1, depth));
  }

  /**
   * A round going into the world at a point: over the water there it strikes the water first, and says so (how high it stands: no dust
   * of the bed's is thrown up).
   */
  struck(point: THREE.Vector3): number | null {
    const w = this.over(point.x, point.z);
    if (!w || point.y > w.surface - 0.004) return null;
    this.plunge(point.x, w.surface, point.z, 0.55);
    return w.surface;
  }

  private drip(dt: number) {
    if (this.drips <= 0) return;
    this.drips -= dt;
    if (Math.random() > dt * 9 * Math.min(1, this.drips / 3)) return;
    const p = this.g.player.pos;
    this.g.effects?.droplet(this.at.set(p.x + (Math.random() - 0.5) * 0.35, p.y + 0.15 + Math.random() * 0.35, p.z + (Math.random() - 0.5) * 0.35));
  }
}
