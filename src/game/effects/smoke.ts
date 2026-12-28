// Effects: smoke and dust that goes on: a car alight, a campfire, tyres, flares and smoke grenades.
// (Methods of Effects cut out of effects.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// Effects.prototype as the file loads. Nothing in them was changed but `this: Effects` said as the first parameter.)

import * as THREE from 'three';
import type { Surface } from '../../core/physics';
import type { Fire } from '../flames';
import { CAR, COLUMN, SURF_DUST, WIND, _UP_OF, type Effects } from '../effects';
import { weatherUniforms } from '../../world/weather-paint';

/** what a running foot throws up, by the ground's name (Effects.groundKind): how much of it, and its colour (strikes.ts); on anything else, nothing */
const UNDERFOOT: Record<string, [number, number]> = { sand: [1, 0xc6b69a], dirt: [0.55, 0x887a64], gravel: [0.4, 0xa99a82] };
/** how near the eye it is drawn, metres; under what pace there is none, m/s; and how wet the ground is when it stops */
const FOOT = { near: 40, from: 2.4, wet: 0.35 };

export const smokeMethods = {
  /**
   * A jeep that has been shot up: smoke off the bonnet, thicker the less it has left, and
   * flames in it once it is alight. Call every frame it should burn. A wreck that was seen to go up (see
   * `wrecked`) burns on for a while where it stands, and dies down to the smoke of a wreck.
   * @param fire it is alight, and about to go up
   * @param tilt how the car lies: its flames lean the way it leans
   * @param vel how it is moving: and trail behind it as it goes
   */
  engineSmoke(this: Effects, at: THREE.Vector3, state: { owed: number; fire?: Fire; blown?: number }, dt: number, fire: boolean, amount: number, tilt?: THREE.Quaternion, vel?: THREE.Vector3, burnt = false) {
    const since = state.blown === undefined ? Infinity : (performance.now() - state.blown) / 1000;
    // (how far a wreck's fire has settled from its fiercest to the steady one it keeps: one found burned already has)
    const settled = THREE.MathUtils.smoothstep(Math.min(since, CAR.burns), CAR.full, CAR.burns);
    // (how hard a wreck burns: all of it at first, then steadily for as long as it stands)
    const wreck = fire || !burnt ? 0 : THREE.MathUtils.lerp(1, CAR.steady, settled);
    if (fire || wreck > 0) {
      const f = this.fire.feed(state, at);
      // (alight, it burns the harder the nearer it is to going up; and whatever burns, catches over a second, not in a frame)
      const want = fire ? 0.55 + 0.45 * THREE.MathUtils.clamp((amount - 0.7) / 0.3, 0, 1) : wreck;
      f.strength = Math.min(want, f.strength + dt * 1.2);
      f.size = fire ? CAR.engine : THREE.MathUtils.lerp(CAR.wreck, CAR.low, settled);
      // (the black smoke of it is made below: of the flames' own smoke, only the wisps among them)
      f.smoke = 0.5;
      const up = _UP_OF.set(0, 1, 0);
      if (tilt) up.applyQuaternion(tilt);
      f.lean.set(up.x * 0.6 + WIND.x * WIND.lean, 0, up.z * 0.6 + WIND.z * WIND.lean);
      if (vel) f.lean.addScaledVector(vel, -0.06).setY(0);
      f.lean.clampLength(0, 0.9);
    }
    const burning = fire || wreck > 0.05;
    state.owed = Math.min(4, state.owed + dt * (4 + amount * 9) * (1 + wreck * 2));
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = burning ? 0.05 + Math.random() * 0.06 : 0.16 + Math.random() * 0.12 - amount * 0.08;
      this.spawn({
        // (over the flames, where there are flames: the smoke of a burning car comes off the top of the fire, not out of the middle of it)
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.5, at.y + (burning ? 0.5 + wreck * 0.7 : 0), at.z + (Math.random() - 0.5) * 0.5),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.6 + 0.3, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6 + 0.2),
        max: 2 + Math.random() * 1.6 + amount * 1.5,
        size: 0.35,
        grow: 1.6 + amount * 1.6,
        color: new THREE.Color(k, k, k),
        alpha: 0.35 + amount * 0.35,
        gravity: -0.9,
        drag: 0.9,
        soft: burning ? 0.5 : 0,
      });
    }
  },

  /** A car has just gone up, and was seen to: its wreck burns from now (see `engineSmoke`). One found already burned out is cold. */
  wrecked(this: Effects, state: { owed: number; blown?: number }) {
    state.blown = performance.now();
    this.carWent = state.blown;
  },

  /**
   * A campfire: the flames that came with it, stood in the wood (see Flames); a spark now and then; and grey
   * smoke standing over it to be seen from a long way off. Call every frame it burns.
   * @param at the foot of the fire: the middle of its ring, at the ground
   * @param state the caller's own count of what is owed (each fire keeps its own pace), and its flames
   * @param life 1 burning well, down to 0 as it sinks to ash (or as it catches)
   * @param close near enough for its flames to be seen (far off, only its smoke is made)
   * @param turn how its ring is turned, radians: the flames that run along the logs lie along them
   * @param glow how bright it is at this moment, about 1 (whoever lights the ground from it says how its lamp flickers)
   */
  campfire(this: Effects, at: THREE.Vector3, state: { flame: number; smoke: number; fire?: Fire }, dt: number, life: number, close: boolean, turn = 0, glow = 1) {
    state.smoke = Math.min(3, state.smoke + dt * (1.6 + 3.2 * life));
    while (state.smoke >= 1) {
      state.smoke -= 1;
      const k = 0.1 + Math.random() * 0.08;
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + COLUMN.from + Math.random() * 0.3, at.z + (Math.random() - 0.5) * 0.3),
        // it climbs, and leans with the same wind the signal smoke leans with
        v: new THREE.Vector3(WIND.x + (Math.random() - 0.5) * 0.4, 1.3, WIND.z + (Math.random() - 0.5) * 0.4),
        max: 9 + Math.random() * 3,
        size: 0.45,
        grow: 9,
        color: new THREE.Color(k, k, k * 1.05),
        alpha: 0.42 + 0.26 * life,
        gravity: -2.2,
        drag: 0.6,
        soft: COLUMN.soft,
      });
    }
    if (!close) return;
    const f = this.fire.feed(state, at);
    f.strength = life;
    f.turn = turn;
    f.glow = glow;
    f.lean.set(WIND.x * WIND.lean, 0, WIND.z * WIND.lean);
    // a spark now and then, thrown up out of the wood
    state.flame = Math.min(2, state.flame + dt * 2.2 * life);
    while (state.flame >= 1) {
      state.flame -= 1;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.2;
      this.spawn({
        p: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.5 + Math.random() * 0.4, at.z + Math.sin(a) * r),
        v: new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 1.1),
        max: 0.7 + Math.random() * 0.8,
        size: 0.022,
        color: new THREE.Color(3, 1.4, 0.3),
        alpha: 1,
        gravity: 1.4,
        drag: 0.7,
        additive: true,
      });
    }
  },

  /** What a tyre throws up behind it: the colour of what it is on, more of it the faster it goes. */
  dust(this: Effects, at: THREE.Vector3, vel: THREE.Vector3, surface: string, amount: number, state: { owed: number }, dt: number) {
    state.owed = Math.min(3, state.owed + dt * amount * 11);
    while (state.owed >= 1) {
      state.owed -= 1;
      const c = new THREE.Color(SURF_DUST[surface as Surface] ?? 0x6f6448).multiplyScalar(0.9 + Math.random() * 0.25);
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.1, at.z + (Math.random() - 0.5) * 0.3),
        v: new THREE.Vector3(vel.x * 0.25 + (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.9, vel.z * 0.25 + (Math.random() - 0.5) * 1.2),
        max: 0.9 + Math.random() * 0.9,
        size: 0.4,
        grow: 2.2,
        color: c,
        alpha: surface === 'asphalt' ? 0.16 : 0.3,
        gravity: -0.2,
        drag: 1.6,
      });
    }
  },

  /**
   * A running foot down on sand or dirt: a puff kicked up behind it, gone in under a second, the wind having the last of
   * it (the owner, 2026-12-28, of a demo's runners in the desert). `much` more than a foot: a body going down.
   */
  footDust(this: Effects, at: THREE.Vector3, vx: number, vz: number, much = 1) {
    const speed = Math.hypot(vx, vz);
    if ((speed < FOOT.from && much <= 1) || at.distanceToSquared(this.eye) > FOOT.near * FOOT.near || weatherUniforms.uWeather.value.z > FOOT.wet) return;
    const [k, colour] = UNDERFOOT[this.groundKind(at.x, at.z) ?? ''] ?? [0, 0];
    if (!k || !this.onGround(at) || this.onWater(at) !== null) return;
    const n = Math.round((k > 0.9 ? 2 : 1) * much), hard = k * Math.min(1, 0.45 + speed / 9), wide = 0.1 * much;
    for (let i = 0; i < n; i++) {
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * wide * 2, at.y + 0.05, at.z + (Math.random() - 0.5) * wide * 2),
        // (thrown back off the toe, and carried on a little by the leg that comes after it)
        v: new THREE.Vector3(vx * (Math.random() * 0.3 - 0.12) + (Math.random() - 0.5) * 0.7, 0.35 + Math.random() * 0.5, vz * (Math.random() * 0.3 - 0.12) + (Math.random() - 0.5) * 0.7),
        max: 0.55 + Math.random() * 0.45, size: 0.09, grow: 0.42 + 0.3 * hard, color: new THREE.Color(colour).multiplyScalar(0.92 + Math.random() * 0.16),
        alpha: 0.42 * hard, gravity: 0.35, drag: 2.6, drawn: 'dust', wind: 0.35,
      });
    }
  },

  /**
   * Signal smoke: an orange column standing forty metres over a supply drop, to be seen
   * from across a valley. Call every frame it should burn.
   * @param state the caller's own count of how much smoke is owed (so each column keeps its own pace)
   */
  /** @param burning it is what burns that smokes (a wreck), not a flare: black, thicker, and it stands higher */
  signal(this: Effects, at: THREE.Vector3, state: { owed: number }, dt: number, burning = false) {
    state.owed = Math.min(3, state.owed + dt * (burning ? 7 : 5));
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = 0.85 + Math.random() * 0.3;
      this.spawn({
        p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.9, at.z + (Math.random() - 0.5) * 0.3),
        // it climbs, and leans a little with the wind as it goes
        v: new THREE.Vector3(0.5 + (Math.random() - 0.5) * 0.5, 1.4, 0.3 + (Math.random() - 0.5) * 0.5),
        max: (burning ? 10 : 7) + Math.random() * 2.5,
        size: burning ? 1.3 : 0.9,
        grow: burning ? 8 : 6.5,
        color: burning ? new THREE.Color(0.075 * k, 0.07 * k, 0.065 * k) : new THREE.Color(1.05 * k, 0.4 * k, 0.1 * k),
        alpha: burning ? 0.8 : 0.7,
        gravity: -3.3,
        drag: 0.58,
      });
    }
  },

  /**
   * A smoke grenade pouring (src/game/toys.ts): low, wide and thick, spreading from where it lies, and enough of it to
   * stand behind. @param age how long it has been pouring, seconds
   */
  smokeScreen(this: Effects, at: THREE.Vector3, state: { owed: number }, dt: number, age: number) {
    state.owed = Math.min(4, state.owed + dt * 11);
    while (state.owed >= 1) {
      state.owed -= 1;
      const a = Math.random() * Math.PI * 2, r = Math.min(7, 1 + age * 0.7) * Math.sqrt(Math.random()), k = 0.82 + Math.random() * 0.12;
      this.spawn({
        p: new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.4 + Math.random() * 1.3, at.z + Math.sin(a) * r),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5),
        max: 13 + Math.random() * 5,
        size: 3,
        grow: 0.9,
        color: new THREE.Color(k, k, k * 0.97),
        alpha: 0.66,
        gravity: -0.12,
        drag: 0.6,
      });
    }
  },

  /** the thin smoke a flare leaves behind it */
  flareTrail(this: Effects, at: THREE.Vector3, state: { owed: number }, dt: number) {
    state.owed = Math.min(2, state.owed + dt * 9);
    while (state.owed >= 1) {
      state.owed -= 1;
      const k = 0.7 + Math.random() * 0.15;
      this.spawn({
        p: at.clone(),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3),
        max: 5 + Math.random() * 2,
        size: 0.5,
        grow: 0.7,
        color: new THREE.Color(k, k * 0.86, k * 0.84),
        alpha: 0.4,
        gravity: -0.05,
        drag: 0.4,
      });
    }
  },
};
