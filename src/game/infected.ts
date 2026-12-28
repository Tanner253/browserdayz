// The infected, as this game draws and (for the ones near its own player) moves them.
// The rules, and who decides what, are in src/sim/infected.ts.
//
// One that is this game's to move has a mind: it sees and hears the people about it, goes
// after them round whatever is in the way, and strikes when it has them. One that is some
// other game's is drawn where that game says it is, a moment in the past, like another player.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FreeZone, physics, HITBOX_GROUPS, HORDE_GROUPS, SIGHT_GROUPS, INFECTED_GROUPS } from '../core/physics';
import { audio } from '../core/audio';
import type { Atmosphere } from '../world/atmosphere';
import { type World, heightAt } from '../world/worldgen';
import type { Buildings } from '../world/buildings';
import { I_IDLE, type InfectedInfo, type IState, I_DEAD, I_ALERT, I_CHASE, INFECTED, I_ATTACK, I_WANDER } from '../sim/infected';
import type { C2S } from '../net/protocol';
import { paceUp } from '../sim/slopes';
import { Avatar } from './avatar';
import { lookFor } from './look';
import { kindOf, bodyOf, drawFar, roll, FAR_FROM } from './infected-kinds';
import { infectedLook, sizeOf } from './infected-look';
import { infectedMoves } from './infected-moves';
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

// (210: their owner reports every 125 to 150 ms. At 150 there was 17 ms to spare, and any report later than
// that left them standing for a frame and then hopping on.)
const INTERP_DELAY = 210;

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

const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

const turnTo = (a: number, b: number, max: number) => a + THREE.MathUtils.clamp(Math.atan2(Math.sin(b - a), Math.cos(b - a)), -max, max);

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
  private drawnFar = true;
  /** what it is, until its body is made (see MAKE_WITHIN) */
  waiting: InfectedInfo | null = null;
  /** whose game the server last said moves it (its body may be made after) */
  owner: number | null = null;
  private gone = false;
  private body!: RAPIER.RigidBody;
  private zones: RAPIER.Collider[] = [];
  /** the head and the chest (the first two of `zones`): put where the bent body has them */
  private free: FreeZone[] = [];
  private blocker!: RAPIER.Collider;
  private snaps: { t: number; s: IState }[] = [];
  private vel = new THREE.Vector3();
  private flinch = 0;
  private shape!: RAPIER.Cuboid;
  // --- its mind (only when it is this game's)
  private home = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private thinkT = Math.random() * 0.15;
  private waitT = 1 + Math.random() * 5;
  private seenAt = -1e9;
  private lastSeen = new THREE.Vector3();
  private strikeT = -1;
  private struck = false;
  /** stopped in its tracks for this much longer: struck, shot, or its blow turned aside */
  private stopT = 0;
  /** when it was last stopped, and when it may strike again (the game's clock, milliseconds) */
  private stoppedAt = -1e9;
  private strikeAt = 0;
  /** how fast it is going, metres a second: it gathers pace and loses it, it does not start and stop dead */
  private gait = 0;
  private stepped = false;
  /** how long it has been looking for somebody with nothing to go on */
  private alertT = 0;
  /** on its way back to where it lives */
  private returning = false;
  /** one of the bunker's still ones (InfectedInfo.w): deaf, it keeps to its spot until it sees somebody or they come near */
  still = false;
  /** which way it is turning to face, standing (NaN: it is not) */
  private face = NaN;
  /** running for the bunker's door, which has opened (it goes to look at a noise at a walk) */
  private rushing = false;
  private side = Math.random() < 0.5 ? 1 : -1;
  private sideT = 0;
  private stuckT = 0;
  private groanT = 4 + Math.random() * 14;
  /** its movements besides walking, running and striking (see `acting`), and the one it is at */
  private extras: Record<string, THREE.AnimationAction> | null = null;
  private doing: { name: string; t: number; from: number; to: number; legs: number; loop: boolean } | null = null;
  private wasMode = I_IDLE;
  private painT = 10 + Math.random() * 30;
  private lookT = 0;
  /** the doorway it is making for, which side of it it started on, how far through it has got, and how long it has been at it */
  private way: Doorway | null = null;
  private waySide = 1;
  private wayStage = 0;
  private wayT = 0;
  private poundT = 0;
  /** the flight of stairs it is making for or on, whether it is going up them, and whether it has reached their near end */
  private steps: { plot: string; way: THREE.Vector3[] } | null = null;
  private stepsUp = true;
  private stepsAt = 0;
  private onSteps = false;
  /** it has changed what it is doing since this game last said where it was */
  dirty = true;
  /** time its body has not been moved for (the far ones are posed every second or third frame) */
  private poseDt = 0;
  private frameNo = 0;
  /** dead: which way it fell (see `die`), whether it was laid down as this game came in, and how long it has been posed since */
  variant = 0;
  laid = false;
  private deadPosed = 0;
  /** dead and done falling: made still (see `freeze`) */
  private frozen = false;
  /** where the physics was last told this body is, and which way it faced (see `update`) */
  private told = { x: NaN, y: NaN, z: NaN, yaw: NaN, n: 0 };
  private toldHead = new THREE.Vector3(NaN, 0, 0);
  private toldChest = new THREE.Vector3(NaN, 0, 0);
  private said: IState = [0, 0, 0, 0, -1, 0];

  constructor(public i: number, private host: HordeHost, private horde: Horde) {}

  async load(info: InfectedInfo) {
    const [x, y, z, yaw] = info.s;
    this.pos.set(x, y, z);
    // (where it lives is where it first turned up, however far it has been led since)
    this.home.set(info.h?.[0] ?? x, y, info.h?.[1] ?? z);
    this.yaw = yaw;
    this.mode = info.s[4];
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
    // (and its run at its own moment: the walk's is the body's own, at random)
    this.avatar.sickRun = roll(this.i, 14) * 10;
    this.extras = {};
    for (const [n, c] of Object.entries(this.avatar.zombieMoves.extras)) {
      const a = this.avatar.mixer.clipAction(c);
      a.timeScale = 0;
      a.setEffectiveWeight(0);
      a.play();
      this.extras[n] = a;
    }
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
    this.avatar.update(0, this.pos, this.vel, this.yaw, false, false);
    if (info.s[4] === I_DEAD || info.hp <= 0) this.die(this.horde.laidAs.get(this.i) ?? 0, true);
  }

  /** where its owner says it is */
  push(s: IState, now: number) {
    // (where it is, for when its body is to be made)
    if (!this.ready) this.pos.set(s[0], s[1], s[2]);
    this.snaps.push({ t: now, s });
    if (this.snaps.length > 12) this.snaps.shift();
  }

  /** this game is to move it from here on, or no longer is */
  setMine(mine: boolean) {
    if (mine === this.mine) return;
    this.mine = mine;
    this.snaps.length = 0;
    this.strikeT = -1;
    if (!mine && !this.dead) {
      // nobody is moving it for the moment: it stands where it is, slack, not frozen in mid-stride with its arms out
      this.mode = I_IDLE;
      this.after = 0;
    }
    this.lost();
    if (mine) {
      this.fallTo = this.floor(this.pos.x, this.pos.z, this.pos.y);
      if (this.mode >= I_ALERT) this.mode = I_ALERT;
      this.goal.copy(this.pos);
      this.dirty = true;
    }
  }

  /** your shot or blow landed on it: the jolt, the blood and the noise (what it did to it, the director says) */
  damage(amount: number, _point: THREE.Vector3, dir: THREE.Vector3, zone: HitZone): boolean {
    if (this.dead) return false;
    this.flinch = 1;
    this.avatar.hit(zone === 'head');
    audio.infected('hurt', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    // whoever hit it has its attention, wherever they did it from
    if (this.mine) this.hearAt(this.horde.host.me().pos, true);
    return this.horde.hurt(this, amount, dir);
  }

  /** it is down for good: which way it falls (0 on its back, 1 on its face, 2 on its side) */
  die(variant: number, already = false) {
    if (this.dead) return;
    this.dead = true;
    this.variant = variant;
    this.laid = already;
    this.mode = I_DEAD;
    this.after = 0;
    this.mine = false;
    this.vel.set(0, 0, 0);
    if (!this.ready) return;
    for (const c of this.zones) c.setEnabled(false);
    this.blocker.setEnabled(false);
    if (already) this.avatar.layDown(variant);
    else {
      this.avatar.setDeath(variant);
      audio.infected('die', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
    }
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
  private freeze() {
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
  private thaw() {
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
    this.flinch = 1.2;
    if (this.mode === I_ATTACK && !this.struck) {
      this.mode = I_CHASE;
      this.avatar.sick!.claw = -1;
      this.dirty = true;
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

  private sees(p: Person): boolean {
    const eye = _v.set(this.pos.x, this.pos.y + 1.55, this.pos.z);
    const to = new THREE.Vector3(p.pos.x - eye.x, p.pos.y + (p.crouched ? 0.8 : 1.4) - eye.y, p.pos.z - eye.z);
    const d = to.length();
    if (d < 0.5) return true;
    return physics.raycast(eye, to.divideScalar(d), d - 0.3, SIGHT_GROUPS) === null;
  }

  private think(now: number) {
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

  /** where the floor is at a spot, for something standing at `y` now (null: nothing to stand on within reach) */
  private floor(x: number, z: number, y: number): number {
    const world = this.host.world(), ground = heightAt(world.heights, x, z);
    // (whatever a person's feet stand on: the slope laid over a flight of stairs is that and nothing else)
    const hit = physics.raycast({ x, y: y + 1.25, z }, { x: 0, y: -1, z: 0 }, 4.5, INFECTED_GROUPS, this.blocker);
    const f = hit ? y + 1.25 - hit.toi : -1e9;
    if (f > ground + 0.04) return f;
    // (a level under the first, or the mine: all of it is under the map's ground, and what is under the feet is the floor)
    if (hit && (y < ground - 1 || physics.dugOut?.(x, y + 1, z))) return f;
    // Nothing under it but the ground: over the bunker that is its lid, the ground as it is seen, for one that was up
    // on it (the bottom of the hole under the lid is five metres down: at a seam in the lid one fell through it).
    const top = heightAt(world.surface, x, z);
    return top > ground + 0.04 && y > top - 0.6 ? top : ground;
  }

  /** go there if there is room to stand, up no more than a step */
  private tryAt(x: number, z: number): boolean {
    // (not into another of them: they go round each other, and wait their turn at a door)
    if (this.horde.crowded(this, x, z)) return false;
    const y = this.floor(x, z, this.pos.y);
    if (y - this.pos.y > 0.6) return false;
    if (physics.world.intersectionWithShape({ x, y: Math.max(y, this.pos.y - 0.3) + 1.02, z }, { x: 0, y: 0, z: 0, w: 1 }, this.shape, undefined, INFECTED_GROUPS, undefined, this.body, physics.through(x, z, y + 1)) !== null) return false;
    this.pos.x = x;
    this.pos.z = z;
    // (down a drop it falls, it is not set down)
    this.pos.y = y < this.pos.y - 0.4 ? this.pos.y : y;
    this.fallTo = y;
    return true;
  }
  private fallTo = 0;
  /** stood under the ground by a wave at Bolotnaya, and yet to come up out of it */
  private rising = false;

  /**
   * Toward a point, by the doors if a wall is in the way: when the point is in a building
   * and it is not (or the other way about, or they are in two), it goes up to a door of that
   * building on its own side, square on, and straight through. A door that is shut it beats
   * on, which everything near can hear. False when it could not move.
   */
  private goTo(at: THREE.Vector3, speed: number, dt: number): boolean {
    // In the bunker, or on the way into it or out of it: by its doorways, one after another (see bunkerWays).
    const leg = this.horde.bunkerLeg(this.pos, at);
    if (leg) {
      if (!leg.shut) return this.walk(leg.x, leg.z, speed, dt);
      // its door is shut, and it is at it: it beats on the steel, which everything near can hear
      this.yaw = turnTo(this.yaw, Math.atan2(-(leg.dx - this.pos.x), -(leg.dz - this.pos.z)), dt * 5);
      if ((this.poundT -= dt) <= 0) {
        this.poundT = 1.5 + Math.random() * 0.8;
        this.avatar.claw();
        _v.set(leg.dx, this.pos.y + 1.2, leg.dz);
        audio.impact('metal', _v, _v.distanceTo(this.horde.eye));
        this.dirty = true;
      }
      return true;
    }
    // (Under the ground there are no buildings: a plot is only a place on the map, and one over Level 1's west hall drew them off to its door, up on the surface.)
    if (this.horde.below(this.pos)) return this.walk(at.x, at.z, speed, dt);
    const there = this.horde.plotAt(at.x, at.z), here = this.horde.plotAt(this.pos.x, this.pos.z);
    // On another floor of the building it is in: by the stairs, to their near end and then along them.
    // (And upstairs with somewhere to be that is not in this building at all: down them first.)
    const dy = (here === there ? at.y : heightAt(this.host.world().heights, this.pos.x, this.pos.z)) - this.pos.y;
    const other = !!here && Math.abs(dy) > 1.5 && (here === there || dy < 0);
    if (other && !this.onSteps && (!this.steps || this.steps.plot !== here || this.stepsUp !== dy > 0)) {
      const f = this.horde.flight(here, this.pos, dy > 0);
      // the way by it: to its near end, along it, and (at the top) clear of the well it comes up through
      this.steps = f && { plot: f.plot, way: dy > 0 ? [f.foot, f.head, f.off] : [f.off, f.head, f.foot] };
      this.stepsUp = dy > 0;
      this.stepsAt = 0;
    }
    // (once on a flight it goes to the end of it: half way up, whoever it is after is no longer "a floor away")
    if (!other && !this.onSteps) this.steps = null;
    const s = this.steps;
    if (s) {
      const to = s.way[this.stepsAt];
      if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 0.5 && Math.abs(to.y - this.pos.y) < 1) {
        this.stepsAt++;
        this.onSteps = this.stepsAt < s.way.length;
        if (!this.onSteps) this.steps = null;
        return true;
      }
      return this.walk(to.x, to.z, speed, dt);
    }
    this.onSteps = false;
    if (there === here) this.way = null;
    else {
      const plot = (there ?? here)!;
      this.wayT += dt;
      if (!this.way || this.way.plot !== plot || (this.wayStage === 0 && this.wayT > 5)) {
        this.way = this.horde.doorway(plot, this.pos, at);
        this.wayStage = 0;
        this.wayT = 0;
        if (this.way) this.waySide = Math.sign((this.pos.x - this.way.mid.x) * this.way.n.x + (this.pos.z - this.way.mid.z) * this.way.n.z) || 1;
      }
    }
    const w = this.way;
    if (!w) return this.walk(at.x, at.z, speed, dt);
    const k = this.wayStage === 0 ? 1.15 : -1.25;
    const tx = w.mid.x + w.n.x * this.waySide * k, tz = w.mid.z + w.n.z * this.waySide * k;
    const left = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    if (this.wayStage === 0 && left < 0.45) {
      if (w.door.open) this.wayStage = 1;
      else {
        this.yaw = turnTo(this.yaw, Math.atan2(w.n.x * this.waySide, w.n.z * this.waySide), dt * 5);
        if ((this.poundT -= dt) <= 0) {
          this.poundT = 1.5 + Math.random() * 0.8;
          this.avatar.claw();
          audio.impact('wood', w.mid, w.mid.distanceTo(this.horde.eye));
          this.dirty = true;
        }
      }
      return true;
    }
    if (this.wayStage === 1 && left < 0.5) {
      this.way = null;
      return true;
    }
    return this.walk(tx, tz, speed, dt);
  }

  /** a step toward a point at a speed; false when it could not move at all */
  private walk(tx: number, tz: number, speed: number, dt: number): boolean {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const want = Math.atan2(-dx, -dz);
    this.yaw = turnTo(this.yaw, want, dt * (speed > 3 ? 7 : 3.2));
    // Steep open ground slows it as it slows anybody, by the same figures (src/sim/slopes.ts), and by as much
    // less than a survivor's pace as its own is less on the level. So nobody loses one by taking to a bank it
    // would walk straight up, and nobody is run down by one on a face they could only scramble up themselves.
    const ground = heightAt(this.host.world().heights, this.pos.x, this.pos.z);
    // (Not under the ground: where the slope of the bunker's pit passes the height of a hall's floor it took that for a face to climb, and crawled.)
    if (Math.abs(this.pos.y - ground) < 0.4 && !this.horde.below(this.pos)) {
      const rise = heightAt(this.host.world().heights, this.pos.x + dx / d, this.pos.z + dz / d) - ground, most = paceUp(rise);
      // (a pace along the way up, as a survivor's is: over the ground it is that much less)
      if (most < Infinity) speed = Math.min(speed, (most * (INFECTED.chase / 4)) / Math.hypot(1, rise));
    }
    // (it gathers pace over the first second and a bit: from standing to a run is not one step)
    this.stepped = true;
    this.gait += THREE.MathUtils.clamp(speed - this.gait, -8 * dt, 3.2 * dt);
    // (it goes the way it faces, not sideways: it has to come round first, and it does not overshoot)
    const off = Math.abs(Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)));
    const step = Math.min(d, this.gait * dt * Math.max(0.15, 1 - off / 1.6));
    this.sideT -= dt;
    const dirs = this.sideT > 0 ? [this.side * 1.0, 0, this.side * 1.7, -this.side * 1.0, this.side * 2.4] : [0, this.side * 0.95, -this.side * 0.95, this.side * 1.7, -this.side * 1.7];
    for (const a of dirs) {
      const h = this.yaw + a;
      if (!this.tryAt(this.pos.x - Math.sin(h) * step, this.pos.z - Math.cos(h) * step)) continue;
      if (a !== 0 && this.sideT <= 0) {
        // round an obstacle: keep to the side that worked for a moment, or it dithers in front of it
        this.side = Math.sign(a) || this.side;
        this.sideT = 0.7;
      }
      this.stuckT = 0;
      return true;
    }
    this.stuckT += dt;
    if (this.stuckT > 0.8) {
      this.side = -this.side;
      this.sideT = 0;
      this.stuckT = 0.3;
    }
    return false;
  }

  private act(dt: number, now: number) {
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
      this.avatar.claw();
      audio.impact('dirt', this.pos, this.pos.distanceTo(this.horde.eye));
    }
    const quarry = this.after ? this.horde.person(this.after) : null;
    // (whatever it does not walk this frame, it loses pace)
    if (!this.stepped) this.gait = Math.max(0, this.gait - 8 * dt);
    this.stepped = false;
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
      case I_CHASE: {
        const at = quarry?.alive && now - this.seenAt < 900 ? quarry.pos : this.lastSeen;
        const d = Math.hypot(at.x - this.pos.x, at.z - this.pos.z);
        // (upon them, and seeing them, it goes round them to a place of its own at arm's length: `roundSpot`)
        const spot = quarry?.alive && now - this.seenAt < 500 && d < 2.5 && Math.abs(quarry.pos.y - this.pos.y) < 1.4 ? this.horde.roundOf(this, quarry.pos) : null;
        const off = spot ? Math.hypot(spot[0] - this.pos.x, spot[1] - this.pos.z) : 0;
        // (it strikes what it can see: not through a wall it happens to be standing against)
        if (quarry?.alive && now - this.seenAt < 500 && !(quarry.seated && quarry.speed > 2.5) && d < I.reach * 0.82 && Math.abs(quarry.pos.y - this.pos.y) < 1.4) {
          if (now >= this.strikeAt) {
            this.mode = I_ATTACK;
            this.strikeT = 0;
            this.strikeAt = now + I.swing * 1000;
            this.struck = false;
            this.way = null;
            this.avatar.claw();
            audio.infected('attack', this.pos, this.pos.distanceTo(this.horde.eye), this.i);
            this.dirty = true;
            break;
          }
          // between one blow and the next it does not stand like a post: it keeps its face to them, and keeps at them
          if (spot && off > 0.15) this.walk(spot[0], spot[1], I.wander, dt);
          else if (!spot && d > 1.0) this.walk(quarry.pos.x, quarry.pos.z, I.wander, dt);
          this.yaw = turnTo(this.yaw, Math.atan2(-(quarry.pos.x - this.pos.x), -(quarry.pos.z - this.pos.z)), dt * 5);
          break;
        }
        if (spot) {
          if (off > 0.15) this.walk(spot[0], spot[1], I.chase, dt);
        } else if (d > 0.4) this.goTo(at, I.chase, dt);
        break;
      }
      case I_ATTACK: {
        if (quarry) {
          this.yaw = turnTo(this.yaw, Math.atan2(-(quarry.pos.x - this.pos.x), -(quarry.pos.z - this.pos.z)), dt * 5);
          // (it throws itself the last of the way: whatever pace it had carries it in as the arm goes up)
          if (this.strikeT < I.windup && Math.hypot(quarry.pos.x - this.pos.x, quarry.pos.z - this.pos.z) > 1.0) this.walk(quarry.pos.x, quarry.pos.z, this.gait * 0.5, dt);
        }
        this.strikeT += dt;
        if (!this.struck && this.strikeT >= I.windup) {
          this.struck = true;
          // it lands on whoever is still inside its arms when they come down
          if (quarry?.alive && Math.hypot(quarry.pos.x - this.pos.x, quarry.pos.z - this.pos.z) < I.reach + 0.3 && Math.abs(quarry.pos.y - this.pos.y) < 1.6) this.horde.strike(this, quarry);
        }
        // (the lunge over, it is after them again at once: when it may strike next is another matter)
        if (this.strikeT >= I.lunge) {
          this.mode = I_CHASE;
          this.dirty = true;
        }
        break;
      }
    }
    // a drop: it falls
    if (this.pos.y > this.fallTo + 0.02) this.pos.y = Math.max(this.fallTo, this.pos.y - 7 * dt);
  }

  // ------------------------------------------------------------ every frame

  /** what this game says of it to the director, if anything has changed worth saying */
  report(force: boolean): [number, ...IState] | null {
    const s: IState = [Math.round(this.pos.x * 100) / 100, Math.round(this.pos.y * 100) / 100, Math.round(this.pos.z * 100) / 100, Math.round(this.yaw * 100) / 100, this.mode, this.after];
    const o = this.said;
    if (!force && !this.dirty && Math.abs(s[0] - o[0]) + Math.abs(s[2] - o[2]) < 0.03 && Math.abs(s[3] - o[3]) < 0.05) return null;
    this.said = s;
    this.dirty = false;
    return [this.i, ...s];
  }

  update(dt: number, now: number, eye: THREE.Vector3) {
    if (!this.ready) return;
    const before = _v.copy(this.pos);
    const px = before.x, py = before.y, pz = before.z;
    if (this.dead) {
      // (nothing more happens to it)
    } else if (this.mine) this.act(dt, now);
    else if (this.snaps.length) {
      const t = now - INTERP_DELAY;
      let a = this.snaps[0], b = this.snaps[this.snaps.length - 1];
      for (let k = this.snaps.length - 1; k > 0; k--) {
        if (this.snaps[k - 1].t <= t) {
          a = this.snaps[k - 1];
          b = this.snaps[k];
          break;
        }
      }
      const u = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
      this.pos.set(a.s[0] + (b.s[0] - a.s[0]) * u, a.s[1] + (b.s[1] - a.s[1]) * u, a.s[2] + (b.s[2] - a.s[2]) * u);
      this.yaw = lerpAngle(a.s[3], b.s[3], u);
      const mode = b.s[4];
      if (mode !== this.mode) {
        const d = this.pos.distanceTo(eye);
        if (mode === I_ATTACK) {
          this.avatar.claw();
          audio.infected('attack', this.pos, d, this.i);
        } else if (mode === I_CHASE && this.mode < I_CHASE) audio.infected('alert', this.pos, d, this.i);
        this.mode = mode;
      }
      this.after = b.s[5];
    }
    const off = this.pos.distanceToSquared(eye);
    // (nor one on a floor of the bunker the eye cannot see: there is no posing and drawing it through the rock)
    const far = off > DRAWN * DRAWN || this.horde.offFloor(this.pos.y);
    this.avatar.root.visible = !far;
    // (a band of four metres between the two, so that one standing at the line is not drawn now near and now far)
    const lens = this.horde.lens, farNow = off > ((FAR_FROM + (this.drawnFar ? -2 : 2)) * lens) ** 2;
    if (farNow !== this.drawnFar) drawFar(this.avatar.root, (this.drawnFar = farNow));
    if (dt > 0) {
      const k = 1 - Math.exp(-14 * dt);
      this.vel.x += ((this.pos.x - px) / dt - this.vel.x) * k;
      this.vel.z += ((this.pos.z - pz) / dt - this.vel.z) * k;
      this.vel.y = (this.pos.y - py) / dt;
    }
    // The physics is told where it is when it has moved, and not otherwise (2026-10-12). Told every frame, every one
    // of them on the map was a body the physics had to work out afresh every step, moved or not: 1.6 ms of every
    // frame for seventy-eight of them, most standing where they stood. One too far off to be drawn is told every
    // sixth frame: nothing aimed at what cannot be seen is the worse for a body a hand's breadth behind itself.
    const t = this.told;
    if ((!far || (t.n++ + this.i) % 6 === 0) && (Math.abs(this.pos.x - t.x) + Math.abs(this.pos.y - t.y) + Math.abs(this.pos.z - t.z) > 1e-4 || Math.abs(this.yaw - t.yaw) > 1e-4 || t.x !== t.x)) {
      t.x = this.pos.x;
      t.y = this.pos.y;
      t.z = this.pos.z;
      t.yaw = this.yaw;
      this.body.setNextKinematicTranslation(this.pos);
      const half = this.yaw / 2;
      this.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
      for (const f of this.free) f.place(t.x, t.y, t.z, t.yaw);
    }
    if (far) return;
    // (where it is, is said every frame: only its pose is done less often. Moved with the pose, one across the
    // street went in steps of two or three frames.)
    this.avatar.root.position.x = this.pos.x;
    this.avatar.root.position.z = this.pos.z;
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
    this.acting(dt);
    this.avatar.update(dt, this.pos, this.vel, this.yaw, false, this.dead, false, 0, true, false);
    if (!this.dead) {
      // the head and the chest that count are where the bent body has them
      if (this.avatar.frame(_head, _neck, _pelvis)) {
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        for (const v of [_head, _neck, _pelvis]) {
          const x = v.x - this.pos.x, z = v.z - this.pos.z;
          v.set(x * c - z * s, v.y - this.pos.y, x * s + z * c);
        }
        // (moved when they have moved two millimetres: a body standing and breathing shifts its head by less each frame)
        if (!(_head.distanceToSquared(this.toldHead) < 4e-6)) this.bend(0, this.toldHead.copy(_head));
        _pelvis.lerp(_neck, 0.54);
        if (!(_pelvis.distanceToSquared(this.toldChest) < 4e-6)) this.bend(1, this.toldChest.copy(_pelvis));
      }
      this.flinch = Math.max(0, this.flinch - dt * 4);
      if (this.flinch > 0) this.avatar.root.rotation.x += this.flinch * 0.06;
      // the noises they make when nothing is happening: only the near ones, and not all at once
      if ((this.groanT -= dt) <= 0) {
        this.groanT = 7 + Math.random() * 16;
        const d = this.pos.distanceTo(eye);
        if (d < 45) audio.infected(this.mode >= I_CHASE ? 'growl' : 'groan', this.pos, d, this.i);
      }
    }
    if (resting) this.avatar.root.visible = false;
  }

  /**
   * What it does over its walking and running, by the movements of its own (src/game/infected-moves.ts EXTRAS): it
   * screams as it goes after somebody, holds its head now and then while it stands about, and tears at a body it is
   * standing over. All of it is drawn by every game from what it is told of the infected: nothing of it is sent.
   */
  private acting(dt: number) {
    const x = this.extras;
    if (!x) return;
    const was = this.wasMode;
    this.wasMode = this.mode;
    const still = Math.hypot(this.vel.x, this.vel.z) < 0.25;
    const go = (name: string, from: number, to: number, legs: number, loop = false) => (this.doing = { name, t: 0, from, to, legs, loop });
    if (this.dead) this.doing = null;
    // (the scream: from its first breath to its last, about a second and a half of it, over the first strides after them)
    else if (this.mode === I_CHASE && was < I_CHASE) go('zScream', 0.35, 1.9, 0);
    else if (!this.doing && this.mode <= I_WANDER) {
      // a body lying within reach: it goes down on it (looked for twice a second)
      if ((this.lookT -= dt) <= 0) {
        this.lookT = 0.5;
        if (still && this.besideBody()) go('zEat', 0, x.zEat.getClip().duration, 1, true);
      }
      if (!this.doing && still && (this.painT -= dt) <= 0) {
        this.painT = 15 + Math.random() * 35;
        go('zPain', 0.3, 2.6, 0.4);
      }
    }
    const d = this.doing;
    if (d && ((d.loop && (this.mode > I_WANDER || !still)) || (!d.loop && d.t > d.to - d.from))) this.doing = null;
    if (!this.doing) {
      this.avatar.zombieAct = null;
      return;
    }
    d!.t += dt;
    const len = d!.to - d!.from;
    const k = d!.loop ? THREE.MathUtils.smoothstep(d!.t, 0, 0.5) : THREE.MathUtils.smoothstep(d!.t, 0, 0.25) * (1 - THREE.MathUtils.smoothstep(d!.t, len - 0.35, len));
    this.avatar.zombieAct = { a: x[d!.name], t: d!.from + (d!.loop ? d!.t % len : d!.t), k, legs: d!.legs };
  }

  /** whether a body lies within reach of it: one of its own kind, or a player's */
  private besideBody() {
    for (const b of this.horde.all.values()) if (b !== this && b.dead && b.pos.distanceToSquared(this.pos) < 1.6 * 1.6) return true;
    for (const p of this.host.others()) if (!p.alive && p.pos.distanceToSquared(this.pos) < 1.6 * 1.6) return true;
    return false;
  }

  /** a head or a chest moved on the body (in its own frame): put where it is, with the body where the physics was last told it is */
  private bend(k: number, at: THREE.Vector3) {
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
