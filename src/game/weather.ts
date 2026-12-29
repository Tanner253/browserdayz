// The weather as a player has it: the sky's clock (src/sim/weather.ts) made into light, air, drops, wet ground and sound
// where they stand. The desert past the canyon has cloud and no rain; up on the mountain what falls is snow.

import * as THREE from 'three';
import { audio } from '../core/audio';
import { clamp, smoothstep } from '../core/noise';
import type { Ears } from '../core/weather-sound';
import { boltAt, KINDS, kindOf, WEATHER, weatherAt, type Weather, type WeatherKind } from '../sim/weather';
import type { Atmosphere } from '../world/atmosphere';
import { BlownSand } from '../world/blown-sand';
import { wind as trees } from '../world/foliage';
import { Rain, Roofs } from '../world/rain';
import { snowLift } from '../world/snow';
import { heightAt, SNOW, type World } from '../world/worldgen';

/** where the desert begins, going west: no rain gets over the canyon's rim (metres: the last of it, and none) */
const DRY = { from: -1960, to: -2140 };
/** seconds for open ground to be soaked by hard rain, and to dry when it has gone */
const SOAK = 40, DRIES = 170;

export class GameWeather {
  /** one kind held whatever the clock says (`?weather=`, a film, an admin's word), and how long it takes to come on */
  held: Weather | null = null;
  /** the server's clock when this page last heard it, in seconds, and when that was by the page's own */
  private base = { seconds: Date.now() / 1000, at: performance.now() };
  private readonly rain = new Rain();
  private readonly sand: BlownSand;
  private roofs: Roofs | null = null;
  private wet = 0;
  private bolt = -1;
  private readonly wind = new THREE.Vector2(1.6, 0.7);
  readonly now: Weather = { ...KINDS.clear };
  private wasOut = false;

  constructor(private readonly atmo: Atmosphere, scene: THREE.Scene, private readonly world: World) {
    this.sand = new BlownSand((x, z) => heightAt(world.heights, x, z));
    scene.add(this.rain.group, this.sand.group);
    // (a picture asked for on this machine, and a film's take, are the same picture every time: under a clear sky unless told)
    const here = import.meta.env?.DEV || /^(localhost|127\.)/.test(location.hostname), q = new URLSearchParams(location.search), asked = q.get('weather');
    if (!here) return;
    if (asked && asked in KINDS) this.hold(asked as WeatherKind);
    else if (q.has('quick') || q.has('view') || /tools\//.test(location.pathname)) this.hold('clear');
  }

  /** the server's clock, in seconds */
  clock(seconds: number) { this.base = { seconds, at: performance.now() }; }
  get seconds() { return this.base.seconds + (performance.now() - this.base.at) / 1000; }
  /** what it is, or is turning into, and whether an admin holds it so */
  get kind(): WeatherKind { return this.heldKind ?? kindOf(Math.floor(this.seconds / WEATHER.spell)); }
  private heldKind: WeatherKind | null = null;
  /** @param soon it comes on as weather does, and is not simply there (an admin's word) */
  hold(kind: WeatherKind | null, soon = false) {
    this.heldKind = kind;
    this.held = kind ? KINDS[kind] : null;
    if (kind && !soon) this.wet = KINDS[kind].rain > 0 ? 1 : 0;
  }

  /** what the server says of it: a kind an admin holds, or none (one asked for on this machine stays) */
  said(kind: WeatherKind | null) {
    if (kind === this.bySaid) return;
    if (this.heldKind && !this.bySaid) return;
    this.bySaid = kind;
    this.hold(kind, true);
  }
  bySaid: WeatherKind | null = null;

  /**
   * @param out whether there is a sky at all where the eye is: none behind the menu, none in the deep
   * @param ground how high the ground is under the eye
   */
  update(dt: number, camera: THREE.PerspectiveCamera, out: boolean, ground: number, at: Ears, tall: number) {
    const t = this.seconds, W = out ? this.held ?? weatherAt(t) : KINDS.clear, eye = camera.position, now = this.now;
    // (what an admin asks for is over the desert too: a storm asked for there that never came looked like a broken button)
    const east = this.bySaid ? 1 : smoothstep(DRY.to, DRY.from, eye.x), cold = east * smoothstep(SNOW.from - 25, SNOW.from + 5, ground + snowLift(this.world, eye.x, eye.z));
    // (eased, so that a page that has just come in, or an admin's word, does not switch the sky like a lamp)
    const k = out !== this.wasOut ? 1 : 1 - Math.exp(-dt * 1.2);
    now.grey += (W.grey * (0.55 + 0.45 * east) - now.grey) * k;
    now.mist += (W.mist * (0.35 + 0.65 * east) - now.mist) * k;
    now.rain += (W.rain * east - now.rain) * k;
    now.storm += (W.storm - now.storm) * k;
    const falls = now.rain * (1 - cold);
    if (out !== this.wasOut) this.wet = falls > 0.2 ? 1 : 0;
    this.wasOut = out;
    this.wet = clamp(this.wet + dt * (falls > 0.05 ? falls / SOAK : -1 / DRIES), 0, 1);
    // lightning: its light at once, its thunder when it gets here
    const b = boltAt(t), flash = now.storm > 0.3 && out ? b.flash * now.storm : 0;
    if (now.storm > 0.3 && b.n !== this.bolt && b.since >= b.far / 343) {
      if (b.since < b.far / 343 + 1.5) audio.thunder(b.far, camera.matrixWorld.elements[0] * Math.cos(b.turn) + camera.matrixWorld.elements[2] * Math.sin(b.turn));
      this.bolt = b.n;
    }
    const w = this.atmo.weather;
    w.grey = now.grey < 0.004 ? 0 : now.grey;
    w.mist = now.mist < 0.004 ? 0 : now.mist;
    w.rain = now.rain;
    w.storm = now.storm;
    w.wet = this.wet * (1 - cold) * east;
    w.flash = flash;
    w.turn = b.turn;
    w.bolt = b.n;
    if (now.rain > 0.01) (this.roofs ??= new Roofs()).update(eye);
    const gust = 1 + 0.5 * Math.sin(t * 0.37) + 0.3 * Math.sin(t * 0.91 + 2);
    this.wind.set(1.5, 0.65).multiplyScalar(gust * (1 + 1.6 * now.storm));
    // (trees and grass lean to the same wind)
    trees.uWindStrength.value = 1 + 0.25 * now.rain + 0.75 * now.storm;
    const point = (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2)) / Math.max(1, tall);
    this.rain.update(dt, t, now.rain, cold, this.wind, this.atmo.air, point, flash);
    this.sand.update(dt, t, eye, out ? 1 - smoothstep(DRY.to, DRY.from, eye.x) : 0, now.storm, at.roof, this.atmo.sunDir, this.atmo.air);
    audio.rain(falls, at);
  }
}
