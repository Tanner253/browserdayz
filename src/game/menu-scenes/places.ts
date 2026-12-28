// The scenes of a place: the hospital, the ward, the morgue, the cells, the headquarters, the works.
// (Methods of MenuScenes cut out of menu-scenes.ts whole on 2026-12-27, so that they can be read and worked on alone: put back on
// MenuScenes.prototype as the file loads. Nothing in them was changed but `this: MenuScenes` said as the first parameter.)

import * as THREE from 'three';
import { gasZone, GAS } from '../../sim/gas';
import { hospitalPlan } from '../../world/big-buildings';
import { SLAB, type Extra, type Vignette, type MenuScenes } from '../menu-scenes';

export const placesMethods = {
  /**
   * Up the drive to the hospital in Kamenka, at a walk, with nobody about. It was a stretch of the ninth film
   * here; this is the line the lens was carried along for that film (src/trailer/shots9.ts, 'hospital'), gone
   * over by the game itself. (Not on a phone: it is the biggest building there is, and a phone has the least room.)
   */
  hospital(this: MenuScenes): Vignette | null {
    const b = this.building('hospital');
    if (!b) return null;
    const line = new THREE.CatmullRomCurve3([this.spot(b, 0.4, 43, 1.7), this.spot(b, 0.1, 37, 2), this.spot(b, -0.6, 30, 2.8), this.spot(b, -1.6, 24, 3.6)], false, 'centripetal');
    const seconds = 8;
    return {
      caption: 'Kamenka · the hospital: three floors and a roof',
      seconds,
      setup: () => {},
      tick: () => {},
      view: (t) => {
        // what is looked at is its front, over its doors and rising a little: kept to the right of the picture
        const k = Math.min(1, t / seconds);
        return this.lens(line.getPointAt(k * 0.999), this.spot(b, 0, 8, 4.2 + 1.4 * k), 40, 0.22);
      },
    };
  },

  /**
   * The hospital's long ward, a storey up: the lens is carried down it from its west end, along the row of beds
   * under the front windows, and ahead of it somebody goes down that row with her rifle up, to where one of those
   * who never left is standing among the beds.
   */
  ward(this: MenuScenes): Vignette | null {
    const b = this.building('hospital');
    const who = this.men[1], it = this.sick[1];
    if (!b || !it || !who.kits.has('ak')) return null;
    // (the first floor: the height of the ground floor's rooms, and the slab over them)
    const up = hospitalPlan().h + SLAB;
    const P = (right: number, front: number, high = 0) => this.spot(b, right, front, up + high);
    // her way, between the beds and the pillars that stand down the middle of the ward; and where the other is
    const from = P(-17.2, 3.5), halt = P(-11.4, 3.5), there = P(-6.2, 4.2);
    // (the lens stops short of the first pillar, which stands a pace to the left of its line)
    const pts = [P(-21.4, 2.3, 1.6), P(-18, 2.2, 1.6), P(-14.6, 2.1, 1.6)];
    if (!this.room(from) || !this.room(halt) || !this.room(there) || !this.way([from, halt, there], 1.2)) return this.no('ward', 'her way down the ward is not open');
    if (!this.way(pts) || !this.clear(pts[0], from.clone().setY(from.y + 1.2)) || !this.clear(pts[2], there.clone().setY(there.y + 1.2))) return this.no('ward', 'the lens has not a clear way down it');
    const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const seconds = 8.5, east = Math.atan2(-(halt.x - from.x), -(halt.z - from.z));
    let left = 0, gap = 0, fired = false;
    return {
      caption: 'Kamenka hospital · the long ward, a floor up',
      seconds,
      setup: () => {
        left = 0;
        fired = false;
        this.set(who, from, east);
        this.arm(who, 'ak');
        who.aim = true;
        // (its back to her, at the window: it has not heard her yet)
        this.set(it, there, east + 0.5);
        it.body.sick!.roused = 0;
      },
      tick: (t, dt) => {
        // (at a careful walk, which keeps her no further ahead of the lens than it can make her out; and slower
        // over her last step: nobody on their feet stops dead)
        this.walk(who, halt.x, halt.z, this.pace(who, halt, 1.0), dt);
        if (left > 0) {
          gap -= dt;
          if (gap > 0) return;
          gap = 0.1;
          left--;
          this.fire(who, left ? null : it);
        } else if (!fired && t > 6.3) {
          fired = true;
          left = 3;
          gap = 0;
        }
      },
      view: (t) => {
        // what is looked at is the row of beds ahead of her: the side the windows are on is kept to the right
        const k = Math.min(1, t / seconds);
        return this.lens(line.getPointAt(k * 0.999), who.chest(new THREE.Vector3()).lerp(P(-6.5, 4.6, 1.1), 0.4), 52, 0.2);
      },
    };
  },

  /**
   * The morgue, on the hospital's ground floor: across its three tables to the cold chambers in the far wall (the
   * line the ninth film took, 'morgue'), and one of the infected going slowly down between two of the tables.
   */
  morgue(this: MenuScenes): Vignette | null {
    const b = this.building('hospital');
    const it = this.sick[0];
    if (!b || !it) return null;
    const P = (right: number, front: number, high = 0) => this.spot(b, right, front, high);
    const pts = [P(2.1, -2.5, 1.55), P(0.9, -3.3, 1.5), P(-0.3, -4.3, 1.45)];
    // (between the first table and the second, from the end the door is at toward the wall the windows are in)
    const from = P(-3.1, -3.35), to = P(-3.1, -6.3);
    if (!this.room(from) || !this.way([from, to], 1.2)) return this.no('morgue', 'there is not room between its tables');
    if (!this.way(pts) || !this.clear(pts[0], from.clone().setY(from.y + 1.3)) || !this.clear(pts[2], P(-6.6, -4.9, 1.3))) return this.no('morgue', 'the lens has not a clear way across it');
    const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const seconds = 8;
    return {
      caption: 'Kamenka hospital · the morgue and its cold chambers',
      seconds,
      setup: () => {
        this.set(it, from, Math.atan2(-(to.x - from.x), -(to.z - from.z)));
        it.body.sick!.roused = 0;
      },
      tick: (_t, dt) => this.walk(it, to.x, to.z, 0.32, dt),
      view: (t) => {
        const k = Math.min(1, t / seconds);
        return this.lens(line.getPointAt(k * 0.999), P(-6.4, -4.9, 1.0), 50, 0.2);
      },
    };
  },

  /**
   * The cells of the police headquarters, from inside one: a policeman who never left is at its bars, and through
   * them three go down the passage in file, weapons up, and do not stop. (At a wary pace, and three of them: what
   * is seen of the passage through one cell's bars is two steps of it, and one man at a walk is across that in a
   * moment. He stands at the end of the bars they come from, and reaches after each as he goes by.)
   */
  cells(this: MenuScenes): Vignette | null {
    const b = this.building('police_cells');
    const file = [this.men[0], this.men[3], this.men[2]], it = this.sick[2];
    if (!b || !it) return null;
    const P = (right: number, front: number, high = 0) => this.spot(b, right, front, high);
    // (the second cell from the back: its bars are in the passage's wall between -1.6 and -0.3 along it)
    const eye = [P(-3.5, -2.62, 1.52), P(-3.32, -2.45, 1.5)], bars = P(-1.3, -0.95, 1.3), held = P(-2.05, -0.62);
    // (down the passage from its front door, a step and a half apart: the first of them is level with the bars as the scene opens)
    const from = [P(0.45, 1.4), P(0.45, 3.0), P(0.45, 4.6)], to = P(0.45, -5.4), pace = 0.8;
    if (!this.room(held) || from.some((p) => !this.room(p)) || !this.way([from[2], to], 1.2)) return this.no('cells', 'the passage past the cells is not open');
    if (!this.way(eye) || !this.clear(eye[0], held.clone().setY(held.y + 1.3))) return this.no('cells', 'the lens has not room in the cell');
    const seconds = 8.5;
    let clawed = 0;
    return {
      caption: 'The police headquarters · four cells, and bars on each',
      seconds,
      setup: () => {
        clawed = 0;
        this.set(it, held, Math.atan2(-(bars.x - held.x), -(bars.z - held.z)));
        file.forEach((m, k) => {
          this.set(m, from[k], Math.atan2(-(to.x - from[k].x), -(to.z - from[k].z)));
          m.aim = true;
        });
      },
      tick: (t, dt) => {
        for (const m of file) this.walk(m, to.x, to.z, pace, dt);
        // (it goes for each of them through the bars as he comes level with it)
        if (clawed < file.length && t > 1.2 + clawed * 2) {
          clawed++;
          it.body.claw();
        }
      },
      view: (t) => {
        const k = Math.min(1, t / seconds);
        return this.lens(eye[0].clone().lerp(eye[1], k), bars, 58, 0.24);
      },
    };
  },

  /**
   * The police headquarters from the air, the lens coming down and round toward its gate: three of them on its
   * roofs and its terrace, and one walking in at the gate with all three turned to him. (A stretch of the ninth
   * film here until the films went: the line of the lens and the places they stand are that film's, 'hq'.)
   */
  headquarters(this: MenuScenes): Vignette | null {
    const b = this.building('police_hq');
    if (!b) return null;
    const ROOF = 6.4, TERRACE = 3.4;
    const gate = this.spot(b, -1.2, 24), yard = this.spot(b, 0.5, 14);
    const walker = this.men[0];
    const up: [Extra, THREE.Vector3, boolean][] = [
      [this.men[1], this.spot(b, -6, 5.7, ROOF), true],
      [this.men[3], this.spot(b, 8, 4.5, ROOF), false],
      [this.men[2], this.spot(b, 9.8, 11, TERRACE), true],
    ];
    const seconds = 9;
    return {
      caption: 'Zelenaya Dolina · the police headquarters, round its yard',
      seconds,
      setup: () => {
        for (const [m, at, aims] of up) {
          this.put(m, at.x, at.z, 0);
          // (on a roof, which is not the ground: whoever is up here turns where he stands and is not walked anywhere)
          m.pos.y = at.y;
          m.face(gate.x, gate.z);
          m.aim = aims;
        }
        this.put(walker, gate.x, gate.z, 0);
        walker.face(yard.x, yard.z);
      },
      tick: (_t, dt) => {
        this.go(walker, yard.x, yard.z, 1.7, dt);
        for (const [m] of up) m.face(walker.pos.x, walker.pos.z);
      },
      view: (t) => {
        const k = Math.min(1, t / seconds), e = k * k * (3 - 2 * k);
        const a = -0.75 + 0.65 * e, r = 52 - 12 * k;
        return this.lens(this.spot(b, Math.sin(a) * r, 8 + Math.cos(a) * r, 31 - 12 * k), this.spot(b, 0, 7, 3), 34, 0.2);
      },
    };
  },

  /**
   * In along the track to the works, under the gas, with a mask on: over his shoulder, looking in. He walks into the
   * green with the pistol low, stops, brings it up, and drops two of the infected who have not seen him with a
   * quiet shot each; the rest go on as they were. (It was shot from inside the gate looking out, the gas and the
   * works behind the lens and only trees in the picture, and him a speck and then a back. The owner, 2026-10-14: the
   * scene "when the guy with pistol walks into the gas and shoots a zombie" did not look good.)
   */
  works(this: MenuScenes): Vignette | null {
    const z = gasZone(this.h.world.pois, (x, zz) => this.ground(x, zz));
    const site = this.h.world.sites.find((s) => s.name === GAS.place);
    if (!z || !site) return null;
    // (the site's own "forward" is the way in: back out along the track)
    const f = new THREE.Vector3(Math.sin(site.rot), 0, Math.cos(site.rot)), r = new THREE.Vector3(Math.cos(site.rot), 0, -Math.sin(site.rot));
    const at = (right: number, fwd: number) => new THREE.Vector3(site.x + r.x * right + f.x * fwd, 0, site.z + r.z * right + f.z * fwd);
    const man = this.men[2];
    /** where he comes from, where he stops, metres out along the track */
    const FROM = 69, STOP = 59.5;
    // [right, forward] of each of the infected: in the yard ahead of him, in the gas, not facing him
    const STOOD: [number, number][] = [[0.8, 52], [-3, 49.5], [3.6, 47], [-1.2, 43], [5.2, 41.5]];
    /** when he has it up, and when each shot is (at the first two of them) */
    const UP = 4.6, SHOTS = [5.5, 6.7];
    let fired = 0;
    const stop = at(0, STOP);
    return {
      caption: 'The Chemical Works · gas: nobody goes in without a mask',
      seconds: 9,
      close: () => [man.kits.get('own')!.obj],
      setup: () => {
        fired = 0;
        const a = at(0, FROM);
        this.put(man, a.x, a.z, Math.atan2(f.x, f.z));
        this.sick.forEach((s, k) => {
          const b = at(STOOD[k][0], STOOD[k][1]);
          this.put(s, b.x, b.z, Math.atan2(f.x, f.z) + 0.9 * (((k * 1.7) % 1) - 0.5) + Math.PI * (k % 2));
          s.body.sick!.roused = 0;
        });
      },
      tick: (t, dt) => {
        // in at a careful walk, slowing to where he stops; the gun low until then
        if (t < UP) this.go(man, stop.x, stop.z, this.pace(man, stop, 1.35), dt);
        else man.vel.set(0, 0, 0);
        man.aim = t > UP - 0.35;
        // they have not seen him: they wander the yard, slowly, each its own way
        this.sick.forEach((s, k) => {
          const b = at(STOOD[k][0] + Math.sin(k * 2.1) * 4, STOOD[k][1] - 6 + (k % 2) * 9);
          this.go(s, b.x, b.z, 0.32, dt);
        });
        if (fired < SHOTS.length && t > SHOTS[fired]) {
          const near = this.sick[fired];
          if (near && !near.dead) {
            man.face(near.pos.x, near.pos.z);
            this.fire(man, near);
          }
          fired++;
        } else if (t > UP - 0.35 && fired < SHOTS.length) {
          // (the gun comes round onto the next of them before it goes off)
          const next = this.sick[fired];
          if (next && !next.dead) {
            const want = Math.atan2(-(next.pos.x - man.pos.x), -(next.pos.z - man.pos.z));
            man.yaw += Math.atan2(Math.sin(want - man.yaw), Math.cos(want - man.yaw)) * Math.min(1, dt * 5);
          }
        }
      },
      view: (t) => {
        // over his left shoulder, a pace behind, looking in along the track at the yard ahead: he stands in the right
        // of the picture, the gas and the works before him; it drifts in closer as he stops
        const k = THREE.MathUtils.smoothstep(t, 0, 6);
        const back = THREE.MathUtils.lerp(3.4, 2.5, k), left = THREE.MathUtils.lerp(1.5, 1.15, k);
        const p = man.pos.clone().addScaledVector(f, back).addScaledVector(r, -left);
        p.y = this.ground(p.x, p.z) + 1.62;
        const ahead = man.pos.clone().addScaledVector(f, -9);
        ahead.y = this.ground(ahead.x, ahead.z) + 1.25;
        return this.lens(p, ahead, 46, 0.08);
      },
    };
  },
};
