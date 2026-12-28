// What goes on behind the menu before a game is started: the Zone itself, with things happening in it. A survivor
// run down the village street by the infected; a case going under the ground in a wood; a rifle walked down the
// hospital's long ward; a light carried into the bunker; each of the guns close enough to be looked at. They are
// the game's own bodies in the game's own world, moved by a few lines each (nobody is playing them, and nothing
// they do counts): one scene is shown for a few seconds, then the next, with the view from the air over the
// village between rounds.
//
// THE TABLE. Every scene is one row of `MenuScenes.TABLE`, near the foot of this file, and one function that makes
// it. To add a scene:
//   1. write a function beside the others that returns a `Vignette` (or null where the map has not what it needs):
//      who is in it and where (`setup`), what they do (`tick`), where the lens is (`view`), and one caption that
//      says a plain thing about the game which can be checked;
//   2. add its row to the table: an `id` that is never changed afterwards (it is what a visitor's browser remembers
//      having been shown), `added`, the day what it shows came to the game (the changelog's date), and whether a
//      phone is shown it.
// Nothing else is touched: the order of showing, the "New" before a caption and the list a phone gets all come out
// of the table. Where a row stands in it is where the scene comes in an ordinary round, so put it between two that
// are not like it (a fight, then a place; no two guns seen close one after the other). A scene that shows a thing
// from a pace off names it in `close`, and one that wants smoke standing before it is cut to makes it in `early`.
// `bury` is one set where the map is searched for a place, `ward` one set in a room, `bunker` one with a lamp.
//
// NEW SINCE THE LAST VISIT. A browser keeps which scenes it has been shown and when it was last here. The scenes
// it has not been shown are played first, the newest first, and "New" is said before the caption of each that
// came to the game since that visit, or within the last fortnight; somebody who has seen them all has the ordinary
// round and no "New". The rule and the remembering are ./menu-order.ts (`menuOrder`, `KEPT`), which has nothing of
// the game in it and is tested by test/menu-order.test.ts. So the menu changes with the game: what an update adds
// is the first thing whoever comes back is shown.
//
// FULL QUALITY. All of it is played live. (Three recorded films used to take turns with the scenes: beside the
// game itself their compression showed, and they were taken out. 2026-10-13: "i want it to all be in game footage
// high quality".) And what a scene shows from close to is painted with its pictures at the size they came, as the
// gun in a player's own hands is (`Vignette.close`): the world's lighter copy of a gun, which is what everything
// not in somebody's hands is drawn with, was what made the scenes of the guns look worse than the game.
//
// A PLACE IS READ, NOT GUESSED. Where a scene is set is worked out from the world (its buildings and their plans,
// its fireplaces, its trees), and what a lens is carried along, or a body walked along, is asked of the game's own
// solid things before it is shown (`clear`, `room`): a scene whose way is not open is left out, and says why in a
// development console. In development `window.__menu` shows one scene by its id, or holds the lens at a place.
//
// Nothing here makes a sound (a browser plays none until it is clicked on, and a menu that fired rifles would not
// be thanked for it), and all of it is taken away when a game starts.

import * as THREE from 'three';
import { assets } from '../core/assets';
import { breathe } from '../core/breathe';
import { TOUCH } from '../core/device';
import '../core/physics';
import '../sim/bunker';
import '../sim/fires';
import '../sim/gas';
import '../sim/stash';
import type { Atmosphere } from '../world/atmosphere';
import '../world/big-buildings';
import '../world/worldgen';
import type { World } from '../world/worldgen';
import { Avatar } from './avatar';
import type { Effects } from './effects';
import type { Grips } from './arms';
import { lookFor } from './look';
import { bodyOf, drawFar } from './infected-kinds';
import { infectedMoves } from './infected-moves';
import { infectedLook } from './infected-look';
import type { Stash } from './loot';
import { menuOrder, recall, remember, visit, type SceneRow } from './menu-order';
import { bearCharge, canyon, forge, fortFlight, kupol, mesa, raid, sawLogs, wolfPack } from './menu-scenes-new';
import { DAY } from '../sim/daynight';
import type { Base28 } from '../trailer/base28';
import { findMethods } from './menu-scenes/find';
import { fightsMethods } from './menu-scenes/fights';
import { placesMethods } from './menu-scenes/places';
import { countryMethods } from './menu-scenes/country';
import { stand } from './menu-scenes/home';

export interface MenuHost {
  world: World;
  atmo: Atmosphere;
  scene: THREE.Scene;
  effects: Effects;
  /** a weapon as it is seen in somebody's hands */
  held(id: string, mods: string[]): { obj: THREE.Object3D; grips: Grips; kind: 'rifle' | 'pistol' | 'auto' | 'melee' } | null;
  /** what a body has on: helmet, vest, pack, mask */
  wear(body: Avatar, ids: string[]): Promise<void>;
  /** a stash case, a suitcase or a bag stood on the ground as the game stands one (its `setBuried` puts it under; whoever asked for it takes it away again) */
  stash(item: string, x: number, z: number, rot: number): Promise<Stash>;
  /** these guns and tools built, to be held (Weapons.need) */
  guns(ids: string[]): Promise<unknown>;
  /** a base laid by the game's own rules, for the scenes of one (nobody's: it is taken away with the menu) */
  base(): Base28;
  /** a lamp somebody carries, lit for this frame: where it is and which way it shines (see Lamps.beam) */
  beam(pos: THREE.Vector3, dir: THREE.Vector3, power: number, wide: number): void;
}

/** a scene has been shown to somebody once it has been on for this long, seconds */
const SHOWN_AFTER = 2;
/** the view of whoever is picked: how long it is held when the menu opens, every so many scenes, and once somebody has gone to the picker, seconds */
const HOME = { first: 16, again: 9, every: 4, held: 30 };
/** said before the caption of a scene that is new to whoever is looking (the menu lights the line of a caption that begins so: `menuScene` in src/ui/hud.ts) */
const NEW = 'New · ';
/** what a scene shows close is asked for this long before it is cut to, seconds: its pictures are on by the cut, and two scenes' worth are held no longer than this */
const SHARP_AHEAD = 3.5;

// ------------------------------------------------------------ a scene

interface View { p: THREE.Vector3; l: THREE.Vector3; fov: number }
export interface Vignette {
  /** said in the corner of the menu while it is shown: a plain thing about the game, which can be checked */
  caption: string;
  seconds: number;
  setup(): void;
  tick(t: number, dt: number): void;
  view(t: number): View;
  /**
   * What it shows from so near that the world's lighter copy of a thing's pictures would be seen for what it is (a
   * gun across a third of the picture): painted with the pictures as they came from a few seconds before the scene
   * is cut to until it is over (Assets.sharpen). The things themselves, whoever's hands they are in or out of.
   */
  close?(): THREE.Object3D[];
  /** what has to be going before it is cut to (smoke takes its time to stand): done each frame for the last `lead` seconds of whatever is shown before it */
  early?(dt: number): void;
  lead?: number;
  /** the hour it is set at, a share of the day (src/sim/daynight.ts): the menu's own day, unless it says */
  hour?: number;
}
interface Row extends SceneRow {
  /** a phone is shown it too (a phone has the least room: the big buildings and the second rifles are left out there) */
  phone: boolean;
  make(m: MenuScenes): Vignette | null;
}

/** somebody in a scene: where they are, which way they face, and what they are doing */
export class Extra {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  crouch = false;
  aim = false;
  dead = false;
  on = false;
  /** seconds until its next shot */
  nextShot = 0;
  /** a suppressor on it: no flash to speak of */
  quiet = false;
  /** what it can be given to hold, by name ('own': what it came with), and which of them it holds now ('none': nothing) */
  kits = new Map<string, { obj: THREE.Object3D; grips: Grips; kind: 'rifle' | 'pistol' | 'auto' | 'melee'; quiet: boolean }>();
  kit = '';
  constructor(readonly body: Avatar, public weapon: 'rifle' | 'pistol' | null, readonly sick: boolean) {}

  /** the way it faces, along the ground */
  fwd(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  face(x: number, z: number) {
    this.yaw = Math.atan2(-(x - this.pos.x), -(z - this.pos.z));
  }
  /** where the end of its barrel is */
  muzzle(out = new THREE.Vector3()) {
    const real = this.body.muzzle(out);
    if (real) return real.pos;
    const f = this.fwd(out);
    const up = this.crouch ? 1.02 : 1.5, reach = this.weapon === 'rifle' ? 0.95 : 0.62;
    return out.set(this.pos.x + f.x * reach - f.z * 0.08, this.pos.y + up, this.pos.z + f.z * reach + f.x * 0.08);
  }
  chest(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + (this.crouch ? 0.8 : 1.25), this.pos.z);
  }
}

const CUT = { out: 0.4, in: 0.55 };
/** how thick the floor between one storey of a building and the next is laid, metres (see SLAB in src/world/buildings.ts) */
export const SLAB = 0.2;
/** how big the squares are that the wood is kept by, metres (see `index`) */
export const SQUARE = 8;
export const square = (x: number, z: number) => (Math.floor(x / SQUARE) + 512) * 1024 + Math.floor(z / SQUARE) + 512;
export const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const mix = THREE.MathUtils.lerp, ease = THREE.MathUtils.smoothstep;

export class MenuScenes {
  /** what is being shown, in words ('' while it is the view from the air) */
  caption = '';
  /** how far the picture is faded to black for a cut, 0..1 */
  fade = 0;
  ready = false;
  gone = false;
  men: Extra[] = [];
  sick: Extra[] = [];
  /** the bunker's own infected, in their suits */
  suited: Extra[] = [];
  /** every scene this screen is shown, in the table's order */
  rows: (SceneRow & { v: Vignette })[] = [];
  /** the round now being shown: the same scenes in the order this visitor is shown them, and which are new to them */
  order: { id: string; fresh: boolean; v: Vignette }[] = [];
  seen = new Set<string>();
  last: number | null = null;
  at = -1;
  t = 0;
  /** the scene now on has been on long enough to count as shown */
  noted = false;
  /** seconds still to run of what is between the scenes: whoever is picked, stood on the ridge (menu-scenes/home.ts), or until they have come the view from the air */
  air = HOME.first;
  /** the scene that is next after it */
  next = 0;
  /** whoever is picked, and the view of them; how long it has been on */
  you: { who: Extra; v: Vignette } | null = null;
  youT = 0;
  /** the body picked (src/ui/who.ts) */
  body = 0;
  rp: Float32Array;
  mid = 0;
  /** the letting go of whatever is painted sharp: for as long as the menu is up, for the scene now on, and for the one about to be cut to */
  sharp: (() => void)[] = [];
  near: (() => void)[] = [];
  soon: { v: Vignette; drops: (() => void)[] } | null = null;
  /** the cases stood in the world for the scenes that have one */
  stashes: Stash[] = [];
  /** what a scene stood in the world for itself, taken away with the menu */
  props: THREE.Object3D[] = [];
  /** and anything else to be undone then */
  undo: (() => void)[] = [];
  /** trunks, rocks and what else stands on the ground, by the square it stands on (see `index`) */
  stood = new Map<number, { x: number; z: number; tree: boolean }[]>();
  /** development: a scene asked for by its id, and a lens held where it was put */
  asked: string | null = null;
  spy: View | null = null;

  constructor(readonly h: MenuHost) {
    this.rp = h.world.road.points;
    const c = h.world.pois[0];
    for (let i = 0; i < this.rp.length / 3; i++) if (Math.hypot(this.rp[i * 3] - c.x, this.rp[i * 3 + 2] - c.z) < Math.hypot(this.rp[this.mid * 3] - c.x, this.rp[this.mid * 3 + 2] - c.z)) this.mid = i;
  }

  /** The cast is brought in (their bodies take a moment to arrive): until then the menu has the view from the air. */
  async load() {
    const { atmo, scene } = this.h;
    // (whoever is picked first of all: the menu opens on them)
    if (!TOUCH) {
      this.you = await stand(this, this.body);
      if (this.gone) return;
      if (this.you) {
        this.you.v.setup();
        this.you.who.on = true;
        this.fade = 1;
      }
    }
    // (the guns and the tools the cast holds: asked for before they had come, the scenes of them were left out, a different few each visit)
    await this.h.guns(['m9', 'mosin', 'deagle', 'benelli', 'shovel', 'felling_axe', ...(TOUCH ? [] : ['ak', 'ar15'])]);
    // four survivors, each kitted a little differently, and what they carry
    const kits: [string, 'rifle' | 'pistol', string, string[]][] = [
      ['Volkov', 'pistol', 'm9', ['sack_pack']],
      ['Mira', 'rifle', 'mosin', ['boonie_hat', 'life_vest']],
      ['Sable', 'pistol', 'm9', ['boonie_hat', 'life_vest', 'sack_pack', 'gasmask']],
      ['Kestrel', 'rifle', 'mosin', ['life_vest', 'sack_pack']],
    ];
    for (const [name, kind, weapon, gear] of kits) {
      const body = new Avatar();
      await body.load(atmo, 0, false, lookFor(name));
      if (this.gone) return body.dispose();
      await this.h.wear(body, gear);
      body.root.visible = false;
      scene.add(body.root);
      const man = new Extra(body, kind, false);
      // (the masked man's pistol carries all three of the things a pistol takes: the suppressor, the sight and the light)
      const own = this.h.held(weapon, weapon === 'mosin' ? ['pu_scope'] : gear.includes('gasmask') ? ['suppressor_9', 'red_dot', 'gun_light'] : []);
      if (own) man.kits.set('own', { ...own, quiet: gear.includes('gasmask') });
      // (two of them are also handed the big pistol, which takes nothing on it but a longer magazine, and the shotgun
      // with its sight and its light, for the scenes that show them; and the first of them a shovel, for the one
      // that puts a case under the ground)
      const also = name === 'Volkov' ? this.h.held('deagle', []) : name === 'Kestrel' ? this.h.held('benelli', ['red_dot', 'gun_light']) : null;
      if (also) man.kits.set(name === 'Volkov' ? 'deagle' : 'benelli', { ...also, quiet: false });
      const spade = name === 'Volkov' ? this.h.held('shovel', []) : null;
      if (spade) man.kits.set('shovel', { ...spade, quiet: false });
      // (And the other two are handed the rifles: the AK with its magazine in, and the AR-15 with its sight, its
      // foregrip and its light. Not on a phone, where each gun is one more set of sharp pictures to be kept: there
      // the menu has the guns it had.)
      const long = TOUCH ? null : name === 'Mira' ? this.h.held('ak', ['mag_ak']) : name === 'Sable' ? this.h.held('ar15', ['mag_ar', 'red_dot', 'foregrip', 'gun_light']) : null;
      if (long) man.kits.set(name === 'Mira' ? 'ak' : 'ar15', { ...long, quiet: false });
      // (On a phone a thing is drawn with very small pictures until it is near or in the hands: these are neither,
      // and some of the scenes are of nothing but a gun. They are asked for by name, for as long as the menu is up.
      // On a desk's screen a gun's own pictures are up to three quarters of a gigabyte of the graphics card: there
      // each is asked for by the scene that shows it close, for as long as that scene is on. See Vignette.close.)
      if (TOUCH) for (const k of man.kits.values()) this.sharp.push(assets.sharpen(k.obj));
      this.arm(man);
      this.men.push(man);
    }
    for (let k = 0; k < (TOUCH ? 3 : 5); k++) {
      const body = new Avatar();
      // (the townsfolk and a worker: the menu's scenes are of the open country)
      const kind = (['villager', 'babushka', 'worker', 'oldman', 'conscript'] as const)[k];
      body.zombieMoves = await infectedMoves(kind, k);
      body.zombieLook = infectedLook(kind, k);
      await body.load(atmo, 0, false, lookFor(''), `zombie_${bodyOf(kind, k).body}`);
      if (this.gone) return body.dispose();
      drawFar(body.root, false);
      body.sick = { roused: 1, claw: -1, seed: (k * 7.31) % 20 };
      body.root.visible = false;
      scene.add(body.root);
      this.sick.push(new Extra(body, null, true));
    }
    // (and three of those the bunker keeps, in their suits: not on a phone, which is not shown the bunker)
    for (let k = 0; k < (TOUCH ? 0 : 3); k++) {
      const body = new Avatar();
      body.zombieMoves = await infectedMoves('hazmat', k + 5);
      body.zombieLook = infectedLook('hazmat', k + 5);
      await body.load(atmo, 0, false, lookFor(''), 'zombie_hazmat');
      if (this.gone) return body.dispose();
      drawFar(body.root, false);
      body.sick = { roused: 1, claw: -1, seed: (k * 5.17 + 3) % 20 };
      body.root.visible = false;
      scene.add(body.root);
      this.suited.push(new Extra(body, null, true));
    }
    // (A place is looked for over the whole map for some of the scenes, a glade or a meadow, and each such looking
    // is some milliseconds of arithmetic: every scene is made in a frame's spare time, and none of it is a catch in
    // the view from the air. See ../core/breathe.ts.)
    await breathe();
    this.index();
    for (const row of MenuScenes.TABLE) {
      if (TOUCH && !row.phone) continue;
      await breathe();
      if (this.gone) return;
      const v = row.make(this);
      if (v) this.rows.push({ id: row.id, added: row.added, v });
    }
    // what this visitor has been shown before, and when they were last here: read, and this visit written down
    const kept = recall();
    this.seen = kept.seen;
    this.last = kept.last;
    visit(Date.now());
    this.round();
    this.ready = this.rows.length > 0;
    if (import.meta.env.DEV) this.dev();
  }

  /** A game is starting: everybody off. */
  dispose() {
    this.gone = true;
    this.ready = false;
    this.caption = '';
    this.fade = 0;
    for (const e of this.cast()) e.body.dispose();
    this.you = null;
    this.men = [];
    this.sick = [];
    this.suited = [];
    for (const drop of [...this.sharp, ...this.near, ...(this.soon?.drops ?? [])]) drop();
    this.sharp = [];
    this.near = [];
    this.soon = null;
    for (const st of this.stashes) st.dispose(this.h.scene);
    this.stashes = [];
    for (const o of this.props.splice(0)) this.h.scene.remove(o);
    for (const f of this.undo.splice(0)) f();
    if (import.meta.env.DEV) delete (window as unknown as { __menu?: unknown }).__menu;
  }

  cast() {
    return [...(this.you ? [this.you.who] : []), ...this.men, ...this.sick, ...this.suited];
  }

  /**
   * Development: `__menu.ids()` lists the scenes this screen is shown; `__menu.show(id)` cuts to one of them at once
   * (the round goes on from there), to be looked at or photographed; `__menu.look([x, y, z], [x, y, z], fov)` holds
   * the lens at a place, looking at another, with nobody about (a place for a new scene is found so), and
   * `__menu.look()` lets it go; `__menu.now()` says what is on, how far into it, and the round's order (a star by
   * what is called new); `__menu.as(seen, last)` begins the round again as it is for a visitor who has been shown
   * those scenes and was last here then (ms; null: never).
   */
  dev() {
    (window as unknown as { __menu?: unknown }).__menu = {
      ids: () => this.rows.map((r) => r.id),
      show: (id: string) => {
        if (!this.rows.some((r) => r.id === id)) return false;
        this.asked = id;
        this.spy = null;
        return true;
      },
      look: (p?: number[], l?: number[], fov = 50) => {
        this.spy = p && l ? { p: V(p[0], p[1], p[2]), l: V(l[0], l[1], l[2]), fov } : null;
      },
      now: () => ({ id: this.order[this.at]?.id ?? '', t: this.t, fresh: this.order[this.at]?.fresh ?? false, order: this.order.map((o) => (o.fresh ? `${o.id}*` : o.id)) }),
      as: (seen: string[], last: number | null) => {
        this.seen = new Set(seen);
        this.last = last;
        this.over();
        this.spy = null;
        this.at = -1;
        this.next = 0;
        this.air = 0.6;
        this.round();
      },
    };
  }

  // ------------------------------------------------------------ people

  /** what it holds: its own, unless a scene hands it something else ('none': nothing) */
  arm(e: Extra, key = 'own') {
    if (e.kit === key) return;
    if (key === 'none') {
      e.body.setHeld(null, null, 'rifle', true);
      e.kit = key;
      return;
    }
    const k = e.kits.get(key);
    if (!k) return;
    // (at once: each of these scenes is cut to)
    e.body.setHeld(k.obj, k.grips, k.kind, true);
    e.kit = key;
    e.weapon = k.kind === 'pistol' ? 'pistol' : 'rifle';
    e.quiet = k.quiet;
  }
  put(e: Extra, x: number, z: number, yaw: number) {
    this.arm(e);
    e.pos.set(x, this.ground(x, z), z);
    e.vel.set(0, 0, 0);
    e.yaw = yaw;
    e.pitch = 0;
    e.crouch = e.aim = e.dead = false;
    e.on = true;
    e.nextShot = 0;
    e.body.clearWounds();
    e.body.setHold(null);
    // (one of the infected is after somebody unless a scene says it has seen nobody)
    if (e.body.sick) Object.assign(e.body.sick, { claw: -1, roused: 1 });
    // (a body that fell in the last scene is stood up before it is seen again)
    e.body.update(0.05, e.pos, e.vel, e.yaw, false, false);
  }
  /** as `put`, on a floor that is not the ground's: a ward a storey up, a passage under the ground */
  set(e: Extra, at: THREE.Vector3, yaw: number) {
    this.put(e, at.x, at.z, yaw);
    e.pos.y = at.y;
    e.body.update(0.05, e.pos, e.vel, e.yaw, false, false);
  }
  /** on its feet toward a place at so many metres a second */
  go(e: Extra, x: number, z: number, speed: number, dt: number) {
    const dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05 || e.dead) return e.vel.set(0, 0, 0);
    const s = Math.min(speed, d / Math.max(dt, 1e-3));
    e.vel.set((dx / d) * s, 0, (dz / d) * s);
    e.pos.x += e.vel.x * dt;
    e.pos.z += e.vel.z * dt;
    e.pos.y = this.ground(e.pos.x, e.pos.z);
    const want = Math.atan2(-dx, -dz);
    e.yaw += Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw)) * Math.min(1, dt * 8);
  }
  /**
   * How fast somebody goes who is to stop at a place: at their own pace until the last steps, and slower over
   * those, down to all but nothing as they arrive. (Told to go at one speed until they are there, a body stops
   * dead from a walk, and a lens that goes with it stops dead too.)
   */
  pace(e: Extra, to: THREE.Vector3, speed: number) {
    return Math.min(speed, 0.25 + Math.hypot(to.x - e.pos.x, to.z - e.pos.z) * 1.5);
  }
  /** as `go`, across a floor that is not the ground's: it keeps the height it stands at */
  walk(e: Extra, x: number, z: number, speed: number, dt: number) {
    const y = e.pos.y;
    this.go(e, x, z, speed, dt);
    e.pos.y = y;
  }
  /** a shot: the flash of it, and (if it is meant to land) what it does to whoever it is at */
  fire(from: Extra, at: Extra | null) {
    const m = from.muzzle(_a);
    const dir = at ? at.chest(_b).sub(m).normalize() : from.fwd(_b);
    this.h.effects.muzzle(m, dir, from.weapon === 'rifle', from.quiet, from.quiet ? 0 : from.weapon === 'rifle' ? 0.42 : 0.2);
    if (!at || at.dead) return;
    const hit = at.chest(_c);
    hit.y += at.sick ? 0.3 : 0.1;
    this.h.effects.bleed(hit, dir, 1);
    at.body.wound(hit, dir, 0.07, true);
    at.body.setDeath(Math.abs(Math.sin(at.yaw) * dir.x + Math.cos(at.yaw) * dir.z) > 0.4 ? (-Math.sin(at.yaw) * dir.x - Math.cos(at.yaw) * dir.z > 0 ? 1 : 0) : 2);
    at.dead = true;
    at.vel.set(0, 0, 0);
  }
  /**
   * A lens that keeps what it is looking at in the right-hand part of the picture: the menu
   * has the left. (`right` is how far over, as a part of half the picture's width.)
   */
  lens(p: THREE.Vector3, subject: THREE.Vector3, fov: number, right = 0.3): View {
    const to = _a.copy(subject).sub(p), dist = to.length();
    const side = _b.set(-to.z, 0, to.x).normalize();
    const half = Math.tan((fov * Math.PI) / 360) * (innerWidth / Math.max(1, innerHeight));
    return { p, l: subject.clone().addScaledVector(side, -right * dist * half), fov };
  }

  /**
   * Every scene there is. A row is all that has to be added for a new one, beside the function that makes it: see
   * the head of this file. The order here is the order of an ordinary round: a fight and then something to look at,
   * turn about, no two of the guns seen close one after the other, and no two rooms. (Scenes of one day are shown
   * to somebody new in this order too: so a building is seen from outside before the room in it is.)
   *
   * `added` is the day of the changelog's entry (public/changelog/index.html): first playable on the 1st of October
   * 2026; supply drops on the 6th; the infected on the 8th; the gas, the campfires, the bunker and its two guns on
   * the 9th; the army's camp on the 10th; the AK, the AR-15 and burying on the 11th; the hospital, the police
   * headquarters and the village's streets on the 12th; the snow on the mountain and the gas over the bunker on
   * the 13th.
   *
   * (Each row is written the one way, on a line of its own beginning `{ id: '…', added: '…', phone: …, make:`. The
   * test reads the table as it is written, since this file cannot be run without the game: test/menu-order.test.ts.)
   */
  static readonly TABLE: Row[] = [
    { id: 'raid', added: '2026-10-25', phone: false, make: raid },
    { id: 'chase', added: '2026-10-08', phone: true, make: (m) => m.chase() },
    { id: 'headquarters', added: '2026-10-12', phone: false, make: (m) => m.headquarters() },
    { id: 'ak', added: '2026-10-11', phone: false, make: (m) => m.rifle(m.men[1], 'ak', 'The AK · thirty rounds, for as long as the trigger is held', -176, 4) },
    { id: 'wolves', added: '2026-10-24', phone: false, make: wolfPack },
    { id: 'bury', added: '2026-10-11', phone: true, make: (m) => m.bury() },
    { id: 'firefight', added: '2026-10-01', phone: true, make: (m) => m.firefight() },
    { id: 'snow', added: '2026-10-13', phone: false, make: (m) => m.snow() },
    { id: 'felling', added: '2026-10-25', phone: false, make: sawLogs },
    { id: 'cells', added: '2026-10-12', phone: false, make: (m) => m.cells() },
    { id: 'deagle', added: '2026-10-09', phone: true, make: (m) => m.sidearm() },
    { id: 'campfire', added: '2026-10-09', phone: true, make: (m) => m.campfire() },
    { id: 'kupol', added: '2026-10-31', phone: false, make: kupol },
    { id: 'mesa', added: '2026-10-31', phone: false, make: mesa },
    { id: 'canyon', added: '2026-10-17', phone: false, make: canyon },
    { id: 'stand', added: '2026-10-08', phone: true, make: (m) => m.stand() },
    { id: 'bear', added: '2026-10-24', phone: false, make: bearCharge },
    { id: 'hospital', added: '2026-10-12', phone: false, make: (m) => m.hospital() },
    { id: 'ar15', added: '2026-10-11', phone: false, make: (m) => m.rifle(m.men[2], 'ar15', 'The AR-15 · holographic sight, foregrip and a light', 14, 2, true) },
    { id: 'forge', added: '2026-10-25', phone: false, make: forge },
    { id: 'gasbank', added: '2026-10-13', phone: false, make: (m) => m.gasbank() },
    { id: 'ward', added: '2026-10-12', phone: false, make: (m) => m.ward() },
    { id: 'drop', added: '2026-10-06', phone: true, make: (m) => m.drop() },
    { id: 'benelli', added: '2026-10-09', phone: true, make: (m) => m.shotgun() },
    { id: 'fort', added: '2026-10-14', phone: false, make: fortFlight },
    { id: 'street', added: '2026-10-12', phone: true, make: (m) => m.street() },
    { id: 'morgue', added: '2026-10-12', phone: false, make: (m) => m.morgue() },
    { id: 'works', added: '2026-10-09', phone: true, make: (m) => m.works() },
    { id: 'camp', added: '2026-10-10', phone: false, make: (m) => m.camp() },
    { id: 'bunker', added: '2026-10-09', phone: false, make: (m) => m.bunker() },
  ];

  // ------------------------------------------------------------ each frame

  /** the hour behind the menu now: the scene's own, or the menu's day */
  get hour() {
    return (this.at >= 0 ? this.order[this.at] : this.you)?.v.hour ?? DAY.menu;
  }

  /** Another body picked: it is theirs at once, and the menu goes back to the view of them and stays a while. */
  pick(body: number) {
    this.body = body;
    if (!this.you) return;
    this.you.who.body.wardrobe.setBody(body);
    if (this.at >= 0) {
      this.next = this.at;
      this.home();
    }
    this.air = HOME.held;
  }

  /** from a scene back to whoever is picked, or to the view from the air */
  home(seconds = HOME.again) {
    this.over();
    this.at = -1;
    this.air = seconds;
    this.fade = 1;
    for (const drop of this.near.splice(0)) drop();
    if (!this.you) return;
    this.you.v.setup();
    this.you.who.on = true;
  }

  /** the round that is shown next: what this visitor has not been shown first (see `menuOrder`) */
  round() {
    this.order = menuOrder(this.rows, this.seen, this.last, Date.now()).map((o) => ({ ...o, v: this.rows.find((r) => r.id === o.id)!.v }));
  }
  /** a scene has been on long enough to count as shown: it is written down as one this visitor has seen */
  note(id: string) {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    // (and whatever another window of the game has written down since: both are this visitor's)
    for (const s of remember(id, MenuScenes.TABLE)) this.seen.add(s);
  }
  /**
   * What the scene that comes next wants before it is cut to, with so long left of what is on now: whatever of its
   * own has to be going by then (see Vignette.early), and the pictures of what it shows close (Vignette.close).
   */
  ahead(next: Vignette | undefined, left: number, dt: number) {
    if (next?.early && left <= (next.lead ?? 0)) next.early(dt);
    if (next?.close && left <= SHARP_AHEAD && this.soon?.v !== next) {
      for (const drop of this.soon?.drops ?? []) drop();
      this.soon = { v: next, drops: next.close().map((o) => assets.sharpen(o, true)) };
    }
  }

  /**
   * @returns whether a scene has the camera (if not, it is the caller's: the view from the air)
   */
  update(dt: number, cam: THREE.PerspectiveCamera): boolean {
    if (!this.ready && !this.you) return false;
    dt = Math.min(dt, 0.05);
    if (this.asked) {
      // (development: a scene asked for by its id is cut to at once)
      const k = this.order.findIndex((o) => o.id === this.asked);
      this.asked = null;
      if (k >= 0) {
        this.over();
        this.begin(k);
      }
    }
    if (this.spy) {
      // (development: the lens held where it was put, with nobody about)
      this.over();
      this.at = -1;
      this.air = 0.5;
      this.caption = '';
      this.fade = 0;
      return this.aim(cam, this.spy);
    }
    if (this.at < 0) {
      // between scenes: whoever is picked (the air, until they have come), then into the next scene through a cut
      // (which is not to be made until the cast has come)
      if (this.ready) this.air -= dt;
      this.caption = '';
      this.fade = this.ready && this.air < CUT.out ? 1 - Math.max(0, this.air) / CUT.out : Math.max(0, this.fade - dt / CUT.in);
      if (this.ready) this.ahead(this.order[this.next]?.v, this.air, dt);
      if (!this.ready || this.air > 0) {
        if (!this.you) return false;
        this.youT += dt;
        this.act(this.you.who, dt);
        return this.aim(cam, this.you.v.view(this.youT));
      }
      this.begin(this.next);
    }
    this.t += dt;
    if (this.t >= this.order[this.at].v.seconds) {
      this.over();
      const next = this.at + 1, done = next >= this.order.length;
      // (the round is done: the next one is as this visitor now stands)
      if (done) this.round();
      this.next = done ? 0 : next;
      if (done || (this.you && next % HOME.every === 0)) {
        this.home();
        if (!this.you) return false;
        return this.aim(cam, this.you.v.view(this.youT));
      }
      this.begin(next);
    }
    const on = this.order[this.at], now = on.v;
    if (!this.noted && this.t >= SHOWN_AFTER) {
      this.noted = true;
      this.note(on.id);
    }
    this.ahead(this.order[this.at + 1]?.v, now.seconds - this.t, dt);
    this.caption = (on.fresh ? NEW : '') + now.caption;
    this.fade = Math.max(1 - this.t / CUT.in, (this.t - (now.seconds - CUT.out)) / CUT.out, 0);
    now.tick(this.t, dt);
    for (const e of this.cast()) this.act(e, dt);
    return this.aim(cam, now.view(this.t));
  }

  /** one of the cast, this frame */
  act(e: Extra, dt: number) {
    e.body.root.visible = e.on;
    if (e.on) e.body.update(dt, e.pos, e.vel, e.yaw, e.crouch, e.dead, false, e.pitch, true, e.aim && !e.dead);
  }

  aim(cam: THREE.PerspectiveCamera, view: View) {
    cam.position.copy(view.p);
    cam.up.set(0, 1, 0);
    cam.lookAt(view.l);
    cam.fov = view.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return true;
  }

  /** the scene that was on is over: everybody out of sight */
  over() {
    for (const e of this.cast()) {
      e.on = false;
      e.body.root.visible = false;
    }
  }

  begin(k: number) {
    this.at = k;
    this.t = 0;
    this.noted = false;
    for (const e of this.cast()) e.on = false;
    const v = this.order[k].v;
    v.setup();
    // (What this one shows close has been asked for already, a few seconds back, unless it was cut to out of turn;
    // and it is asked for before what the last one showed is let go of: a thing in both is never without its pictures.)
    const was = [...this.near, ...(this.soon && this.soon.v !== v ? this.soon.drops : [])];
    this.near = this.soon?.v === v ? this.soon.drops : (v.close?.() ?? []).map((o) => assets.sharpen(o, true));
    this.soon = null;
    for (const drop of was) drop();
  }
}

// The methods that live in menu-scenes/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that menu-scenes.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: MenuScenes, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface MenuScenes {
  no: Methods<typeof findMethods>['no'];
  ground: Methods<typeof findMethods>['ground'];
  road: Methods<typeof findMethods>['road'];
  spot: Methods<typeof findMethods>['spot'];
  building: Methods<typeof findMethods>['building'];
  on: Methods<typeof findMethods>['on'];
  index: Methods<typeof findMethods>['index'];
  count: Methods<typeof findMethods>['count'];
  open: Methods<typeof findMethods>['open'];
  rough: Methods<typeof findMethods>['rough'];
  grass: Methods<typeof findMethods>['grass'];
  byRoad: Methods<typeof findMethods>['byRoad'];
  clear: Methods<typeof findMethods>['clear'];
  way: Methods<typeof findMethods>['way'];
  room: Methods<typeof findMethods>['room'];
  chase: Methods<typeof fightsMethods>['chase'];
  firefight: Methods<typeof fightsMethods>['firefight'];
  stand: Methods<typeof fightsMethods>['stand'];
  sidearm: Methods<typeof fightsMethods>['sidearm'];
  shotgun: Methods<typeof fightsMethods>['shotgun'];
  rifle: Methods<typeof fightsMethods>['rifle'];
  street: Methods<typeof fightsMethods>['street'];
  hospital: Methods<typeof placesMethods>['hospital'];
  ward: Methods<typeof placesMethods>['ward'];
  morgue: Methods<typeof placesMethods>['morgue'];
  cells: Methods<typeof placesMethods>['cells'];
  headquarters: Methods<typeof placesMethods>['headquarters'];
  works: Methods<typeof placesMethods>['works'];
  spadeLens: Methods<typeof countryMethods>['spadeLens'];
  glade: Methods<typeof countryMethods>['glade'];
  bury: Methods<typeof countryMethods>['bury'];
  campfire: Methods<typeof countryMethods>['campfire'];
  drop: Methods<typeof countryMethods>['drop'];
  snow: Methods<typeof countryMethods>['snow'];
  gasbank: Methods<typeof countryMethods>['gasbank'];
  camp: Methods<typeof countryMethods>['camp'];
  bunker: Methods<typeof countryMethods>['bunker'];
}
for (const part of [findMethods, fightsMethods, placesMethods, countryMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(MenuScenes.prototype, name, { ...d, enumerable: false });
}
