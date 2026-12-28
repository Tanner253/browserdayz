// The infected, as this game draws and (for the ones near its own player) moves them.
// The rules, and who decides what, are in src/sim/infected.ts.
//
// One that is this game's to move has a mind: it sees and hears the people about it, goes
// after them round whatever is in the way, and strikes when it has them. One that is some
// other game's is drawn where that game says it is, a moment in the past, like another player.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FreeZone, physics, HITBOX_GROUPS, HORDE_GROUPS, SIGHT_GROUPS } from '../core/physics';
import { audio } from '../core/audio';
import type { Atmosphere } from '../world/atmosphere';
import { type World, heightAt } from '../world/worldgen';
import type { Buildings } from '../world/buildings';
import { I_IDLE, type InfectedInfo, type IState, I_DEAD, I_ALERT, I_CHASE, INFECTED, I_ATTACK, I_WANDER, modeOf, modeWith } from '../sim/infected';
import { blowOf } from '../sim/infected-blows';
import type { C2S } from '../net/protocol';
import { Avatar, DEATH_REST } from './avatar';
import { lookFor } from './look';
import { kindOf, bodyOf, drawFar, roll, FAR_FROM } from './infected-kinds';
import { infectedLook, sizeOf } from './infected-look';
import { HUSK, infectedMoves } from './infected-moves';
import { fightMethods, turnTo } from './infected/fight';
import { showMethods } from './infected/show';
import { wayMethods } from './infected/ways';
import { inSight, REST_STEP } from './remote';
import type { HitZone, Damageable } from './weapons';
import type { Horde } from './infected/horde';

export { Horde } from './infected/horde';

/** somebody an infected might notice */
export interface Person {
  id: number;
  pos: THREE.Vector3;
  crouched: boolean;
  /** metres a second over the ground */
  speed: number;
  alive: boolean;
  /** in a jeep: heard, not seen, and not to be dragged out of it */
  seated: boolean;
}

export interface HordeHost {
  atmo(): Atmosphere;
  scene(): THREE.Scene;
  world(): World;
  buildings(): Buildings;
  /** this game's own player, and everybody else it knows of */
  me(): Person;
  others(): Iterable<Person>;
  online(): boolean;
  send(m: C2S): void;
  /** one of them has hit this game's own player (playing alone: online the server says so). False: their guard stopped it. */
  struck(amount: number, from: THREE.Vector3): boolean;
  /** online: a blow from there has landed on this player, as it lands (what it cost them the server says). False: their guard is up to it. */
  felt(from: THREE.Vector3): boolean;
  /** this player's guard stopped a blow from there (online: the server has said so) */
  guarded(from: THREE.Vector3): void;
  /** one of them is dead, by this player's hand */
  killed(zone: HitZone, distance: number): void;
  /** playing alone: one went down with this on it, which is in its body (on a server the server puts it there: server/bodies.ts) */
  bodied(b: Infected, id: string, qty: number): void;
  /** playing alone: a body is cleared away, with what is left on it */
  cleared(i: number): void;
  /** the bunker's door stands open */
  bunkerOpen(): boolean;
}

/** drawn and moved in full within this of the eye; past it they are not there to be seen */
const DRAWN = 150;

/** seconds of posing after which a body has done falling (the longest fall, the backwards one, takes 2.1) */
const SETTLED = 4;

/**
 * Bodies are made for the ones within this of the eye, nearest first, so many at a time. (Coming into a server, every
 * one on the map had its body made at once, one after another, and the ones beside the player waited behind ones a
 * kilometre off: 152 of them, 2026-10-25, and the twelve kinds' files are fetched as they are wanted. Further off than
 * this no game moves one for its player (INFECTED.own) nor draws one (DRAWN).)
 */
export const MAKE_WITHIN = 200;

export const MAKING = 3;

const _head = new THREE.Vector3(), _neck = new THREE.Vector3(), _pelvis = new THREE.Vector3();

const _v = new THREE.Vector3();

/** a way through a wall: the middle of a doorway, which way it faces (level), the door in it, and the building it belongs to */
export interface Doorway {
  plot: string;
  mid: THREE.Vector3;
  n: THREE.Vector3;
  door: { open: boolean };
}

/** seconds one takes to come up out of the swamp */
const RISE = 2.4;

export class Infected implements Damageable {
  readonly name = 'Infected';
  readonly avatar = new Avatar();
  pos = new THREE.Vector3();
  yaw = 0;
  mode = I_IDLE;
  /** who it is after (a player's number, 0 nobody) */
  after = 0;
  dead = false;
  /** this game moves it */
  mine = false;
  ready = false;
  /** drawn as its far copy (see FAR_FROM) */
  drawnFar = true;
  /** what it is, until its body is made (see MAKE_WITHIN) */
  waiting: InfectedInfo | null = null;
  /** whose game the server last said moves it (its body may be made after) */
  owner: number | null = null;
  gone = false;
  body!: RAPIER.RigidBody;
  zones: RAPIER.Collider[] = [];
  /** the head and the chest (the first two of `zones`): put where the bent body has them */
  free: FreeZone[] = [];
  blocker!: RAPIER.Collider;
  snaps: { t: number; s: IState }[] = [];
  vel = new THREE.Vector3();
  shape!: RAPIER.Cuboid;
  // --- its mind (only when it is this game's)
  home = new THREE.Vector3();
  goal = new THREE.Vector3();
  thinkT = Math.random() * 0.15;
  waitT = 1 + Math.random() * 5;
  seenAt = -1e9;
  lastSeen = new THREE.Vector3();
  strikeT = -1;
  struck = false;
  /** the blow it is throwing, the last one it threw, and the one it means to throw next: numbers in BLOWS, -1 none */
  blow = -1;
  lastBlow = -1;
  next = -1;
  /** what of its own it is at, as every game is told it (src/sim/infected.ts `partOf`), and how much longer */
  part = 0;
  partT = 0;
  /** the start it gives as it knows somebody: how much longer it stands before it comes */
  wakeT = 0;
  trippedAt = -1e9;
  /** what it has been shoved by, and how fast it is still going, metres a second */
  shove = { x: 0, z: 0 };
  /** how hard it was last struck, and when: a death goes by it */
  hard = { how: 1, at: -1e9 };
  /** stopped in its tracks for this much longer: struck, shot, or its blow turned aside */
  stopT = 0;
  /** when it was last stopped, and when it may strike again (the game's clock, milliseconds) */
  stoppedAt = -1e9;
  strikeAt = 0;
  /** how fast it is going, metres a second: it gathers pace and loses it, it does not start and stop dead */
  gait = 0;
  stepped = false;
  /** how long it has been looking for somebody with nothing to go on */
  alertT = 0;
  /** how long it stands turning to a noise before it goes to it */
  heed = 0;
  /** on its way back to where it lives */
  returning = false;
  /** one of the bunker's still ones (InfectedInfo.w): deaf, it keeps to its spot until it sees somebody or they come near */
  still = false;
  /** which way it is turning to face, standing (NaN: it is not) */
  face = NaN;
  /** running for the bunker's door, which has opened (it goes to look at a noise at a walk) */
  rushing = false;
  side = Math.random() < 0.5 ? 1 : -1;
  sideT = 0;
  stuckT = 0;
  groanT = 4 + Math.random() * 14;
  // --- what is seen of it (src/game/infected/show.ts)
  wasMode = I_IDLE;
  shownPart = 0;
  heardPart = 0;
  painT = 10 + Math.random() * 30;
  lookT = 0;
  glanceT = Math.random() * 6;
  blowT = -1;
  /** the door it is beating on: heard as the hand comes to it */
  pounding: { x: number; y: number; z: number; what: 'wood' | 'metal' } | null = null;
  pounds = 0;
  /** how far in the past it is drawn, moved by another game, milliseconds */
  behind = 210;
  /** it was this game's until a moment ago */
  handed = false;
  /** how far from where it is it is drawn, running out: nothing that changes where it is moves it in one frame */
  readonly ease = new THREE.Vector3();
  /** where it is drawn */
  readonly at = new THREE.Vector3();
  drawn = false;
  fallTo = 0;
  /** stood under the ground by a wave at Bolotnaya, and yet to come up out of it */
  rising = false;
  /** the doorway it is making for, which side of it it started on, how far through it has got, and how long it has been at it */
  way: Doorway | null = null;
  waySide = 1;
  wayStage = 0;
  wayT = 0;
  poundT = 0;
  /** the flight of stairs it is making for or on, whether it is going up them, and whether it has reached their near end */
  steps: { plot: string; way: THREE.Vector3[] } | null = null;
  stepsUp = true;
  stepsAt = 0;
  onSteps = false;
  /** it has changed what it is doing since this game last said where it was (`urgent`: and it is to be said now) */
  dirty = true;
  urgent = false;
  /** time its body has not been moved for (the far ones are posed every second or third frame) */
  poseDt = 0;
  frameNo = 0;
  /** dead: which way it fell (see `die`), whether it was laid down as this game came in, and how long it has been posed since */
  variant = 0;
  laid = false;
  deadPosed = 0;
  /** dead and done falling: made still (see `freeze`) */
  frozen = false;
  /** where the physics was last told this body is, and which way it faced (see `update`) */
  told = { x: NaN, y: NaN, z: NaN, yaw: NaN, n: 0 };
  toldHead = new THREE.Vector3(NaN, 0, 0);
  toldChest = new THREE.Vector3(NaN, 0, 0);
  said: IState = [0, 0, 0, 0, -1, 0];

  constructor(public i: number, readonly host: HordeHost, readonly horde: Horde) {}

  async load(info: InfectedInfo) {
    const [x, y, z, yaw] = info.s;
    this.pos.set(x, y, z);
    // (where it lives is where it first turned up, however far it has been led since)
    this.home.set(info.h?.[0] ?? x, y, info.h?.[1] ?? z);
    this.yaw = yaw;
    this.mode = this.wasMode = modeOf(info.s[4]);
    this.after = info.s[5];
    this.fallTo = y;
    this.still = info.w === 1;
    this.rising = info.w === 2;
    // (the still ones live on the bunker's floor, whatever height they were found at: on the deep levels, which have many floors, the one they were stood on)
    if (this.still && this.horde.byBunker(this.home) && !this.horde.deep(this.home)) this.home.y = this.horde.floorOf(y) ?? y;
    // (which kind it is goes by its number and where it lives: every game draws the same one. See infected-kinds.ts.)
    const kind = kindOf(this.host.world(), this.i, this.home.x, this.home.z);
    this.avatar.zombieMoves = await infectedMoves(kind, this.i);
    this.avatar.zombieLook = infectedLook(kind, this.i);
    if (this.gone) return;
    await this.avatar.load(this.host.atmo(), 0, false, lookFor(''), `zombie_${bodyOf(kind, this.i).body}`);
    if (this.gone) return this.avatar.dispose();
    // (its own size: a little broader or narrower, taller or shorter than its kind)
    const [across, up] = sizeOf(kind, this.i);
    this.avatar.root.scale.set(across, up, across);
    drawFar(this.avatar.root, true);
    this.avatar.sick = { roused: 0, claw: -1, seed: (this.i * 7.31) % 20 };
    this.host.scene().add(this.avatar.root);
    const R = physics.R;
    this.shape = new R.Cuboid(0.24, 0.5, 0.24);
    this.body = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const zone = (desc: RAPIER.ColliderDesc, z: HitZone) => {
      const c = physics.world.createCollider(desc.setCollisionGroups(HITBOX_GROUPS), this.body);
      physics.tag(c, { surface: 'flesh', owner: this, zone: z });
      this.zones.push(c);
    };
    // (the head and the chest go where the bent body has them: colliders of their own, see FreeZone)
    const free = (desc: RAPIER.ColliderDesc, at: { x: number; y: number; z: number }, zn: HitZone) => {
      const f = new FreeZone(desc.setCollisionGroups(HITBOX_GROUPS), at);
      physics.tag(f.collider, { surface: 'flesh', owner: this, zone: zn });
      f.place(x, y, z, yaw);
      this.free.push(f);
      this.zones.push(f.collider);
    };
    free(R.ColliderDesc.ball(0.13), { x: 0, y: 1.6, z: -0.06 }, 'head');
    free(R.ColliderDesc.cuboid(0.25, 0.31, 0.15), { x: 0, y: 1.18, z: -0.02 }, 'torso');
    zone(R.ColliderDesc.cuboid(0.18, 0.45, 0.14).setTranslation(0, 0.45, 0.03), 'legs');
    // nobody walks through one; shots are stopped only by the hit zones
    this.blocker = physics.world.createCollider(R.ColliderDesc.capsule(0.5, 0.27).setTranslation(0, 0.8, 0).setCollisionGroups(HORDE_GROUPS), this.body);
    this.ready = true;
    // (drawn from where it is: from the middle of the map, its first second was a run at 4 km/s)
    this.at.copy(this.pos);
    this.avatar.update(0, this.pos, this.vel, this.yaw, false, false);
    if (this.mode === I_DEAD || info.hp <= 0) this.die(this.horde.laidAs.get(this.i) ?? 0, true);
  }

  /** this game is to move it from here on, or no longer is (`on`: another game is) */
  setMine(mine: boolean, on = false) {
    if (mine === this.mine) return;
    this.mine = mine;
    const last = this.snaps[this.snaps.length - 1]?.s;
    this.snaps.length = 0;
    this.strikeT = -1;
    this.lost();
    if (!mine) {
      this.handed = on;
      // (nobody moves it for the moment: it stands where it is, slack, not frozen in mid-stride with its arms out)
      if (!this.dead && !on) (this.mode = I_IDLE), (this.after = 0);
      return;
    }
    // (from where the game that had it last said it was, which is a stride on from where it is drawn: brought there, not set)
    if (last && this.ready && Math.hypot(last[0] - this.pos.x, last[2] - this.pos.z) < 2) {
      this.ease.set(this.ease.x + this.pos.x - last[0], 0, this.ease.z + this.pos.z - last[2]);
      this.pos.set(last[0], last[1], last[2]);
    }
    this.fallTo = this.floor(this.pos.x, this.pos.z, this.pos.y);
    this.goal.copy(this.pos);
    this.part = 0;
    // After this game's own player it goes on after them (it had to see them afresh, and screamed at them twice);
    // anybody else it looks about for.
    const prey = this.mode >= I_CHASE && this.after ? this.horde.person(this.after) : null;
    if (prey?.alive) {
      this.mode = I_CHASE;
      this.seenAt = this.horde.clock;
      this.lastSeen.copy(prey.pos);
      this.gait = Math.hypot(this.vel.x, this.vel.z);
    } else if (this.mode >= I_ALERT) this.mode = I_ALERT;
    this.dirty = true;
  }

  /** your shot or blow landed on it: the jolt, the blood and the noise (what it did to it, the director says) */
  damage(amount: number, _point: THREE.Vector3, dir: THREE.Vector3, zone: HitZone): boolean {
    if (this.dead) return false;
    // (45 is a rifle's round in the body)
    const how = THREE.MathUtils.clamp(amount / 45, 0.35, 1.8);
    this.hard = { how, at: this.horde.clock };
    this.avatar.hit(zone === 'head', dir.x, dir.z, how);
    this.knock(dir.x, dir.z, how, zone, this.horde.clock);
    audio.infected('hurt', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    // whoever hit it has its attention, wherever they did it from
    if (this.mine) this.hearAt(this.horde.host.me().pos, true);
    return this.horde.hurt(this, amount, dir, zone === 'head');
  }

  /** it is down for good: which way it falls (0 on its back, 1 on its face, 2 on its side), and what of (`x, z` the way that was going) */
  die(variant: number, already = false, by?: { x: number; z: number; head: boolean }) {
    if (this.dead) return;
    const how = this.horde.clock - this.hard.at < 1500 ? this.hard.how : 1, going = Math.hypot(this.vel.x, this.vel.z) > 1.7;
    this.dead = true;
    this.variant = variant;
    this.laid = already;
    this.mode = I_DEAD;
    this.after = this.part = 0;
    if (!this.ready) return;
    if (!already) this.thrown(by?.x ?? 0, by?.z ?? 0, how);
    this.mine = false;
    this.vel.set(0, 0, 0);
    for (const c of this.zones) c.setEnabled(false);
    this.blocker.setEnabled(false);
    if (already) this.avatar.layDown(variant);
    else {
      this.avatar.setDeath(variant, { going, hard: how > 1.3, head: !!by?.head, roll: roll(this.i, 15) });
      audio.infected('die', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    }
  }

  /** where its body lies from where it stood, metres ahead and to its left: by the fall it went down in */
  get rest(): [number, number][] {
    const f = this.avatar.husk?.fall, r = f ? HUSK[f].rest : undefined;
    return r ? [[r[0], r[1]], [r[0], r[1]], [r[0], r[1]]] : DEATH_REST;
  }

  /** laid down again, the way the server says it fell */
  relay(variant: number) {
    this.thaw();
    this.variant = variant;
    this.deadPosed = 0;
    this.avatar.layDown(variant);
  }

  /**
   * A body done falling made as still as a player's body is (CorpseBody in remote.ts): its pose worked out once and
   * its skeleton sent to the card once, its bones not gone through again every frame. Posed and sent every frame,
   * twenty-five lying in view cost 2.8 ms of a 2560x1440 frame, 2026-10-23.
   */
  freeze() {
    const root = this.avatar.root;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.skeleton.update();
      m.skeleton.update = () => {};
    });
    root.matrixAutoUpdate = false;
    root.matrixWorldAutoUpdate = false;
    root.updateMatrixWorld = () => {};
    // (and no shadow, as a player's body has none: the owner, 2026-10-23, "turn off bodies shadows". It stays off: what
    // is dead does not get up.)
    root.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = false)));
    this.frozen = true;
  }

  /** made to move again (laid down another way): what `freeze` stopped is its own again */
  thaw() {
    if (!this.frozen) return;
    const root = this.avatar.root;
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) delete (m.skeleton as { update?: unknown }).update;
    });
    delete (root as { updateMatrixWorld?: unknown }).updateMatrixWorld;
    root.matrixAutoUpdate = true;
    root.matrixWorldAutoUpdate = true;
    this.frozen = false;
  }

  /** a noise, or somebody it has just been hurt by: it goes to see (and if it was hurt, it knows who) */
  hearAt(at: THREE.Vector3, sure = false) {
    if (this.dead || !this.mine || this.mode >= I_CHASE) return;
    // (the still ones hear nothing: not a shot, not the door, not another of them crying out. Hurt, they know who did it.)
    if (this.still && !sure) return;
    if (this.mode !== I_ALERT) this.lost();
    this.rushing = false;
    this.face = NaN;
    this.goal.copy(at);
    if (this.mode !== I_ALERT) this.dirty = true;
    this.mode = I_ALERT;
    this.waitT = INFECTED.search * 0.6;
    this.alertT = 0;
    this.heed = sure ? 0 : 0.5 + Math.random() * 0.6;
    if (sure) this.thinkT = 0;
  }

  /**
   * The bunker's door has moved (`out`: the way into its house, outside; `court`: the yard before the house's door).
   * Opening, those down there come out of it at a run; the still ones hear nothing; those up top come to see, to the
   * way in (not to the ground over the door, which is the bunker's lid: they stood about on it, against its house).
   */
  door(opening: boolean, out: THREE.Vector3, court: THREE.Vector3) {
    if (this.dead || !this.mine || this.mode >= I_CHASE || this.still) return;
    if (!this.horde.below(this.pos)) return this.hearAt(out);
    if (!opening) return;
    this.hearAt(court);
    this.heed = 0;
    this.rushing = true;
  }

  /**
   * Stopped where it stands for a moment: it was struck or shot, or its blow was turned aside.
   * An arm that was on its way up never comes down: this is when to hit it.
   */
  stagger(seconds: number) {
    if (this.dead || !this.mine) return;
    // (a blow turned aside always tells; shots and blows only once in a while)
    const now = this.horde.clock;
    if (seconds < INFECTED.stopBlocked && now - this.stoppedAt < INFECTED.stopAgain * 1000) return;
    this.stoppedAt = now;
    this.stopT = Math.max(this.stopT, seconds);
    if (this.mode === I_ATTACK && !this.struck) {
      this.leave();
      this.avatar.husk!.drop();
      this.urgent = true;
    }
  }

  // ------------------------------------------------------------ the mind

  /** whatever way it was making by a door or a flight of stairs is forgotten: it starts from where it stands */
  lost() {
    this.way = null;
    this.steps = null;
    this.onSteps = false;
  }

  /** shoved a little by another of them: only as far as there is room to go */
  nudge(dx: number, dz: number) {
    this.tryAt(this.pos.x + dx, this.pos.z + dz);
  }

  sees(p: Person): boolean {
    const eye = _v.set(this.pos.x, this.pos.y + 1.55, this.pos.z);
    const to = new THREE.Vector3(p.pos.x - eye.x, p.pos.y + (p.crouched ? 0.8 : 1.4) - eye.y, p.pos.z - eye.z);
    const d = to.length();
    if (d < 0.5) return true;
    return physics.raycast(eye, to.divideScalar(d), d - 0.3, SIGHT_GROUPS) === null;
  }

  think(now: number) {
    const I = INFECTED;
    let best: Person | null = null, bd = Infinity;
    let heard: Person | null = null, hd = Infinity;
    const consider = (p: Person) => {
      if (!p.alive) return;
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > I.hearJeep + 5 || Math.abs(p.pos.y - this.pos.y) > 9) return;
      if (p.seated && p.speed > 2.5) {
        // a jeep that is going is heard; one that has stopped is somebody sitting where they can be got at
        if (d < I.hearJeep && d < hd) [heard, hd] = [p, d];
        return;
      }
      // (in front of it is the way it faces: yaw 0 looks down -z)
      const ahead = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - this.yaw), Math.cos(Math.atan2(-dx, -dz) - this.yaw))) < I.view;
      const near = d < I.sightAround && (!p.crouched || ahead);
      const inView = ahead && d < (p.crouched ? I.sightCrouched : I.sight);
      // (somebody it is already after is kept in sight a good deal further, and round behind it)
      const kept = this.after === p.id && d < I.sight * 1.7;
      // (one of the bunker's still ones knows of somebody this near whatever is between: through a wall, round a door)
      const close = this.still && d < (p.crouched ? I.wakeCrouched : I.wake) && Math.abs(p.pos.y - this.pos.y) < 2.5;
      if (close && d < bd) [best, bd] = [p, d];
      else if ((near || inView || kept) && d < bd && this.sees(p)) [best, bd] = [p, d];
      else if (!this.still && !p.crouched && ((p.speed > 5.3 && d < I.hearSprint) || (p.speed > 3 && d < I.hearJog)) && d < hd) [heard, hd] = [p, d];
    };
    consider(this.host.me());
    for (const p of this.host.others()) consider(p);
    const seen = best as Person | null, noise = heard as Person | null;
    if (seen) {
      this.seenAt = now;
      this.lastSeen.copy(seen.pos);
      if (this.mode < I_CHASE) {
        this.wake(seen.pos.distanceTo(this.pos));
        // the moment it knows: it says so, and everything near it hears
        audio.infected('alert', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
        this.horde.cry(this, seen.pos);
        this.mode = I_CHASE;
        this.rushing = false;
        this.face = NaN;
        this.dirty = true;
      }
      if (this.after !== seen.id) this.dirty = true;
      this.after = seen.id;
    } else if (this.mode === I_CHASE && now - this.seenAt > I.forget * 1000) {
      // lost them: to where they were last seen, and a look about
      this.mode = I_ALERT;
      this.after = 0;
      this.goal.copy(this.lastSeen);
      this.waitT = I.search;
      this.alertT = 0;
      this.dirty = true;
    } else if (noise && this.mode < I_CHASE) this.hearAt(noise.pos);
  }

  act(dt: number, now: number) {
    const I = INFECTED;
    if ((this.thinkT -= dt) <= 0) {
      this.thinkT = 0.13;
      this.think(now);
    }
    if (this.rising) {
      // (out of the swamp, the owner's word, 2026-11-01: an arm first, and the mud heard as it comes)
      this.rising = false;
      this.fallTo = this.home.y = this.floor(this.pos.x, this.pos.z, this.pos.y + 2.6);
      this.stopT = RISE;
      this.avatar.claw(blowOf('zFling'));
      audio.impact('dirt', this.pos, this.pos.distanceTo(this.horde.eye));
    }
    const quarry = this.after ? this.horde.person(this.after) : null;
    // (whatever it does not walk this frame, it loses pace)
    if (!this.stepped) this.gait = Math.max(0, this.gait - 8 * dt);
    this.stepped = false;
    this.carried(dt);
    if (this.stopT > 0) {
      // stopped: it does nothing until it has its feet again (but it can still fall)
      this.stopT -= dt;
      if (this.pos.y > this.fallTo + 0.02) this.pos.y = Math.max(this.fallTo, this.pos.y - 7 * dt);
      else if (this.pos.y < this.fallTo - 0.02) {
        this.pos.y = Math.min(this.fallTo, this.pos.y + (dt * 2.1) / RISE);
        this.dirty = true;
      }
      return;
    }
    switch (this.mode) {
      case I_IDLE:
        if (this.face === this.face) this.yaw = turnTo(this.yaw, this.face, dt * 0.9);
        if ((this.waitT -= dt) <= 0) {
          // Shut out of the bunker it came up out of (on its stair, in its house, or beyond), it lives up top from then
          // on, about the way in: not at the door, beating on it for as long as anybody is near.
          if (!this.still && !this.host.bunkerOpen() && this.horde.below(this.home) && !this.horde.inLevel(this.pos)) this.home.copy(this.horde.entrance);
          if (this.still) {
            // the bunker's still ones keep to their spots: back to it if led off, and there they stand, and now and then turn their heads
            if (Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > 1 || Math.abs(this.home.y - this.pos.y) > 1.5) {
              this.goal.copy(this.home);
              this.returning = true;
              this.mode = I_WANDER;
              this.waitT = 120;
              this.face = NaN;
              this.lost();
            } else {
              this.face = this.yaw + (Math.random() - 0.5) * 2.2;
              this.waitT = 4 + Math.random() * 9;
            }
            this.dirty = true;
            break;
          }
          // Led off somewhere, it walks back to where it lives; there, it drifts about the place.
          const away = Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > I.stray;
          const a = Math.random() * Math.PI * 2, r = away ? 2 + Math.random() * 5 : 3 + Math.random() * 12;
          const gx = this.home.x + Math.cos(a) * r, gz = this.home.z + Math.sin(a) * r;
          // (Over the bunker the ground is its lid, five metres above the hole's floor: the floor's height sent those
          // that live up top down into it, to beat on its door. Those that live in it drift about its floor.)
          const world = this.host.world(), inside = this.horde.below(this.home);
          this.goal.set(gx, inside ? this.home.y : heightAt(this.horde.byBunker(this.home) ? world.surface : world.heights, gx, gz), gz);
          // (and within its walls: a drift to beyond them was a way out by the door, and a beating on it)
          if (inside) this.horde.keepIn(this.goal);
          this.returning = away;
          this.mode = I_WANDER;
          this.waitT = away ? 120 : 14;
          this.dirty = true;
          this.lost();
        }
        break;
      case I_WANDER:
        this.waitT -= dt;
        // (the way home may be out of a house and across the village: by the doors. A drift about the place is just a few steps.)
        // (and one that lives down the bunker drifts from room to room by their doors: a straight line there is a wall)
        // (and about the bunker's house up top, round it: see bunkerLeg)
        if (!(this.returning ? this.goTo(this.goal, I.back, dt) : this.horde.byBunker(this.pos) ? this.goTo(this.goal, I.wander, dt) : this.walk(this.goal.x, this.goal.z, I.wander, dt))) this.waitT -= dt * 4;
        if (this.waitT <= 0 || Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < (this.returning ? (this.still ? 0.5 : 2) : 0.8)) {
          this.mode = I_IDLE;
          this.waitT = this.returning && this.waitT > 0 ? 1 + Math.random() * 3 : 2 + Math.random() * 7;
          this.returning = false;
          this.dirty = true;
        }
        break;
      case I_ALERT:
        // It looks for only so long with nothing new to go on: at a door it cannot open, at a
        // wall, up a blind alley. Then it gives up, and goes home.
        this.alertT += dt;
        // (a noise: its head comes round to it first, then the rest of it, and only then does it go)
        if (this.alertT < this.heed) {
          if (this.alertT > this.heed * 0.4) this.yaw = turnTo(this.yaw, Math.atan2(-(this.goal.x - this.pos.x), -(this.goal.z - this.pos.z)), dt * 3.4);
          break;
        }
        if (Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) > 1.2 || Math.abs(this.goal.y - this.pos.y) > 1.5 || this.onSteps) {
          if (!this.goTo(this.goal, this.rushing ? I.chase : I.look, dt)) this.waitT -= dt;
        } else {
          // there: a look about, then it loses interest
          this.yaw += dt * 0.9 * this.side;
          this.waitT -= dt;
        }
        if (this.waitT <= 0 || this.alertT > I.patience) {
          this.mode = I_IDLE;
          this.waitT = 1 + Math.random() * 3;
          this.rushing = false;
          this.lost();
          this.dirty = true;
        }
        break;
      case I_CHASE:
        this.chase(dt, now, quarry);
        break;
      case I_ATTACK:
        this.strike(dt, quarry);
        break;
    }
    // a drop: it falls
    if (this.pos.y > this.fallTo + 0.02) this.pos.y = Math.max(this.fallTo, this.pos.y - 7 * dt);
  }

  // ------------------------------------------------------------ every frame

  /** what this game says of it to the director, if anything has changed worth saying */
  report(force: boolean): [number, ...IState] | null {
    const s: IState = [Math.round(this.pos.x * 100) / 100, Math.round(this.pos.y * 100) / 100, Math.round(this.pos.z * 100) / 100, Math.round(this.yaw * 100) / 100, modeWith(this.mode, this.part), this.after];
    const o = this.said;
    if (!force && !this.dirty && Math.abs(s[0] - o[0]) + Math.abs(s[2] - o[2]) < 0.03 && Math.abs(s[3] - o[3]) < 0.05) return null;
    this.said = s;
    this.dirty = this.urgent = false;
    return [this.i, ...s];
  }

  update(dt: number, now: number, eye: THREE.Vector3) {
    if (!this.ready) return;
    const px = this.at.x, py = this.at.y, pz = this.at.z;
    if (this.dead) {
      // (nothing more happens to it but its falling, off whatever it was on)
      if (this.pos.y > this.fallTo + 0.02 && !this.laid) this.pos.y = Math.max(this.fallTo, this.pos.y - 7 * dt);
    } else if (this.mine) this.act(dt, now);
    else this.follow(dt, now, eye);
    this.ease.multiplyScalar(Math.exp(-(this.dead ? 5 : 8) * dt));
    const at = this.at.copy(this.pos).add(this.ease);
    const off = this.pos.distanceToSquared(eye);
    // (nor one on a floor of the bunker the eye cannot see: there is no posing and drawing it through the rock)
    const far = off > DRAWN * DRAWN || this.horde.offFloor(this.pos.y);
    this.avatar.root.visible = !far;
    // (a band of four metres between the two, so that one standing at the line is not drawn now near and now far)
    const lens = this.horde.lens, farNow = off > ((FAR_FROM + (this.drawnFar ? -2 : 2)) * lens) ** 2;
    if (farNow !== this.drawnFar) drawFar(this.avatar.root, (this.drawnFar = farNow));
    if (dt > 0) {
      const k = 1 - Math.exp(-14 * dt);
      this.vel.x += ((at.x - px) / dt - this.vel.x) * k;
      this.vel.z += ((at.z - pz) / dt - this.vel.z) * k;
      this.vel.y = (at.y - py) / dt;
    }
    // The physics is told where it is when it has moved, and not otherwise (2026-10-12). Told every frame, every one
    // of them on the map was a body the physics had to work out afresh every step, moved or not: 1.6 ms of every
    // frame for seventy-eight of them, most standing where they stood. One too far off to be drawn is told every
    // sixth frame: nothing aimed at what cannot be seen is the worse for a body a hand's breadth behind itself.
    const t = this.told;
    if ((!far || (t.n++ + this.i) % 6 === 0) && (Math.abs(at.x - t.x) + Math.abs(at.y - t.y) + Math.abs(at.z - t.z) > 1e-4 || Math.abs(this.yaw - t.yaw) > 1e-4 || t.x !== t.x)) {
      t.x = at.x;
      t.y = at.y;
      t.z = at.z;
      t.yaw = this.yaw;
      this.body.setNextKinematicTranslation(at);
      const half = this.yaw / 2;
      this.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
      for (const f of this.free) f.place(t.x, t.y, t.z, t.yaw);
    }
    this.drawn = !far;
    if (far) return;
    // (where it is, is said every frame: only its pose is done less often. Moved with the pose, one across the
    // street went in steps of two or three frames.)
    this.avatar.root.position.x = at.x;
    this.avatar.root.position.z = at.z;
    // posing a body is most of what one of them costs: across the street it is done every other frame, further off every
    // third; and out of sight, its shadow too, ten times a second and not drawn, as another player is (see inSight)
    this.poseDt += dt;
    const resting = !inSight(this.pos);
    if (resting) {
      if (this.poseDt < REST_STEP) {
        this.avatar.root.visible = false;
        return;
      }
    } else if ((this.frameNo++ + this.i) % (off > 70 * 70 ? 3 : off > 30 * 30 ? 2 : 1) !== 0) return;
    // (a body that has done falling is posed no more, and made still: nothing of it moves. Bodies lie six times as
    // long since they were searched, 2026-10-23, and as many more posed every frame cost the frame.)
    if (this.dead && (this.deadPosed += this.poseDt) > SETTLED) {
      if (!this.frozen) this.freeze();
      this.poseDt = 0;
      return;
    }
    dt = this.poseDt;
    this.poseDt = 0;
    const sick = this.avatar.sick!;
    const roused = this.dead ? 0 : this.mode >= I_CHASE ? 1 : this.mode === I_ALERT ? 0.45 : 0;
    sick.roused += (roused - sick.roused) * (1 - Math.exp(-5 * dt));
    if (!this.dead) this.minded(dt);
    this.avatar.update(dt, at, this.vel, this.yaw, false, this.dead, false, 0, true, false);
    if (!this.dead) {
      // the head and the chest that count are where the bent body has them
      if (this.avatar.frame(_head, _neck, _pelvis)) {
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        for (const v of [_head, _neck, _pelvis]) {
          const x = v.x - at.x, z = v.z - at.z;
          v.set(x * c - z * s, v.y - at.y, x * s + z * c);
        }
        // (moved when they have moved two millimetres: a body standing and breathing shifts its head by less each frame)
        if (!(_head.distanceToSquared(this.toldHead) < 4e-6)) this.bend(0, this.toldHead.copy(_head));
        _pelvis.lerp(_neck, 0.54);
        if (!(_pelvis.distanceToSquared(this.toldChest) < 4e-6)) this.bend(1, this.toldChest.copy(_pelvis));
      }
      this.heard(dt, eye);
    }
    if (resting) this.avatar.root.visible = false;
  }

  /** a head or a chest moved on the body (in its own frame): put where it is, with the body where the physics was last told it is */
  bend(k: number, at: THREE.Vector3) {
    const f = this.free[k], t = this.told;
    f.at.x = at.x;
    f.at.y = at.y;
    f.at.z = at.z;
    f.place(t.x, t.y, t.z, t.yaw);
  }

  dispose() {
    this.gone = true;
    if (!this.ready) return;
    this.ready = false;
    this.avatar.dispose();
    for (const c of [...this.zones, this.blocker]) {
      physics.tags.delete(c.handle);
      physics.world.removeCollider(c, false);
    }
    physics.world.removeRigidBody(this.body);
  }
}

// The methods that live in infected/ (see each file there): TypeScript is told of them here, and they are put on the class.
type Methods<T> = { [K in keyof T]: T[K] extends (this: Infected, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface Infected extends Methods<typeof wayMethods>, Methods<typeof fightMethods>, Methods<typeof showMethods> {}
Object.assign(Infected.prototype, wayMethods, fightMethods, showMethods);
