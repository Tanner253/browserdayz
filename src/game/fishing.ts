// Fishing as the game has it (2026-12-27; the owner: "we need fishing and a fishing rod etc."; the rules are
// src/sim/fishing.ts, the server's side server/fishing.ts). With a rod in the hands the left button throws the line at the
// water looked at; its float lies and rides there; the server says when it is pulled under, and the button again strikes:
// a fish comes in on the line, or an empty hook. Played alone, this game keeps the line itself by the same rules.
// Everybody near sees each other's lines, floats and fish.

import * as THREE from 'three';
import { FISHING, RODS, cast, fishOf, stillThere, strike, type Line } from '../sim/fishing';
import { ITEMS, makeItem } from '../sim/items';
import { worn } from '../sim/gather';
import type { Waters } from '../sim/water';
import type { S2C } from '../net/protocol';
import { SEA_LEVEL } from '../world/worldgen';
import { assets } from '../core/assets';
import { audio } from '../core/audio';
import type { Game } from './game';

/** seconds a throw takes (the float leaves the rod LEAVES of the way through it), and the winding in of a line */
const THROW = 1.05, LEAVES = 0.52, WIND = 1.1;
/** a fish fights: longer to wind in than a bare float, and it hangs at the tip a moment to be looked at */
const FIGHT = 2.2, HANGS = 1.1;
/** points along a line drawn, and how much of a float stands under the water */
// (the float is drawn half as big again as it is: at eight metres its orange tip was three pixels)
const POINTS = 20, DRAUGHT = 0.085, BIG = 1.6;

/** One line seen: from a rod's tip to its float, and what is on it. */
interface Seen {
  at: THREE.Vector3;
  /** 'wait' (the rod still being swung), 'fly', 'lie', 'bite', 'in' */
  k: 'wait' | 'fly' | 'lie' | 'bite' | 'in';
  t: number;
  from: THREE.Vector3;
  now: THREE.Vector3;
  float: THREE.Object3D;
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  fish?: THREE.Object3D;
  gulp: number;
  /** seconds since the fish last tried the worm (or took it), and its shape under the float: how near it has come, 0..1 */
  tried: number;
  shape?: THREE.Object3D;
  near: number;
}
/** a fish seen from over the water is its dark back and no more. (Solid: what is see-through is drawn after the water has taken its picture of what is under it) */
const DEEP = new THREE.MeshBasicMaterial({ color: 0x101c17 });
/** how hard the worm is tugged, so long after a fish has tried it: two short pulls */
const tugged = (t: number) => (t > 0.9 ? 0 : Math.max(0, Math.sin(t * 14)) * Math.exp(-t * 2.4));
const _tip = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();

export class Fishing {
  /** every line seen, by its player's number (0: played alone, one's own) */
  private seen = new Map<number, Seen>();
  /** played alone: the line this game keeps */
  private kept: Line | null = null;
  /** one's own line is out (or on its way), from which rod, thrown from where */
  private mine: { rod: string; from: [number, number]; at: THREE.Vector3; struck: boolean } | null = null;
  private float: THREE.Object3D | null = null;
  private reelT = 0;
  private time = 0;
  private stuff = new THREE.LineBasicMaterial({ color: 0x9da199, transparent: true, opacity: 0.8 });

  constructor(private g: Game, private waters: Waters | undefined, private ground: (x: number, z: number) => number) {
    g.fishing = this;
  }

  /** whether a line of one's own is out */
  get out() {
    return !!this.mine;
  }

  private get me() {
    return this.g.online ? this.g.net.id : 0;
  }

  /** what is said at the foot of the screen with a rod in the hands: nothing away from water */
  prompt(): string | null {
    const rod = this.g.weapons.equippedItem?.id;
    if (!rod || !RODS[rod] || this.g.use) return null;
    if (this.mine) return this.g.touch ? '<small>Watch the float: tap fire when it goes under</small>' : '<small>Watch the float: the left button strikes when it goes under</small>';
    if (!this.aim(RODS[rod].reach)) return null;
    if (!this.worms()) return '<small>Nothing on the hook: dig up worms with a shovel or a knife</small>';
    return this.g.touch ? '<small>Tap fire to cast</small>' : '<small>The left button casts</small>';
  }

  private worms() {
    let n = 0;
    for (const it of this.g.inv.everything().values()) if (it.id === FISHING.bait) n += it.qty;
    return n;
  }

  /** the water looked at within a rod's throw; looked at further off or level, the furthest it throws that way */
  private aim(reach: number): THREE.Vector3 | null {
    const w = this.g.water, cam = this.g.s.r.camera, me = this.g.player.pos;
    if (!w) return null;
    cam.getWorldDirection(_d);
    if (_d.y > 0.45) return null;
    const flat = Math.hypot(_d.x, _d.z) || 1;
    let last: THREE.Vector3 | null = null;
    for (let r = 1.5; r <= reach - 0.3; r += 0.4) {
      const x = me.x + (_d.x / flat) * r, z = me.z + (_d.z / flat) * r, here = w.over(x, z);
      if (!here || here.depth < FISHING.deep || Math.abs(here.surface - me.y) > 11) {
        if (cam.position.y + (_d.y / flat) * r < this.ground(x, z) - 0.2) break;
        continue;
      }
      last = new THREE.Vector3(x, here.surface, z);
      if (cam.position.y + (_d.y / flat) * r <= here.surface) break;
    }
    return last;
  }

  /** the left button with a rod in the hands: thrown, struck, or (no water that way) nothing of ours */
  private press(): boolean {
    const g = this.g, it = g.weapons.equippedItem;
    if (!it || !RODS[it.id] || g.use) return false;
    if (this.mine) return this.pull(), true;
    const at = this.aim(RODS[it.id].reach);
    if (!at) return false;
    const p = g.player.pos;
    const l = cast({ rod: it.id, uid: it.uid, x: at.x, z: at.z, px: p.x, py: p.y, pz: p.z, bait: this.worms() }, this.waters, this.ground, SEA_LEVEL, performance.now());
    if (typeof l === 'string') return g.hud.note(l, 'warn'), true;
    this.mine = { rod: it.id, from: [p.x, p.z], at, struck: false };
    if (g.online) g.net.send({ t: 'cast', u: it.uid, x: at.x, z: at.z });
    else this.kept = l;
    g.weapons.cast(THROW);
    audio.whoosh(0.1);
    this.show(this.me, at);
    return true;
  }

  /** struck (or brought in early): the rod lifted at once, what came of it as whoever keeps the line says */
  private pull() {
    const g = this.g, m = this.mine!, s = this.seen.get(this.me);
    if (m.struck || !s || s.k === 'wait' || s.k === 'fly') return;
    m.struck = true;
    g.weapons.rod.lift = 1;
    audio.whoosh(0);
    if (g.online) g.net.send({ t: 'reel' });
    else if (this.kept) this.settle(performance.now());
  }

  /** played alone: what the line had on it */
  private settle(now: number) {
    const g = this.g, l = this.kept!;
    this.kept = null;
    const r = strike(l, now);
    if (r.bait) g.inv.take(FISHING.bait, 1);
    if (r.fish) {
      const rod = g.inv.everything().get(l.uid);
      if (rod) {
        rod.cond = worn(rod.id, rod.cond);
        if (rod.cond <= 0) g.hud.note(`Your ${ITEMS[rod.id].name.toLowerCase()} is ruined`, 'warn');
      }
      g.kitUp({ t: 'kit', name: ITEMS[r.fish].name, items: [makeItem(r.fish, 1)], adds: true, gift: `1 ${ITEMS[r.fish].name}` });
    }
    g.inventoryChanged();
    this.onLine({ t: 'line', by: this.me, k: 'in', ...(r.fish ? { fish: r.fish } : r.early ? {} : { why: r.bait ? 'It got away, and took the worm' : 'It got away' }) });
  }

  /** a line's news, from the server or (alone) from here */
  onLine(m: Extract<S2C, { t: 'line' }>) {
    const s = this.seen.get(m.by), own = m.by === this.me;
    if (m.k === 'out') {
      if (m.p && !own) this.show(m.by, new THREE.Vector3(...m.p));
      return;
    }
    if (m.k === 'try') {
      if (s?.k !== 'lie') return;
      s.tried = 0;
      this.gulp(s, 0.35);
      this.shape(s);
      return;
    }
    if (m.k === 'bite') {
      if (!s) return;
      this.shape(s);
      s.k = 'bite';
      s.t = s.gulp = 0;
      this.gulp(s, 1);
      return;
    }
    if (own) {
      this.mine = null;
      this.kept = null;
      if (m.why) this.g.hud.note(m.why, 'warn');
    }
    if (!s) return;
    // (refused before it was thrown: nothing ever flew)
    if (s.k === 'wait') return this.forget(m.by);
    s.k = 'in';
    s.t = 0;
    s.from.copy(s.now);
    if (m.fish) this.hang(s, m.fish);
    this.g.water?.plunge(s.now.x, s.at.y, s.now.z, m.fish ? 0.5 : 0.12);
    audio.plop(s.now, m.fish ? 0.9 : 0.3);
  }

  /** the float pulled under */
  private gulp(s: Seen, much: number) {
    this.g.water?.plunge(s.at.x, s.at.y, s.at.z, 0.16 * much);
    audio.plop(s.at, 0.75 * much);
  }

  private hang(s: Seen, id: string) {
    void this.g.loot.models.get(id).then((tpl) => {
      if (s.k !== 'in' || s.fish) return;
      // (hung by the mouth, its length down the line)
      const body = tpl.group.clone(), hung = new THREE.Group();
      body.rotation.x = -Math.PI / 2;
      hung.add(body);
      body.position.y = -0.24;
      this.g.s.r.scene.add((s.fish = hung));
    }, () => {});
  }

  /** what is at the hook: a fish's own body, dark, under the water by the float */
  private shape(s: Seen) {
    if (s.shape) return;
    const w = this.g.water?.over(s.at.x, s.at.z), into = (s.shape = new THREE.Group());
    into.visible = false;
    this.g.s.r.scene.add(into);
    if (!w) return;
    void this.g.loot.models.get(fishOf(w, SEA_LEVEL)).then((tpl) => {
      if (s.shape !== into) return;
      const body = tpl.group.clone();
      body.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material = DEEP, (o as THREE.Mesh).castShadow = false); });
      into.add(body);
    }, () => {});
  }

  private show(by: number, at: THREE.Vector3) {
    this.forget(by);
    if (!this.float) {
      this.float = new THREE.Group();
      const into = this.float;
      void assets.model('fishing_float').then((m) => {
        // (lit as the world is, shadows and all; and not so, it once gave a thing that is no number, and the glow took it over the whole picture)
        this.g.s.atmo.registerObject(m);
        into.add(m.clone());
        for (const s of this.seen.values()) if (!s.float.children.length) s.float.add(m.clone());
      }, () => {});
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const line = new THREE.Line(geo, this.stuff), float = this.float.clone();
    float.scale.setScalar(BIG);
    line.frustumCulled = false;
    float.visible = line.visible = false;
    this.g.s.r.scene.add(line, float);
    this.seen.set(by, { at, k: 'wait', t: 0, from: at.clone(), now: at.clone(), float, line, gulp: 0, tried: 9, near: 0 });
  }

  private forget(by: number) {
    const s = this.seen.get(by);
    if (!s) return;
    this.g.s.r.scene.remove(s.line, s.float);
    if (s.fish) this.g.s.r.scene.remove(s.fish);
    if (s.shape) this.g.s.r.scene.remove(s.shape);
    s.shape = undefined;
    s.line.geometry.dispose();
    this.seen.delete(by);
  }

  /** the tip of a player's rod: one's own as the eye has it; another's by how they stand (null: they are gone) */
  private tipOf(by: number): THREE.Vector3 | null {
    const g = this.g;
    if (by === this.me) return g.weapons.rodTip(g.s.r.camera, _tip) ?? _tip.copy(g.s.r.camera.position).setY(g.s.r.camera.position.y - 0.3);
    const r = g.remotes.get(by);
    if (!r?.alive) return null;
    const s = this.seen.get(by)!, dx = s.at.x - r.pos.x, dz = s.at.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
    return _tip.set(r.pos.x + (dx / d) * 0.45, r.pos.y + 2.6, r.pos.z + (dz / d) * 0.45);
  }

  update(dt: number) {
    const g = this.g;
    // (the hands are made after the world's waters are laid)
    if (!g.weapons) return;
    if (!this.time) g.weapons.onRod = () => this.press();
    const rod = g.weapons.rod;
    this.time += dt;
    if (this.mine) {
      const m = this.mine, p = g.player, away = p.dead || g.weapons.equippedItem?.id !== m.rod || Math.hypot(p.pos.x - m.from[0], p.pos.z - m.from[1]) > FISHING.stray;
      if (this.kept && !this.g.online) {
        const s = this.seen.get(this.me), now = performance.now();
        if (away || !stillThere(this.kept, p.pos.x, p.pos.z)) this.onLine({ t: 'line', by: this.me, k: 'in', why: 'The line has come in' });
        else if (now > this.kept.gone + 400) this.settle(now);
        else if (now >= this.kept.bite && s?.k === 'lie') this.onLine({ t: 'line', by: this.me, k: 'bite' });
        else if (now >= (this.kept.tries[0] ?? Infinity)) (this.kept.tries.shift(), this.onLine({ t: 'line', by: this.me, k: 'try' }));
      } else if (away && !m.struck) {
        m.struck = true;
        g.net.send({ t: 'reel' });
      }
    }
    const own = this.seen.get(this.me);
    rod.out = !!own && own.k !== 'wait';
    rod.reel = own?.k === 'in' && own.t < (own.fish ? FIGHT : WIND);
    rod.pull = !own ? 0 : own.k === 'bite' ? 0.28 + 0.16 * Math.sin(this.time * 17) : own.k === 'in' ? (own.fish ? 0.62 + 0.16 * Math.sin(this.time * 11) : 0.16) : own.k === 'lie' ? 0.03 + 0.12 * tugged(own.tried) : 0;
    if (rod.reel && (this.reelT -= dt) < 0) {
      this.reelT = 0.055;
      audio.click(2300, 0.07, 0.008);
    }
    for (const [by, s] of this.seen) this.draw(by, s, dt);
  }

  /** the fish under the float: in from the deep when it first tries the worm, round it, and at it when it takes it */
  private swim(s: Seen, dt: number) {
    if (!s.shape) return;
    s.near = Math.min(1, s.near + dt * 0.7);
    const bite = s.k === 'bite', far = bite ? 0.12 : 0.28 + (1 - s.near) * 2.2 + 0.3 * (1 - tugged(s.tried)), a = s.at.x * 7 + this.time * (bite ? 5 : 0.9);
    s.shape.visible = s.near > 0.05;
    s.shape.position.set(s.at.x + Math.cos(a) * far, s.at.y - (bite ? 0.2 : 0.24 + (1 - s.near) * 0.5), s.at.z + Math.sin(a) * far);
    s.shape.rotation.set(0, -a + Math.sin(this.time * (bite ? 22 : 7)) * 0.16, 0);
  }

  private draw(by: number, s: Seen, dt: number) {
    const tip = this.tipOf(by), w = this.g.water;
    if (!tip) return this.forget(by);
    s.t += dt;
    let slack = 0.05;
    if (s.k === 'wait') {
      if (s.t < THROW * LEAVES) return;
      s.k = 'fly';
      s.t = 0;
      s.from.copy(tip);
      s.float.visible = s.line.visible = true;
    }
    if (s.k === 'fly') {
      const k = Math.min(1, s.t / (FISHING.flight - THROW * LEAVES + 0.35));
      s.now.lerpVectors(s.from, s.at, k);
      s.now.y += Math.sin(k * Math.PI) * (0.5 + 0.09 * s.from.distanceTo(s.at)) * (1 - 0.35 * k);
      slack = 0.12;
      s.float.rotation.set(s.t * 9, 0, s.t * 5);
      if (k >= 1) {
        s.k = 'lie';
        s.t = 0;
        w?.plunge(s.at.x, s.at.y, s.at.z, 0.1);
        audio.plop(s.at, 0.45);
      }
    } else if (s.k === 'lie' || s.k === 'bite') {
      const here = w?.over(s.at.x, s.at.z), bob = w?.bob(s.at.x, s.at.z, this.time, (here?.flow[2] ?? 0) > 0) ?? 0;
      // (dropped in, it goes under, comes up and settles; pulled, it goes down in jerks and off to one side)
      const land = s.k === 'lie' ? -0.09 * Math.exp(-s.t * 3.2) * Math.cos(s.t * 9) : 0, pulled = s.k === 'bite' ? Math.min(1, s.t * 7) * (0.13 + 0.05 * Math.sin(s.t * 13)) : 0;
      // (tried: a twitch and a dip, and up again)
      const twitch = s.k === 'lie' ? tugged((s.tried += dt)) : 0;
      this.swim(s, dt);
      s.now.set(s.at.x + pulled * Math.sin(s.t * 5) * 1.2 + twitch * 0.05, s.at.y - DRAUGHT + bob + land - pulled - twitch * 0.06, s.at.z + pulled * Math.cos(s.t * 4) * 1.2);
      s.float.rotation.set(0.12 * Math.sin(this.time * 1.7 + s.at.x) + pulled * 3, 0, 0.12 * Math.cos(this.time * 1.3) + pulled * 2 + twitch * 0.5);
      slack = s.k === 'bite' ? 0.004 : 0.045;
      if ((s.gulp += dt) > (s.k === 'bite' ? 0.45 : 1.7)) {
        s.gulp = 0;
        if (s.k === 'bite') this.gulp(s, 0.5);
        else w?.ripples.stir(s.at.x, s.at.z, 0.07, 0.006);
      }
    } else {
      if (s.shape) s.shape.visible = false;
      // wound in: across the water first, and up to the rod at the end
      const wind = s.fish ? FIGHT : WIND, k = Math.min(1, s.t / wind), e = k * k * (3 - 2 * k);
      s.now.lerpVectors(s.from, tip, e);
      if (e < 0.75) s.now.y = s.at.y + (s.fish ? 0.02 : -0.02) + Math.max(0, e - 0.5) * (tip.y - s.at.y) * 2 * (e - 0.5);
      if ((s.gulp += dt) > 0.12 && e < 0.7) {
        s.gulp = 0;
        w?.ripples.stir(s.now.x, s.now.z, s.fish ? 0.16 : 0.08, s.fish ? 0.045 : 0.012);
        if (s.fish) this.g.effects.splash(_p.copy(s.now).setY(s.at.y), 0.18);
      }
      slack = 0;
      if (s.fish) {
        s.fish.position.copy(s.now).setY(s.now.y - 0.05);
        const swim = e < 0.7 ? 1 : 0;
        s.fish.rotation.set(swim * 1.2, Math.atan2(tip.x - s.now.x, tip.z - s.now.z), Math.sin(this.time * 24) * 0.3, 'YXZ');
      }
      if (k >= 1 && s.t > wind + (s.fish ? HANGS : 0)) return this.forget(by);
    }
    s.float.position.copy(s.now);
    // the line, slack between the tip and the float and lying on the water where it would hang through it
    const P = s.line.geometry.getAttribute('position') as THREE.BufferAttribute, long = tip.distanceTo(s.now), sag = slack * long;
    const top = s.k === 'lie' || s.k === 'bite' ? 0.18 : 0;
    for (let i = 0; i < POINTS; i++) {
      const k = i / (POINTS - 1);
      _p.lerpVectors(tip, s.now, k);
      _p.y += -sag * 4 * k * (1 - k) + top * k;
      if (s.k === 'lie' && _p.y < s.at.y + 0.004) _p.y = s.at.y + 0.004;
      P.setXYZ(i, _p.x, _p.y, _p.z);
    }
    P.needsUpdate = true;
  }
}
