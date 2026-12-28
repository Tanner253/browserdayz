// All the infected of a game together: who is about, who runs which, what they hear, the bunker's own ways, and what the server says of them.
// (One part of infected.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import { inMine } from '../../sim/mine';
import * as THREE from 'three';
import { audio } from '../../core/audio';
import { bunkerPlace, BUILDING_FOOTPRINT } from '../../world/worldgen';
import { type Place, levelY, levelAt, bunkerLocal, BUNKER, inDeep, inBunker, bunkerAt, inWings, bunkerWays } from '../../sim/bunker';
import type { Buildings } from '../../world/buildings';
import { HOUSE, roundHouse, Director, infectedHomes, homeSpot, type InfectedInfo, type IState, INFECTED, APART, I_ATTACK, I_CHASE, roundSpot, infectedDrop, parting } from '../../sim/infected';
import type { HitZone } from '../weapons';
import { Infected, MAKE_WITHIN, MAKING, type Doorway, type HordeHost, type Person } from '../infected';

export class Horde {
  readonly all = new Map<number, Infected>();
  /** where the bunker stands (null: this world has none; undefined: not looked for yet) */
  private bunkerAt_: Place | null | undefined;
  private get bunker(): Place | null {
    return this.bunkerAt_ === undefined ? (this.bunkerAt_ = bunkerPlace(this.host.world())) : this.bunkerAt_;
  }

  /** the height of the bunker's floor (undefined: this world has no bunker) */
  get floorY(): number | undefined {
    return this.bunker ? this.bunker.y + levelY() : undefined;
  }

  /** the height of the floor of the level a height is on (undefined: this world has no bunker) */
  floorOf(y: number): number | undefined {
    return this.bunker ? this.bunker.y + levelY(levelAt(y - this.bunker.y)) : undefined;
  }

  /** whether a spot is in or about the bunker: down in it, or on the ground over it, round its house */
  byBunker(at: THREE.Vector3): boolean {
    const P = this.bunker;
    if (!P) return false;
    const [r, f] = bunkerLocal(P, at.x, at.y, at.z);
    return Math.abs(r) < BUNKER.pad.r + 6 && f > BUNKER.pad.back - 6 && f < BUNKER.pad.front + 12;
  }

  /** whether a spot is on one of the deep levels */
  deep(at: THREE.Vector3): boolean {
    const P = this.bunker;
    if (!P) return false;
    const [r, f, h] = bunkerLocal(P, at.x, at.y + 1, at.z);
    return inDeep(r, f, h, levelY(2), levelY(3));
  }

  /** is one of them, on its feet, within so far of a spot? (the glass doors of the deep levels part for them too) */
  near(at: THREE.Vector3, far: number): boolean {
    for (const b of this.all.values()) if (!b.dead && b.pos.distanceToSquared(at) < far * far) return true;
    return false;
  }

  /** whether a spot is in the bunker's first level proper, beyond its door (not on its stair) */
  inLevel(at: THREE.Vector3): boolean {
    return inBunker(this.bunker, at.x, at.y + 1, at.z);
  }

  /** the way into the bunker's house, up top, outside its yard (the middle of the map in a world with no bunker) */
  get entrance(): THREE.Vector3 {
    const P = this.bunker, B = BUNKER;
    return this.entrance_ ??= P ? new THREE.Vector3(...bunkerAt(P, B.court.open * (HOUSE.r + 1.6), (B.hut.front + B.court.front) / 2, 0.1)) : new THREE.Vector3();
  }
  private entrance_: THREE.Vector3 | undefined;

  /** a spot down in the bunker brought within its walls, if it is beyond them */
  keepIn(at: THREE.Vector3) {
    const P = this.bunker;
    if (!P) return;
    const H = BUNKER.hall, [r, f, h] = bunkerLocal(P, at.x, at.y, at.z);
    if (inWings(r, f) || inDeep(r, f, h + 1, levelY(2), levelY(3))) return;
    const [x, , z] = bunkerAt(P, THREE.MathUtils.clamp(r, -H.r + 1, H.r - 1), THREE.MathUtils.clamp(f, H.back + 1, H.front - 1));
    at.x = x;
    at.z = z;
  }

  /** The bunker's door has moved: the ones this game moves within earshot of it are told (see Infected.door). */
  doorMoved(opening: boolean) {
    const P = this.bunker;
    if (!P) return;
    const B = BUNKER, out = this.entrance;
    const [dx, , dz] = bunkerAt(P, 0, B.hall.front);
    const court = new THREE.Vector3(...bunkerAt(P, 0, (B.hut.front + B.court.front) / 2, 0.1));
    for (const b of this.all.values()) if (b.mine && !b.dead && Math.hypot(b.pos.x - dx, b.pos.z - dz) < B.heard) b.door(opening, out, court);
  }

  /** whether a spot is down in the bunker (or on its stair) */
  below(at: THREE.Vector3): boolean {
    const P = this.bunker;
    if (!P) return false;
    if (inMine(at.x, at.y + 1, at.z)) return true;
    const [r, f, h] = bunkerLocal(P, at.x, at.y + 1, at.z);
    return bunkerWays().part(r, f, h) !== bunkerWays().world;
  }

  /**
   * The next stretch of the way between two spots when either of them is in the bunker:
   * where to walk to now (square on to the next doorway, then through it), or null when the
   * bunker has nothing to do with it (or they are in one part of it, and the way is straight).
   * `shut`: the way is by the bunker's door, it is shut, and whoever asks is standing at it
   * (`dx, dz`: the middle of the door).
   */
  bunkerLeg(from: THREE.Vector3, to: THREE.Vector3): { x: number; z: number; shut: boolean; dx: number; dz: number } | null {
    const P = this.bunker;
    if (!P) return null;
    const W = bunkerWays();
    const [r, f, h] = bunkerLocal(P, from.x, from.y + 1, from.z), [tr, tf, th] = bunkerLocal(P, to.x, to.y + 1, to.z);
    const a = W.part(r, f, h), b = W.part(tr, tf, th);
    // Up top, with the house over the stair in the way: round it, by its corners. (Straight at it, they walked into
    // its walls and the yard's, and slid along them or stood there.)
    const round = (gr: number, gf: number) => {
      const c = roundHouse(r, f, gr, gf);
      if (!c) return null;
      const [x, , z] = bunkerAt(P, c[0], c[1]);
      return { x, z, shut: false, dx: x, dz: z };
    };
    if (a === b) return a === W.world && Math.abs(h) < 4 ? round(tr, tf) : null;
    const step = W.next(a, b);
    if (!step) return null;
    const { way, dir } = step, nr = way.nr * dir, nf = way.nf * dir;
    // how far short of it (or through it) it stands, and how far to one side of the line through its middle
    const along = (r - way.r) * nr + (f - way.f) * nf, off = Math.abs((r - way.r) * nf - (f - way.f) * nr);
    const shut = !!way.gate && !this.host.bunkerOpen();
    // (lined up with it, on its near side: one far round the side of the yard is on the line through its open side, and
    // went for it straight through the house)
    const lined = off < 0.45 && along > -2.4 && along < 0.6;
    const k = shut ? -1.0 : lined ? 1.3 : -1.1;
    if (a === W.world && !lined) {
      const c = round(way.r + nr * k, way.f + nf * k);
      if (c) return c;
    }
    const [x, , z] = bunkerAt(P, way.r + nr * k, way.f + nf * k);
    const [dx, , dz] = bunkerAt(P, way.r, way.f);
    return { x, z, shut: shut && off < 0.7 && along > -1.6, dx, dz };
  }
  /** the floors of the bunker in sight of the eye (null: it is not down there) */
  floors: [number, number] | null = null;
  /** is a height on a floor of the bunker that is out of the eye's sight? */
  offFloor(y: number) {
    const f = this.floors;
    if (!f || !this.bunker) return false;
    const n = levelAt(y + 1 - this.bunker.y);
    return n !== f[0] && n !== f[1];
  }
  /** where this game's player is listening and looking from */
  readonly eye = new THREE.Vector3();
  /** how much nearer the lens brings things than the eye alone (set each frame by the game): what is far is drawn far by it */
  lens = 1;
  /** playing alone: this game is the director too */
  private director: Director | null = null;
  private dirT = 0;
  private sayT = 0;
  private quickT = 0;
  private keepT = 0;
  private people = new Map<number, Person>();
  /** the game's clock, milliseconds, as of this frame */
  private now = 0;
  get clock() {
    return this.now;
  }

  constructor(readonly host: HordeHost) {}

  /** Playing alone: the infected of the whole map are this game's to keep and to move. */
  alone() {
    this.clear();
    const world = this.host.world();
    this.director = new Director(infectedHomes(world), (h) => homeSpot(world, h, Math.random));
  }

  /** On a server: what it says is standing in the world now. */
  online(list: InfectedInfo[], near: { x: number; z: number } = this.host.me().pos) {
    this.clear();
    this.director = null;
    // (the nearest first: their bodies are made one after another, a little in each frame)
    const far = (b: InfectedInfo) => (b.s[0] - near.x) ** 2 + (b.s[2] - near.z) ** 2;
    for (const b of [...list].sort((p, q) => far(p) - far(q))) this.add(b);
  }

  clear() {
    for (const b of this.all.values()) b.dispose();
    this.all.clear();
  }

  add(info: InfectedInfo) {
    if (this.all.has(info.i)) return;
    const b = new Infected(info.i, this.host, this);
    this.all.set(info.i, b);
    b.waiting = info;
    b.owner = info.own;
    b.pos.set(info.s[0], info.s[1], info.s[2]);
  }

  /** bodies being made just now (see MAKE_WITHIN) */
  private making = 0;
  /** the nearest one still to be made, if any is near enough, has its body made */
  private makeNext() {
    let next: Infected | null = null, best = MAKE_WITHIN * MAKE_WITHIN;
    for (const b of this.all.values()) {
      if (!b.waiting) continue;
      const d = b.pos.distanceToSquared(this.eye);
      if (d < best) (best = d), (next = b);
    }
    if (!next) return;
    const b = next, info = next.waiting!;
    b.waiting = null;
    this.making++;
    void b
      .load(info)
      .then(() => {
        if (b.owner !== null && b.owner === this.host.me().id) b.setMine(true);
      })
      .finally(() => this.making--);
  }

  remove(i: number) {
    this.all.get(i)?.dispose();
    this.all.delete(i);
    this.laidAs.delete(i);
  }

  /** which way the server says ones laid down as this game came in fell: they are laid that way (see `lying`) */
  readonly laidAs = new Map<number, number>();

  /**
   * The body of one with something on it, to be searched where it lies (addCorpse in src/game/game/online.ts): `v`, which
   * way it fell, as the server says. One that fell in this game lies as it fell here, and is returned; one laid down
   * as this game came in, or still to come, is laid the way it fell.
   */
  lying(i: number, v: number): Infected | null {
    const b = this.all.get(i);
    if (b?.dead && !b.laid) return b;
    this.laidAs.set(i, v);
    if (b?.dead && b.ready && b.variant !== v) b.relay(v);
    return null;
  }

  own(i: number, to: number | null) {
    const b = this.all.get(i);
    if (!b) return;
    b.owner = to;
    b.setMine(to !== null && to === this.host.me().id, to !== null);
  }

  /** where the games that move the others say they are */
  states(rows: [number, ...IState][], now: number) {
    for (const [i, ...s] of rows) {
      const b = this.all.get(i);
      if (b && !b.mine && !b.dead) b.push(s as IState, now);
    }
  }

  /** the director says what a hit left one with */
  hp(i: number, dead: boolean, by: number, zone: HitZone, dir: [number, number], melee = false) {
    const b = this.all.get(i);
    if (!b) return;
    const mine = by === this.host.me().id;
    // (this player's own were shown, and shoved it back, as they landed: `Infected.damage`)
    if (!mine && !dead && b.ready) {
      b.avatar.hit(zone === 'head', dir[0], dir[1], melee ? 1.2 : 1);
      b.knock(dir[0], dir[1], melee ? 1.2 : 1, zone, this.now);
    }
    if (!dead) b.stagger(melee ? INFECTED.stopStruck : INFECTED.stopShot);
    if (dead && !b.dead) {
      // away from the blow: onto its back from the front, onto its face from behind
      const along = -Math.sin(b.yaw) * dir[0] - Math.cos(b.yaw) * dir[1];
      b.die(along > 0.4 ? 1 : along < -0.4 ? 0 : 2, false, { x: dir[0], z: dir[1], head: zone === 'head' });
      if (mine) this.host.killed(zone, b.pos.distanceTo(this.eye));
    }
  }

  person(id: number): Person | null {
    return this.people.get(id) ?? null;
  }

  // --- walls and the ways through them
  private plots: { id: string; x: number; z: number; c: number; s: number; hw: number; hd: number }[] | null = null;
  private ways: Doorway[] | null = null;

  /** which building a spot is inside (its id), or null for out of doors */
  plotAt(x: number, z: number): string | null {
    this.plots ??= this.host.world().buildings.map((b) => {
      const [w, d] = BUILDING_FOOTPRINT[b.type];
      return { id: b.id, x: b.x, z: b.z, c: Math.cos(b.rot), s: Math.sin(b.rot), hw: w / 2, hd: d / 2 };
    });
    for (const p of this.plots) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > p.hw + p.hd || Math.abs(dz) > p.hw + p.hd) continue;
      if (Math.abs(dx * p.c - dz * p.s) < p.hw - 0.1 && Math.abs(dx * p.s + dz * p.c) < p.hd - 0.1) return p.id;
    }
    return null;
  }

  /** the stairs of a building to take from where something stands: the flight whose near end is at its own height, and the nearest of those */
  flight(plot: string, from: THREE.Vector3, up: boolean) {
    let best: Buildings['flights'][number] | null = null, bd = Infinity;
    for (const f of this.host.buildings().flights) {
      if (f.plot !== plot) continue;
      const near = up ? f.foot : f.off;
      if (Math.abs(near.y - from.y) > 1.2) continue;
      const d = Math.hypot(near.x - from.x, near.z - from.z);
      if (d < bd) [best, bd] = [f, d];
    }
    return best;
  }

  /** the door of a building to go by, from one spot to another: an open one if there is one, and the least far round */
  doorway(plot: string, from: THREE.Vector3, to: THREE.Vector3): Doorway | null {
    if (!this.ways) {
      const b = this.host.buildings();
      this.plotAt(0, 0);
      this.ways = [];
      b.doorSpecs.forEach((s, k) => {
        const mid = new THREE.Vector3(s.w / 2, 0, 0).applyMatrix4(s.m);
        const n = new THREE.Vector3(0, 0, 1).transformDirection(s.m).setY(0).normalize();
        const plot = s.id.slice(0, s.id.lastIndexOf('_door'));
        // (only the doors in the outside walls: one between two rooms leads nowhere but the next room)
        const p = this.plots!.find((q) => q.id === plot);
        if (!p || !b.doors[k]) return;
        const dx = mid.x - p.x, dz = mid.z - p.z;
        if (p.hw - Math.abs(dx * p.c - dz * p.s) > 0.6 && p.hd - Math.abs(dx * p.s + dz * p.c) > 0.6) return;
        this.ways!.push({ plot, mid, n, door: b.doors[k] });
      });
    }
    let best: Doorway | null = null, bd = Infinity;
    for (const w of this.ways) {
      if (w.plot !== plot || !w.door) continue;
      const d = Math.hypot(w.mid.x - from.x, w.mid.z - from.z) + Math.hypot(w.mid.x - to.x, w.mid.z - to.z) + (w.door.open ? 0 : 40);
      if (d < bd) [best, bd] = [w, d];
    }
    return best;
  }

  /**
   * Whether a step to there would bring one of them into another: closer than shoulder to
   * shoulder, and closer than it is now (stepping apart is always allowed).
   */
  crowded(b: Infected, x: number, z: number): boolean {
    for (const o of this.all.values()) {
      if (o === b || o.dead || !o.ready || Math.abs(o.pos.y - b.pos.y) > 1.2) continue;
      const dx = o.pos.x - x, dz = o.pos.z - z;
      if (Math.abs(dx) > APART || Math.abs(dz) > APART) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < APART * APART && d2 < (o.pos.x - b.pos.x) ** 2 + (o.pos.z - b.pos.z) ** 2 - 1e-5) return true;
    }
    return false;
  }

  /** where this one, upon whoever it is after at `q`, goes to stand round them among the others upon them (src/sim/infected.ts `roundSpot`) */
  roundOf(b: Infected, q: THREE.Vector3): [number, number] {
    const upon: { x: number; z: number; i: number }[] = [];
    for (const o of this.all.values()) {
      if (o === b || o.dead || !o.ready || o.after !== b.after || o.mode < I_CHASE) continue;
      if (Math.abs(o.pos.x - q.x) < 2.5 && Math.abs(o.pos.z - q.z) < 2.5) upon.push({ x: o.pos.x, z: o.pos.z, i: o.i });
    }
    return roundSpot(q.x, q.z, b.pos.x, b.pos.z, b.i, upon);
  }

  /** the director (playing alone) or the server says a blow of one's was stopped by somebody's guard */
  blocked(i: number, to: number) {
    const b = this.all.get(i);
    if (!b) return;
    // (one this game moves was stopped, and heard, as its arm met the guard: `strike`)
    if (!b.mine || to !== this.host.me().id) {
      b.stagger(INFECTED.stopBlocked);
      b.avatar.husk?.drop();
      audio.impact('flesh', b.pos, b.pos.distanceTo(this.eye));
    }
    if (to === this.host.me().id) this.host.guarded(b.pos);
  }

  /**
   * A noise at a place, heard this far off: the ones this game moves go to see. (`y`: how high it was. One made down
   * in the bunker sends those up top to the way into it, not to the spot over it: that is the lid, where they stood
   * about over the door while somebody coughed in the gas below.)
   */
  noise(x: number, z: number, range: number, y?: number) {
    const at = new THREE.Vector3(x, y ?? 0, z), under = y !== undefined && this.below(at);
    for (const b of this.all.values()) {
      if (!b.mine || b.dead) continue;
      const d = Math.hypot(b.pos.x - x, b.pos.z - z);
      if (d < range) b.hearAt(under && !this.below(b.pos) ? this.entrance : at.set(x, b.pos.y, z));
    }
  }

  /** one of them has seen somebody and said so: the others within earshot of it turn that way */
  cry(from: Infected, at: THREE.Vector3) {
    for (const b of this.all.values()) {
      if (b === from || !b.mine || b.dead) continue;
      if (b.pos.distanceToSquared(from.pos) < 28 * 28) b.hearAt(at);
    }
  }

  /** a shot or a blow of this player's landed on one: true if that was the end of it (known at once only when playing alone) */
  hurt(b: Infected, amount: number, dir: THREE.Vector3, head = false): boolean {
    if (!this.director) return false;
    const r = this.director.hurt(b.i, amount, this.now);
    if (!r?.dead) return false;
    const along = -Math.sin(b.yaw) * dir.x - Math.cos(b.yaw) * dir.z;
    b.die(along > 0.4 ? 1 : along < -0.4 ? 0 : 2, false, { x: dir.x, z: dir.z, head });
    const had = infectedDrop();
    if (had) this.host.bodied(b, had[0], had[1]);
    return true;
  }

  /** a blow of one this game moves has landed on somebody: this instant is the one its hand is on them */
  strike(b: Infected, on: Person) {
    if (this.director) {
      // (alone there is nobody else to hit)
      if (this.director.strikes(b.i, on.id, { id: on.id, x: on.pos.x, z: on.pos.z }, this.now) && !this.host.struck(INFECTED.damage + Math.round((Math.random() - 0.5) * 4), b.pos)) {
        b.stagger(INFECTED.stopBlocked);
        audio.impact('flesh', b.pos, b.pos.distanceTo(this.eye));
      }
      return;
    }
    // (this game's own player feels it now; what it cost them, or that their guard held, the server says a moment after)
    if (on.id === this.host.me().id && !this.host.felt(b.pos)) b.stagger(INFECTED.stopBlocked);
    this.host.send({ t: 'iatk', i: b.i, to: on.id });
  }

  update(dt: number, now: number, eye: THREE.Vector3) {
    this.eye.copy(eye);
    this.now = now;
    if (this.making < MAKING) this.makeNext();
    const me = this.host.me();
    this.people.clear();
    this.people.set(me.id, me);
    for (const p of this.host.others()) this.people.set(p.id, p);
    if (this.director) {
      this.dirT += dt;
      if (this.dirT > 1) {
        this.dirT = 0;
        const turn = this.director.tick(now, me.alive ? [{ id: me.id, x: me.pos.x, z: me.pos.z }] : []);
        for (const i of turn.gone) {
          this.remove(i);
          this.host.cleared(i);
        }
        for (const b of turn.added) this.add(b);
        for (const [i, to] of turn.owned) this.own(i, to);
      }
    }
    // The ones this game moves keep out of each other, and out of those another game moves, which that game moves off
    // these by the same rule (`parting`). (Only this game's own were kept apart: two at one player, each moved by
    // another game, stood one inside the other.)
    const mine: Infected[] = [], standing: Infected[] = [];
    for (const b of this.all.values()) {
      b.update(dt, now, eye);
      if (b.dead || !b.ready) continue;
      standing.push(b);
      if (b.mine) mine.push(b);
    }
    for (const a of mine) {
      for (const o of standing) {
        if (o === a || (o.mine && o.i < a.i) || Math.abs(o.pos.y - a.pos.y) > 1.2) continue;
        const p = parting(a.pos.x, a.pos.z, a.i, o.pos.x, o.pos.z, o.i);
        if (!p) continue;
        a.nudge(p[0], p[1]);
        if (o.mine) o.nudge(-p[0], -p[1]);
      }
    }
    // Say where they are: eight times a second what has moved, all of them once a second. And a blow the moment it is
    // begun, and where its thrower is fifteen times a second until it is over: an eighth of a second late is half an arm's way down.
    this.sayT += dt;
    this.quickT += dt;
    this.keepT += dt;
    const every = this.sayT >= 0.125, quick = this.quickT >= 0.066;
    if (every) this.sayT = 0;
    if (quick) this.quickT = 0;
    const all = every && this.keepT > 1;
    if (all) this.keepT = 0;
    const rows: [number, ...IState][] = [];
    for (const b of mine) {
      if (!every && !b.urgent && !(quick && b.mode === I_ATTACK)) continue;
      const r = b.report(all);
      if (r) rows.push(r);
    }
    if (!rows.length) return;
    if (this.director) this.director.report(me.id, rows, now);
    else this.host.send({ t: 'is', s: rows });
  }
}
