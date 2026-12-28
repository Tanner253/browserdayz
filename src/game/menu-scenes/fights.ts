// The scenes of a fight: a chase, a firefight, a last stand, and one for each kind of gun.
// (Methods of MenuScenes cut out of menu-scenes.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// MenuScenes.prototype as the file loads. Nothing in them was changed but `this: MenuScenes` said as the first parameter.)

import * as THREE from 'three';
import type { Extra, Vignette, MenuScenes } from '../menu-scenes';

export const fightsMethods = {
  // ------------------------------------------------------------ the scenes

  /** Down the village street: one man running, and what is after him. */
  chase(this: MenuScenes): Vignette {
    const from = 46;
    let run = 0;
    const man = this.men[0];
    return {
      caption: 'Zelenaya Dolina · the infected run a survivor down',
      seconds: 8.5,
      setup: () => {
        run = 0;
        const a = this.road(from);
        this.put(man, a.at.x, a.at.z, Math.atan2(-a.t.x, -a.t.z));
        this.sick.forEach((z, k) => {
          const b = this.road(from - 2.8 - k * 1.5);
          const off = ((k % 3) - 1) * 1.25;
          this.put(z, b.at.x + b.n.x * off, b.at.z + b.n.z * off, Math.atan2(-b.t.x, -b.t.z));
        });
      },
      tick: (_t, dt) => {
        run += 3.75 * dt;
        const a = this.road(from + run + 2);
        this.go(man, a.at.x, a.at.z, 3.75, dt);
        this.sick.forEach((z, k) => {
          const off = ((k % 3) - 1) * 0.9;
          this.go(z, man.pos.x + a.n.x * off, man.pos.z + a.n.z * off, 3.3, dt);
        });
      },
      view: () => {
        // ahead of him and a little off the road, going with him: he has the middle of the
        // picture, and what is behind him the right of it
        const a = this.road(from + run + 5);
        const p = a.at.clone().addScaledVector(a.n, 2.5);
        p.y = Math.max(a.at.y, this.ground(p.x, p.z)) + 1.2;
        return this.lens(p, man.pos.clone().setY(man.pos.y + 1.2), 44, 0.2);
      },
    };
  },

  /** Along the road out of the village: two against two, at forty metres. */
  firefight(this: MenuScenes): Vignette {
    const here = this.road(-112), there = this.road(-140);
    const [a, b, c, d] = [this.men[1], this.men[0], this.men[3], this.men[2]];
    const order: [Extra, Extra][] = [[a, c], [c, a], [b, d], [d, b]];
    let down = false;
    return {
      caption: 'The west road · two against two',
      seconds: 9,
      setup: () => {
        down = false;
        const toThem = Math.atan2(-(there.at.x - here.at.x), -(there.at.z - here.at.z));
        // (the near pair to the right of the road as it is looked down; the far pair on it)
        this.put(a, here.at.x + here.n.x * 1.2, here.at.z + here.n.z * 1.2, toThem);
        this.put(b, here.at.x + here.n.x * 2.5 - here.t.x * 1.1, here.at.z + here.n.z * 2.5 - here.t.z * 1.1, toThem);
        this.put(c, there.at.x - there.n.x * 0.8, there.at.z - there.n.z * 0.8, toThem + Math.PI);
        this.put(d, there.at.x + there.n.x * 1.9, there.at.z + there.n.z * 1.9, toThem + Math.PI);
        a.crouch = c.crouch = true;
        order.forEach(([who], k) => {
          who.aim = true;
          who.nextShot = 0.5 + k * 0.37;
        });
      },
      tick: (t, dt) => {
        for (const [who, at] of order) {
          if (who.dead) continue;
          who.face(at.pos.x, at.pos.z);
          who.nextShot -= dt;
          if (who.nextShot > 0) continue;
          // (most of them miss: one of the far pair is hit two thirds of the way through)
          const kills = !down && t > 5.6 && who === a;
          this.fire(who, kills ? at : null);
          if (kills) down = true;
          who.nextShot = (who.weapon === 'rifle' ? 1.5 : 0.55) + ((t * 7.3 + who.pos.x) % 0.6);
        }
      },
      view: (t) => {
        // well behind the near pair, through a long lens: their backs at the right of the
        // picture, and the two they are shooting at down the road in the middle of it
        const k = t / 9;
        const p = here.at.clone().addScaledVector(here.t, 9 - k * 0.9).addScaledVector(here.n, 0.3 - k * 0.5);
        p.y = Math.max(here.at.y, this.ground(p.x, p.z)) + 1.62;
        return this.lens(p, there.at.clone().addScaledVector(there.n, 0.5).setY(there.at.y + 1.05), 30, 0.26);
      },
    };
  },

  /** One rifle against the pack: he holds his ground and they come on. */
  stand(this: MenuScenes): Vignette {
    const here = this.road(118);
    const man = this.men[3];
    let last = -9;
    return {
      caption: 'The east road · one rifle, and the infected coming on',
      seconds: 9,
      setup: () => {
        last = -9;
        this.put(man, here.at.x, here.at.z, Math.atan2(-here.t.x, -here.t.z));
        man.aim = true;
        this.sick.forEach((z, k) => {
          const b = this.road(118 + 15 + k * 4.2);
          const off = ((k % 3) - 1) * 1.7;
          this.put(z, b.at.x + b.n.x * off, b.at.z + b.n.z * off, Math.atan2(b.t.x, b.t.z));
        });
      },
      tick: (t, dt) => {
        const coming = this.sick.filter((z) => !z.dead).sort((p, q) => p.pos.distanceToSquared(man.pos) - q.pos.distanceToSquared(man.pos));
        for (const z of coming) this.go(z, man.pos.x, man.pos.z, 3.3, dt);
        const next = coming[0];
        if (!next) return;
        man.face(next.pos.x, next.pos.z);
        // (the bolt has to be worked between shots: one every second and a bit, the nearest first)
        if (t > 0.9 && t - last > 1.35 && next.pos.distanceTo(man.pos) < 16) {
          last = t;
          this.fire(man, next);
          man.body.act('bolt', 0.95);
        }
      },
      view: (t) => {
        // behind his shoulder, down the road at them
        const k = t / 9;
        const p = here.at.clone().addScaledVector(here.t, -3.4 + k * 0.4).addScaledVector(here.n, 0.9);
        p.y = Math.max(here.at.y, this.ground(p.x, p.z)) + 1.72;
        return this.lens(p, here.at.clone().addScaledVector(here.t, 14).setY(here.at.y + 1.2), 44, 0.21);
      },
    };
  },

  /** The big pistol, close: one man on the street, and two of them coming. */
  sidearm(this: MenuScenes): Vignette | null {
    const man = this.men[0];
    if (!man.kits.has('deagle')) return null;
    const here = this.road(-34);
    const two = this.sick.slice(0, 2);
    let last = -9;
    return {
      caption: 'Desert Eagle .50 · the hardest-hitting pistol in the Zone',
      seconds: 7.5,
      // (the gun has a third of the picture to itself, from a pace off)
      close: () => [man.kits.get('deagle')!.obj],
      setup: () => {
        last = -9;
        this.put(man, here.at.x, here.at.z, Math.atan2(-here.t.x, -here.t.z));
        this.arm(man, 'deagle');
        man.aim = true;
        two.forEach((z, k) => {
          const b = this.road(-34 + 18 + k * 7);
          const off = k ? -1.2 : 1;
          this.put(z, b.at.x + b.n.x * off, b.at.z + b.n.z * off, Math.atan2(b.t.x, b.t.z));
        });
      },
      tick: (t, dt) => {
        const coming = two.filter((z) => !z.dead).sort((p, q) => p.pos.distanceToSquared(man.pos) - q.pos.distanceToSquared(man.pos));
        for (const z of coming) this.go(z, man.pos.x, man.pos.z, 2.9, dt);
        const next = coming[0];
        if (!next) return;
        man.face(next.pos.x, next.pos.z);
        if (t > 1.9 && t - last > 2 && next.pos.distanceTo(man.pos) < 13) {
          last = t;
          this.fire(man, next);
        }
      },
      view: (t) => {
        // a pace off his right hand and a little ahead of it, looking back along the gun: the pistol has the
        // right of the picture, and what he is shooting at is behind the menu
        const f = man.fwd(new THREE.Vector3()), r = new THREE.Vector3(-f.z, 0, f.x);
        const p = man.pos.clone().addScaledVector(r, 1.0 - t * 0.02).addScaledVector(f, 1.0).setY(man.pos.y + 1.56);
        return this.lens(p, man.pos.clone().addScaledVector(f, 0.52).setY(man.pos.y + 1.47), 34, 0.34);
      },
    };
  },

  /** The shotgun, from the side: he stands, they come, and it goes off as fast as he can pull. */
  shotgun(this: MenuScenes): Vignette | null {
    const man = this.men[3];
    if (!man.kits.has('benelli')) return null;
    const here = this.road(64);
    const three = this.sick.slice(0, 3);
    let last = -9;
    return {
      caption: 'Benelli M3 · holographic sight, and a light under the barrel',
      seconds: 8,
      close: () => [man.kits.get('benelli')!.obj],
      setup: () => {
        last = -9;
        this.put(man, here.at.x, here.at.z, Math.atan2(-here.t.x, -here.t.z));
        this.arm(man, 'benelli');
        man.aim = true;
        three.forEach((z, k) => {
          const b = this.road(64 + 15 + k * 5.5);
          const off = ((k % 3) - 1) * 1.3;
          this.put(z, b.at.x + b.n.x * off, b.at.z + b.n.z * off, Math.atan2(b.t.x, b.t.z));
        });
      },
      tick: (t, dt) => {
        const coming = three.filter((z) => !z.dead).sort((p, q) => p.pos.distanceToSquared(man.pos) - q.pos.distanceToSquared(man.pos));
        for (const z of coming) this.go(z, man.pos.x, man.pos.z, 3.2, dt);
        const next = coming[0];
        if (!next) return;
        man.face(next.pos.x, next.pos.z);
        // (it loads itself: a shot a second, and none of them thrown away at more than ten paces)
        if (t > 1.5 && t - last > 1.15 && next.pos.distanceTo(man.pos) < 9) {
          last = t;
          this.fire(man, next);
        }
      },
      view: (t) => {
        // from his right, side on: the length of the gun across the right of the picture
        const f = new THREE.Vector3(here.t.x, 0, here.t.z), r = new THREE.Vector3(-f.z, 0, f.x);
        const p = man.pos.clone().addScaledVector(r, 2.5).addScaledVector(f, 1.3 - t * 0.04).setY(man.pos.y + 1.42);
        return this.lens(p, man.pos.clone().addScaledVector(f, 0.75).setY(man.pos.y + 1.36), 36, 0.36);
      },
    };
  },

  /**
   * One of the two rifles, shown as the shotgun is: from his right, side on, the length of it across the right of
   * the picture, and the infected coming up the road at him. (Each used to be a film of the gun on a table.)
   * @param from where on the road he is, in metres from the middle of the village
   * @param burst how many rounds go each time he fires: it is the last of them that lands
   * @param kneel down on one knee, and the lens down with him
   */
  rifle(this: MenuScenes, man: Extra, key: 'ak' | 'ar15', caption: string, from: number, burst: number, kneel = false): Vignette | null {
    if (!man.kits.has(key)) return null;
    const here = this.road(from);
    const three = this.sick.slice(0, 3);
    // (how high the gun is held: at the shoulder, which is lower on one knee)
    const up = kneel ? 1 : 1.42;
    let last = -9, left = 0, gap = 0;
    return {
      caption,
      seconds: 8,
      close: () => [man.kits.get(key)!.obj],
      setup: () => {
        last = -9;
        left = 0;
        this.put(man, here.at.x, here.at.z, Math.atan2(-here.t.x, -here.t.z));
        this.arm(man, key);
        man.aim = true;
        man.crouch = kneel;
        three.forEach((z, k) => {
          const b = this.road(from + 15 + k * 5.5);
          const off = ((k % 3) - 1) * 1.3;
          this.put(z, b.at.x + b.n.x * off, b.at.z + b.n.z * off, Math.atan2(b.t.x, b.t.z));
        });
      },
      tick: (t, dt) => {
        const coming = three.filter((z) => !z.dead).sort((p, q) => p.pos.distanceToSquared(man.pos) - q.pos.distanceToSquared(man.pos));
        for (const z of coming) this.go(z, man.pos.x, man.pos.z, 3.2, dt);
        const next = coming[0];
        if (!next) return;
        man.face(next.pos.x, next.pos.z);
        if (left > 0) {
          // (the trigger is down: a round every tenth of a second, the last of them into the nearest)
          gap -= dt;
          if (gap > 0) return;
          gap = 0.1;
          left--;
          this.fire(man, left ? null : next);
        } else if (t > 1.5 && t - last > 1.2 && next.pos.distanceTo(man.pos) < 10) {
          last = t;
          left = burst;
          gap = 0;
        }
      },
      view: (t) => {
        // where the shotgun's lens is, and at the height of the gun
        const f = new THREE.Vector3(here.t.x, 0, here.t.z), r = new THREE.Vector3(-f.z, 0, f.x);
        const p = man.pos.clone().addScaledVector(r, 2.5).addScaledVector(f, 1.3 - t * 0.04).setY(man.pos.y + up);
        return this.lens(p, man.pos.clone().addScaledVector(f, 0.75).setY(man.pos.y + up - 0.06), 36, 0.36);
      },
    };
  },

  /**
   * The village street from the height of its roofs: the lens goes slowly up the middle of it, and two survivors
   * come walking down it. Nothing happens. (A place, between the fights: the road is clear of everything for its
   * whole width, and at this height so is the air over it.)
   */
  street(this: MenuScenes): Vignette {
    const from = -92, pace = 1.7, high = 8;
    const two = [this.men[1], this.men[3]];
    let gone = 0;
    // (where each of them is on the road after so long: a few paces apart, one either side of the middle)
    const place = (k: number, ahead = 0) => {
      const p = this.road(from + 46 + k * 3.5 - gone * 1.4 - ahead);
      const off = k ? -1.3 : 1.1;
      return { x: p.at.x + p.n.x * off, z: p.at.z + p.n.z * off, yaw: Math.atan2(p.t.x, p.t.z) };
    };
    return {
      caption: 'Zelenaya Dolina · the main street, from its roofs',
      seconds: 9,
      setup: () => {
        gone = 0;
        two.forEach((m, k) => {
          const at = place(k);
          this.put(m, at.x, at.z, at.yaw);
        });
      },
      tick: (_t, dt) => {
        gone += dt;
        two.forEach((m, k) => {
          const to = place(k, 2);
          this.go(m, to.x, to.z, 1.4, dt);
        });
      },
      view: (t) => {
        // over the middle of the road, looking down it at where it is forty metres on: that is kept to the right
        // of the picture, as whatever is looked at is
        const p = this.road(from + t * pace).at, far = this.road(from + t * pace + 40).at;
        p.y += high;
        far.y += 1.5;
        return this.lens(p, far, 50, 0.24);
      },
    };
  },
};
