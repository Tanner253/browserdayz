// Other players. Each one is a body driven by the poses the server relays: interpolated
// a little in the past so movement is smooth, with hit zones your bullets and fists can
// land on, the weapon they are holding in their hands, and footsteps you can hear.

import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics, FreeZone, GLASS_GROUPS, HITBOX_GROUPS, SOLID_GROUPS, type Surface } from '../core/physics';
import { audio } from '../core/audio';
import { shadowFall, type Atmosphere } from '../world/atmosphere';
import { EMOTE_BY_N, EMOTE_MASK, EMOTE_SHIFT } from '../sim/emotes';
import { F_AIM, F_BLEED, F_CROUCH, F_LIGHT, F_DANCE, F_DEAD, F_GROUND, F_GUARD, F_LEAN_L, F_LEAN_R, F_LIMP, F_PRONE, F_SIT, F_SURRENDER, type Act, type Pose } from '../net/protocol';
import { SHOUT_RANGE, type Emote } from '../sim/emotes';
import { ITEMS } from '../sim/items';
import type { Finish } from './finish';
import { Avatar, type SeatPose } from './avatar';
import { readyHold } from './avatar/grasp';
import { GoingDown } from './avatar/going-down';
import { lookFor } from './look';
import type { Damageable, HitZone } from './weapons';
import type { Grips } from './arms';
import type { Jeep } from './vehicle';
import { Timeline, between, caughtUp } from '../net/timeline';
import { torchHead } from './in-fist';


interface Snap {
  t: number;
  p: Pose;
}

const _to = new THREE.Vector3();
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export type HeldFactory = (id: string | null, mods: string[], finish?: Finish | null) => { obj: THREE.Object3D; grips: Grips; kind: 'rifle' | 'pistol' | 'auto' | 'melee' } | null;

const _along = new THREE.Vector3(), _legs = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _lie = new THREE.Quaternion();
const _head = new THREE.Vector3(), _neck = new THREE.Vector3(), _pelvis = new THREE.Vector3();

/**
 * What the eye takes in this frame (`RemotePlayer.look`, once a frame before anybody is moved): from where, which way,
 * and the widest angle off that way anything is seen at. Before the first look, everybody is seen.
 */
const SIGHT = { eye: new THREE.Vector3(), fwd: new THREE.Vector3(), half: Math.PI, zoom: 1 };
/** how far out from the hips a body and what it holds can reach, metres, lying or with a long gun up */
const BODY = 4;
/** how often a body out of sight is posed all the same, seconds: never further behind than this when it comes into sight */
export const REST_STEP = 0.1;
/**
 * And one in sight but far off, how often it is posed, by how far (metres, as the eye sees them: through a scope the
 * distance over its magnification): every frame within the first; then thirty, fifteen and ten times a second. Its
 * place is kept up every frame between, so that it moves as smoothly as ever: only its limbs are a frame or two behind,
 * on a body a few dozen pixels tall. (2026-10-20, with thirty on the server: "the standard is rising".)
 */
const FAR_POSE: [number, number][] = [[60, 0], [150, 1 / 30], [300, 1 / 15], [Infinity, 0.1]];
const farStep = (p: THREE.Vector3) => {
  if (import.meta.env.DEV && (globalThis as { __poseAll?: boolean }).__poseAll) return 0;
  const d = Math.hypot(p.x - SIGHT.eye.x, p.y + 0.9 - SIGHT.eye.y, p.z - SIGHT.eye.z) / SIGHT.zoom;
  for (const [far, step] of FAR_POSE) if (d < far) return step;
  return 0.1;
};
/** whether anything of a body reaching BODY round (x, y, z) can be in the view */
const inView = (x: number, y: number, z: number) => {
  const dx = x - SIGHT.eye.x, dy = y - SIGHT.eye.y, dz = z - SIGHT.eye.z, d = Math.hypot(dx, dy, dz);
  if (d <= BODY) return true;
  const a = SIGHT.half + Math.asin(BODY / d);
  return a >= Math.PI || dx * SIGHT.fwd.x + dy * SIGHT.fwd.y + dz * SIGHT.fwd.z >= Math.cos(a) * d;
};
const _fall = new THREE.Vector3();
/**
 * Whether a body standing at `p` can be seen, or its shadow: the body in the view, or anywhere along the ground from
 * its foot as far as a man's shadow falls now (every three metres of it, each as wide as a body reaches). It was every
 * body within sixty metres, whichever way: a crowd round the eye, or the infected about it, were all posed every frame
 * behind it as before it (2026-10-20, in the gas with forty of the infected about: found in the game).
 */
export const inSight = (p: THREE.Vector3) => {
  // (development: every body posed every frame again, as it was, to measure the difference: progress/ping/rest-ab.js)
  if (import.meta.env.DEV && (globalThis as { __posedAlways?: boolean }).__posedAlways) return true;
  if (inView(p.x, p.y + 0.9, p.z)) return true;
  // (and further for a body up on something, its shadow lying on the ground under it: on a roof, a man's shadow is a
  // house's)
  const ground = Avatar.ground?.(p.x, p.z) ?? p.y;
  const len = shadowFall(_fall) * (1 + Math.max(0, p.y - ground) / 2.2);
  if (!(len < Infinity)) return true;
  const n = Math.ceil(len / 3), drop = Math.min(0, ground - p.y);
  for (let k = 1; k <= n; k++) {
    const t = (len * k) / n;
    if (inView(p.x + _fall.x * t, p.y + (drop * k) / n, p.z + _fall.z * t)) return true;
  }
  return false;
};
const seen = inSight;

/** metres within which what somebody's hands are doing is heard: rounds into a magazine, a box torn open (eating and the like, three less) */
export const HANDS_HEARD = 11;
/** how much longer the hands are kept at a magazine than one round takes, s: the word of the next comes before they go down */
export const LOAD_ON = 0.35;
/** somebody going through what holds things: how long their hands are at it, and within how many metres it is heard
 * (the owner, 2026-10-17: "opening an inventory to loot it should make noise to nearby players") */
export const SEARCHED = { hands: 1.4, heard: 18 };

export class RemotePlayer implements Damageable {
  alive = true;
  /** the voice they call out in (src/sim/survivor.ts VOICES) */
  voice = 0;
  pos = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  /** they have a light lit */
  lit = false;
  crouched = false;
  weapon: string | null = null;
  mods: string[] = [];
  readonly avatar = new Avatar();
  /** they have an open wound: it drips as they go */
  bleeding = false;
  dripT = 0;
  /** a vanished admin, seen by another admin: drawn faintly (see Avatar.setGhost) */
  ghost = false;
  private ghostT = 0;
  /** out of sight (see update), and the time it has not been posed for */
  private resting = false;
  private owed = 0;
  /** in sight and far off (see FAR_POSE): the time since it was last posed, and where it was then */
  private farOwed = 0;
  private posedAt = new THREE.Vector3();

  setGhost(on: boolean) {
    this.ghost = on;
    if (this.ready) this.avatar.setGhost(on);
  }
  private body!: RAPIER.RigidBody;
  private stand: RAPIER.Collider[] = [];
  private crouch: RAPIER.Collider[] = [];
  private blocker!: RAPIER.Collider;
  private snaps: Snap[] = [];
  /** the train's wagon, for whoever is aboard it: where a spot in it is in the world. A pose is a fifth of a second old by the time it is drawn, thirty metres back at its speed. */
  /** dust off the ground under a foot that comes down there, or a body (Effects.footDust) */
  static dust: ((at: THREE.Vector3, vx: number, vz: number, much?: number) => void) | null = null;
  static wagon: ((l: THREE.Vector3, out: THREE.Vector3) => void) | null = null;
  private wagonAt: THREE.Vector3 | null = null;
  private wagonTo = new THREE.Vector3();
  /** when each of those was true, and how far in the past they are shown: see src/net/timeline.ts */
  private line = new Timeline();
  /** the time their game put to the last report of them */
  private stamped: number | undefined;
  private vel = new THREE.Vector3();
  private fall = 0;
  /** dead in the air: where the falling body is, how fast it falls, and what it will lie on (see setAlive) */
  private drop: { y: number; v: number; floor: number } | null = null;
  /** killed at a run: going down with it (avatar/going-down.ts) */
  private going: GoingDown | null = null;
  private grounded = true;
  private aiming = false;
  private flinch = 0;
  /** leaning out, -1 (left) .. 1 (right) */
  lean = 0;
  /** sitting in a jeep: which one, and where in it their feet are (in the jeep's own frame) */
  seat: { jeep: Jeep; at: [number, number, number]; how: SeatPose | null } | null = null;
  private sat = false;
  /** lying down (their game says so in its flags): the body lies, and so does what of it can be hit */
  private lying = false;
  private flat: RAPIER.Collider[] = [];
  /** the zones the body bends, by their colliders (see placeZones) */
  private loose = new Map<RAPIER.Collider, FreeZone>();
  /** the middle of the head, in the world, as of the last frame (null until the body has been seen) */
  private headAt: THREE.Vector3 | null = null;
  private ready = false;
  private heldKey = '';

  constructor(public id: number, public name: string, private makeHeld: HeldFactory) {}
  /**
   * A gun made ready to be drawn before it is put in somebody's hands: its shaders made and its pictures sent to the
   * card a frame's spare time at a time (see game.ts). Put in their hands at once, the first player seen with a gun
   * of a kind was that gun's shaders and its 2048 pictures in the one frame: the hitch of up to a fifth of a second
   * as an enemy came into sight (the owner: "when i get into a fight i lag a lot").
   */
  static readyHeld: (obj: THREE.Object3D) => Promise<void> = async () => {};
  /** a gun that is not built yet, built: over when it is (null: it is, or is no gun; see Weapons.need) */
  static built: (id: string) => Promise<void> | null = () => null;
  /**
   * Gone (they left, or this game did) while the body was still being made: it is let go when it is done, and never
   * put in the world. It was put there all the same, posed by nothing and placed by nothing: a body standing in the
   * shape it was made in at the middle of the map, a hand over the ground, with a blocker and hit zones where they
   * had come in (a player saw one on 2026-10-15, after a restart had everybody coming in at once).
   */
  private gone = false;

  async load(atmo: Atmosphere, scene: THREE.Scene, pose: Pose) {
    await this.avatar.load(atmo, 0, false, lookFor(this.name));
    if (this.gone) return void this.avatar.dispose();
    scene.add(this.avatar.root);
    const R = physics.R;
    this.body = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(pose[0], pose[1], pose[2]));
    const zone = (list: RAPIER.Collider[], desc: RAPIER.ColliderDesc, z: HitZone) => {
      const c = physics.world.createCollider(desc.setCollisionGroups(HITBOX_GROUPS), this.body);
      physics.tag(c, { surface: 'flesh', owner: this, zone: z });
      list.push(c);
    };
    // (the ones the body bends, put where its joints have them each frame (see placeZones), are colliders of their own: see FreeZone)
    const bent = (list: RAPIER.Collider[], desc: RAPIER.ColliderDesc, at: { x: number; y: number; z: number }, z: HitZone) => {
      const f = new FreeZone(desc.setCollisionGroups(HITBOX_GROUPS), at);
      physics.tag(f.collider, { surface: 'flesh', owner: this, zone: z });
      f.place(pose[0], pose[1], pose[2], pose[3]);
      this.loose.set(f.collider, f);
      list.push(f.collider);
    };
    // measured on the body: x to its right, z behind it
    bent(this.stand, R.ColliderDesc.ball(0.125), { x: 0, y: 1.64, z: -0.02 }, 'head');
    // (the body's box took the arms in with it, and a round through a forearm was a round through the chest: the
    // box is the trunk's width now, and the arms hang either side of it as boxes of their own)
    bent(this.stand, R.ColliderDesc.cuboid(0.18, 0.31, 0.14), { x: 0, y: 1.21, z: 0 }, 'torso');
    zone(this.stand, R.ColliderDesc.cuboid(0.055, 0.3, 0.09).setTranslation(-0.24, 1.2, 0), 'arms');
    zone(this.stand, R.ColliderDesc.cuboid(0.055, 0.3, 0.09).setTranslation(0.24, 1.2, 0), 'arms');
    zone(this.stand, R.ColliderDesc.cuboid(0.18, 0.45, 0.14).setTranslation(0, 0.45, 0.03), 'legs');
    // crouched it leans forward over one knee, hips well behind the head
    bent(this.crouch, R.ColliderDesc.ball(0.125), { x: -0.07, y: 1.03, z: -0.12 }, 'head');
    bent(this.crouch, R.ColliderDesc.cuboid(0.17, 0.24, 0.2), { x: -0.07, y: 0.72, z: 0.1 }, 'torso');
    zone(this.crouch, R.ColliderDesc.cuboid(0.05, 0.22, 0.12).setTranslation(-0.29, 0.72, 0.06), 'arms');
    zone(this.crouch, R.ColliderDesc.cuboid(0.05, 0.22, 0.12).setTranslation(0.15, 0.72, 0.06), 'arms');
    zone(this.crouch, R.ColliderDesc.cuboid(0.25, 0.24, 0.3).setTranslation(-0.02, 0.24, 0.07), 'legs');
    // lying: put where the body lies each frame (see placeZones): the legs are behind the hips, not under them
    bent(this.flat, R.ColliderDesc.ball(0.125), { x: 0, y: 0, z: 0 }, 'head');
    bent(this.flat, R.ColliderDesc.cuboid(0.25, 0.31, 0.14), { x: 0, y: 0, z: 0 }, 'torso');
    bent(this.flat, R.ColliderDesc.cuboid(0.2, 0.45, 0.14), { x: 0, y: 0, z: 0 }, 'legs');
    for (const c of [...this.crouch, ...this.flat]) c.setEnabled(false);
    // players can't walk through each other; shots are only stopped by the hit zones
    this.blocker = physics.world.createCollider(R.ColliderDesc.capsule(0.5, 0.27).setTranslation(0, 0.8, 0).setCollisionGroups(GLASS_GROUPS), this.body);
    this.pos.set(pose[0], pose[1], pose[2]);
    this.yaw = pose[3];
    this.ready = true;
    // (where they are as the server first said: kept by no clock, and gone when their own first report comes)
    this.snaps.push({ t: 0, p: pose });
    this.setAlive(!(pose[5] & F_DEAD));
  }

  /**
   * A pose arrived from the server.
   * @param stamp when it was true by the clock of the game it is of, where the server passes that on (an older
   *   server does not: it is then kept by when it came, as all were)
   */
  /** where they are in the wagon, as they last said (nothing: they are not aboard) */
  inWagon(a?: [number, number, number]) {
    if (!a) return void (this.wagonAt = null);
    this.wagonTo.set(a[0], a[1], a[2]);
    this.wagonAt ??= this.wagonTo.clone();
  }

  push(p: Pose, now: number, stamp?: number) {
    if (this.away) {
      // (back in sight: set down where they are now, not walked there from where they were last seen)
      this.away = false;
      this.pos.set(p[0], p[1], p[2]);
      this.applyZones();
      this.blocker.setEnabled(this.alive && !this.sat);
      this.avatar.root.visible = this.fall < 4;
    }
    let last: Snap | undefined = this.snaps[this.snaps.length - 1];
    let at: number;
    if (stamp !== undefined && stamp === this.stamped) {
      // Nothing new from their game since the server last said: it has passed the same report on again (its
      // fifteen a second and theirs are not in step). Taken for news, that was a runner stopped dead for a tick.
      if (last && last.p.every((v, i) => v === p[i])) return;
      // (what differs then is the server's own doing: they were killed, moved, brought back. True as of now.)
      at = this.line.theirs(now);
    } else {
      const epoch = this.line.epoch;
      at = this.line.place(stamp ?? now, now);
      if (this.line.epoch !== epoch) {
        this.snaps.length = 0;
        last = undefined;
      }
      this.stamped = stamp;
    }
    // (two with one time to them: the later is what is so)
    if (last && at <= last.t) last.p = p;
    else this.snaps.push({ t: at, p });
    if (this.snaps.length > 12) this.snaps.shift();
  }

  /** what was last said to be on their back (Game.slingOn) */
  slungAs = '';
  /** VIP: their dog tag at the breastbone is gold */
  vip = false;
  /** their own tag is round their neck, one a killer could take (as the server says it, server/worn.ts): only then is it drawn */
  tagged = false;
  setVip(vip: boolean) {
    this.vip = vip;
    this.wearTag();
  }
  /** the dog tag at the breastbone (src/game/worn-tag.ts): steel, gold on a VIP, none on the dead */
  wearTag() {
    if (this.ready) this.avatar.wearTag(this.alive && this.tagged ? (this.vip ? 'gold' : 'steel') : null);
  }

  /** @param f the finish on that gun, as the server says it ('gold', 'nickel': src/game/finish.ts) */
  setWeapon(id: string | null, mods: string[], f?: string) {
    const finish: Finish | null = id && (f === 'gold' || f === 'nickel') ? f : null;
    const key = `${id}|${mods.join(',')}|${finish ?? ''}`;
    if (key === this.heldKey || !this.ready) return;
    this.heldKey = key;
    this.weapon = id;
    this.mods = mods;
    const h = this.makeHeld(id, mods, finish);
    // (a gun not built yet in this game: empty hands until it is)
    if (id && !h)
      void RemotePlayer.built(id)?.then(() => {
        if (this.heldKey !== key) return;
        this.heldKey = '';
        this.setWeapon(id, mods, f);
      });
    // (a thing whose model is not here yet, a torch's as the game starts: asked again with the next word of them)
    if (id && !h && id === 'torch') this.heldKey = '';
    const put = () => {
      if (this.heldKey !== key) return;
      this.avatar.setHeld(h?.obj ?? null, h?.grips ?? null, h?.kind);
      this.heldObj = h?.obj ?? null;
    };
    // (and their hands closed on it before it is in them)
    if (h?.obj) void Promise.all([RemotePlayer.readyHeld(h.obj), readyHold(this.avatar, h.obj, h.grips, h.kind)]).then(put, put);
    else put();
  }

  /** where the physics was last told they are, and which way they faced */
  private told = { x: NaN, y: NaN, z: NaN, yaw: NaN };

  /** when they were last told dead */
  private diedAt = 0;

  /**
   * A position of theirs that does not say they are dead. Just after a death that is no news: it was sent before
   * their own game knew, and reached the server after the server did. (Taken for a return to life, it stood them
   * up again on their own body, for as long as they stayed dead.)
   */
  seenAlive(now: number) {
    if (this.ready && !this.alive && now - this.diedAt > 3000) this.setAlive(true);
  }

  /** when they were last told alive */
  private aliveAt = 0;

  /**
   * A position of theirs that says they are dead, while this game has them alive. Whatever stood them up (a word
   * that they were back which their own game never acted on, one missed while their body was still being made
   * here), they are not drawn standing over their own body while they are lying dead: 2026-10-12, "their player
   * model spawned again over their dead body and was looking around but they couldn't move". Just after a return
   * to life it is no news: their game sends a position or two before it has heard.
   */
  seenDead(now: number) {
    if (this.ready && this.alive && now - this.aliveAt > 1500) this.setAlive(false);
  }

  /**
   * Killed, and this is where the server says their body lies: if they were running and it is on ahead of them, they go
   * down to it with the run still in them. Said before or as they are told dead (the word on where they are may come first).
   */
  goesDown(lies: { x: number; y: number; z: number; rot: number; v?: number }) {
    if (!this.ready || this.away || this.sat || this.lying || this.crouched || this.fall > 0.5 || lies.v !== 1 || !this.avatar.deeds) return;
    this.going = GoingDown.of(this.pos, this.speed, lies, Avatar.ground);
    this.avatar.runsDown = !!this.going;
  }

  /** out of sight at once, dead: their body is drawn elsewhere (sat in a helicopter: see riders.ts) */
  vanish() {
    this.fall = 4;
    this.avatar.root.visible = false;
  }

  setAlive(alive: boolean) {
    // (a body still being made here has nothing yet to stand up or lay down: what their positions say settles it when it is made)
    if (alive === this.alive || !this.ready) return;
    this.alive = alive;
    this.wearTag();
    if (!alive) this.diedAt = performance.now();
    else this.aliveAt = performance.now();
    // (Dead in the air, out of a helicopter or off a jump: the body falls to what is under it and lies there, where the
    // server lays the body to be searched. It died hanging where it was: the owner, 2026-10-19, "they die in mid air".
    // Through what was driven or flown, down to what stands still.)
    this.drop = null;
    if (alive) (this.going = null), (this.avatar.runsDown = false);
    if (!alive) {
      let from = this.pos.y + 0.5, under = physics.raycast({ x: this.pos.x, y: from, z: this.pos.z }, { x: 0, y: -1, z: 0 }, 300, SOLID_GROUPS);
      for (let k = 0; k < 8 && under && Array.isArray((under.tag?.owner as { seats?: unknown } | undefined)?.seats); k++) {
        from = under.point.y - 0.02;
        under = physics.raycast({ x: this.pos.x, y: from, z: this.pos.z }, { x: 0, y: -1, z: 0 }, 300, SOLID_GROUPS);
      }
      if (under && this.pos.y - under.point.y > 1.5) this.drop = { y: this.pos.y, v: 0, floor: under.point.y };
    }
    // (a body going down is heard from where it falls, by whoever is near)
    if (!alive) audio.bodyFall(this.pos, this.pos.distanceTo(this.heard));
    // back from the dead is a new life in clean clothes
    if (alive) this.avatar.clearWounds();
    this.fall = 0;
    this.avatar.root.visible = true;
    this.applyZones();
    this.blocker.setEnabled(alive && !this.sat && !this.away);
  }

  /** out of this page's sight (server/sight.ts): not drawn, and nothing of them to bump into or hit, till they are told of again */
  private away = false;

  /** out of this page's sight now (server/sight.ts) */
  get outOfSight() {
    return this.away;
  }

  /** gone out of sight: not left standing where they were last told of */
  goAway() {
    this.away = true;
    this.snaps.length = 0;
    this.lit = false;
    this.avatar.root.visible = false;
    this.applyZones();
    this.blocker.setEnabled(false);
  }

  /**
   * The head and the chest that count are the head and the chest that are seen: each frame
   * they are put where the body's own joints are, so they are right standing, crouched over a
   * rifle, leaning out round a corner, and in whatever the body learns to do next. (The legs
   * stay under the hips: they do not go anywhere the feet do not.)
   */
  /** @param bend put the bent ones where the joints now are (else where they last were, on the body as it now stands) */
  private placeZones(bend = true) {
    if (bend && this.alive && this.avatar.frame(_head, _neck, _pelvis)) this.bendZones();
    // (the bent ones are colliders of their own: put where the body now is, bent this frame or not)
    for (const c of this.lying ? this.flat : this.crouched ? this.crouch : this.stand) this.loose.get(c)?.place(this.pos.x, this.pos.y, this.pos.z, this.yaw);
  }

  /** a bent zone's place (and turn) on the body, in the body's own frame */
  private bend(c: RAPIER.Collider, at: THREE.Vector3, turn?: { x: number; y: number; z: number; w: number }) {
    const f = this.loose.get(c)!;
    f.at.x = at.x;
    f.at.y = at.y;
    f.at.z = at.z;
    if (turn) Object.assign(f.turn, { x: turn.x, y: turn.y, z: turn.z, w: turn.w });
  }

  private bendZones() {
    (this.headAt ??= new THREE.Vector3()).copy(_head);
    // into the body's own frame: x to its right, z behind it
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    for (const v of [_head, _neck, _pelvis]) {
      const x = v.x - this.pos.x, z = v.z - this.pos.z;
      v.set(x * c - z * s, v.y - this.pos.y, x * s + z * c);
    }
    if (this.lying) {
      // the chest along the line from the hips to the neck, whichever way that lies; the legs on the same line, behind the hips
      const along = _along.copy(_neck).sub(_pelvis).normalize();
      const q = _lie.setFromUnitVectors(_up, along);
      this.bend(this.flat[0], _head);
      this.bend(this.flat[2], _legs.copy(_pelvis).addScaledVector(along, -0.48), q);
      this.bend(this.flat[1], _pelvis.lerp(_neck, 0.54), q);
      return;
    }
    const set = this.crouched ? this.crouch : this.stand;
    this.bend(set[0], _head);
    // the chest: between the hips and the neck, and over to one side as far as the back is
    const roll = Math.atan2(_neck.x - _pelvis.x, _neck.y - _pelvis.y);
    this.bend(set[1], _pelvis.lerp(_neck, 0.54), { x: 0, y: 0, z: Math.sin(-roll / 2), w: Math.cos(-roll / 2) });
  }

  private applyZones() {
    const on = this.alive && !this.away;
    for (const c of this.stand) c.setEnabled(on && !this.crouched && !this.lying);
    for (const c of this.crouch) c.setEnabled(on && this.crouched && !this.lying);
    for (const c of this.flat) c.setEnabled(on && this.lying);
  }

  /**
   * The lamp they have lit, if they have: where it is and which way it throws. The one on their
   * gun if the gun has one (from the end of the barrel, along it); otherwise the flashlight
   * they carry, from the chest, the way they are looking.
   */
  lamp(pos: THREE.Vector3, dir: THREE.Vector3): { power: number; wide: number } | null {
    // (a torch in the hands is its own light, at its head: `torchTip`)
    if (!this.lit || !this.ready || !this.alive || this.weapon === 'torch') return null;
    const gun = this.mods.includes('gun_light') ? this.avatar.muzzle(pos, dir) : null;
    if (gun) return { power: 1.5, wide: 0.85 };
    const cp = Math.cos(this.pitch);
    dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    pos.set(this.pos.x + dir.x * 0.25, this.pos.y + (this.crouched ? 0.85 : 1.32), this.pos.z + dir.z * 0.25);
    return { power: 1, wide: 1.3 };
  }

  /** what is in their hands as they are drawn (a torch's head is found on it) */
  private heldObj: THREE.Object3D | null = null;
  /** the head of the torch they have lit in their hands, as they are seen now (null: none lit) */
  torchTip(out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.lit || !this.ready || !this.alive || this.weapon !== 'torch' || !this.heldObj) return null;
    return torchHead(this.heldObj, out);
  }

  /** the end of the barrel they are holding, and which way it points, as they are seen now (null if they are not, or hold no gun) */
  muzzle() {
    return this.ready && this.alive ? this.avatar.muzzle() : null;
  }

  /** they threw a punch or swung what they are holding */
  swing() {
    if (!this.ready || !this.alive) return;
    const melee = this.weapon ? ITEMS[this.weapon]?.melee : undefined;
    this.avatar.swing(false, melee ? melee.rate * 0.9 : undefined);
    if (this.pos.distanceToSquared(this.heard) < 30 * 30) audio.whoosh(this.weapon ? 0.6 : 0, this.pos);
  }

  /** they are working the bolt, reloading, eating, dressing a wound: seen, and heard if close */
  /** @param searched hands opened at what holds things (see Game's `searched`): a crate's lid or a cupboard ('hard'), a body or a pack ('soft') */
  /** @param silent nothing of it is heard (a pair of glasses put up) */
  act(a: Act, dur: number, listener: THREE.Vector3, searched: 'hard' | 'soft' | null = null, silent = false) {
    if (!this.ready || !this.alive) return;
    if (a === 'stop') return this.avatar.act(null);
    if (a === 'take') return this.avatar.pickUp(dur);
    // (rounds going into a magazine and a box being torn open are hands at work in front of the body, as opening anything is)
    this.avatar.act(a === 'load' || a === 'unbox' ? 'open' : a, a === 'load' ? dur + LOAD_ON : dur);
    if (silent) return;
    if (searched) {
      if (this.pos.distanceToSquared(listener) < SEARCHED.heard * SEARCHED.heard) audio.rummage(this.pos, searched === 'hard');
      return;
    }
    // A magazine going in is heard only by whoever is close, and a bolt worked by whoever is closer still. And the
    // small things hands do are heard by whoever is within a room's length: rounds clicked into a magazine one by
    // one, a box torn open, somebody eating or drinking or seeing to a wound. It is how the one who is not seen is
    // found.
    const d2 = this.pos.distanceToSquared(listener);
    if (a === 'bolt' && d2 < 12 * 12) audio.boltCycle(0, this.pos, this.weapon === 'benelli' ? 'pump' : 'bolt');
    else if (a === 'reload' && d2 < 22 * 22) audio.reloadNear(this.pos, dur, ITEMS[this.weapon ?? '']?.weapon?.kind === 'pistol');
    else if (a === 'load' && d2 < HANDS_HEARD * HANDS_HEARD) audio.ui('round', this.pos);
    else if (a === 'unbox' && d2 < HANDS_HEARD * HANDS_HEARD) audio.ui('unbox', this.pos);
    else if ((a === 'eat' || a === 'drink' || a === 'bandage' || a === 'open') && d2 < (HANDS_HEARD - 3) * (HANDS_HEARD - 3)) audio.ui(a, this.pos);
  }

  /** they called something out (see src/sim/emotes.ts): heard from where their head is, and the arms go with it */
  call(e: Emote, listener: THREE.Vector3) {
    if (!this.ready || !this.alive) return;
    if (e.move) this.avatar.emote(e.move, e.dur);
    const head = this.head(new THREE.Vector3());
    const d = head.distanceTo(listener);
    if (d < SHOUT_RANGE) audio.shout(e.id, head, d, this.voice);
  }

  /** your shot or blow landed on them: the server decides what it did, this is the flinch and the grunt */
  damage(_amount: number, point: THREE.Vector3, dir: THREE.Vector3, zone: HitZone): boolean {
    this.flinch = 1;
    this.avatar.hit(zone === 'head', dir);
    audio.hurt(point, point.distanceTo(this.heard));
    return false;
  }
  /** where the local player is listening from (kept by update) */
  private heard = new THREE.Vector3();

  /** metres a second over the ground, and whether they are sitting in a jeep (what the infected go by: src/game/infected.ts) */
  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get seated() {
    return !!this.seat;
  }

  /** chest position, for name tags and aim checks */
  chest(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + (this.crouched ? 0.68 : 1.25), this.pos.z);
  }

  /** where the mouth is, near enough */
  head(out: THREE.Vector3) {
    return this.headAt && this.alive ? out.copy(this.headAt) : out.set(this.pos.x, this.pos.y + (this.crouched ? 1.02 : 1.62), this.pos.z);
  }

  /** what the eye takes in this frame: called once a frame, the camera placed, before anybody is moved */
  static look(cam: THREE.PerspectiveCamera) {
    cam.getWorldPosition(SIGHT.eye);
    cam.getWorldDirection(SIGHT.fwd);
    // (out to the frustum's corners, and ten degrees over: the shake of a blast is laid on the eye after this)
    SIGHT.half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect)) + 0.17;
    // (how many times the view is drawn nearer than an unscoped eye's of 75 degrees)
    SIGHT.zoom = Math.max(1, Math.tan((75 * Math.PI) / 360) / Math.tan((cam.fov * Math.PI) / 360));
  }

  update(dt: number, now: number, listener: THREE.Vector3) {
    if (!this.ready) return;
    if (this.away) {
      this.avatar.root.visible = false;
      return;
    }
    this.heard.copy(listener);
    // --- between the two poses either side of the moment being shown: a little in the past, by their clock
    const t = this.line.at(now, dt);
    const span = this.going ? null : between(this.snaps, t);
    if (this.going) {
      this.yaw = this.going.step(dt, this.pos, this.vel, this.yaw);
      this.pitch *= Math.exp(-8 * dt);
      this.aiming = false;
      // (its knees into the ground, and then the rest of it)
      if (this.going.passed(0.3, dt)) RemotePlayer.dust?.(this.pos, this.vel.x, this.vel.z, 1.6);
      if (this.going.passed(0.5, dt)) RemotePlayer.dust?.(this.pos, this.vel.x, this.vel.z, 2.4);
    }
    if (span) {
      const { a, b, k } = span;
      const prev = this.pos.clone();
      // a jump of more than a few metres is a teleport (respawn), not a sprint
      const tele = Math.hypot(b.p[0] - this.pos.x, b.p[2] - this.pos.z) > 12;
      _to.set(a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k);
      // (somebody a held-up report left behind makes the ground up at a run: see caughtUp)
      const secs = (b.t - a.t) / 1000;
      const going = secs > 0 ? Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) / secs : 0;
      if (this.wagonAt && RemotePlayer.wagon) {
        // (where they are in it is what is followed, and what the eye sees is that, where the wagon is now)
        RemotePlayer.wagon(this.wagonAt, prev);
        this.wagonAt.lerp(this.wagonTo, Math.min(1, dt * 10));
        RemotePlayer.wagon(this.wagonAt, this.pos);
      } else if (tele) this.pos.copy(_to);
      else this.pos.lerp(_to, caughtUp(this.pos.distanceTo(_to), going, dt));
      if (this.drop) {
        this.drop.v += 9.81 * dt;
        this.drop.y = Math.max(this.drop.floor, this.drop.y - this.drop.v * dt);
        this.pos.y = this.drop.y;
      }
      this.yaw = lerpAngle(a.p[3], b.p[3], Math.min(1, k));
      this.pitch = a.p[4] + (b.p[4] - a.p[4]) * Math.min(1, k);
      this.grounded = !!(b.p[5] & F_GROUND);
      this.aiming = !!(b.p[5] & F_AIM);
      this.lit = !!(b.p[5] & F_LIGHT);
      this.avatar.guarding = this.alive && !!(b.p[5] & F_GUARD);
      this.avatar.limping = this.alive && !!(b.p[5] & F_LIMP);
      this.bleeding = !!(b.p[5] & F_BLEED);
      this.avatar.setHold(b.p[5] & F_DANCE ? 'dance' : b.p[5] & F_SURRENDER ? 'surrender' : b.p[5] & F_SIT ? 'sit' : null);
      // (and which of the emote pack's movements is danced, if one is: src/sim/emotes.ts)
      const danced = b.p[5] & F_DANCE ? EMOTE_BY_N[(b.p[5] & EMOTE_MASK) >> EMOTE_SHIFT] : undefined;
      this.avatar.setClip(danced?.clip ?? null, !!danced?.once);
      if (this.lying !== !!(b.p[5] & F_PRONE)) {
        this.lying = !this.lying;
        this.avatar.setProne(this.lying);
        this.applyZones();
      }
      // (a weapon coming up to the eye is the end of a wave)
      if (this.aiming) this.avatar.emote(null);
      const out = !this.alive ? 0 : b.p[5] & F_LEAN_R ? 1 : b.p[5] & F_LEAN_L ? -1 : 0;
      this.lean += (out - this.lean) * (1 - Math.exp(-10 * dt));
      if (Math.abs(this.lean) < 0.002 && !out) this.lean = 0;
      this.avatar.setLean(this.lean);
      const crouched = !!(b.p[5] & F_CROUCH);
      if (crouched !== this.crouched) {
        this.crouched = crouched;
        this.applyZones();
      }
      if (dt > 0 && !tele) {
        const v = this.pos.clone().sub(prev).divideScalar(dt);
        this.vel.lerp(v, 1 - Math.exp(-12 * dt));
      } else this.vel.set(0, 0, 0);
    }
    // In a jeep they are wherever their seat is: the jeep is drawn from its own reports, and
    // a body placed from other ones would slide about in it.
    const seat = this.alive ? this.seat : null;
    if (seat) {
      seat.jeep.point(seat.at[0], seat.at[1], seat.at[2], this.pos);
      this.yaw = seat.jeep.yaw;
      this.pitch = 0;
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.aiming = false;
      if (this.crouched) {
        this.crouched = false;
        this.applyZones();
      }
    }
    if (!!seat !== this.sat) {
      this.sat = !!seat;
      this.avatar.setSeat(this.sat, seat?.how);
      this.blocker.setEnabled(this.alive && !this.sat);
    }

    // (the physics is told where they are when they have moved: somebody standing still is not a body to work out afresh every step)
    const was = this.told;
    if (this.pos.x !== was.x || this.pos.y !== was.y || this.pos.z !== was.z || this.yaw !== was.yaw) {
      was.x = this.pos.x;
      was.y = this.pos.y;
      was.z = this.pos.z;
      was.yaw = this.yaw;
      const half = this.yaw / 2;
      this.body.setNextKinematicTranslation(this.pos);
      this.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }

    // (faint, and whatever they have put on or taken up since is made faint with them)
    if (this.ghost && (this.ghostT += dt) > 0.6) {
      this.ghostT = 0;
      this.avatar.setGhost(true);
    }
    this.flinch = Math.max(0, this.flinch - dt * 4);
    const r = this.avatar.root;
    // Out of sight, and too far off for a shadow of theirs to fall in sight: posed ten times a second and not drawn,
    // where it was posed and drawn every frame. Posing a body is most of what somebody else costs a frame, and most
    // of a server's players are behind the eye or off to one side of it: sixteen of them, none near, were 106 ms of
    // every second of the game's own work (2026-10-18). Coming into sight it is posed for the time it was not, before
    // the frame is drawn. (A lamp of theirs is placed from the gun in their hands and seen wherever its light falls:
    // a body with one lit is posed every frame.)
    if (!this.lit && !seen(this.pos)) {
      this.resting = true;
      this.owed += dt;
      const pose = this.owed >= REST_STEP;
      if (pose) {
        // (shown while it is posed: what is hidden keeps its joints as they were, see restWhileHidden)
        r.visible = true;
        this.avatar.update(Math.min(0.1, this.owed), this.pos, this.vel, this.yaw, this.crouched, !this.alive, false, this.pitch, this.grounded, this.aiming);
        if (seat) r.quaternion.copy(seat.jeep.quat);
        this.owed = 0;
      }
      // (its zones go where it is all the same: a round already on its way may yet reach it)
      this.placeZones(pose);
      r.visible = false;
      if (!this.alive) this.fall = Math.min(4, this.fall + dt * 2.1);
      return;
    }
    let back = false;
    if (this.resting) {
      this.resting = false;
      r.visible = this.fall < 4;
      dt = Math.min(0.1, dt + this.owed);
      this.owed = 0;
      back = true;
    }
    // (far off: between its posings it is only moved, by as far as it has gone since the last; not sat, flinching or
    // fallen, whose bodies are turned as well as placed)
    const step = this.alive && !seat && this.flinch === 0 ? farStep(this.pos) : 0;
    this.farOwed += dt;
    if (step && !back && this.farOwed < step) {
      r.position.x += this.pos.x - this.posedAt.x;
      r.position.y += this.pos.y - this.posedAt.y;
      r.position.z += this.pos.z - this.posedAt.z;
      this.posedAt.copy(this.pos);
      this.placeZones(false);
    } else {
      if (step && !back) dt = Math.min(0.1, this.farOwed);
      this.farOwed = 0;
      this.posedAt.copy(this.pos);
      this.avatar.update(dt, this.pos, this.vel, this.yaw, this.crouched, !this.alive, false, this.pitch, this.grounded, this.aiming);
      // (sat in it, they lean and tip as it does)
      if (seat) r.quaternion.copy(seat.jeep.quat);
      this.placeZones();
    }
    if (!this.alive) {
      // they go down, lie there for a moment, then the body on the ground takes over
      this.fall = Math.min(4, this.fall + dt * 2.1);
      if (this.fall >= 4) r.visible = false;
    }

    // --- footsteps you can hear coming
    if (this.alive && this.avatar.footfall) {
      const speed = Math.hypot(this.vel.x, this.vel.z);
      if (this.grounded && !this.crouched) RemotePlayer.dust?.(this.pos, this.vel.x, this.vel.z);
      if (speed > 0.6 && this.pos.distanceTo(listener) < 45) {
        const hit = physics.raycast({ x: this.pos.x, y: this.pos.y + 0.4, z: this.pos.z }, { x: 0, y: -1, z: 0 }, 1, SOLID_GROUPS);
        audio.footstep((hit?.tag?.surface ?? 'grass') as Surface, speed * (this.crouched ? 0.4 : 1), this.pos);
      }
    }
    // --- and somebody crawling: quieter than a step, and heard less far ("they can snake around with no audio", the owner, 2026-10-14)
    if (this.alive && this.avatar.pull && this.pos.distanceTo(listener) < 30) {
      const hit = physics.raycast({ x: this.pos.x, y: this.pos.y + 0.4, z: this.pos.z }, { x: 0, y: -1, z: 0 }, 1, SOLID_GROUPS);
      audio.crawl((hit?.tag?.surface ?? 'grass') as Surface, this.pos);
    }
  }

  dispose() {
    this.gone = true;
    this.avatar.dispose();
    if (this.ready) {
      for (const c of [...this.stand, ...this.crouch, ...this.flat, this.blocker]) physics.tags.delete(c.handle);
      // (the bent zones are on no body: see FreeZone)
      for (const c of this.loose.keys()) physics.world.removeCollider(c, false);
      physics.world.removeRigidBody(this.body);
    }
  }
}

/** A dead player's body lying where they fell. Purely visual: the game pairs it with a searchable container. */
export class CorpseBody {
  private avatar = new Avatar();
  /** taken away while it was still being made (see RemotePlayer.gone) */
  private gone = false;
  /** @param name whose body it is: it is dressed the way they were */
  /** @param slope which way is up out of what it lies on (on a hillside it lies along the hill, not level in the air over it) */
  async load(atmo: Atmosphere, scene: THREE.Scene, x: number, y: number, z: number, yaw: number, name: string, variant = 0, slope?: THREE.Vector3, bd: number | null = null) {
    this.avatar.wardrobe.setBody(bd);
    await this.avatar.load(atmo, 0, false, lookFor(name));
    await this.avatar.wardrobe.ready();
    if (this.gone) return void this.avatar.dispose();
    scene.add(this.avatar.root);
    this.avatar.layDown(variant);
    this.avatar.update(0, new THREE.Vector3(x, y, z), new THREE.Vector3(), yaw, false, true);
    if (slope && slope.y > 0.6 && slope.y < 0.9995) this.avatar.root.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), slope));
    // (A body never moves again: its pose is worked out once, and its skeleton sent to the card once. Worked out anew
    // every frame, forty bodies cost 9 ms of every frame, and since bodies lie an hour there are that many: 2026-10-18,
    // "after the most recent update fps has tanked".)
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
    // (and its bones not gone through again: the two above stop only the root's own sum, and three still walked its
    // sixty-five joints every frame, each put together again, for every body lying about, 2026-10-18)
    root.updateMatrixWorld = () => {};
    // (and no shadow: lying on the ground there is next to nothing of one to see, and each body was drawn again into
    // the sun's shadow every frame. The owner, 2026-10-23: "turn off bodies shadows".)
    root.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = false)));
  }
  dispose() {
    this.gone = true;
    this.avatar.dispose();
  }
}
