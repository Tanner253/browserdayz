// The server: base building (2026-10-24, the second step; the rules are src/sim/build/). The server owns every piece:
// a game says where it lays one and the server lays it only where its own copy of the base offers that spot and the
// rules allow it, paid for out of its own copy of that player's pockets. Materials taken are told to the game
// ('spent'), and until its word on its pockets says it has taken them out ('me' `sp`), they are taken out of that word
// too: no plank is laid twice. A base is told to whoever comes within sight of it, and forgotten by their game when
// they go far off (the owner: "imagine 100's of bases on the map, how will we handle this without pickup a performance
// cost"). Kept in the one save (server/keep.ts), with no write of its own.

import { mendOf, Bases, LIMITS, repairOf, said, saidPiece, type KeptBase } from '../src/sim/build/bases';
import { struckAt } from './raid';
import { PIECES, PLACED, TIER_S, byHand, costOf, hpOf, type Tier } from '../src/sim/build/pieces';
import { toWorld, type Base } from '../src/sim/build/snap';
import { bedsFull } from '../src/sim/build/beds';
import { Solids, noBuilding, wetAt } from '../src/sim/build/land';
import { HAMMERS, condition } from '../src/sim/gather';
import { ITEMS, makeItem, type ItemInstance } from '../src/sim/items';
import type { SerializedInventory } from '../src/sim/inventory';
import type { C2S, S2C } from '../src/net/protocol';
import { clients, send, type Client } from './players';
import { log, things, world } from './index';
import { tool, use, woods } from './gather';
import { pidOf } from './acts';
import type { Ground } from './rehome';
import { spill, stockOf, storeFor, storesBack, tellClaim } from './claims';
import { boxStore, boxesBack, emptyBox, heldIn, spillBoxes } from './boxes';
import { asksOf, beginSite, fillSite, layPrint, printOf, wantOf } from '../src/sim/build/blueprints';
import { boss, roleOf } from './gate';
import { CAMP_KEEP, TRADER_SPOTS } from '../src/sim/camp-place';

/** an admin in creative: what they lay, nail up, mend or turn costs nothing and takes no time, and no bench is asked for (server/admin.ts) */
export const creative = (c: Client) => !!c.power.creative && roleOf(c) === 'admin';

/** how far off a base is told to a game, and how far off it is forgotten again */
export const SIGHT = { tell: 450, forget: 650 };
/** how near a piece someone laying it, or hammering at it, has to stand (a step of their own lateness besides) */
const REACH = { lay: 9, hammer: 6 };

let made: Bases | null = null;
let solids: Solids | null = null;
let wet: ((x: number, z: number) => boolean) | null = null;
/** every base (made when first asked: this file is read before the world is built) */
export const bases = () =>
  (made ??= new Bases({
    ground: (x, z) => world.groundAt(x, z),
    why: (x, z) => noBuilding(x, z, world.places, world.buildings, world.spawns, (wet ??= wetAt(world.water, (gx, gz) => world.groundAt(gx, gz)))),
    solids: (x, z, within) => (solids ??= new Solids(world.trees, world.rocks)).near(x, z, within, (i) => woods().felled.has(i)),
  }));

interface Doing {
  /** the bases this player's game has been told */
  known: Set<number>;
  /** the last 'spent' sent, and what is still to come out of their word on their pockets */
  n: number;
  owed: { n: number; items: [string, number][] }[];
  /** the hammer at a piece: which, to what tier, since when */
  up: { b: number; p: number; to: Tier; at: number } | null;
}
const doing = new WeakMap<Client, Doing>();
const of = (c: Client) => {
  let d = doing.get(c);
  if (!d) doing.set(c, (d = { known: new Set(), n: 0, owed: [], up: null }));
  return d;
};

// ---- materials

/** how many of a thing a player carries, by the server's copy of their pockets */
function count(inv: SerializedInventory | null, id: string) {
  let n = 0;
  for (const it of things(inv)) if (it.id === id) n += it.qty;
  return n;
}

/** what is short of `cost` in these pockets, said plainly (null: nothing) */
export function short(inv: SerializedInventory | null, cost: Record<string, number>): string | null {
  const missing = Object.entries(cost).map(([id, n]) => [id, n - count(inv, id)] as const).filter(([, n]) => n > 0);
  if (!missing.length) return null;
  return `Needs ${missing.map(([id, n]) => `${n} more ${(ITEMS[id]?.name ?? id).toLowerCase()}`).join(' and ')}`;
}

/** `n` of a thing taken out of a set of pockets, wherever it lies (the last piles first); how many were taken */
export function takeFrom(inv: SerializedInventory | null, id: string, n: number): number {
  if (!inv || n <= 0) return 0;
  let left = n;
  const fromList = (list: { qty: number; id: string }[], get = (x: unknown) => x as { qty: number; id: string }) => {
    for (let i = list.length - 1; i >= 0 && left > 0; i--) {
      const it = get(list[i]);
      if (it.id !== id) continue;
      const k = Math.min(left, it.qty);
      it.qty -= k;
      left -= k;
      if (it.qty <= 0) list.splice(i, 1);
    }
  };
  const inCargo = (it: ItemInstance | null | undefined) => {
    if (!it?.cargo) return;
    fromList(it.cargo as unknown as { qty: number; id: string }[], (p) => (p as { item: ItemInstance }).item);
    for (const p of it.cargo) inCargo(p.item);
  };
  for (const c of inv.containers) fromList(c.items as unknown as { qty: number; id: string }[]);
  // (what is in the hands, after the pockets: as the game takes it, src/sim/inventory.ts)
  const held = (inv.slots as Record<string, ItemInstance | null | undefined>).held;
  if (left > 0 && held?.id === id) {
    const k = Math.min(left, held.qty);
    held.qty -= k;
    left -= k;
    if (held.qty <= 0) (inv.slots as Record<string, ItemInstance | null>).held = null;
  }
  for (const it of Object.values(inv.slots)) inCargo(it);
  for (const c of inv.containers) for (const it of c.items) inCargo(it);
  return n - left;
}

/** a cost taken out of a player's pockets (the server's copy), and their game told to take it out of theirs */
export function pay(c: Client, cost: Record<string, number>) {
  const d = of(c), items = Object.entries(cost).filter(([, n]) => n > 0) as [string, number][];
  if (!items.length) return;
  for (const [id, n] of items) takeFrom(c.inv, id, n);
  d.owed.push({ n: ++d.n, items });
  send(c, { t: 'spent', n: d.n, items });
}

/** Their game's word on their pockets ('me'), cleaned: whatever the server has taken that it has not yet taken out, taken out of it. */
export function owing(c: Client, sp: unknown) {
  const d = doing.get(c);
  if (!d?.owed.length) return;
  const said = Number.isFinite(sp) ? Number(sp) : 0;
  d.owed = d.owed.filter((o) => o.n > said);
  for (const o of d.owed) for (const [id, n] of o.items) takeFrom(c.inv, id, n);
}

/** who a player is to a base: their public id, as their dog tag has it (never their key: a base is told to everybody near) */
const own = (c: Client) => pidOf(c.key);

// ---- what each game is told

/** whether a player's game has been told of base `b` */
export const known = (c: Client, b: number) => !!doing.get(c)?.known.has(b);

/** to each game that has been told of base `b` */
export function tellBase(b: number, m: S2C) {
  for (const c of clients.values()) if (doing.get(c)?.known.has(b)) send(c, m);
}

/** every couple of seconds: the bases come into sight told whole, those gone far off forgotten */
export function sighting() {
  for (const c of clients.values()) sightFor(c);
}

/** the bases in sight of somebody coming in, told in their welcome (and so known to their game) */
export function basesFor(c: Client) {
  const d = of(c), out: KeptBase[] = [];
  for (const b of bases().bases.values()) {
    if (Math.hypot(b.ox - c.pose[0], b.oz - c.pose[2]) >= SIGHT.tell) continue;
    d.known.add(b.id);
    out.push(said(b));
  }
  return out;
}

/**
 * One player's bases come into sight or gone off: asked of everybody every couple of seconds, and of one who has just
 * come in or woken somewhere new at once, before they are stood there (a floor of theirs is under them from the first
 * moment, and nobody falls through it while it is on its way).
 */
export function sightFor(c: Client) {
  const all = bases(), d = of(c);
  for (const b of all.bases.values()) {
    const far = Math.hypot(b.ox - c.pose[0], b.oz - c.pose[2]);
    if (!d.known.has(b.id) && far < SIGHT.tell) {
      d.known.add(b.id);
      send(c, { t: 'base', b: said(b) });
    } else if (d.known.has(b.id) && far > SIGHT.forget) {
      d.known.delete(b.id);
      send(c, { t: 'bgone', b: b.id });
    }
  }
  for (const id of d.known) if (!all.bases.has(id)) d.known.delete(id);
}

// ---- what a player does

export function lay(c: Client, m: Extract<C2S, { t: 'blay' }>) {
  if (!c.alive || typeof m.k !== 'string' || !PIECES[m.k] || ![m.x, m.y, m.z, m.r].every(Number.isFinite)) return;
  // (a box, a bench, a forge, a bed: set down from its own item in the hands, not with the plan)
  const from = PLACED[m.k] ?? 'building_plan', plan = [...things(c.inv)].find((it) => it.uid === m.u && it.id === from);
  if (!plan) return void send(c, { t: 'tell', kind: 'warn', text: PLACED[m.k] ? `Hold the ${PIECES[m.k].name.toLowerCase()} to set it down` : 'You need a building plan' });
  const all = bases();
  const where = m.b === undefined ? [m.x, 0, m.z] : (() => {
    const b = all.bases.get(m.b);
    return b ? toWorld(b, m.x, m.y, m.z) : null;
  })();
  if (!where || Math.hypot(where[0] - c.pose[0], where[2] - c.pose[2]) > REACH.lay) return;
  const ask = { b: m.b, k: m.k, x: m.x, y: m.y, z: m.z, r: m.r, yaw: m.yaw };
  // (so many beds and bags a player may have at once, wherever they lie: src/sim/build/beds.ts)
  const full = bedsFull(m.k, [...all.bases.values()].flatMap((b) => [...b.pieces.values()].filter((p) => p.by === own(c))));
  if (full) return void send(c, { t: 'tell', kind: 'warn', text: full });
  const free = creative(c), ok = all.check(ask, own(c), free, boss(c));
  if (typeof ok === 'string') return void send(c, { t: 'tell', kind: 'warn', text: ok });
  const cost = free ? {} : costOf(m.k, PIECES[m.k].only ?? 0);
  const no = short(c.inv, cost);
  if (no) return void send(c, { t: 'tell', kind: 'warn', text: no });
  const r = all.lay(ask, own(c), Date.now(), c.name, free);
  if (typeof r === 'string') return void send(c, { t: 'tell', kind: 'warn', text: r });
  pay(c, cost);
  if (PIECES[m.k].store) boxStore(r.base, r.piece);
  if (m.k === 'claim') {
    storeFor(r.base);
    log(`[build] ${c.name} set down a claim in base ${r.base.id}`);
  }
  if (r.fresh) {
    log(`[build] ${c.name} began base ${r.base.id} at ${r.base.ox.toFixed(0)}, ${r.base.oz.toFixed(0)} (${all.bases.size} bases, ${all.count} pieces)`);
    sighting();
  } else tellBase(r.base.id, { t: 'bpc', b: r.base.id, p: saidPiece(r.piece) });
  if (m.k === 'claim') tellClaim(r.base);
}

/** the hammer at a piece: whose it is to work, near enough, and the hammer fit to work with */
/** a blueprint laid: each piece in order while what they carry pays, the rest passed over (src/sim/build/blueprints.ts) */
export function print(c: Client, m: Extract<C2S, { t: 'bprint' }>) {
  if (!c.alive || !printOf(m.id) || ![m.x, m.z, m.yaw].every(Number.isFinite)) return;
  const plan = [...things(c.inv)].find((it) => it.uid === m.u && it.id === 'building_plan');
  if (!plan) return void send(c, { t: 'tell', kind: 'warn', text: 'You need a building plan' });
  const all = bases(), b = m.b !== undefined ? all.bases.get(m.b) : undefined;
  if (m.b !== undefined && !b) return;
  const [x, , z] = b ? toWorld(b, 0, 0, 0) : [m.x, 0, m.z];
  if (Math.hypot(x - c.pose[0], z - c.pose[2]) > REACH.lay + 6) return;
  // (set down for nothing, its first piece a frame to mark it out; then filled from what is carried: blueprints.ts)
  const site = beginSite(all, m.id, { b: m.b, x: m.x, z: m.z, yaw: m.yaw }, own(c), Date.now(), c.name);
  if (typeof site === 'string') return void send(c, { t: 'tell', kind: 'warn', text: site });
  if (!b) sighting();
  log(`[build] ${c.name} set down a ${m.id} in base ${site.id}`);
  fillFrom(c, site);
}

/** what is carried put into a base's blueprint, and built as far as it goes; or the blueprint called off */
export function fill(c: Client, m: Extract<C2S, { t: 'bfill' }>) {
  if (!c.alive || !Number.isInteger(m.b)) return;
  const b = bases().bases.get(m.b);
  if (!b?.site) return;
  if (Math.hypot(b.ox - c.pose[0], b.oz - c.pose[2]) > REACH.lay + 8) return void send(c, { t: 'tell', kind: 'warn', text: 'Too far off' });
  if (!allowed(c, b)) return void send(c, { t: 'tell', kind: 'warn', text: 'It is not your blueprint' });
  if (m.cancel === 1) {
    const back = { ...b.site.have }, name = printOf(b.site.print)?.name ?? 'blueprint';
    b.site = undefined;
    tellBase(b.id, { t: 'bsite', b: b.id, s: null });
    const items = Object.entries(back).map(([id, n]) => makeItem(id, n));
    if (items.length) send(c, { t: 'kit', name: 'Called off', items, adds: true, gift: Object.entries(back).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ') });
    return void send(c, { t: 'tell', kind: 'info', text: `The ${name.toLowerCase()} is called off: what was brought to it is back` });
  }
  fillFrom(c, b);
}

/** whoever may fill a base's blueprint: whoever may build there (its claim's members, or anybody with none) */
const allowed = (c: Client, b: Base) => !b.claim || b.claim.members.some((m) => m.pid === own(c));

function fillFrom(c: Client, b: Base) {
  const free = creative(c), print = b.site!.print, name = printOf(print)?.name ?? 'Blueprint';
  const count = (id: string) => (free ? 1e9 : [...things(c.inv)].filter((t) => t.id === id).reduce((n, t) => n + (t.qty ?? 1), 0));
  const r = fillSite(bases(), b, own(c), Date.now(), c.name, count, (id, n) => (free ? undefined : pay(c, { [id]: n })));
  for (const p of r.laid) tellBase(b.id, { t: 'bpc', b: b.id, p: saidPiece(p) });
  tellBase(b.id, { t: 'bsite', b: b.id, s: b.site ? [b.site.print, { ...b.site.have }] : null });
  const items = Object.entries(r.back).map(([id, n]) => makeItem(id, n));
  if (items.length) send(c, { t: 'kit', name: 'Left over', items, adds: true, gift: Object.entries(r.back).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ') });
  const want = wantOf(b), still = Object.entries(want).map(([id, n]) => `${n} ${ITEMS[id]?.name.toLowerCase() ?? id}`).join(', ');
  send(c, { t: 'tell', kind: r.done ? 'good' : 'info', text: r.done ? `${name}: built` : `${name}: ${r.laid.length} built${still ? `; it still needs ${still}` : ''}` });
}

function atPiece(c: Client, b: number, p: number, u: unknown): { it: ItemInstance; why: string | null } | null {
  const it = tool(c, u, HAMMERS);
  if (!it || !c.alive) return null;
  const base = bases().bases.get(b), piece = base?.pieces.get(p);
  if (!base || !piece) return { it, why: 'It is gone' };
  const [x, , z] = toWorld(base, piece.x, piece.y, piece.z);
  if (Math.hypot(x - c.pose[0], z - c.pose[2]) > REACH.hammer) return { it, why: 'Too far off' };
  if (condition(it.cond).ruined) return { it, why: 'Your hammer is ruined' };
  // (its claim's members' to work; with no claim, its first builder's)
  // (an admin works every base, claim or none: server/gate.ts `boss`)
  if (!boss(c) && !bases().mayWork(base, own(c))) return { it, why: base.claim ? 'You are not on its claim' : 'It is not yours' };
  return { it, why: null };
}

export function hammer(c: Client, m: Extract<C2S, { t: 'bup' }>) {
  if (!Number.isInteger(m.b) || !Number.isInteger(m.p) || ![1, 2, 3, 4].includes(m.to)) return;
  const at = atPiece(c, m.b, m.p, m.u);
  if (!at) return;
  const d = of(c), all = bases(), to = m.to as Tier, free = creative(c);
  const why = at.why ?? all.canUpgrade(m.b, m.p, to, free) ?? (free ? null : short(c.inv, costOf(all.bases.get(m.b)!.pieces.get(m.p)!.k, to)));
  if (m.go === 1) {
    d.up = why ? null : { b: m.b, p: m.p, to, at: Date.now() };
    return void send(c, { t: 'bup', b: m.b, p: m.p, ok: !why, ...(why ? { why } : {}) });
  }
  const begun = d.up;
  d.up = null;
  if (why || ((!begun || begun.b !== m.b || begun.p !== m.p || begun.to !== to || Date.now() - begun.at < TIER_S[to] * 850) && !free)) return;
  const piece = all.bases.get(m.b)!.pieces.get(m.p)!;
  if (!free) pay(c, costOf(piece.k, to));
  all.upgrade(m.b, m.p, to, free);
  use(c, at.it);
  tellBase(m.b, { t: 'bpc', b: m.b, p: saidPiece(piece) });
}

/** a thing of a base reached for by hand (F held at it): near, and the hand's to work as the hammer's would be */
function byHandAt(c: Client, b: number, p: number): { it: null; why: string | null } | null {
  if (!c.alive) return null;
  const base = bases().bases.get(b), piece = base?.pieces.get(p);
  if (!base || !piece) return { it: null, why: 'It is gone' };
  const [x, , z] = toWorld(base, piece.x, piece.y, piece.z);
  if (Math.hypot(x - c.pose[0], z - c.pose[2]) > REACH.hammer) return { it: null, why: 'Too far off' };
  if (!byHand(piece.k)) return { it: null, why: 'That is taken down with a hammer' };
  if (!boss(c) && !bases().mayWork(base, own(c))) return { it: null, why: base.claim ? 'You are not on its claim' : 'It is not yours' };
  return { it: null, why: null };
}

export function takeDown(c: Client, m: Extract<C2S, { t: 'bdel' }>) {
  if (!Number.isInteger(m.b) || !Number.isInteger(m.p)) return;
  // (by hand, F held at it: picked up whole, never broken up)
  const hand = m.hand === 1, at = hand ? byHandAt(c, m.b, m.p) : atPiece(c, m.b, m.p, m.u);
  if (!at) return;
  if (at.why) return void send(c, { t: 'tell', kind: 'warn', text: at.why });
  const all = bases(), k = all.bases.get(m.b)!.pieces.get(m.p)!.k, scrap = !hand && m.scrap === 1 && !!PLACED[k];
  const back = scrap ? all.salvage(m.b, m.p) : all.refund(m.b, m.p), claimed = all.bases.get(m.b)?.claim?.p;
  // (a box is picked up empty, as Rust's; broken up, what it held spills; what stood on a piece taken down spills too)
  if (!scrap && PIECES[k].store && !emptyBox(m.b, m.p)) return void send(c, { t: 'tell', kind: 'warn', text: 'Empty it first, or deconstruct it' });
  const gone = all.remove(m.b, m.p);
  if (!gone.length) return;
  spillBoxes(m.b, gone);
  if (claimed !== undefined && gone.includes(claimed)) {
    spill(m.b);
    const b = all.bases.get(m.b);
    if (b) tellClaim(b);
  }
  if (at.it) use(c, at.it);
  tellBase(m.b, { t: 'bout', b: m.b, ids: gone });
  const items = Object.entries(back).map(([id, n]) => makeItem(id, n));
  if (items.length) send(c, { t: 'kit', name: scrap ? 'Deconstructed' : 'Taken down', items, adds: true, gift: Object.entries(back).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ') });
}

/** blows of the hammer mending, by player: when each last landed (a blow comes no faster than this, ms) */
const lastMend = new WeakMap<Client, number>(), MEND_GAP = 420;

/** the hammer at a piece: mended whole for a share of what it cost (not within half a minute of a blow), or turned about */
export function mend(c: Client, m: Extract<C2S, { t: 'bfix' }>) {
  if (!Number.isInteger(m.b) || !Number.isInteger(m.p)) return;
  const at = atPiece(c, m.b, m.p, m.u);
  if (!at) return;
  const all = bases(), now = Date.now(), free = creative(c);
  const why = at.why ?? (free ? null : m.turn ? all.canTurn(m.b, m.p, now) : all.canRepair(m.b, m.p, struckAt(m.b, m.p), now));
  if (why) return void send(c, { t: 'tell', kind: 'warn', text: why });
  const piece = all.bases.get(m.b)!.pieces.get(m.p)!;
  if (m.turn) all.turn(m.b, m.p);
  else if (m.bit === 1) {
    // (a blow of the hammer: a bit of its health back for a bit of its cost, no faster than a hammer swings)
    if (now - (lastMend.get(c) ?? 0) < MEND_GAP) return;
    lastMend.set(c, now);
    const bit = mendOf(piece), no = free ? null : short(c.inv, bit.cost);
    if (no) return void send(c, { t: 'tell', kind: 'warn', text: no });
    if (!free) pay(c, bit.cost);
    piece.hp = Math.min(hpOf(piece.k, piece.t), piece.hp + bit.gain);
  } else {
    const cost = free ? {} : repairOf(piece), no = short(c.inv, cost);
    if (no) return void send(c, { t: 'tell', kind: 'warn', text: no });
    pay(c, cost);
    if (free) piece.hp = hpOf(piece.k, piece.t);
    else all.repair(m.b, m.p);
  }
  use(c, at.it);
  tellBase(m.b, { t: 'bpc', b: m.b, p: saidPiece(piece) });
}

// ---- kept

export const keepBases = (): KeptBase[] => bases().keep(stockOf, heldIn);
/** read back from the save (only into a server that has no bases of its own yet) */
/** the ground a base stands on, as rehome.ts asks after it */
export const landFor = (changed: (x: number, z: number, within: number) => boolean): Ground => ({
  groundAt: (x, z) => world.groundAt(x, z), water: world.water, places: world.places, buildings: world.buildings, spawns: world.spawns, changed,
  solids: (x, z, within) => (solids ??= new Solids(world.trees, world.rocks)).near(x, z, within),
});
/** whether a place is in or on somebody's base: what lay on its floor lies there still */
export const inBase = (x: number, y: number, z: number) => bases().near(x, z, 2.6).some((b) => y > b.oy - 1.5);

export function restoreBases(kept: KeptBase[] | undefined) {
  const all = bases();
  if (all.bases.size || !kept?.length) return;
  all.restore(kept);
  storesBack();
  boxesBack();
  log(`[build] ${all.bases.size} bases, ${all.count} pieces read back`);
  // (a base kept from before a trader came beside it, src/sim/camp-place.ts: said, for an admin to see to)
  for (const b of all.bases.values()) for (const q of TRADER_SPOTS) if (Math.hypot(b.ox - q.x, b.oz - q.z) < CAMP_KEEP) log(`[build] base ${b.id} stands ${Math.round(Math.hypot(b.ox - q.x, b.oz - q.z))} m from the ${q.id} trader, inside its keep`);
}

export { LIMITS };
