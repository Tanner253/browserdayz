// Base building as the game has it (2026-10-24, the second step; the rules are src/sim/build/, the server's side
// server/build.ts). Rust's two tools, the owner: "We will need a building hammer and blueprint paper like rust has or
// equivilent solution ... why change something thats not broken".
//   The building plan in the hands: a ghost of the chosen piece snaps to the nearest place it can go, pale blue where it
//   can and red with the reason where it cannot; the left button lays it as a frame; R turns it; the right button held
//   is the wheel of pieces (one radial menu for the game, src/ui/radial.ts; the owner: "the bottom option for the radial
//   wheel should always be cancel").
//   The hammer in the hands, looking at a piece: the left button held nails it up a tier; the right button held is the
//   hammer's wheel: wood, stone, metal, take it down.
// Online, what is built is the server's: this game shows what it says and asks it for what the player does. Alone,
// this game's own store is the world's, by the same rules.

import '../../sim/build/doors';
import '../../sim/build/solids';
import * as THREE from 'three';
import '../../core/physics';
import { audio, buildRecordings } from '../../core/audio';
import type { Input } from '../../core/input';
import type { Atmosphere } from '../../world/atmosphere';
import { heightAt, type World } from '../../world/worldgen';
import { Radial } from '../../ui/radial';
import { Bases, said, type KeptBase } from '../../sim/build/bases';
import { PLACED, PLACES, PIECES, benchLevel } from '../../sim/build/pieces';
import { HandPickup } from './pickup';
import { BedGive } from './give';
import '../../sim/build/snap';
import type { Base, Spot } from '../../sim/build/snap';
import { Solids, noBuilding, wetAt } from '../../sim/build/land';
import { HAMMERS } from '../../sim/gather';
import { ITEMS, type ItemInstance } from '../../sim/items';
import type { C2S } from '../../net/protocol';
import { BaseDraw } from './draw';
import { ClaimView } from './claims';
import { publicId } from '../../net/client';
import type { Stash } from '../loot';
import './look';
import { HAMMER_PER, PER, RINGS } from './wheel';
import { DoorView } from './doors';
import { BoxView } from './boxes';
import { LockView } from './locks';
import { BedsView } from './beds';
import { LadderView, type Climber } from './ladders';
import { PrintView } from './prints';
import { TorchView, type TorchHost } from './torches';
import { RaidView, type RaidHost } from './raid';
import '../../sim/build/blueprints';
import { BaseSolids } from '../../sim/build/solid';
import { inRoom, shutRoom, type Room } from '../../sim/build/rooms';
import { aimMethods } from './aim';
import { hammerMethods } from './hammer';
import { toldMethods } from './told';

export interface BuildHost {
  scene: THREE.Scene;
  atmo: Atmosphere;
  world: World;
  input: Input;
  camera: () => THREE.Camera;
  online: () => boolean;
  send: (m: C2S) => void;
  note: (text: string, kind: 'good' | 'warn' | 'info') => void;
  held: () => ItemInstance | null;
  me: () => THREE.Vector3;
  yaw: () => number;
  /** how many of a thing are carried; so many taken out; things put in (at the feet what finds no room) */
  count: (id: string) => number;
  take: (id: string, n: number) => void;
  give: (items: ItemInstance[], gift: string) => void;
  begin: (label: string, dur: number, valid: () => boolean, done: () => void, lost: string) => void;
  busy: () => boolean;
  /** a blow of what is in the hands at the work, hitting nobody (false: the hands are at something else) */
  work: (dur: number) => boolean;
  /** an admin in creative, online: nothing costs, nothing is held for, no bench is asked (server/build.ts) */
  creative: () => boolean;
  breakOff: () => void;
  changed: () => void;
  /** the felled trees (a stump is no trunk) */
  felled: (i: number) => boolean;
  /** where the wheels go (asked when one is first opened: the game makes its screen after this) */
  hud: () => HTMLElement;
  player: () => import('@dimforge/rapier3d-compat').Collider | undefined;
  /** a store opened in the inventory (a claim's) */
  open: (s: Stash) => void;
  /** another system's word on a piece looked at (crafting's research table): what the corner says, and F is its */
  use?: (free: boolean, t: { base: Base; id: number } | null, tap?: boolean) => string | null;
  /** the player's name, as their claim's members are listed */
  name: () => string;
  /** the others in the player's party on the server now (a bed of theirs given: src/game/building/give.ts) */
  mates: () => { id: number; name: string }[];
  /** the numbers of the keys carried (src/sim/build/locks.ts) */
  keys: () => number[];
  /** an admin: every lock lets them through and every base is theirs to work, claim or none (server/locks.ts `boss`) */
  admin: () => boolean;
  /** a panel of the building's up (the mouse freed) or put away */
  panel: (open: boolean) => void;
  /** played alone: hurt (a code lock's shock) */
  hurt: (n: number) => void;
  /** played alone: back after a death, woken at a bed */
  wake: (x: number, y: number, z: number, yaw: number) => void;
  /** the player's body, as a ladder is climbed by it */
  climber: () => Climber;
  /** a torch's flames and light, and where the head of what is held is */
  flames: TorchHost['flames'];
  glow: TorchHost['glow'];
  tip: TorchHost['tip'];
  /** a blast gone off: its fire and sound, and alone what it does to this game's bodies (Game.explode) */
  explode: (at: THREE.Vector3, mine: boolean, w: string) => void;
  /** chips and dust off a surface struck (Effects.impact, no mark) */
  impact: (surface: import('../../core/physics').Surface, at: THREE.Vector3, normal: THREE.Vector3) => void;
  myId: RaidHost['myId'];
  /** a Weapon Rack set down or gone: drawn with its guns as the world's racks are (src/game/racks.ts) */
  rack: (cid: string, at: [number, number, number] | null, rot?: number) => void;
  /** the player's own body pushed by a leaf swinging, through its controller (Player.shove) */
  shove: (dx: number, dz: number, past: ReadonlySet<number>) => number;
  /** the store open in the inventory now, and the pictures of things (the claim's screen beside its store) */
  shown: () => import('../loot').Stash | null;
  icons: () => Record<string, string>;
  charge: RaidHost['charge'];
}

/** what in the hands has its left button here, not the hands' (the plan lays, a lock is fitted, a charge stuck) */
export const LEFT_HELD = new Set(['building_plan', 'code_lock', 'key_lock', 'c4', 'satchel', ...Object.keys(PLACES)]);

/** how far the mouse moves for the pointer to cross the wheel, px */
export const RING = { reach: 260 };
/** a hammer's blow at a nail, seconds, and how far through it the nail is struck */
export const NAIL = { blow: 0.55, lands: 0.45 };
/** how far from the eye, along the ground, a foundation begun on its own is laid at most (see `alone`) */
export const PLACE = { reach: 6 };
/** the ghost held steady (the owner, 2026-10-25: "when im placing with the building planner the ghost structure flashes in
 * and out ALOT seems super buggy"): another place takes over only when it is this much nearer the aim (metres), the place
 * held is let go of past `far`, and with nothing found the ghost stays where it was for `grace` ms */
export const GHOST = { stick: 0.35, far: 3.4, grace: 250 };
/** a player who lays is told nothing of a refusal they have already been told, for this long */
export const SAID_AGAIN = 1500;

export const _dir = new THREE.Vector3();

/** the building's card under the crosshair (hud.css .bc): what it is, what it takes, the keys */
export const card = (head: string, line: string, keys: string, kbd?: string) => `<span class="bc">${kbd ? `<kbd>${kbd}</kbd>` : ''}<b>${head}</b>${line ? ` ${line}` : ''}<i>${keys}</i></span>`;

/** so many of a thing, said as a person says it: 2 logs, 4 planks, 30 stone */
export const amount = (id: string, n: number, more = '') => `${n} ${more}${ITEMS[id].name.toLowerCase()}${id === 'log' && n !== 1 ? 's' : ''}`;

export class Building {
  /** played alone: this game's own bases; online: what the server has told of them */
  local: Bases;
  seen: Bases;
  readonly draw: BaseDraw;
  /** the chosen piece, and the turn asked for (R) */
  kind = 'foundation';
  turn = 0;
  /** the place the ghost was last shown at on a base, and when: held until another is clearly nearer the aim (GHOST) */
  kept: { b: number; k: string; s: Spot; at: number } | null = null;
  /**
   * A thing being set down, Rust's way (the owner, 2026-10-24: "a click once to place then move mouse to rotate click
   * again to confirm ... rigid when using crates"): its spot, held since the first click, in its base's frame; how it is
   * turned now; and for a box, the quarter turns R has given it since. Null: the first click is still to come.
   */
  placing: { k: string; b: number; x: number; y: number; z: number; r: number; quarters: number; locked: boolean } | null = null;
  /** the arrow on the floor under a thing being turned, the way its front faces */
  arrow: THREE.Mesh | null = null;
  /** a thing is held at its spot and being turned (the keys say so: src/game/key-hints.ts) */
  get turning() {
    return !!this.placing;
  }
  /** the ghost: one for each kind, its paint pale blue or red */
  ghost: THREE.Mesh | null = null;
  ghostKind = '';
  ok = new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
  bad = new THREE.MeshBasicMaterial({ color: 0xee7a6e, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
  /** spots worked out for a base, kept until it or the choice changes */
  cache: { key: string; list: Spot[] } | null = null;
  versions = new Map<number, number>();
  /** the last 'spent' taken out of the pockets (said back to the server in 'me') */
  sp = 0;
  /** the plan's wheel and the hammer's, and whichever was opened last */
  wheels: { plan: Radial; hammer: Radial };
  wheel: Radial;
  wheelFor: 'plan' | 'hammer' | null = null;
  wheelAt = new THREE.Vector2();
  wheelCat = 0;
  wheelPick = -1;
  toldAt = 0;
  told = '';
  /** what the corner says (the game puts it under the crosshair) */
  prompt: string | null = null;

  constructor(public h: BuildHost) {
    const solids = new Solids(h.world.trees, h.world.rocks), wet = wetAt(h.world.water, (x, z) => heightAt(h.world.heights, x, z));
    const land = {
      ground: (x: number, z: number) => heightAt(h.world.heights, x, z),
      why: (x: number, z: number) => noBuilding(x, z, h.world.pois, h.world.buildings, h.world.spawns, wet),
      solids: (x: number, z: number, within: number) => solids.near(x, z, within, h.felled),
    };
    this.local = new Bases(land);
    this.seen = new Bases(land);
    this.draw = new BaseDraw(h.scene, h.atmo);
    this.claims = new ClaimView({ input: h.input, online: h.online, send: h.send, note: h.note, me: h.me, who: () => this.me, name: h.name, open: h.open, shown: h.shown, icons: h.icons, hud: h.hud, broke: (b, ids) => this.draw.remove(b.id, ids), changed: (b) => this.bump(b.id) }, () => this.store);
    const wheel = (per: number) => new Radial({ rings: RINGS, per, className: 'hud-wheel', tick: () => audio.click(2600, 0.05, 0.008), chose: () => audio.click(1500, 0.12, 0.018) });
    this.wheels = { plan: wheel(PER), hammer: wheel(HAMMER_PER) };
    this.wheel = this.wheels.plan;
    this.boxes = new BoxView(h.input, h.open, h.rack);
    this.hand = new HandPickup(h.input);
    this.give = new BedGive(h.input, h.mates, h.send);
    this.doors = new DoorView({ input: h.input, online: h.online, send: h.send, note: h.note, me: h.me, camera: h.camera }, () => this.store, this.draw);
    this.locks = new LockView({
      input: h.input, online: h.online, send: h.send, note: h.note, held: h.held, who: () => this.me, keys: h.keys, admin: h.admin, count: h.count, take: h.take, give: h.give,
      begin: h.begin, panel: h.panel, hurt: h.hurt, looked: () => this.target(), myId: h.myId,
      spark: (at) => h.impact('metal', at, new THREE.Vector3(0, 1, 0)),
      changed: (b) => {
        for (const p of b.pieces.values()) this.draw.put(b, p);
        this.synced(b);
        this.bump(b.id);
        h.changed();
      },
      openClaim: (b) => this.claims.openStore(b),
      joinClaim: (b) => this.claims.toggle(b),
    }, () => this.store, this.doors, this.boxes);
    this.ladders = new LadderView(h.input, () => this.store, h.climber);
    this.torches = new TorchView({ input: h.input, flames: h.flames, glow: h.glow, held: () => h.held()?.id ?? null, tip: h.tip, me: h.me, shut: (at) => this.lightShut(at) }, () => this.store);
    this.draw.shove = (dx, dz, past) => h.shove(dx, dz, past);
    this.draw.me = h.me;
    this.raid = new RaidView({
      scene: h.scene, input: h.input, online: h.online, send: h.send, note: h.note, held: h.held, camera: h.camera, player: h.player, me: h.me, take: h.take,
      changed: h.changed, flames: h.flames, glow: h.glow, explode: h.explode, broken: (b, ids) => this.brokeAlone(b, ids), impact: h.impact,
      myId: h.myId, charge: h.charge,
    }, () => this.store, this.solids);
    this.prints = new PrintView({
      scene: h.scene, input: h.input, online: h.online, send: h.send, note: h.note, yaw: h.yaw, who: () => this.me, name: h.name, count: h.count, take: h.take,
      changed: (b) => {
        this.draw.setBase(b);
        this.synced(b);
        this.bump(b.id);
        h.changed();
      },
      costHtml: (c) => this.costHtml(c),
      me: h.me,
      give: h.give,
    }, () => this.store);
    this.beds = new BedsView({ online: h.online, send: h.send, me: h.me, who: () => this.me, hud: h.hud, wake: h.wake }, () => this.store);
  }

  get store() {
    return this.h.online() ? this.seen : this.local;
  }
  /** the bases this game knows (crafting looks for its workbenches and forges in them) */
  /**
   * How much of hunger and thirst is felt at home: in a base of one's own (on its claim's ground, and one may work it),
   * by its best workbench, a quarter less at a Bench I, a third more or less at a II, half at a III (the owner, 2026-10-26:
   * "when in your base make hunger and water reduce by 25/35/50% depending on the workbench"); 1 anywhere else.
   */
  homeEase(x: number, z: number): number {
    const b = this.store.claimAt(x, z);
    if (!b || !this.store.mayWork(b, this.me)) return 1;
    let best = 0;
    for (const p of b.pieces.values()) if (p.k === 'workbench') best = Math.max(best, benchLevel(p));
    return [1, 0.75, 0.65, 0.5][Math.min(3, best)];
  }

  get known(): Bases {
    return this.store;
  }
  /** the bases' solids as this game knows them, for what its colliders do not reach (a body laid far off: src/sim/build/solid.ts) */
  readonly solids = new BaseSolids(() => this.store.bases.values());

  /** the rooms lights were last found in, by where they were (to half a metre), for half a second */
  rooms = new Map<string, { at: number; room: Room | null; b: Base | null }>();
  /**
   * A light at a place is in a room shut all round in stone or metal, and the eye is not in it: nobody outside sees it
   * (the owner: "light should not be seen outside an enclosed stone+ base that originates within"; src/sim/build/rooms.ts).
   */
  lightShut(at: THREE.Vector3): boolean {
    const key = `${Math.round(at.x * 2)},${Math.round(at.y * 2)},${Math.round(at.z * 2)}`, now = performance.now();
    let c = this.rooms.get(key);
    if (!c || now - c.at > 500) {
      if (this.rooms.size > 64) this.rooms.clear();
      c = { at: now, room: null, b: null };
      for (const b of this.solids.around(at.x, at.z, 2)) {
        const room = shutRoom(b, at.x, at.y, at.z);
        if (room) {
          c = { at: now, room, b };
          break;
        }
      }
      this.rooms.set(key, c);
    }
    if (!c.room || !c.b) return false;
    const eye = this.h.camera().position;
    return !inRoom(c.room, c.b, eye.x, eye.y, eye.z);
  }

  /** somebody is stood somewhere new (come in, woken, put there): the pieces about them solid at once */
  stood(at: THREE.Vector3) {
    this.draw.solidNear(at);
  }
  /** a wheel is up: the view does not turn, and the hands do nothing else */
  get wheelOpen() {
    return this.wheel.isOpen;
  }
  /** focus gone (Game.letGo): a wheel up shuts choosing nothing, a piece being turned goes back to its first click */
  letGo() {
    if (this.wheel.isOpen) {
      this.wheelFor = null;
      this.wheel.close(-1);
    }
    this.placing = null;
    this.raid.letGo();
  }

  /** who the player is to a base: their public id online (as their dog tag has it), 'me' alone */
  get me() {
    return this.h.online() ? publicId() : 'me';
  }
  /** claims: their stores, joining, the chip at the top (src/game/building/claims.ts) */
  readonly claims: ClaimView;
  /** doors, hatches, shutters and gates: F swings them (src/game/building/doors.ts) */
  readonly doors: DoorView;
  /** boxes: F opens their stores (src/game/building/boxes.ts) */
  readonly boxes: BoxView;
  /** F held at a thing set down in one's own base: picked up by hand (src/game/building/pickup.ts) */
  hand!: HandPickup;
  /** G at a bed or bag of one's own: given to a party member (src/game/building/give.ts) */
  readonly give: BedGive;
  /** locks: fitted from the hands, worked with F (src/game/building/locks.ts) */
  readonly locks: LockView;
  /** beds on the death screen (src/game/building/beds.ts) */
  readonly beds: BedsView;
  /** ladders: walked into, climbed (src/game/building/ladders.ts) */
  readonly ladders: LadderView;
  /** blueprints: laid as one ghost (src/game/building/prints.ts) */
  readonly prints: PrintView;
  /** torches: in the hands, and on walls (src/game/building/torches.ts) */
  readonly torches: TorchView;
  /** raiding: blows at pieces, charges stuck and going off (src/game/building/raid.ts) */
  readonly raid: RaidView;

  /** a base's stores (its claim's, its boxes') as it now stands */
  synced(b: Base) {
    this.claims.sync(b);
    this.boxes.sync(b);
  }

  // ---- every frame

  update(dt: number, ok: boolean) {
    const held = this.h.held();
    // (a box, a bench, a forge, a bed in the hands: set down as the plan sets down a thing, that kind and no other)
    const placing = ok && !!held && !!PLACES[held.id];
    if (placing) this.kind = PLACES[held.id];
    else if (PLACED[this.kind]) this.kind = 'foundation';
    const plan = (ok && held?.id === 'building_plan') || placing, hammer = ok && !!held && !!HAMMERS[held.id];
    this.prompt = null;
    // (building's sounds asked for once a building tool is first in the hands)
    if (plan || hammer) void buildRecordings();
    // (the hammer driving nails while it works at a piece)
    // (the hammer's blows seen, its own and everybody's: each nail rings as its blow lands. The plan alone, nails only)
    if (this.nailing && this.h.busy()) {
      const now = performance.now(), n = this.nailing;
      if (now >= n.next) {
        const blow = hammer && this.h.work(NAIL.blow);
        n.next = now + (blow ? NAIL.blow * 1000 + 60 + Math.random() * 120 : 360 + Math.random() * 280);
        n.ring = now + (blow ? NAIL.lands * NAIL.blow * 1000 : 0);
      }
      if (n.ring && now >= n.ring) {
        n.ring = 0;
        audio.built('nail', n.at, 0.9, 0.94 + Math.random() * 0.12);
      }
    } else this.nailing = null;
    this.draw.update(dt, this.h.me());
    // (the plan put away, another piece chosen, or the mouse let go of (Esc): a thing being turned goes back to its first click)
    if (this.placing && (!plan || this.placing.k !== this.kind || (this.placing.locked && !this.h.input.locked))) this.placing = null;
    if (this.wheel.isOpen) this.wheelFrame(ok && (plan || hammer));
    // (the right button, while a thing is being turned, takes it back to its first click instead: `turnFrame`)
    else if (ok && ((plan && !placing) || hammer) && !this.placing && this.h.input.pressed('Mouse2') && !this.h.busy()) this.openWheel(plan ? 'plan' : 'hammer');
    if (plan && !this.wheel.isOpen) this.planFrame(held!);
    else {
      this.hideGhost();
      this.prints.hide();
    }
    if (!this.placing && this.arrow) this.arrow.visible = false;
    if (hammer && !this.wheel.isOpen) this.hammerFrame(held!);
    // (a claim looked at: F opens its store, held it joins; a door: F swings it. Whatever is in the hands, though the
    // plan's and the hammer's cards say more of what is looked at than that)
    const free = ok && !this.wheel.isOpen && !this.h.busy(), t = ok ? this.target() : null;
    // (a lock in the hands, or a lock on what is looked at: F is the lock's)
    const lock = this.locks.frame(dt, free, t);
    const claim = this.claims.frame(dt, free, lock ? null : t);
    if (claim) this.prompt = claim;
    // (a thing set down in a base one may work, F held at it: picked up whole, by hand; F tapped does what it always did)
    const mine = t && !lock && this.mineByHand(t) ? t : null;
    const said = mine && this.hand.frame(dt, free, `${mine.base.id}:${mine.id}`, this.boxes.frame(false, mine) ?? this.h.use?.(false, mine) ?? `<b>${PIECES[mine.base.pieces.get(mine.id)!.k].name}</b>`,
      () => (this.boxes.byCid(`bbox:${mine.base.id}:${mine.id}`) ? this.boxes.openFor(mine.base.id, mine.id) : void this.h.use?.(true, mine, true)), () => this.pickUpByHand(mine.base, mine.id));
    if (!mine) this.hand.frame(dt, false, null, null, () => {}, () => {});
    // (a bed or a bag of one's own, wherever it stands: G gives it to somebody in the party)
    const bed = t && !lock && !plan && !hammer ? t.base.pieces.get(t.id) : undefined;
    const gift = this.give.frame(dt, free, bed && PIECES[bed.k].sleep && bed.by === this.me ? { b: t!.base.id, p: t!.id } : null);
    const door = lock ?? (gift ? `${said ?? `<b>${PIECES[bed!.k].name}</b>`} ${gift}` : said) ?? this.doors.frame(free, t) ?? this.boxes.frame(free, t) ?? this.h.use?.(free, t) ?? null;
    if (door && !plan && !hammer) this.prompt = door;
    this.torches.update(dt, ok && !this.wheel.isOpen);
    const ladder = this.ladders.frame(dt, ok && !this.wheel.isOpen);
    if (ladder && !this.prompt) this.prompt = ladder;
    // (a charge in the hands, or one that did not go off; the health of a piece just struck)
    this.raid.update(dt);
    const raid = this.raid.frame(free);
    if (raid && !plan && !hammer) this.prompt = raid;
    if (!this.prompt) this.prompt = this.raid.shown();
    // (a blueprint set down near: its ghost, and at it what F does, when nothing else is asked of the eye)
    const site = this.prints.sites(dt, free && !this.prompt);
    if (site && !this.prompt) this.prompt = site;
    // (while the hands are at it, the ring round the crosshair says what they are doing: the card stands aside)
    if (this.h.busy()) this.prompt = null;
  }

  arrowOk = new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  arrowBad = new THREE.MeshBasicMaterial({ color: 0xffb3a8, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: THREE.DoubleSide });

  mendAt = 0;

  /** the hammer heard at a piece while it works at it (the nails go in until the work is done or stopped) */
  nailing: { at: { x: number; y: number; z: number }; next: number; ring: number } | null = null;

  /** a new server, or none: what was seen of the last is forgotten (alone, this game's own bases are drawn again) */
  reset() {
    this.seen = new Bases(this.seen.land);
    this.sp = 0;
    this.draw.clear();
    this.claims.clear();
    this.boxes.clear();
    this.torches.clear();
    if (!this.h.online()) for (const b of this.local.bases.values()) {
      this.draw.setBase(b);
      this.synced(b);
    }
  }

  /** alone: what was built, kept with the game's own save (src/sim/save.ts) */
  keepLocal(): KeptBase[] {
    return [...this.local.bases.values()].map((b) => said(b));
  }
  restoreLocal(kept: KeptBase[] | undefined) {
    this.local.restore(kept);
    if (!this.h.online()) for (const b of this.local.bases.values()) this.draw.setBase(b);
  }
}

// The methods that live in building/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that index.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: Building, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface Building {
  planFrame: Methods<typeof aimMethods>['planFrame'];
  facing: Methods<typeof aimMethods>['facing'];
  turnFrame: Methods<typeof aimMethods>['turnFrame'];
  placeArrow: Methods<typeof aimMethods>['placeArrow'];
  alone: Methods<typeof aimMethods>['alone'];
  ontoGround: Methods<typeof aimMethods>['ontoGround'];
  costHtml: Methods<typeof aimMethods>['costHtml'];
  short: Methods<typeof aimMethods>['short'];
  lay: Methods<typeof aimMethods>['lay'];
  spotsOf: Methods<typeof aimMethods>['spotsOf'];
  bump: Methods<typeof aimMethods>['bump'];
  showGhost: Methods<typeof aimMethods>['showGhost'];
  showGhostAt: Methods<typeof aimMethods>['showGhostAt'];
  placeGhost: Methods<typeof aimMethods>['placeGhost'];
  hideGhost: Methods<typeof aimMethods>['hideGhost'];
  target: Methods<typeof aimMethods>['target'];
  doorway: Methods<typeof aimMethods>['doorway'];
  hammerFrame: Methods<typeof hammerMethods>['hammerFrame'];
  mendFrame: Methods<typeof hammerMethods>['mendFrame'];
  upgrade: Methods<typeof hammerMethods>['upgrade'];
  nail: Methods<typeof hammerMethods>['nail'];
  brokeAlone: Methods<typeof hammerMethods>['brokeAlone'];
  mineByHand: Methods<typeof hammerMethods>['mineByHand'];
  pickUpByHand: Methods<typeof hammerMethods>['pickUpByHand'];
  takeDown: Methods<typeof hammerMethods>['takeDown'];
  openWheel: Methods<typeof hammerMethods>['openWheel'];
  fillWheel: Methods<typeof hammerMethods>['fillWheel'];
  say: Methods<typeof hammerMethods>['say'];
  wheelFrame: Methods<typeof hammerMethods>['wheelFrame'];
  hubFor: Methods<typeof hammerMethods>['hubFor'];
  choose: Methods<typeof hammerMethods>['choose'];
  mend: Methods<typeof hammerMethods>['mend'];
  onBase: Methods<typeof toldMethods>['onBase'];
  onGone: Methods<typeof toldMethods>['onGone'];
  onSite: Methods<typeof toldMethods>['onSite'];
  onPiece: Methods<typeof toldMethods>['onPiece'];
  onOut: Methods<typeof toldMethods>['onOut'];
  onClaim: Methods<typeof toldMethods>['onClaim'];
  onKeep: Methods<typeof toldMethods>['onKeep'];
  onHp: Methods<typeof toldMethods>['onHp'];
  onSpent: Methods<typeof toldMethods>['onSpent'];
  onUp: Methods<typeof toldMethods>['onUp'];
}
for (const part of [aimMethods, hammerMethods, toldMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(Building.prototype, name, { ...d, enumerable: false });
}
