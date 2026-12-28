// The scenes out of doors and under the ground: a stash buried, a fire, a drop, the snow, the gas, the camp, the bunker.
// (Methods of MenuScenes cut out of menu-scenes.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// MenuScenes.prototype as the file loads. Nothing in them was changed but `this: MenuScenes` said as the first parameter.)

import * as THREE from 'three';
import { bunkerAt, BUNKER, bunkerLocal } from '../../sim/bunker';
import { fireSpots } from '../../sim/fires';
import { noBurying, BURY } from '../../sim/stash';
import { SNOW, bunkerPlace } from '../../world/worldgen';
import type { Stash } from '../loot';
import { V, _a, _b, _c, ease, mix, type Extra, type Vignette, type MenuScenes } from '../menu-scenes';

export const countryMethods = {
  /**
   * Where the lens is while a case is buried, for a man stood at a place and facing a way: before him and to his
   * left, low, looking back at him over the case (the ninth film's 'bury-near'). @param k how far through the scene, 0..1
   */
  spadeLens(this: MenuScenes, at: THREE.Vector3, yaw: number, k: number) {
    const f = _a.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    return at.clone().addScaledVector(f, 0.9 + mix(2.4, 2.0, k)).add(_b.set(f.z, 0, -f.x).multiplyScalar(mix(3.0, 2.6, k)));
  },

  /**
   * A place to bury something: out in the country where the game lets a spade be put in (`noBurying`), in a wood but
   * with nothing standing on it for a step or two round, near enough level, and not deep in grass. And which way
   * the man who digs there faces, so that neither he nor the lens that watches him has a tree in the way.
   */
  glade(this: MenuScenes): { at: THREE.Vector3; yaw: number } | null {
    const w = this.h.world, c = w.pois[0];
    let best: { at: THREE.Vector3; yaw: number } | null = null, top = -1e9;
    for (let R = 150; R <= 330; R += 12) {
      for (let a = 0; a < Math.PI * 2; a += 0.11) {
        const at = this.on(c.x + Math.cos(a) * R, c.z + Math.sin(a) * R);
        if (this.count(at.x, at.z, 2.6, true) || noBurying(at.x, at.y, at.z, at.y, w.pois, w.buildings) || this.byRoad(at.x, at.z, 25)) continue;
        const rough = this.rough(at.x, at.z, 3), wood = this.count(at.x, at.z, 22);
        const score = Math.min(wood, 16) - rough * 10 - this.grass(at.x, at.z) * 8;
        if (rough > 0.5 || wood < 6 || score <= top) continue;
        for (let k = 0; k < 8; k++) {
          const yaw = k * 0.785 + 0.3;
          const eyes = [this.spadeLens(at, yaw, 0), this.spadeLens(at, yaw, 1)];
          if (eyes.some((p) => Math.abs(this.ground(p.x, p.z) - at.y) > 0.45 || this.count(p.x, p.z, 1.3, true) || !this.open(p, at, 0.8))) continue;
          best = { at, yaw };
          top = score;
          break;
        }
      }
    }
    return best;
  },

  /**
   * A case goes under the ground. He is at it with the shovel as the scene opens, one stroke after another for as
   * long as the game makes anybody dig; then the case is gone and there is turned earth where it lay, and he
   * straightens and looks about him. Somebody keeps watch a few steps off with her back to him.
   */
  bury(this: MenuScenes): Vignette | null {
    const man = this.men[0], watch = this.men[1];
    // (it is asked for again here: its model may not have come when the cast was made, and the scene was being lost)
    const spade = this.h.held('shovel', []);
    if (spade && !man.kits.has('shovel')) man.kits.set('shovel', { ...spade, quiet: false });
    if (!man.kits.has('shovel')) return this.no('bury', 'there is no shovel to be held');
    const g = this.glade();
    if (!g) return this.no('bury', 'no glade was found to bury anything in');
    const { at, yaw } = g;
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const box = this.on(at.x + f.x * 0.9, at.z + f.z * 0.9);
    // (The watcher: beyond him from where the lens is, and to the right of him in the picture. The first of three
    // places that has no tree standing on it; in a glade where all three have, he digs alone.)
    const eye0 = this.spadeLens(at, yaw, 0), to = at.clone().sub(eye0).setY(0).normalize();
    const POSTS: [number, number][] = [[3.2, 1.7], [4.4, 0.6], [3.6, 2.8]];
    const post = POSTS.map(([far, right]) => this.on(at.x + to.x * far - to.z * right, at.z + to.z * far + to.x * right)).find((p) => !this.count(p.x, p.z, 0.9, true)) ?? null;
    const away = post ? Math.atan2(-(post.x - at.x), -(post.z - at.z)) : 0;
    let lain: Stash | null = null;
    void this.h.stash('stash_kit', box.x, box.z, yaw + 0.5).then((st) => {
      if (this.gone) return st.dispose(this.h.scene);
      this.stashes.push((lain = st));
    }, () => {});
    // (A stroke of the spade is what the game gives whoever digs, and what everybody near sees of it: the swing of
    // the thing in the fist, 1.15 s of it, and the next when that one is done. See DIG_STROKE in src/game/weapons.ts.)
    const STROKE = 1.15, done = 0.2 + BURY.seconds, seconds = 9;
    let struck = -1, under = false;
    return {
      caption: `Out in the country · a shovel buries a stash in ${BURY.seconds} seconds`,
      seconds,
      close: () => [man.kits.get('shovel')!.obj],
      setup: () => {
        struck = -1;
        under = false;
        this.put(man, at.x, at.z, yaw);
        this.arm(man, 'shovel');
        man.pitch = -0.5;
        if (post) this.put(watch, post.x, post.z, away);
        lain?.setBuried(false);
      },
      tick: (t) => {
        const n = Math.floor((t - 0.2) / STROKE);
        if (t >= 0.2 && t < done - 0.3 && n > struck) {
          struck = n;
          man.body.swing(false, STROKE);
        }
        if (t >= done && !under) {
          under = true;
          lain?.setBuried(true);
        }
        // (he straightens, and looks over his shoulder at the wood and back: a look, with his feet where they were)
        man.pitch = -0.5 * (1 - ease(t, done + 0.2, done + 0.9));
        man.yaw = yaw - 0.6 * Math.sin(Math.PI * ease(t, done + 0.8, seconds));
        watch.yaw = away + 0.3 * Math.sin(t * 0.7);
      },
      view: (t) => {
        const k = Math.min(1, t / seconds), p = this.spadeLens(at, yaw, k);
        p.y = this.ground(p.x, p.z) + mix(0.95, 0.82, k);
        return this.lens(p, at.clone().lerp(box, 0.6).setY(at.y + mix(0.95, 0.72, k)), 44, 0.26);
      },
    };
  },

  /**
   * A fire in one of the map's stone rings, and three of them sat round it. The flames and the smoke are the
   * game's own (what it draws over a ring that somebody has lit: Effects.campfire), said straight to it, so that
   * nothing is lit that a game then starting would find alight, and none of it is heard.
   */
  campfire(this: MenuScenes): Vignette | null {
    const three = [this.men[1], this.men[3], this.men[0]];
    // (where each sits, from the fire: so far beyond it from the lens, so far to the right. Two across the fire and
    // one at the near side of it, all of them in the part of the picture the menu leaves.)
    const SEATS: [number, number][] = [[1.5, -1.0], [1.35, 1.25], [0.1, 2.0]], OFF = 4.5;
    let best: { fire: THREE.Vector3; to: THREE.Vector3; side: THREE.Vector3 } | null = null, top = -1e9;
    for (const s of fireSpots(this.h.world.props)) {
      const fire = V(s.x, s.y, s.z);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const to = V(Math.cos(a), 0, Math.sin(a)), side = V(-to.z, 0, to.x);
        const eye = fire.clone().addScaledVector(to, -OFF).setY(0);
        eye.y = this.ground(eye.x, eye.z) + 1.05;
        if (Math.abs(eye.y - 1.05 - fire.y) > 0.6 || this.count(eye.x, eye.z, 1.2, true) || !this.clear(eye, fire.clone().setY(fire.y + 0.7), 0.9)) continue;
        const seats = SEATS.map(([far, right]) => fire.clone().addScaledVector(to, far).addScaledVector(side, right));
        if (seats.some((p) => Math.abs(this.ground(p.x, p.z) - fire.y) > 0.3 || !this.room(p.setY(this.ground(p.x, p.z))) || !this.clear(eye, p.clone().setY(p.y + 0.8)))) continue;
        // (a wood behind them, and nothing close in front of the lens)
        const score = Math.min(this.count(fire.x + to.x * 22, fire.z + to.z * 22, 18), 14) - this.count(eye.x, eye.z, 4, true) * 2;
        if (score > top) {
          top = score;
          best = { fire, to, side };
        }
      }
    }
    if (!best) return this.no('campfire', 'no fireplace has room round it for three and a lens');
    const { fire, to, side } = best;
    const seats = SEATS.map(([far, right]) => this.on(fire.x + to.x * far + side.x * right, fire.z + to.z * far + side.z * right));
    const owed = { flame: 0, smoke: 0 };
    const seconds = 8.5;
    return {
      caption: 'A fire in a stone ring · rest by it and it mends you',
      seconds,
      // (the smoke is let stand before the scene is cut to: a column takes ten seconds to be one)
      lead: 9,
      early: (dt) => this.h.effects.campfire(fire, owed, dt, 1, false),
      setup: () => {
        three.forEach((m, k) => {
          this.put(m, seats[k].x, seats[k].z, 0);
          m.face(fire.x, fire.z);
          // (sat down, with nothing in the hands)
          this.arm(m, 'none');
          m.body.setHold('sit');
        });
      },
      tick: (_t, dt) => this.h.effects.campfire(fire, owed, dt, 1, true),
      view: (t) => {
        // (it goes a step sideways and no nearer: any nearer, and whoever sits at the near side is out of the picture)
        const k = Math.min(1, t / seconds);
        const p = fire.clone().addScaledVector(to, -OFF).addScaledVector(side, mix(-0.4, 0.1, k));
        p.y = this.ground(p.x, p.z) + 1.05;
        return this.lens(p, fire.clone().setY(fire.y + 0.75), 40, 0.16);
      },
    };
  },

  /**
   * A supply drop in the open: the case under its orange smoke, and two coming for it at a run from the way the
   * village lies. The smoke is the game's own (Effects.signal), and is let stand before the scene is cut to.
   */
  drop(this: MenuScenes): Vignette | null {
    const w = this.h.world, c = w.pois[0];
    const two = [this.men[0], this.men[3]];
    let best: { at: THREE.Vector3; to: THREE.Vector3 } | null = null, top = -1e9;
    for (let R = 110; R <= 270; R += 10) {
      for (let a = 0; a < Math.PI * 2; a += 0.1) {
        const at = this.on(c.x + Math.cos(a) * R, c.z + Math.sin(a) * R);
        if (this.count(at.x, at.z, 13, true) || this.rough(at.x, at.z, 5) > 0.7 || w.pois.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < p.radius + 10)) continue;
        // (they come from the way the village lies, and the lens is on the far side of the case from them)
        const to = V(c.x - at.x, 0, c.z - at.z).normalize();
        const far = this.on(at.x + to.x * 34, at.z + to.z * 34), eye = this.on(at.x - to.x * 5, at.z - to.z * 5);
        if (!this.open(at, far, 3.2) || Math.abs(far.y - at.y) > 2.5 || Math.abs(eye.y - at.y) > 0.5 || this.count(eye.x, eye.z, 2.5, true) || !this.clear(eye.clone().setY(eye.y + 1.25), far.clone().setY(far.y + 1.3))) continue;
        const score = Math.min(this.count(at.x + to.x * 55, at.z + to.z * 55, 30), 20) * 0.3 - this.grass(at.x, at.z) * 10 - this.rough(at.x, at.z, 5) * 4;
        if (score > top) {
          top = score;
          best = { at, to };
        }
      }
    }
    if (!best) return this.no('drop', 'no open ground was found for a drop to lie on');
    const { at, to } = best, side = V(-to.z, 0, to.x);
    const P = (far: number, right: number) => this.on(at.x + to.x * far + side.x * right, at.z + to.z * far + side.z * right);
    // (one either side of the smoke, which stands over the case)
    const starts = [P(27, -2.6), P(33, 3.6)], ends = [P(1.25, -0.9), P(1.35, 1.9)];
    let lain: Stash | null = null;
    void this.h.stash('stash_kit', at.x, at.z, Math.atan2(to.x, to.z) + 0.5).then((st) => {
      if (this.gone) return st.dispose(this.h.scene);
      this.stashes.push((lain = st));
    }, () => {});
    const smoke = { owed: 0 };
    const seconds = 9;
    return {
      caption: 'A supply drop · orange smoke, and a mark on every map',
      seconds,
      lead: 8,
      early: (dt) => this.h.effects.signal(at, smoke, dt),
      setup: () => {
        two.forEach((m, k) => {
          this.put(m, starts[k].x, starts[k].z, 0);
          m.face(ends[k].x, ends[k].z);
        });
        lain?.setBuried(false);
      },
      tick: (_t, dt) => {
        this.h.effects.signal(at, smoke, dt);
        two.forEach((m, k) => {
          // (flat out until the last few steps, then down to a walk, and onto one knee by it)
          this.go(m, ends[k].x, ends[k].z, this.pace(m, ends[k], 5.6), dt);
          m.crouch = Math.hypot(ends[k].x - m.pos.x, ends[k].z - m.pos.z) < 0.5;
        });
      },
      view: (t) => {
        const k = Math.min(1, t / seconds);
        const p = P(-mix(5.0, 4.4, k), -0.5);
        p.y += 1.25;
        return this.lens(p, at.clone().setY(at.y + 0.85), 42, 0.22);
      },
    };
  },

  /**
   * The snow on the mountain in the north-east, as it is seen from the village: the lens rises over the roofs and
   * goes a little way toward it, with nobody about. (A place, as the hospital up its drive is. The snow itself
   * lies on ground too steep to stand a scene on: of the wooded ground it lies whole on, four fifths climbs more
   * than one in two. What is shown is what the mountain is for, which is to be seen from everywhere and steered by.)
   */
  snow(this: MenuScenes): Vignette | null {
    const c = this.h.world.pois[0];
    // the top of it: the highest ground of that quarter of the map, where the snow is
    const peak = V(0, -1e9, 0);
    for (let x = 240; x <= 752; x += 16) {
      for (let z = -752; z <= -240; z += 16) {
        const y = this.ground(x, z);
        if (y > peak.y) peak.set(x, y, z);
      }
    }
    if (peak.y < SNOW.full + 20) return this.no('snow', 'no ground in the north-east stands far enough above the snow line');
    const to = V(peak.x - c.x, 0, peak.z - c.z).normalize();
    // (above anything that stands in the village: its roofs are ten metres up and its pines twenty-five)
    const P = (far: number, up: number) => V(c.x + to.x * far, this.ground(c.x, c.z) + up, c.z + to.z * far);
    const seconds = 9;
    return {
      caption: 'The north-east mountain · snow on the high ground',
      seconds,
      setup: () => {},
      tick: () => {},
      view: (t) => {
        const k = Math.min(1, t / seconds);
        return this.lens(P(mix(0, 16, k), mix(27, 32, k)), peak.clone().setY(peak.y - 45), 38, 0.2);
      },
    };
  },

  /**
   * The gas over the bunker, from the air on the side its way out is: a green bank lying in the hollow among the
   * pines, the lens coming slowly down toward it, and a man with his mask on going into it at a run until it has
   * him. The gas is the game's own, drawn as the works' is (Atmosphere.gases). (From the ground beside it there is
   * nothing to be seen of it but green: it is a bank only from above, or from far off.)
   */
  gasbank(this: MenuScenes): Vignette | null {
    const P = bunkerPlace(this.h.world), man = this.men[2];
    const g = P && this.h.atmo.gases.find((c) => Math.hypot(c.x - P.x, c.z - P.z) < c.r);
    if (!P || !g) return null;
    // (the way out of the bunker, along the ground, and what is to the right of somebody looking back in along it)
    const out = V(Math.sin(P.rot), 0, Math.cos(P.rot)), side = V(out.z, 0, -out.x);
    // his way in: the first line, of a few either side of the way out, that no tree stands on
    const way = [3, -4, 9, -11, 16, -18].map((off) => [g.r + 20, g.r - 16].map((far) => this.on(g.x + out.x * far + side.x * off, g.z + out.z * far + side.z * off))).find(([a, b]) => this.open(a, b, 1.3) && Math.abs(a.y - b.y) < 8) ?? null;
    const eye = (far: number, up: number) => {
      const p = V(g.x + out.x * far - side.x * 12, 0, g.z + out.z * far - side.z * 12);
      // (well over the trees between it and the bank)
      return p.setY(Math.max(g.y + up, this.ground(p.x, p.z) + 28));
    };
    const seconds = 9;
    return {
      caption: 'Bunker 17 · gas stands over it, and hides whoever is in it',
      seconds,
      setup: () => {
        if (!way) return;
        this.put(man, way[0].x, way[0].z, 0);
        man.face(way[1].x, way[1].z);
      },
      tick: (_t, dt) => way && this.go(man, way[1].x, way[1].z, 4, dt),
      view: (t) => {
        // (what is looked at is the near side of the bank, where he goes into it: looked at in its middle, he is at the foot of the picture)
        const k = Math.min(1, t / seconds);
        return this.lens(eye(mix(126, 108, k), mix(46, 38, k)), V(g.x + out.x * 26, g.y + 5, g.z + out.z * 26), 40, 0.16);
      },
    };
  },

  /**
   * The army's camp: up the lane between its four tents toward the watchtower at the end of it, with one of them
   * walking the lane ahead of the lens and one coming back down it from the tower.
   */
  camp(this: MenuScenes): Vignette | null {
    const site = this.h.world.sites.find((s) => s.kind === 'tents');
    if (!site) return null;
    // (the site's own "forward" is the way the lane runs, to the tower: see LAYOUT in src/world/worldgen.ts)
    const f = V(Math.sin(site.rot), 0, Math.cos(site.rot)), r = V(Math.cos(site.rot), 0, -Math.sin(site.rot));
    const P = (right: number, fwd: number, high = 0) => this.on(site.x + r.x * right + f.x * fwd, site.z + r.z * right + f.z * fwd).add(_c.set(0, high, 0));
    const tents = this.h.world.buildings.filter((q) => q.type === 'tent' && Math.hypot(q.x - site.x, q.z - site.z) < 30).length;
    const ways: [Extra, THREE.Vector3, THREE.Vector3][] = [[this.men[1], P(1.0, -9), P(1.0, 15)], [this.men[3], P(-1.3, 20), P(-1.3, -4)]];
    const eyes = [P(-0.7, -23, 1.7), P(-0.7, -15.5, 1.7)], tower = P(0, 25, 4.6);
    if (tents < 4 || ways.some(([, a, b]) => !this.room(a) || !this.way([a, b], 1.2)) || !this.way(eyes) || !this.clear(eyes[1], P(0, 14, 1.7))) return this.no('camp', 'the lane between the tents is not open');
    const seconds = 8.5;
    return {
      caption: 'The Army Camp · four tents and a watchtower',
      seconds,
      setup: () => {
        for (const [m, a, b] of ways) {
          this.put(m, a.x, a.z, 0);
          m.face(b.x, b.z);
        }
      },
      tick: (_t, dt) => {
        for (const [m, , b] of ways) this.go(m, b.x, b.z, 1.4, dt);
      },
      view: (t) => {
        const k = Math.min(1, t / seconds);
        return this.lens(eyes[0].clone().lerp(eyes[1], k), tower, 46, 0.2);
      },
    };
  },

  /**
   * Into the bunker with a light. Down its main passage from inside the door: no daylight comes down here, and what
   * is seen is what the lamp on his rifle falls on, which is the lamp the game gives a player (MenuHost.beam). The
   * bunker's own come up the passage at him out of the dark, in their suits. (He has his mask on: the game has gas
   * down here.)
   */
  bunker(this: MenuScenes): Vignette | null {
    const P = bunkerPlace(this.h.world);
    const man = this.men[2], three = this.suited;
    if (!P || three.length < 3 || !man.kits.has('ar15')) return null;
    // (in the bunker's own measure: right of its middle, forward of it (forward is the way out), above its floor)
    const B = (right: number, fwd: number, up = 0) => V(...bunkerAt(P, right, fwd, -BUNKER.depth + up));
    const from = B(0.4, 2.4), halt = B(0.4, -2.9), far = B(0.1, -17);
    if (!this.room(from) || !this.way([B(-0.7, 5.2), from, halt, far], 1.3)) return this.no('bunker', 'its main passage is not open from the door');
    // (in: the way he faces, which is away from the way out)
    const inward = P.rot, STOOD: [number, number][] = [[0.5, -11], [-0.7, -13.6], [0.1, -16.6]];
    const seconds = 8.5;
    let last = -9, left = 0, gap = 0;
    // behind his left shoulder, going down the passage with him: where the lens is, and where down the passage it looks
    const eye = () => {
      const fwd = bunkerLocal(P, man.pos.x, man.pos.y, man.pos.z)[1];
      return { p: B(-0.65, fwd + 2.7, 1.6), l: B(0.2, fwd - 12, 1.2) };
    };
    return {
      caption: 'Bunker 17 · no daylight reaches it: bring a light',
      seconds,
      setup: () => {
        last = -9;
        left = 0;
        this.set(man, from, inward);
        this.arm(man, 'ar15');
        man.aim = true;
        three.forEach((z, k) => this.set(z, B(STOOD[k][0], STOOD[k][1]), inward + Math.PI));
      },
      tick: (t, dt) => {
        this.walk(man, halt.x, halt.z, this.pace(man, halt, 1.3), dt);
        const coming = three.filter((z) => !z.dead).sort((p, q) => p.pos.distanceToSquared(man.pos) - q.pos.distanceToSquared(man.pos));
        for (const z of coming) this.walk(z, man.pos.x, man.pos.z, 1.05, dt);
        // his light: from the end of the barrel, the way the barrel points
        const lamp = man.body.muzzle(_a, _b);
        if (lamp) this.h.beam(lamp.pos, lamp.dir, 1.5, 0.85);
        // (And a second, where the lens is: whoever comes down behind him has a flashlight of their own, the wide
        // one the game gives a hand. By his light alone he is a black shape against a lit ring of the passage, and
        // nine tenths of the picture is nothing.)
        const { p, l } = eye();
        this.h.beam(p.setY(p.y - 0.3), l.sub(p), 1, 1.3);
        const next = coming[0];
        if (!next) return;
        if (left > 0) {
          gap -= dt;
          if (gap > 0) return;
          gap = 0.1;
          left--;
          this.fire(man, left ? null : next);
        } else if (t > 3.6 && t - last > 1.7 && next.pos.distanceTo(man.pos) < 6.5) {
          last = t;
          left = 3;
          gap = 0;
        }
      },
      view: () => {
        // (he has the right of the picture, and the passage runs away down the middle of it)
        const { p, l } = eye();
        return this.lens(p, l, 50, 0.2);
      },
    };
  },
};
