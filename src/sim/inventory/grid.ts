// A grid things lie in: a pocket, a box, a rack's bays, an admin's hold; what fits where, what is joined, how one is written down and read.
// (One part of inventory.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import { type ItemInstance, ITEMS, type Placed, sanitizeItem, holds } from '../items';
import type { HotBind } from '../inventory';

/** A pile gone into another of its kind (topped up into it, combined, let go on it): its hot key goes with it (`forgetGone`). */
export const poured = new WeakMap<ItemInstance, ItemInstance>();

/**
 * A gun rack's grid (src/sim/crates.ts RACKS, and the base's Weapon Rack): over its store, five bays a gun each, laid
 * across, `deep` rows each (the owner, 2026-10-25: "they should have 5 gun slots that pair with the slots in the 3d model
 * for guns ... plus the inventory that already exists for them"): the first four a long gun's, stood in the rack's cups,
 * the fifth a pistol's or a submachine gun's, on its top shelf (src/game/racks.ts). Nothing but a gun goes in a bay, one
 * to a bay; the store under them takes what it always took.
 */
export const RACK = { bays: 5, deep: 3 };

export const RACK_ROWS = RACK.bays * RACK.deep;

/** the bay a row is in (-1: the store under them) */
export const bayOf = (y: number) => (y < RACK_ROWS ? Math.floor(y / RACK.deep) : -1);

/** whether a thing may stand in a bay: a long gun in a cup, a pistol or a submachine gun on the shelf */
export function suitsBay(id: string, bay: number): boolean {
  const d = ITEMS[id];
  if (!d?.weapon) return false;
  if (bay < RACK.bays - 1) return d.slot === 'long';
  return d.slot === 'holster' || (d.weapon.kind === 'auto' && d.w <= 5);
}

export class Container {
  /**
   * @param items backing array (a bag's own `cargo`), so the container is a live view of the item
   * @param holdsBags world containers (crates, stashes, bodies) accept bags that still have things in them
   */
  /** a gun rack's grid: its first RACK_ROWS rows are its bays (see RACK) */
  rack = false;
  constructor(public id: string, public name: string, public w: number, public h: number, public items: Placed[] = [], public holdsBags = false) {}

  /**
   * How far down this grid is: 0 for a crate, a body, a stash on the ground, the tag pouch; 1 for the inside of a
   * thing that is worn, or that lies in one of those; 2 for the inside of a thing that lies in such a thing (a bag
   * in a pack, a pack in a pack on a body). What a grid takes goes by this: see `accepts`.
   */
  depth = 0;

  /** the one kind of item this is for (null: anything) */
  only: string | null = null;

  /** the thing this grid is the inside of, by its item (a pack, a vest, a jacket, a stash case); null for a grid that is no thing's: the tag pouch, a crate, a body, a stash on the ground */
  of: string | null = null;
  /** that thing itself, where the grid is the inside of something worn (what it is set for is on it: `for`) */
  bag: ItemInstance | null = null;

  static size(item: ItemInstance, rot: boolean): [number, number] {
    const d = ITEMS[item.id];
    return rot ? [d.h, d.w] : [d.w, d.h];
  }

  /**
   * What is taken here at all, wherever in the grid it would lie. A thing can't go inside itself, nor inside a
   * thing that is inside it. Then, as DayZ's own script has it (2026-10-13, asked: "like dayz"):
   *
   * - Things are put INTO a thing only while it is worn, or lies in a body, a crate or a stash. The inside of one
   *   that is itself in a pocket or a pack (`depth` 2) is looked into and taken from, and takes nothing.
   * - A thing with something in it (a pack, a vest, a jacket, trousers) is put in its own place on the body, on the
   *   ground, or in the grid of a body, a crate or a stash, and nowhere else: not in a pocket, not in a vest, not
   *   in another pack. Empty, it goes anywhere it has room.
   *
   * Stash cases, suitcases and black bags keep the rule they had: one with things in it goes into a pack that is
   * worn or lies in a crate, so long as nothing in it has things in it; and into a case that lies in a pack, single
   * things are still put.
   *
   * These are the rules of MOVING a thing. What a save says lay somewhere is laid there by `restore`, which asks
   * only whether there is room: nobody's packed bag is put out of the pack it was kept in.
   */
  accepts(item: ItemInstance): boolean {
    return !this.refusal(item);
  }

  /** dog tags may lie here though it is not the pouch for them: a body (see `refusal`) */
  tagsHere = false;

  /**
   * Why a thing is not taken here, in words that can be said to the player; null when it is. (Whether there is
   * room for it is another question: `free`, `findSpace`.)
   */
  refusal(item: ItemInstance): string | null {
    // (the words are made only when there is something to say: this is asked for every cell a thing is dragged over)
    const what = () => (ITEMS[item.id]?.name ?? 'thing').toLowerCase(), here = () => this.name.toLowerCase();
    if (this.only && item.id !== this.only) return `Only a ${(ITEMS[this.only]?.name ?? this.only).toLowerCase()} goes in the ${here()}`;
    // (a dog tag is carried in the pouch for them or lies on a body, and is put away nowhere else: the owner, 2026-10-17,
    // "dogtags should not be stashed in inventory")
    if (item.id === 'dogtag' && this.only !== 'dogtag' && !this.tagsHere) return 'A dog tag goes in your dog tag pouch, and nowhere else';
    if (this.id === `gear:${item.uid}` || this.id === `bag:${item.uid}`) return `The ${what()} does not go inside itself`;
    const within = (it: ItemInstance): boolean => !!it.cargo && (it.cargo === this.items || it.cargo.some((p) => within(p.item)));
    if (within(item)) return `The ${here()} is inside the ${what()}`;
    const ofCase = !!this.of && !!ITEMS[this.of]?.stash;
    if (this.depth >= 2 && !ofCase) return `Take the ${here()} out of what it is in first: nothing is put into it while it is in a pocket or a pack`;
    if (!item.cargo?.length) return null;
    if (ofCase || ITEMS[item.id]?.stash) {
      // (as it was before 2026-10-13, to the letter: stash cases keep the rule they had)
      if (!this.holdsBags || this.depth >= 2) return `The ${what()} has things in it: it does not go in the ${here()}`;
      if (this.depth >= 1 && item.cargo.some((p) => p.item.cargo?.length)) return `The ${what()} has things in it that have things in them: it does not go in the ${here()}`;
      return null;
    }
    if (!this.holdsBags || this.depth > 0) return `The ${what()} has things in it: empty it first, or wear it, or put it on the ground. It does not go in the ${here()}`;
    return null;
  }

  /**
   * May this thing be let go ON a thing that lies here, to go into it: more onto a pile, rounds into a magazine,
   * a part onto a gun? As putting it here would be allowed; and within one grid always, where nothing comes in.
   */
  joinable(item: ItemInstance, from: Container | null): boolean {
    return from === this || this.accepts(item);
  }

  /** how many rows down a thing may lie here: the grid's height (but for a grid that has no bottom: see `Hold`) */
  protected get deep(): number {
    return this.h;
  }

  /** Is this very place free for it: inside the grid, and on nothing that lies there? (Whether it is taken here at all is `accepts`.) */
  free(item: ItemInstance, x: number, y: number, rot: boolean, ignore?: ItemInstance): boolean {
    const [w, h] = Container.size(item, rot);
    if (x < 0 || y < 0 || x + w > this.w || y + h > this.deep) return false;
    // (a rack's bays: a gun that suits it, inside it, alone in it)
    if (this.rack && y < RACK_ROWS) {
      const bay = bayOf(y);
      if (!suitsBay(item.id, bay) || y + h > (bay + 1) * RACK.deep) return false;
      for (const p of this.items) if (p.item !== ignore && p.item !== item && bayOf(p.y) === bay) return false;
    }
    for (const p of this.items) {
      if (p.item === ignore) continue;
      const [pw, ph] = Container.size(p.item, p.rot);
      if (x < p.x + pw && x + w > p.x && y < p.y + ph && y + h > p.y) return false;
    }
    return true;
  }

  fits(item: ItemInstance, x: number, y: number, rot: boolean, ignore?: ItemInstance): boolean {
    return this.accepts(item) && this.free(item, x, y, rot, ignore);
  }

  /** the first free place for it, upright before on its side, by room alone */
  protected anywhere(item: ItemInstance): { x: number; y: number; rot: boolean } | null {
    for (const rot of [false, true]) {
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.free(item, x, y, rot)) return { x, y, rot };
        }
      }
    }
    return null;
  }

  findSpace(item: ItemInstance): { x: number; y: number; rot: boolean } | null {
    return this.accepts(item) ? this.anywhere(item) : null;
  }

  /** room for the item either as a new entry or merged into a stack */
  hasRoom(item: ItemInstance): boolean {
    if (!this.accepts(item)) return false;
    const def = ITEMS[item.id];
    if (def.stack && this.items.some((p) => p.item.id === item.id && p.item.qty < def.stack!)) return true;
    return !!this.anywhere(item);
  }

  place(item: ItemInstance, x: number, y: number, rot: boolean): boolean {
    if (!this.fits(item, x, y, rot)) return false;
    this.items.push({ item, x, y, rot });
    return true;
  }

  /**
   * A thing laid where a save says it lay, or failing that wherever there is room for it. Only room is asked,
   * never `accepts`: what was kept under older rules of what goes into what is kept as it was.
   * @returns whether it was laid (false: there is no room for it here at all)
   */
  restore(item: ItemInstance, x: number, y: number, rot: boolean): boolean {
    if (this.only && item.id !== this.only) return false;
    const spot = Number.isInteger(x) && Number.isInteger(y) && this.free(item, x, y, !!rot) ? { x, y, rot: !!rot } : this.anywhere(item);
    if (!spot) return false;
    this.items.push({ item, ...spot });
    return true;
  }

  /** a pile put onto the piles of its kind already here, as far as they have room: true if none of it is left */
  topUp(item: ItemInstance): boolean {
    const cap = ITEMS[item.id].stack;
    if (!cap || !this.accepts(item)) return false;
    for (const p of this.items) {
      if (p.item.id !== item.id || p.item === item || p.item.qty >= cap) continue;
      const move = Math.min(cap - p.item.qty, item.qty);
      p.item.qty += move;
      item.qty -= move;
      if (item.qty <= 0) {
        poured.set(item, p.item);
        return true;
      }
    }
    return false;
  }

  /** Merges into existing stacks first, then finds free space. Returns what is left of it, or null. */
  add(item: ItemInstance): ItemInstance | null {
    if (!this.accepts(item)) return item;
    if (this.topUp(item)) return null;
    const spot = this.findSpace(item);
    if (!spot) return item;
    this.items.push({ item, ...spot });
    return null;
  }

  remove(item: ItemInstance) {
    const i = this.items.findIndex((p) => p.item === item);
    if (i >= 0) this.items.splice(i, 1);
  }

  has(item: ItemInstance) {
    return this.items.some((p) => p.item === item);
  }

  count(id: string) {
    return this.items.reduce((s, p) => s + (p.item.id === id ? p.item.qty : 0), 0);
  }

  /** consumes up to n of a stackable id; returns how many were taken */
  take(id: string, n: number): number {
    let taken = 0;
    for (const p of [...this.items]) {
      if (p.item.id !== id || taken >= n) continue;
      const k = Math.min(p.item.qty, n - taken);
      p.item.qty -= k;
      taken += k;
      if (p.item.qty <= 0) this.remove(p.item);
    }
    return taken;
  }

  serialize() {
    return { id: this.id, items: this.items.map((p) => ({ ...p.item, x: p.x, y: p.y, rot: p.rot })) };
  }

  /**
   * Replaces the contents. Returns whatever no longer fits (a smaller grid than when it was saved). Each thing is
   * laid where it was kept, by room alone (see `restore`): a save is not held to the rules a move is.
   */
  load(data: { items: Stored[] }): ItemInstance[] {
    this.items.length = 0;
    const overflow: ItemInstance[] = [];
    for (const d of data.items ?? []) {
      const { x, y, rot, ...raw } = d;
      const item = sanitizeItem(raw);
      if (item && !this.restore(item, x, y, rot)) overflow.push(item);
    }
    return overflow;
  }
}

/** a thing and where it lies in a grid, as grids are kept and sent */
export type Stored = ItemInstance & { x: number; y: number; rot: boolean };

// ------------------------------------------------------------------ an admin's hold
//
// 2026-10-13: "admins need an infinite inventory option". An admin with the power on (`bottomless` in
// src/sim/powers.ts; who may have it is the server's to say) has one more grid than what they wear brings: a hold,
// which is no thing's, has no bottom, and so always has room. It is the last place looked into for room, after
// everything that is worn, so pockets fill as they always did and only what they cannot take goes into it.
//
// Why a grid of its own, and not a worn thing with a very deep inside or pockets that stretch. Everything that
// puts a thing away (a pick-up, a kit, a gift, a drag, a magazine taken out of a gun) asks `PlayerInventory.add`
// or `hasRoom`, and both go through `containers`: one more grid there and all of them have the room, with not one
// of them changed. Nothing that is worn is touched, so nothing of an ordinary inventory can go wrong by it, and a
// body, a crate and a pack are what they were. And it is kept and sent as one more grid beside the tag pouch,
// which every game and every server already carries without knowing what it is: one that has never heard of a
// hold hands what is in it to its player as things that found no room, and loses none of them.

/** the name the hold is kept and sent by */
export const HOLD = 'hold';

/** how many cells across it is: wider than the widest thing there is, so everything lies in it the way up it is made */
export const HOLD_W = 10;

/** the empty rows always under the last thing in it: as many as the longest thing is long, so anything is let go there either way up */
const HOLD_SPARE = Math.max(...Object.values(ITEMS).map((d) => Math.max(d.w, d.h)));

/**
 * The most things it takes, counting what is in them. Not for want of room: what is carried is said to the server
 * in one message, and the server reads no message of more than 256 KB (eight hundred rifles with every part fitted
 * are about 150: test/inventory.test.ts counts them). Past this, a thing is refused as any full grid refuses it, and
 * lies where it lay.
 */
export const HOLD_MOST = 800;

/** how far down a thing may be said to lie in it (a save that says a thing lies a million rows down is not believed: it is laid where there is room) */
const HOLD_DEEP = HOLD_MOST * HOLD_SPARE;

/** a thing, and everything in it, counted */
const counted = (it: ItemInstance): number => 1 + (it.cargo ?? []).reduce((n, p) => n + counted(p.item), 0);

/**
 * An admin's hold: a grid ten across with no bottom. It is as tall as what lies in it and a few rows more, so there
 * is always a free place, and the screen draws all of it. It takes anything while it is `open`, a pack with things
 * in it too (as a crate does), and what lies in it is opened and taken from where it lies, and takes nothing (it is
 * one grid down, as the inside of a thing that is worn). Shut, it gives up what it has and takes nothing.
 */
export class Hold extends Container {
  /** things are put in: the admin's power is on (see `PlayerInventory.bottomless`) */
  open = false;

  constructor() {
    super(HOLD, 'Hold', HOLD_W, HOLD_SPARE, [], true);
    this.depth = 1;
    // (its height is worked out from what lies in it, whenever it is asked: nothing that moves a thing has to remember to)
    Object.defineProperty(this, 'h', { get: () => this.used() + HOLD_SPARE, set: () => undefined, enumerable: true, configurable: true });
  }

  protected override get deep(): number {
    return HOLD_DEEP;
  }

  /** the rows that have something in them, counted from the top */
  used(): number {
    let rows = 0;
    for (const p of this.items) rows = Math.max(rows, p.y + Container.size(p.item, p.rot)[1]);
    return rows;
  }

  /** how many things are in it, with what is in them */
  holding(): number {
    return this.items.reduce((n, p) => n + counted(p.item), 0);
  }

  override refusal(item: ItemInstance): string | null {
    // (a thing that lies in it already is moved about in it whatever else is so)
    if (this.has(item)) return null;
    if (!this.open) return 'Nothing more goes into the hold: it is an admin’s, and the power is off';
    if (this.holding() + counted(item) > HOLD_MOST) return `The hold has ${HOLD_MOST} things in it, and takes no more: that is as many as the server is told of`;
    return null;
  }

  /**
   * The first free place, as any grid's is found, on a map of the cells that are taken. (Asked of every thing that
   * lies there for every cell, as a pocket is, a hold of some hundreds of things took a second to take one more.)
   */
  protected override anywhere(item: ItemInstance): { x: number; y: number; rot: boolean } | null {
    const rows = this.h, W = this.w, taken = new Uint8Array(rows * W);
    for (const p of this.items) {
      const [pw, ph] = Container.size(p.item, p.rot);
      for (let y = Math.max(0, p.y); y < Math.min(rows, p.y + ph); y++) taken.fill(1, y * W + Math.max(0, p.x), y * W + Math.min(W, p.x + pw));
    }
    for (const rot of [false, true]) {
      const [w, h] = Container.size(item, rot);
      for (let y = 0; y + h <= rows; y++) {
        next: for (let x = 0; x + w <= W; x++) {
          for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (taken[(y + dy) * W + x + dx]) continue next;
          return { x, y, rot };
        }
      }
    }
    return null;
  }
}

/** the things in the hold of an inventory as it is kept and sent (none: it has no hold, or an empty one) */
export function heldIn(inv: SerializedInventory | null | undefined): ItemInstance[] {
  return inv?.containers?.find((c) => c.id === HOLD)?.items ?? [];
}

/**
 * Nobody without the power puts a thing in a hold: the server's rule, for what a game says it carries. Of what the
 * game says lies in its hold, only what the server already had there is kept; what it did not is left out of the
 * server's copy, and an empty hold is no grid at all. So a hold with the power off only ever gets emptier (an
 * admin's own, in the moments before the server knows them for one, loses nothing by this), and a game that makes
 * one up has nothing kept in it.
 * @param now what the game has just said it carries, made safe (changed in place)  @param before what the server had until then
 * @returns how many things were left out
 */
export function holdOnlyEmpties(now: SerializedInventory, before: SerializedInventory | null): number {
  const i = now.containers.findIndex((c) => c.id === HOLD);
  if (i < 0) return 0;
  const was = new Set(heldIn(before).map((it) => it.uid)), said = now.containers[i].items;
  const kept = said.filter((it) => was.has(it.uid));
  if (kept.length) now.containers[i].items = kept;
  else now.containers.splice(i, 1);
  return said.length - kept.length;
}

/**
 * The inside of a thing that is looked into where it lies and is not worn (what is worn: `PlayerInventory.cargoOf`):
 * a pack on a body or in a crate, a bag in a pack, a stash case that is carried. Null for a thing nothing is kept in.
 * @param depth how far down the grid is (see `Container.depth`): one more than the grid the thing lies in
 */
export function bagGrid(item: ItemInstance, depth = 1): Container | null {
  const d = ITEMS[item.id], room = holds(item.id);
  if (!room) return null;
  // (a stash carried is opened where it lies as a bag is, and takes what a stash takes)
  return Object.assign(new Container(`bag:${item.uid}`, d.name, room[0], room[1], (item.cargo ??= []), d.slot === 'back' || !!d.stash), { depth, of: item.id });
}

/**
 * What is carried, as it is kept and sent. `containers` holds the tag pouch (`tags`) and nothing else of the
 * survivor's own: the pockets are inside the jacket and the trousers in `slots.top` and `slots.legs`. (From before
 * 2026-10-13 it held `jacket` and `pants` as well: see `upgradeInventory`. And `spill`, when the server found no
 * room for something while making an old one new: whoever it is for is given those at their feet.)
 */
export type SerializedInventory = { slots: Record<string, ItemInstance | null>; containers: ReturnType<Container['serialize']>[]; hot?: (HotBind | null)[] };

/**
 * Two things change places: `item`, out of `from` (null: it lies on the ground, or is in the hands and carried
 * nowhere), goes into `into` where `other` lies, and `other` goes where `item` lay (with no `from`, it is handed
 * back to be put down). `item` is tried first at the very cell it was let go on, then where `other` lay, either way
 * up; `other` where `item` lay, either way up, and failing that anywhere in that grid. Nothing is moved unless
 * both have a place.
 * @returns whether they changed places
 */
export function swapPlaces(item: ItemInstance, from: Container | null, into: Container, other: ItemInstance, at: { x: number; y: number; rot: boolean }): boolean {
  if (item === other || !into.accepts(item) || (from && !from.accepts(other))) return false;
  const theirs = into.items.find((p) => p.item === other), mine = from?.items.find((p) => p.item === item) ?? null;
  if (!theirs || (from && !mine)) return false;
  const keptInto = [...into.items], keptFrom = from ? [...from.items] : null;
  const back = () => {
    into.items.splice(0, into.items.length, ...keptInto);
    if (from && keptFrom && from !== into) from.items.splice(0, from.items.length, ...keptFrom);
    return false;
  };
  into.remove(other);
  from?.remove(item);
  const put = (c: Container, it: ItemInstance, spots: [number, number, boolean][]) => spots.some(([x, y, rot]) => c.place(it, x, y, rot));
  if (!put(into, item, [[at.x, at.y, at.rot], [theirs.x, theirs.y, at.rot], [theirs.x, theirs.y, !at.rot]])) return back();
  if (from && mine) {
    if (!put(from, other, [[mine.x, mine.y, theirs.rot], [mine.x, mine.y, !theirs.rot]])) {
      const spot = from.findSpace(other);
      if (!spot || !from.place(other, spot.x, spot.y, spot.rot)) return back();
    }
  }
  return true;
}

/**
 * A pile is halved: the smaller half is made a pile of its own (a new thing, with its own number) and laid in the
 * same grid, as near the first as there is room. Null: it is not a pile of two or more, or there is no room.
 */
export function splitPile(c: Container, item: ItemInstance, make: (id: string, qty: number) => ItemInstance): ItemInstance | null {
  const def = ITEMS[item.id], placed = c.items.find((p) => p.item === item);
  if (!def.stack || !placed || item.qty < 2) return null;
  const half = make(item.id, Math.floor(item.qty / 2));
  // (whether the grid takes such a thing at all is asked once, and not of every cell: it does not turn on where)
  if (!c.accepts(half)) return null;
  let best: { x: number; y: number; rot: boolean } | null = null, bd = Infinity;
  const rows = c.h;
  for (const rot of [placed.rot, !placed.rot]) {
    const [w, h] = Container.size(half, rot);
    for (let y = 0; y <= rows - h; y++) {
      for (let x = 0; x <= c.w - w; x++) {
        const d = Math.hypot(x - placed.x, y - placed.y);
        if (d < bd && c.free(half, x, y, rot)) {
          bd = d;
          best = { x, y, rot };
        }
      }
    }
  }
  if (!best) return null;
  item.qty -= half.qty;
  c.items.push({ item: half, ...best });
  return half;
}
