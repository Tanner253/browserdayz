// ZONA game server. One process: serves the built client and runs the shared world
// over a WebSocket at /ws.
//
// Authority (see src/net/protocol.ts): the server owns the loot economy, containers
// (map crates, stashes, bodies), doors, who is alive, spawn points and how much a hit
// hurts. Clients own their movement, aim and inventory.

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync, statSync, createReadStream } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { WebSocketServer } from 'ws';
import { buildWorldData } from './world';
import { chatTranslator } from '../src/sim/chat-translate';
import { Economy, lootPrint, type WorldLoot } from '../src/sim/economy';
import { type SerializedInventory, Container, keepHotHeld } from '../src/sim/inventory';
import { ITEMS, sanitizeItem, type ItemInstance } from '../src/sim/items';
import { PLAN, inPlay, onRidgeWall, onWorld } from '../src/world/worldgen';
import { inCave } from '../src/world/caves-carved';
import { racked, CRATE_SPECS, fillCrate, CRATE_RESTOCK, RACKS, VAULT_KIND, stepNear, type Keeps } from '../src/sim/crates';
import { FURNITURE } from '../src/sim/storage';
import { hidden } from './storages';
import { feedback } from './feedback';
import { FEEDBACK } from '../src/sim/feedback';
import { notes } from './notes';
import { News } from '../src/sim/news';
import { underGas, gasEdge } from '../src/sim/gas';
import { CIV, CourseJudge, dealCourse } from '../src/sim/course';
import { RULES, RULES_NOTE, fakeGl } from './botrules';
import { inBunker, bunkerOutside, BUNKER } from '../src/sim/bunker';
import { BARREL } from '../src/sim/barrels';
import { type VehicleInfo, POLICE_CAR, parkKind, restState, JEEP, SEATS, type VState } from '../src/sim/vehicles';
import { HELI, hpOf } from '../src/sim/heli';
import { Director } from '../src/sim/infected';
import { type StoredItem, type S2C, PROTOCOL, type C2S, F_CROUCH, F_PRONE } from '../src/net/protocol';
import { Hearths } from '../src/sim/fires';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { SITE_URL, addressOf, bunkerDoor, cashins, ipOf } from './tags';
import { CHECK, CHECKS, flagged, takenTag } from './checks';
import { ADMIN, BOTCHECK, passDevice, CAPTCHA, CAPTCHA_ON, RANGES, SLIPS, TURNED, addressFull, agentOf, away, bannedFor, botName, comingBack, deviceRules, sigOf, sigOfWs, flooding, gone, goodSlip, inHands, keeping, keyHash, knownPerson, knownShooter, listOf, shooterOf, personOf, refusedAgent, persons, roleOf, shooters, spoofedRenderer, standing, turnedAway } from './gate';
import { DEVICE, cleanDevice, deviceOf } from './device';
import { KEEP_EVERY_MS, KEPT, REHOMED, PUBLIC_URL, deploying, keepBefore, keepNow, loadAdmin, loadKept, pause, place, reachedHere, sayRestart, sys } from './keep';
import { broadcast, cleanName, clients, join, num, perksChanged, records, round2, send, type Client } from './players';
import { Sight, inSight, type Body } from './sight';
import { solid } from './solid';
import type { Vec3 } from '../src/sim/grenades';
import { WALLS, loadWalls, sightClear } from './walls';
import { wallsPrint } from '../src/sim/walls-print';
import { plansPrint } from '../src/world/plans-print';
import { heirs } from '../src/sim/storage';
import { partyMates } from './party';
import { perks } from './perks';
import { tagsWorn } from './worn';
import { stashesSeen } from './stash-sight';
import { animalGroundNow, animalsTick, startAnimals } from './animals';
import { npcRows, npcsTick, startNpcs } from './npcs';
import { npcs } from './npc-self';
import { regrowing } from './gather';
import { keepBases, restoreBases, sighting } from './build';
import { charges } from './raid';
import { trapSight, trapsTick } from './traps';
import { bunkerLocal, inCellar, inVault, levelAt } from '../src/sim/bunker';
import { sitesReady, sitesTick } from './sites';
import { upkeep } from './claims';
import { ROT } from '../src/sim/build/upkeep';
import { HELI_HOLD_MS, blowJeep, leftAlone, rackChanged, settleRiders, voice } from './acts';
import { handle } from './handle';
import { enqueue, keyOf, kickIdle, leaveQueue, mustWait, queue, queueToldAt, tellQueue } from './queue';
import { seen } from './seen';
import { came } from './came';
import { roster } from './roster';
import { westDue } from './west-cars';
import { TAG_PING_MS, nudge, tickDrops } from './drops';
import { STASH_GUARD } from './stash-guard';
import { zedUid } from './bodies';


/**
 * whether a spot is where anything may say it is: on the ground, or a little beyond its edge (the walls stand 4 m
 * inside it); in the west, not past the barrier on the beach (PLAN.barrier) by more than that
 */
// (and nobody on the ridge's crest but in the pass: the wall the game stands there, plan v5; or, given how high, under
// it in a cave: the long way goes under the crest, and its wall stands over the caves' roofs, src/sim/pass.ts)
export const onMap = (x: number, z: number, y?: number) => onWorld(x, z, -8) && x >= PLAN.barrier - 8 && (!onRidgeWall(x, z) || (y !== undefined && inCave(x, y, z)));

const PORT = Number(process.env.PORT ?? 8080);
/** how long the bunker's door stands open once nobody is left in it (BUNKER_SHUT_S: a test's own shorter wait) */
const BUNKER_SHUT_MS = (Number(process.env.BUNKER_SHUT_S) || BUNKER.door.shut) * 1000;
/** who has been found in the bunker with its door shut, since when (see the door, in the clock) */
const shutIn = new Map<number, number>();

const ROOT = process.cwd();

const DIST = path.join(ROOT, 'dist');

const DATA_DIR = process.env.DATA_DIR ?? path.join(ROOT, 'data');

const SAVE_FILE = path.join(DATA_DIR, 'world.json');

export const MAX_PLAYERS = Number(process.env.MAX_PLAYERS ?? 24);

const TICK_HZ = 15;
/** how long a game is given to build the bot check's range and say it stands ('rgo'), ms: a phone on its own connection included */
const RANGE_BUILD = 60_000;

// (an hour, as DayZ keeps a dead player (CleanupLifetimeDeadPlayer): the owner, 2026-10-17, "bodies should last an hour yes"; it was ten minutes)
export const CORPSE_LIFETIME = 3600; // seconds
// (and ten minutes west of the Zona's line, where nobody's tag is worth anything and the new die by the dozen: the
// owner, 2026-10-20, "player bodies are staying on the ground too long in the West")
export const CORPSE_WEST = 600;

// (A character is its player's until it dies: whoever comes back in a year has what they left with. It was
    // half an hour.)
export const RECORD_LIFETIME = 400 * 24 * 3600 * 1000; // a logged-out character is remembered this long

/** bump when loot points change: world loot from an older save is re-rolled */
// (26, 2026-10-16: the map three times over, its new places' loot after every old one)
// (27, 2026-10-17: everybody set down afresh at the starts round the village again, with what they had)
// (28, 2026-10-17: more places for loot: racks in the gas works, shelves and floors in the bunker, the field posts in
// the west and a stash in each cave, and the ground levelled under the posts)
// (29, 2026-10-18: gun racks, new places for loot: down the bunker, in the barracks' arms rooms and in each field post)
// (30, 2026-10-18: the desert's places and their roads, and Kamenka's army and police on the fourth step: whoever stood
// in the desert is set down afresh, nobody else, see REMADE in keep.ts)
// (31, 2026-10-19: watchtowers and hunting towers on ground levelled for them, the cellars' and the desert's places
// for things moved; whoever stood on a tower's ground is set down afresh, nobody else)
// (32, 2026-10-25: Kalat's keep stands in the town's flat middle; whoever was kept on its ground is set down afresh, nobody else)
// (33, 2026-12-28: the new places, Priozerny, Rudnik, Kamenka built again and the empty valley filled; whoever stood on
// their ground is set down afresh, nobody else; the world's loot is dealt anew)
export const WORLD_REV = 33;

export const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ------------------------------------------------------------------ world

log('generating world…');

const t0 = Date.now();

export const world = buildWorldData(ROOT);
// (the map's own walls, read while the rest starts: until they are in, a round is stopped by the ground and bases alone)
export const wallsIn = loadWalls(path.join(ROOT, 'server/solids.bin.gz'), wallsPrint(world.buildings, plansPrint(world.buildings, true)), log);

/** this server's print of its places for things, held against each game's as it comes in (see lootPrint) */
export const LOOT_PRINT = lootPrint(world.lootPoints);
/** how many games have come in with another print since this server started */
export const LOOT_ODD = { games: 0 };

log(`world ready in ${Date.now() - t0} ms: ${world.lootPoints.length} loot points (print ${LOOT_PRINT}), ${world.crates.length} crates, ${world.barrels.length} fuel drums, ${world.spawns.length} spawns`);

export interface Box {
  cid: string;
  kind: 'crate' | 'stash' | 'corpse' | 'drop' | 'furniture' | 'claim' | 'bbox' | 'recycler';
  /** a drop's crate that is a site's and no aircraft's (server/sites.ts): what it is called */
  site?: string;
  /** a base's Weapon Rack: its grid has a rack's bays (src/sim/inventory.ts RACK) */
  rack?: true;
  /** furniture: where in its grid each of the economy's things inside it was last put, by uid (server/storages.ts) */
  layout?: Record<string, [number, number, boolean]>;
  /** a drop that is the cargo of a helicopter that came down */
  heli?: boolean;
  w: number;
  h: number;
  items: StoredItem[];
  x: number;
  y: number;
  z: number;
  rot: number;
  /** crate prop kind (loot table) */
  crate?: string;
  /** a stash: what was put down (a pack's item; not said, the stash case), and whether it is under the ground */
  item?: string;
  buried?: boolean;
  /** a stash: when somebody last had anything to do with it (put it down, opened it, changed what is in it, dug it up) */
  touchedAt?: number;
  emptiedAt: number;
  /** a crate: when (economy time) somebody last changed what is in it, since it was last filled (unset: nobody has) */
  pickedAt?: number;
  /** a crate: what it was last filled with, by uid. It is filled again over what is left only if all that is left is of these: never over a thing somebody put in it. */
  filled?: string[];
  /** corpse and supply drop: expiry (economy time). Corpse: owner name, how it fell */
  name?: string;
  /** a player's body: the public mark of their key (pidOf in server/acts.ts), whose alone it is to take back at one press ('reclaim') */
  pid?: string;
  expires?: number;
  v?: number;
  /** a corpse still sat in a helicopter's seat, until it is down (see `riders` in server/acts.ts): not to be searched until then */
  ride?: { i: number; seat: number };
  /** the body of one of the infected (its number): not kept through a restart, as its body is not (server/bodies.ts) */
  zed?: number;
  /** a player's body: which of the survivors' bodies it was (not kept through a restart: then it is the one their name gives) */
  bd?: number;
}

export const boxes = new Map<string, Box>();

export const locks = new Map<string, number>(); // cid -> client id

export const doors = new Map<number, [boolean, number]>();

/** fuel drums that have gone up (see src/sim/barrels.ts): which one -> when a new one may be stood there */
export const barrelsGone = new Map<number, number>();

// the infected: how many there are, what each has left, and whose game moves it (src/sim/infected.ts)
export const horde = new Director(process.env.INFECTED === 'off' ? [] : world.homes, world.homeSpot);

export const BARREL_RESPAWN = Number(process.env.BARREL_RESPAWN_S) || BARREL.respawn;

/**
 * The jeeps (see src/sim/vehicles.ts). The server keeps where each one is, what it has left
 * and who sits in it; the game of whoever drives it (`sim`) says how it moves.
 */
export interface Veh extends VehicleInfo {
  /** which of the world's spots it started on */
  home: number;
  /** when the game moving it last said where it was */
  heard: number;
  /** burning: when it goes up, and who set it alight (0: it is not) */
  burnAt: number;
  by: number;
  /** burned out: when the wreck is cleared away (0: it is whole) */
  goneAt: number;
  /** standing empty under the gas with nobody near: since when (0: it is not) */
  leftAt?: number;
  /** when somebody last sat at its wheel, or it was stood (JEEP.idle) */
  drivenAt: number;
  /** a helicopter's wreck coming down from where it went up, moved by the game it was handed to (see dropWreck) */
  falling?: boolean;
}

export const vehicles = new Map<number, Veh>();

/** spots whose jeep burned: which -> when a new one may be stood there */
export const jeepsDue = new Map<number, number>();

let nextVeh = 1;

/** a place a car stands when the world is new: its own kind, and the kinds it may stand instead (see parkKind) */
export type Park = { x: number; y: number; z: number; yaw: number; k: number; ks?: number[] };

/** where every car stands when the world is new, by the number of its place: the jeeps, the police cars, the helicopters and the west's jeeps */
export const PARKS: Park[] = [...world.jeeps.map((p) => ({ ...p, k: 0 })), ...world.cars.map((p) => ({ ...p, k: POLICE_CAR.kind })), ...world.helis.map((p) => ({ ...p, k: HELI.kind })), ...world.west.map((p) => ({ ...p, k: 0 }))];
/** the number of the west's first place, and since when each of the west's places has stood empty (JEEP.refill) */
export const WEST_FROM = PARKS.length - world.west.length, emptySince = new Map<number, number>();

export function standJeep(home: number): Veh {
  const p = PARKS[home], k = parkKind(p);
  const v: Veh = { i: nextVeh++, s: restState(p.x, p.y, p.z, p.yaw), hp: hpOf(k), fuel: Math.round(JEEP.tank * (0.3 + Math.random() * 0.45)), seats: Array(SEATS).fill(null), sim: null, home, heard: 0, burnAt: 0, by: 0, goneAt: 0, drivenAt: Date.now(), ...(k ? { k } : {}) };
  vehicles.set(v.i, v);
  return v;
}

PARKS.forEach((_, k) => standJeep(k));

/** the gas over the works: a car left under it is stood back home (see JEEP.gas) */
const carsGas = world.gas;

export const vehInfo = (v: Veh): VehicleInfo => ({ i: v.i, s: v.s, hp: v.goneAt ? 0 : v.hp, fuel: v.fuel, seats: v.seats, sim: v.sim, ...(v.k ? { k: v.k } : {}), ...(v.siren && !v.goneAt ? { siren: true } : {}) });

export const tellSeats = (v: Veh, rest = false) => broadcast({ t: 'vseat', i: v.i, seats: v.seats, sim: v.sim, ...(rest ? { s: v.s } : {}) });

export const isVState = (s: unknown): s is VState => Array.isArray(s) && s.length === 12 && s.every(num) && onMap(s[0], s[2]) && Math.abs(s[1]) < 500 && Math.abs(Math.hypot(s[3], s[4], s[5], s[6]) - 1) < 0.02 && Math.hypot(s[7], s[8], s[9]) < 60;

/** the fireplaces, and which of them are alight */
export const hearths = new Hearths(world.fires);

/**
 * The things that are only ever found, crafted or bought from the server, never made by a player's own game: guns,
 * blades, armour, helmets and hats, the keycard. (What the camp's stalls sell and what is crafted the server gives, and
 * issues; a meal, a dressing, a round taken out of a gun, a sight taken off one cannot be told from an invention, and
 * none is here.)
 */
// (but the gas mask, which the old trader sold made by the game that bought it: those already carried were never issued)
const GUARDED = new Set(Object.values(ITEMS).filter((d) => !d.wear?.gas && (!!d.weapon || !!d.melee || d.wear?.armor !== undefined || d.wear?.head !== undefined || d.id === 'keycard' || d.id.startsWith('card_'))).map((d) => d.id));

/** every such thing the server has put in the world, by its own number: laid out as loot, packed in a crate or a drop, left on a body */
const issued = new Set<string>();

export function issue(it: ItemInstance | null | undefined) {
  if (!it) return;
  if (GUARDED.has(it.id)) issued.add(it.uid);
  for (const p of it.cargo ?? []) issue(p.item);
}

/** everything in a set of pockets: what is worn and held, what is in them, and what is in what is in them */
export function* things(inv: SerializedInventory | null): Generator<ItemInstance> {
  const walk = function* (it: ItemInstance | null | undefined): Generator<ItemInstance> {
    if (!it) return;
    yield it;
    for (const p of it.cargo ?? []) yield* walk(p.item);
  };
  if (!inv) return;
  for (const it of Object.values(inv.slots)) yield* walk(it);
  for (const cont of inv.containers) for (const it of cont.items) yield* walk(it);
}

export const invented = (it: ItemInstance) => GUARDED.has(it.id) && !issued.has(it.uid);

/** Things taken out of a set of pockets, wherever in them they are: worn, in a pocket, or in something that is. */
export function takeOut(inv: SerializedInventory | null, gone: Set<string>) {
  if (!inv) return;
  const strip = (it: ItemInstance | null | undefined) => {
    if (!it?.cargo) return;
    it.cargo = it.cargo.filter((p) => !gone.has(p.item.uid));
    for (const p of it.cargo) strip(p.item);
  };
  for (const [slot, it] of Object.entries(inv.slots)) {
    if (it && gone.has(it.uid)) (inv.slots as Record<string, ItemInstance | null>)[slot] = null;
    else strip(it);
  }
  for (const cont of inv.containers) {
    cont.items = cont.items.filter((it) => !gone.has(it.uid));
    for (const it of cont.items) strip(it);
  }
  keepHotHeld(inv);
}

/** (what is kept is listed further down: until that list is made, nothing has changed that it does not know of) */
let keptListed = false;

const keptChanged = () => {
  if (keptListed) KEPT.dirty = true;
};

export const economy = new Economy(world.lootPoints, {
  spawn: (l) => {
    issue(l.item);
    // (a case, a suitcase or a bag somebody dropped is kept between restarts: see `keptAt`)
    if (l.keptAt !== undefined) keptChanged();
    // (what is put in a piece of furniture is not lying anywhere to be told of: it is seen when the piece is opened)
    if (!hidden(l.point)) broadcast({ t: 'loot+', l });
  },
  despawn: (l) => {
    if (l.keptAt !== undefined) keptChanged();
    if (!hidden(l.point)) broadcast({ t: 'loot-', uid: l.uid });
  },
});

// A container left lying is not there for ever: an empty one is cleared away after STASH_EMPTY_S (a week), one with
// anything in it after STASH_FULL_S (a fortnight). One under the ground stays until it is dug up. (2026-10-12:
// "unburried stashes autodelete after 7 days of no interaction. 14 days if the unburries stash has an item(s) within".)
economy.containerLife = { empty: (Number(process.env.STASH_EMPTY_S) || 7 * 86400) * 1000, full: (Number(process.env.STASH_FULL_S) || 14 * 86400) * 1000 };

/**
 * A stash as a thing to carry, and a thing carried as what a stash holds. A case, a suitcase or a bag is an item
 * like any other: dropped, it lies on the ground as one (with what is in it), is picked up as one, and only a
 * shovel makes anything else of it. Buried, it is a `Box` under the ground, going by the same number as the item.
 */
export const stashItem = (b: Box): ItemInstance => ({ uid: b.cid, id: b.item ?? 'stash_kit', qty: 1, ...(b.items.length ? { cargo: b.items.map(({ x, y, rot, ...item }) => ({ item, x, y, rot })) } : {}) }) as ItemInstance;

export const cargoOf = (item: ItemInstance): Box['items'] => (item.cargo ?? []).map((q) => ({ ...q.item, x: q.x, y: q.y, rot: q.rot }));

/** what each step keeps, as the economy has it (a crate is filled from the item rules by it: see crates.ts) */
const keeps: Keeps = (id, t) => economy.written(id, t);

function fillBox(b: Box) {
  const spec = CRATE_SPECS[b.crate ?? ''];
  if (!spec) return;
  const c = new Container(b.cid, spec.label, spec.w, spec.h, [], true);
  c.rack = RACKS.has(b.crate ?? '');
  // (a crate under the gas, down in the bunker, on a basement's second level, or in one of the pass's caves, is filled with the best of everything)
  fillCrate(c, b.crate!, Math.random, inBunker(world.bunker, b.x, b.y + 0.5, b.z) ? 'bunker' : underGas(world.gas, b.x, b.y, b.z) || world.basementDeep(b.x, b.y + 0.5, b.z) || inCave(b.x, b.y + 0.5, b.z), keeps, RACKS.has(b.crate!) ? stepNear(world.lootPoints, b.x, b.z) : undefined, !inPlay(b.x, b.z));
  if (c.rack) racked(c);
  b.items = c.serialize().items;
  for (const it of b.items) issue(it);
  b.emptiedAt = -1;
  b.pickedAt = undefined;
  b.filled = b.items.map((it) => it.uid);
  rackChanged(b);
}

function loadWorld() {
  for (const c of world.crates) {
    // (furniture that holds the loot of its own places: src/sim/storage.ts, server/storages.ts)
    const own = FURNITURE[c.kind];
    if (own?.cargo === 'economy') {
      boxes.set(c.cid, { cid: c.cid, kind: 'furniture', w: own.grid[0], h: own.grid[1], items: [], x: c.x, y: c.y, z: c.z, rot: 0, emptiedAt: -1 });
      continue;
    }
    const spec = CRATE_SPECS[c.kind];
    if (!spec) continue;
    // (a steel cabinet is filled with what its building kept: in a police building a constable's locker, in the
    // hospital a hospital's, which is kits before dressings, and elsewhere a clinic's medicine cabinet)
    const stands = (kind: string, within: number) => world.buildings.some((q) => q.type.startsWith(kind) && Math.hypot(q.x - c.x, q.z - c.z) < within);
    // (the steel locker with two doors likewise: a constable's in a police building; in the hospital, where it is the
    // staff's own, a clinic's cabinet and not a hospital's; anywhere else what it is by itself, a soldier's)
    const kind = c.kind !== 'med_cabinet' && c.kind !== 'steel_locker' ? c.kind : stands('police', 17) || stands('kam_police', 12) ? 'police_locker' : stands('hospital', 22) ? (c.kind === 'steel_locker' ? 'med_cabinet' : 'hospital_cabinet') : c.kind;
    boxes.set(c.cid, { cid: c.cid, kind: 'crate', w: spec.w, h: spec.h, items: [], x: c.x, y: c.y, z: c.z, rot: 0, crate: (inVault(world.bunker, c.x, c.y + 0.5, c.z) && VAULT_KIND[kind]) || kind, emptiedAt: -1 });
  }
  let saved: {
    rev: number;
    economy: { time: number; lastRestock: Record<string, number>; loot: WorldLoot[] };
    boxes: Box[];
    doors: [number, boolean, number][];
    bases?: import('../src/sim/build/bases').KeptBase[];
    plans?: Record<string, string>;
    rocks?: number;
  } | null = null;
  try {
    if (existsSync(SAVE_FILE)) saved = JSON.parse(readFileSync(SAVE_FILE, 'utf8'));
  } catch (e) {
    log('could not read save, starting fresh:', (e as Error).message);
  }
  // (the bases, kept with the world on this disk as well as in the save: a crash between saves loses none of them)
  if (saved?.bases) restoreBases(saved.bases);
  if (saved && saved.rev === WORLD_REV) {
    economy.time = saved.economy.time;
    economy.lastRestock = saved.economy.lastRestock;
    // (what lay where a wall or a rock stands now is laid clear of it, and a crate moved in one keeps what is in it: server/replan.ts)
    const since = world.kept.since(saved), heir = heirs(saved.boxes.map((b) => b.cid), boxes.keys());
    for (const l of [...saved.economy.loot.filter((l) => l.point < 0), ...saved.boxes.filter((b) => b.kind === 'corpse')]) [l.x, l.y, l.z] = since.thing(l.x, l.y, l.z) ?? [l.x, l.y, l.z];
    for (const b of saved.boxes) b.cid = heir.get(b.cid) ?? b.cid;
    economy.restore(saved.economy.loot);
    // (a thing since taken out of the game is not put back in a box: nothing saved names an item the game has no more)
    for (const b of saved.boxes) if (Array.isArray(b.items)) b.items = b.items.filter((it: ItemInstance) => !!sanitizeItem(it));
    for (const b of saved.boxes) {
      if (b.kind === 'crate') {
        const cur = boxes.get(b.cid);
        // (one that has since become another kind of thing is filled as what it is now)
        if (cur?.crate === b.crate) Object.assign(cur!, { items: b.items, emptiedAt: b.emptiedAt });
      } else if (b.kind === 'furniture') {
        const cur = boxes.get(b.cid);
        if (cur?.kind === 'furniture') Object.assign(cur, { items: b.items, layout: b.layout ?? {} });
      } else if (b.kind === 'corpse') {
        // (a body: lying where it lay, for the time it had left, the economy's clock being kept with it)
        if (!boxes.has(b.cid) && (b.expires ?? 0) > economy.time) boxes.set(b.cid, b);
      } else if (b.kind === 'stash') {
        if (b.buried) boxes.set(b.cid, b);
        else if (!economy.loot.has(b.cid)) economy.drop(stashItem(b), b.x, b.y, b.z, b.rot).keptAt = b.touchedAt ?? Date.now();
      }
    }
    // (and what the save does not know of is filled now, not a restock's time from now: a release's new carts and racks)
    for (const b of boxes.values()) if (b.kind === 'crate' && !b.items.length && b.emptiedAt < 0) fillBox(b);
    for (const [i, open, swing] of saved.doors ?? []) doors.set(i, [open, swing]);
    economy.tick(0, []);
    log(`restored world: ${economy.loot.size} loot, ${[...boxes.values()].filter((b) => b.kind === 'stash').length} stashes`);
  } else {
    economy.populate();
    for (const b of boxes.values()) fillBox(b);
    log(`fresh world: ${economy.loot.size} loot items`);
  }
  // (whatever was kept from before the server stopped is the server's own too)
  for (const l of economy.loot.values()) issue(l.item);
  for (const b of boxes.values()) for (const it of b.items) issue(it);
}

function saveWorld() {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const data = {
      rev: WORLD_REV,
      economy: economy.serialize(),
      // (and the dead lying on the ground, not one riding in a seat: see `bodies` in keep.ts)
      // (and no claim's store, nor a base's box: they are kept with their base)
      boxes: [...boxes.values()].filter((b) => b.kind !== 'drop' && b.kind !== 'claim' && b.kind !== 'bbox' && !(b.kind === 'corpse' && (b.ride || b.zed !== undefined))),
      doors: [...doors].map(([i, [open, swing]]) => [i, open, swing]),
      bases: keepBases(),
      ...world.kept.written(),
    };
    writeFileSync(SAVE_FILE, JSON.stringify(data));
  } catch (e) {
    log('save failed:', (e as Error).message);
  }
}



setInterval(() => keeping(Date.now()), 1000);

setInterval(() => standing(Date.now()), 500);

setInterval(() => inHands(Date.now()), 250);
// (the charges stuck to bases: server/raid.ts)
setInterval(() => charges(Date.now()), 250);
// (traps: whoever has stepped on one, and which each game is told of: server/traps.ts)
setInterval(() => trapsTick(Date.now()), 120);
setInterval(() => trapSight(), 1000);
// (the way down's stops: server/sites.ts)
sitesReady();
setInterval(() => sitesTick(Date.now()), 1000);

// felled trees standing again, out of everybody's sight (server/gather.ts); bases told to whoever comes near them (server/build.ts)
setInterval(() => regrowing(), 30_000);
setInterval(() => sighting(), 2000);
// upkeep taken out of every claim's store, and the bases with none rotting (server/claims.ts). (For a test, a server
// may be told to live its upkeep faster, `UPKEEP_EVERY_S` and `UPKEEP_SPEED`, and to give a piece with no claim less
// grace, `ROT_GRACE_S`: a live server is told none of them.)
const UPKEEP_S = Number(process.env.UPKEEP_EVERY_S) || 60, UPKEEP_K = Number(process.env.UPKEEP_SPEED) || 1;
if (Number.isFinite(Number(process.env.ROT_GRACE_S)) && process.env.ROT_GRACE_S) ROT.grace = Number(process.env.ROT_GRACE_S) * 1000;
setInterval(() => upkeep(Date.now(), (UPKEEP_S / 60) * UPKEEP_K), UPKEEP_S * 1000);

/**
 * Who is not let in. BAN_KEYS and BAN_IPS in the environment (lists, commas between) are kept off for as long as
 * they are written there. And whoever the checks have put off the server CHECK.strikes times inside an hour is
 * kept off for CHECK.ban hours, by the key their game gives and (where addresses can be told apart) by address.
 * This last is forgotten when the server restarts.
 */
export const BANS = { keys: new Set(listOf(process.env.BAN_KEYS)), ips: new Set(listOf(process.env.BAN_IPS)), temp: new Map<string, { until: number; why: string; name?: string }>(), strikes: new Map<string, number[]>() };

/**
 * A server on somebody's own machine makes whoever plays on it an admin (LOCAL_ADMIN=1), so that what an admin has
 * can be tried there without the site's password: "i should have admin panel locally", 2026-10-13. Never where the
 * host is Render, and never on a server that answers to a site anywhere but this machine.
 */
export const LOCAL_ADMIN = process.env.LOCAL_ADMIN === '1' && !process.env.RENDER && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])([:/]|$)/.test(SITE_URL);

if (LOCAL_ADMIN) console.log('[admin] LOCAL_ADMIN: everybody on this server is an admin');

// ------------------------------------------------------------------ kept between restarts
//
// Everybody's character (where they stood, what they carried, how they were) and every stash, with what is in it:
// handed to the site, which keeps it in one file (api/keep.ts), and read back when the server starts. This server
// has no disk that outlasts it. What lies loose in the world is not kept: only what is in somebody's pockets or in
// a container somebody put down.
//
// It is sealed here before it leaves (with a key drawn from the secret this server shares with the site), so the
// file says nothing to anybody else: not who anybody is, and not where a stash is buried. A player is in it by a
// hash of their key and never the key.
//
// When it is written: once a server with somebody on it begins (`claim`: from then on the file says a server is
// alive that has more to say), every KEEP_EVERY while anybody has been on, and as it stops (its last word). At a
// deploy the new server is started before the old one is stopped: so a server that finds the file is not a last
// word waits a little for one before it reads, and whoever arrives meanwhile waits in the line.
//
// WIPE on the host is the name of the world: what was kept under another name is not read, and is written over.
// (Changing it is how everything is wiped, when that is wanted.)

/** this run of the server, by a name of its own */
export const BOOT = randomBytes(8).toString('hex');

/**
 * A restart, said to everybody before it happens (2026-10-12: "would be great if could have a banner overhead that
 * says server restarting, then reason"). Nobody tells a server it is about to be replaced until the moment it is
 * told to stop, so it finds out for itself: it is run from a commit (Render says which, and of what), and every
 * minute and a half it asks where that came from what the newest one is. When that is no longer its own, the one
 * that will replace it is being built: it says so to everybody on, with why, as the note that came with the new one
 * says (server/restart-note.json, written by whoever made the change). And a server told to stop says so to whoever
 * is still on, as its last word to them. (An admin can say it by hand as well: `/restart`.)
 */
export const RESTART = {
  /** why this server was started, as the note that came with it says */
  why: (() => {
    try {
      return String((JSON.parse(readFileSync(path.join(ROOT, 'server', 'restart-note.json'), 'utf8')) as { why?: unknown }).why ?? '').slice(0, 120);
    } catch {
      return '';
    }
  })(),
  /** something newer than this server has been seen to be on its way (when), and why it is coming */
  seen: 0,
  pending: null as string | null,
  /** how long the host takes to have the new one ready, about: what the count on everybody's screen starts from */
  about: Math.max(20, Number(process.env.RESTART_ABOUT_S) || 150),
};

{
  const mine = process.env.RENDER_GIT_COMMIT, slug = process.env.RENDER_GIT_REPO_SLUG, branch = process.env.RENDER_GIT_BRANCH || 'main';
  // (WATCH_URL: for a test of it. It answers with the newest commit's name, and with the note under /note/<name>.)
  const at = process.env.WATCH_URL;
  if (process.env.RESTART_WATCH !== 'off' && ((mine && slug) || at)) {
    const head = at ? `${at}/head` : `https://api.github.com/repos/${slug}/commits/${branch}`;
    const note = (sha: string) => (at ? `${at}/note/${sha}` : `https://raw.githubusercontent.com/${slug}/${sha}/server/restart-note.json`);
    // A newer commit replaces this server only if it changes a file the host builds this server from (its Build Filter,
    // the same paths as ZONA in scripts/deploy.mjs). A push of the arena or the site alone leaves it running: told
    // otherwise, everybody was shown "Server restarting" for a restart that never came (2026-10-21, the battle royale's push).
    const BUILT = ['server/', 'src/sim/', 'src/world/', 'src/net/', 'src/core/', 'package.json', 'package-lock.json', 'render.yaml'];
    let passed = '';
    const rebuilds = async (sha: string): Promise<boolean | null> => {
      if (at) return true;
      const c = await fetch(`https://api.github.com/repos/${slug}/compare/${mine}...${sha}`, { headers: { 'user-agent': 'zona-server' }, signal: AbortSignal.timeout(8000) });
      if (!c.ok) return null;
      const files = ((await c.json()) as { files?: { filename: string }[] }).files ?? [];
      return files.some((f) => BUILT.some((p) => f.filename === p || f.filename.startsWith(p)));
    };
    setInterval(async () => {
      if (RESTART.seen || stopping) return;
      try {
        const r = await fetch(head, { headers: { accept: 'application/vnd.github.sha', 'user-agent': 'zona-server' }, signal: AbortSignal.timeout(8000) });
        const sha = r.ok ? (await r.text()).trim() : '';
        if (!/^[0-9a-f]{7,64}$/.test(sha) || sha === (mine ?? process.env.WATCH_MINE) || sha === passed) return;
        // (not known yet: asked again next time; not this server's build: never asked about again)
        const rebuilt = await rebuilds(sha);
        if (rebuilt === null) return;
        if (!rebuilt) return void (passed = sha);
        RESTART.seen = Date.now();
        let why = '';
        try {
          const n = await fetch(note(sha), { signal: AbortSignal.timeout(8000) });
          if (n.ok) why = String(((await n.json()) as { why?: unknown }).why ?? '').slice(0, 120);
        } catch {
          /* no note came with it: it is said without a reason */
        }
        sayRestart(why, RESTART.about);
        // (and to whoever comes in before it happens)
        RESTART.pending = why;
        // (and everything kept is written now, while this server is certainly alive: see `keepBefore`)
        void keepBefore('a newer server is being built', 5 * 60_000);
      } catch {
        /* not answered: asked again in a while */
      }
    }, Math.max(2, Number(process.env.RESTART_WATCH_S) || 90) * 1000).unref();
  }
}

keptListed = true;

/**
 * The changelog's hearts and comments (2026-10-12: "can we add a blog/forum layout to the changelog so users can
 * heart the changelog posts, as well as leave a comment ... public comment section"). Held here, because this
 * server is always there and the site keeps next to nothing (its file store allows two thousand writes a month,
 * and the payouts live on them): they go into what is kept with everything else, at the times that is written,
 * and not once more. What a server that dies without a last word had heard since it last wrote is lost with it.
 * The rules are in src/sim/news.ts; the page is public/changelog/index.html.
 */
export const news = new News();

{
  // the entries there are to speak under: the page as this server was built with it, and then the page as the site
  // serves it (a new entry goes out with the site, and may be days ahead of this server)
  const ids = (html: string) => new Set([...html.matchAll(/<article class="entry" id="([a-z0-9][a-z0-9-]{1,47})"/g)].map((m) => m[1]));
  try {
    const own = ids(readFileSync(path.join(ROOT, 'public', 'changelog', 'index.html'), 'utf8'));
    if (own.size) news.known = own;
  } catch {
    /* no page here: whatever is asked of is taken, up to so many entries */
  }
  const look = () =>
    void fetch(`${SITE_URL}/changelog/`, { signal: AbortSignal.timeout(20_000) })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => {
        const live = ids(html);
        if (live.size) news.known = new Set([...(news.known ?? []), ...live]);
      })
      .catch(() => {});
  setTimeout(look, 15_000).unref();
  setInterval(look, 10 * 60_000).unref();
}

setInterval(() => {
  if (KEEP_EVERY_MS && KEPT.dirty && Date.now() - KEPT.savedAt >= KEEP_EVERY_MS) void keepNow(false, 'time has gone by');
}, Math.max(1000, Math.min(60_000, KEEP_EVERY_MS || 60_000))).unref();

// ------------------------------------------------------------------ loops

/**
 * How long the server's own thread kept everything waiting, over the last minute (2026-10-19, the owner: "people
 * sometimes complain of lag spike when fighting people"): the middle, the slowest hundredth and the longest wait, in
 * ms, on /healthz; a wait over 200 ms is written down as it happens, with how many were on. While the thread waits,
 * nobody's moves or shots are heard and everybody's figures stop where they were.
 */
const loopDelay = monitorEventLoopDelay({ resolution: 20 });
loopDelay.enable();
export const LOOP = { p50: 0, p99: 0, max: 0 };
/** the worst of those minutes since this server started, and how many were on: a quiet moment's figures say nothing of a busy evening's */
const WORST = { ms: 0, on: 0, at: '' };
setInterval(() => {
  const ms = (ns: number) => Math.round(ns / 1e5) / 10;
  Object.assign(LOOP, { p50: ms(loopDelay.percentile(50)), p99: ms(loopDelay.percentile(99)), max: ms(loopDelay.max) });
  loopDelay.reset();
  if (LOOP.max > WORST.ms) Object.assign(WORST, { ms: LOOP.max, on: clients.size, at: new Date().toISOString() });
  if (LOOP.max > 200) log(`[stall] the server's thread was held up ${LOOP.max} ms in the last minute (slowest hundredth ${LOOP.p99} ms), ${clients.size} on`);
}, 60_000).unref();

/** how long the players' ways to the server and back are, ms, as their games last measured them */
function pings() {
  const all = [...clients.values()].map((c) => c.ms ?? 0).filter((v) => v > 0).sort((a, b) => a - b);
  return { on: all.length, middle: all[all.length >> 1] ?? 0, longest: all[all.length - 1] ?? 0 };
}

setInterval(() => {
  if (clients.size + npcs.size < 2) return;
  // (where everybody is, each row written once: each page is sent those within its sight, server/sight.ts; the
  // vanished only to admins, who are told of everybody)
  const rows: { id: number; x: number; z: number; hidden: boolean; json: string; body: Body }[] = [];
  const now = Date.now();
  sight.tick();
  if (now - sightPruned > 5000) {
    sightPruned = now;
    sight.prune(now);
  }
  for (const c of clients.values()) {
    const p = c.pose;
    const row: Extract<S2C, { t: 'ps' }>['s'][number] = [c.id, round2(p[0]), round2(p[1]), round2(p[2]), Math.round(p[3] * 1000) / 1000, Math.round(p[4] * 1000) / 1000, p[5], c.w, c.m, c.n ?? null];
    // (the finish on the gun in their hands, said only of a plated one)
    if (c.f || c.a) row.push(c.f ?? null);
    if (c.a) row.push(c.a);
    // (how they are going, from their last two places: where the line of sight takes them to be heading)
    const tr = c.trail, a = tr && tr.length > 1 ? tr[tr.length - 2] : null, b = tr?.[tr.length - 1], dt = a && b ? Math.max(0.05, (b.t - a.t) / 1000) : 1;
    const v = (k: 0 | 2) => (a && b ? Math.max(-12, Math.min(12, (b.p[k] - a.p[k]) / dt)) : 0);
    rows.push({ id: c.id, x: p[0], z: p[2], hidden: !!c.power.hidden, json: JSON.stringify(row), body: { id: c.id, x: p[0], y: p[1], z: p[2], low: p[5] & F_PRONE ? 2 : p[5] & F_CROUCH ? 1 : 0, vx: v(0), vz: v(2), ms: c.ms } });
  }
  // (and the server's own survivors beside them, seen as a player is)
  rows.push(...npcRows());
  const shown = rows.filter((r) => !r.hidden);
  for (const c of clients.values()) {
    if (c.ws.readyState !== 1) continue;
    const admin = roleOf(c) === 'admin', me = rows.find((r) => r.id === c.id)!.body;
    const { see, out } = inSight({ id: c.id, x: c.pose[0], z: c.pose[2] }, admin ? rows : shown, (c.told ??= new Set()), new Set(partyMates(c).map((m) => m.id)), admin, SIGHT_OFF ? undefined : (r) => sight.sees(me, r.body, now));
    // (as JSON.stringify({ t: 'ps', s, out }) would write it, of rows already written)
    c.ws.send(`{"t":"ps","s":[${see.map((r) => r.json).join(',')}]${out.length ? `,"out":${JSON.stringify(out)}` : ''}}`);
  }
}, 1000 / TICK_HZ);

/**
 * The line of sight for 'ps' (server/sight.ts): the map's own walls and what hides a body (server/walls.ts), the bases
 * (server/solid.ts), and the ground, where both ends are over it (under it, in a cellar, the bunker or a cave, the
 * walls are what hide).
 */
const sight = new Sight((a, b) => groundClear(a, b) && solid.clear(a, b) && sightClear(a, b));
/** SIGHT=off: a test of something else, whose players watch each other through what is in the way */
const SIGHT_OFF = process.env.SIGHT === 'off';
let sightPruned = 0;
function groundClear(a: Vec3, b: Vec3) {
  const ground = (x: number, z: number) => world.groundAt(x, z);
  if (a[1] < ground(a[0], a[2]) - 0.5 || b[1] < ground(b[0], b[2]) - 0.5) return true;
  for (let k = 1; k < 8; k++) {
    const t = k / 8;
    if (ground(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t) > a[1] + (b[1] - a[1]) * t + 0.2) return false;
  }
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const v of [...vehicles.values()]) {
    if (leftAlone(v, now)) continue;
    if (v.burnAt && now >= v.burnAt) blowJeep(v, v.by);
    else if (v.goneAt && now >= v.goneAt) {
      vehicles.delete(v.i);
      broadcast({ t: 'v-', i: v.i });
    } else if (!v.goneAt && (v.s[1] < JEEP.floor || !onMap(v.s[0], v.s[2])) && v.seats.every((s) => s === null)) {
      // off the edge of the world, or through the bottom of it: stood back where it started
      const p = PARKS[v.home];
      v.s = restState(p.x, p.y, p.z, p.yaw);
      v.sim = null;
      tellSeats(v, true);
    } else if (!v.goneAt && !v.burnAt && carsGas && gasEdge(carsGas, v.s[0], v.s[2]) < 0 && v.seats.every((s) => s === null)) {
      // Left under the gas (see JEEP.gas): once it has stood there empty long enough with nobody near, it is stood
      // back where it first stood, as a new one is. (Anybody near, or in it, and the count starts again.)
      const near = [...clients.values()].some((c) => c.alive && Math.hypot(c.pose[0] - v.s[0], c.pose[2] - v.s[2]) < JEEP.gas.clear);
      if (near) v.leftAt = 0;
      else if (!v.leftAt) v.leftAt = now;
      else if (now - v.leftAt > JEEP.gas.after * 1000) {
        const p = PARKS[v.home];
        // (not onto anybody, nor onto another car: it waits until its place is free)
        if (![...clients.values()].some((c) => c.alive && Math.hypot(c.pose[0] - p.x, c.pose[2] - p.z) < JEEP.respawnClear) && ![...vehicles.values()].some((o) => o !== v && Math.hypot(o.s[0] - p.x, o.s[2] - p.z) < 8)) {
          vehicles.delete(v.i);
          broadcast({ t: 'v-', i: v.i });
          broadcast({ t: 'v+', v: vehInfo(standJeep(v.home)) });
        }
      }
    } else if (v.sim !== null && v.seats[0] !== v.sim && now - v.heard > 6000 && !clients.get(v.sim)?.seatHeld) {
      // the game that was letting it roll to a stop has gone quiet (a wreck it was letting fall: set down under it)
      v.sim = null;
      v.s = v.falling ? restState(v.s[0], world.standAt(v.s[0], v.s[1], v.s[2]), v.s[2], 0) : [v.s[0], v.s[1], v.s[2], v.s[3], v.s[4], v.s[5], v.s[6], 0, 0, 0, 0, 0];
      v.falling = false;
      tellSeats(v, true);
    }
  }
  // the infected: new ones where nobody is looking, the dead cleared away, and whose game moves each
  // (the bunker's are not put back while its door stands open; by its own mark, as the caves' homes are no open ground either)
  // (whoever has fought their way down has the place cleared for as long as they hold it, however they came: Levels 2 and 3 are come to by the train and the stair, with the blast door shut)
  const below = [...clients.values()].some((c) => c.alive && !away(c) && !c.power.hidden && inBunker(world.bunker, c.pose[0], c.pose[1] + 1, c.pose[2], 2.5));
  const turn = horde.tick(now,[...clients.values()].filter((c) => c.alive && !away(c) && !c.power.hidden).map((c) => ({ id: c.id, x: c.pose[0], z: c.pose[2] })), (home) => !!home.bunker && (bunkerDoor.open || below));
  for (const i of turn.gone) {
    broadcast({ t: 'i-', i });
    // (and what is left in its body goes with it; with somebody in it, when they are done, as a player's body does)
    const cid = zedUid(i);
    if (boxes.has(cid) && !locks.has(cid)) {
      boxes.delete(cid);
      broadcast({ t: 'corpse-', uid: cid });
    }
  }
  for (const b of turn.added) broadcast({ t: 'i+', b: { i: b.i, s: b.s, hp: b.hp, own: b.own, h: b.h, ...(b.w ? { w: b.w } : {}) } });
  for (const [i, to] of turn.owned) broadcast({ t: 'iown', i, to });
  // the bunker's door: open while anybody is in there or in its doorway (a body left asleep in it too), shut a minute
  // after the last of them is gone
  if (bunkerDoor.open) {
    if ([...clients.values()].some((c) => c.alive && inBunker(world.bunker, c.pose[0], c.pose[1] + 1, c.pose[2], 2.5))) bunkerDoor.emptyAt = now;
    else if (now - bunkerDoor.emptyAt > BUNKER_SHUT_MS) {
      bunkerDoor.open = false;
      broadcast({ t: 'bunker', open: false });
    }
    shutIn.clear();
  } else if (world.bunker) {
    // Shut, and somebody in there all the same: in by a gap, or through as it slid to. Nobody is left shut in, and
    // nobody is in without the card: set on the ground before its house (the owner, 2026-10-19: "bunker is not
    // suppsed to close with a player inside the bunker ... we dont want this loation being exploitable"). Two seconds
    // first: whoever is pressed against it as it shuts is not counted in.
    const [ox, , oz] = bunkerOutside(world.bunker);
    for (const c of clients.values()) {
      const [cr, cf] = bunkerLocal(world.bunker, c.pose[0], c.pose[1], c.pose[2]);
      if (!c.alive || !inBunker(world.bunker, c.pose[0], c.pose[1] + 1, c.pose[2], -0.4) || levelAt(c.pose[1] + 1 - world.bunker.y) > 1 || inCellar(cr, cf)) {
        shutIn.delete(c.id);
        continue;
      }
      const since = shutIn.get(c.id) ?? now;
      shutIn.set(c.id, since);
      if (now - since < 2000) continue;
      shutIn.delete(c.id);
      place(c, ox, world.coverAt(ox, oz), oz, c);
      sys(c, "Bunker 17's door is shut: you are set outside it.");
      log(`[bunker] ${c.name} was in it with its door shut: set outside`);
    }
  }
  // the dead who rode a helicopter down, laid beside it once it is down
  settleRiders();
  // a new one for each that burned, once its time has come and nobody is standing on the spot
  for (const [home, at] of jeepsDue) {
    const p = PARKS[home], pad = p.k === HELI.kind;
    // (A helicopter's pad: none while one of its own is still about anywhere, an admin's on its books among them, and
    // none until the pad has stood clear a while, not the moment whatever stood on it is flown off. See HELI.respawn.)
    if (pad && [...vehicles.values()].some((v) => v.home === home && !v.goneAt)) {
      jeepsDue.delete(home);
      continue;
    }
    const taken = [...clients.values()].some((c) => c.alive && Math.hypot(c.pose[0] - p.x, c.pose[2] - p.z) < JEEP.respawnClear) || [...vehicles.values()].some((v) => Math.hypot(v.s[0] - p.x, v.s[2] - p.z) < 8);
    if (pad && taken) jeepsDue.set(home, Math.max(at, now + HELI_HOLD_MS));
    if (now < at || taken) continue;
    jeepsDue.delete(home);
    broadcast({ t: 'v+', v: vehInfo(standJeep(home)) });
  }
  // and the west's places, whose cars are driven off by the first who come by (JEEP.refill, server/west-cars.ts)
  const cars = [...vehicles.values()].filter((v) => !v.goneAt);
  const near = (p: { x: number; z: number }) => [...clients.values()].some((c) => c.alive && Math.hypot(c.pose[0] - p.x, c.pose[2] - p.z) < JEEP.respawnClear);
  for (const home of westDue(cars, PARKS, WEST_FROM, now, emptySince, (h) => jeepsDue.has(h), near)) {
    const p = PARKS[home];
    broadcast({ t: 'v+', v: vehInfo(standJeep(home)) });
    log(`a new car at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}, the west's place ${home - WEST_FROM}: its own was driven off`);
  }
}, 1000);

setInterval(() => {
  const p: [number, number, number][] = [];
  for (const c of clients.values()) {
    if (c.alive && takenTag(c)) p.push([c.id, Math.round(c.pose[0]), Math.round(c.pose[2])]);
  }
  if (p.length) broadcast({ t: 'tags', p });
}, TAG_PING_MS);

let lastEcon = Date.now();

setInterval(() => {
  const now = Date.now();
  const dt = (now - lastEcon) / 1000;
  lastEcon = now;
  const alive = [...clients.values()].filter((c) => c.alive).map((c) => ({ x: c.pose[0], z: c.pose[2] }));
  economy.tick(dt, alive);
  for (const b of [...boxes.values()]) {
    if (b.kind === 'crate') {
      // (Emptied, it is filled again five minutes on. Gone through and not emptied, a quarter of an hour after
      // anybody last had a hand in it: until 2026-10-13 it was filled only when wholly empty, and one tin left
      // in a weapons case kept that case from ever being filled again.)
      const quiet = !locks.has(b.cid) && !alive.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 60);
      if (b.items.length) {
        b.emptiedAt = -1;
        // (Not over anything that was put into it: a crate has always been somewhere to leave a thing, and a
        // refill takes the place of all that is in it.)
        const own = b.filled, leftOnly = !!own && b.items.every((it) => own.includes(it.uid));
        if (b.pickedAt !== undefined && economy.time - b.pickedAt > CRATE_RESTOCK * 3 && quiet && leftOnly) fillBox(b);
      } else if (b.emptiedAt < 0) b.emptiedAt = economy.time;
      else if (economy.time - b.emptiedAt > (CRATE_SPECS[b.crate ?? '']?.again ?? CRATE_RESTOCK) && quiet) fillBox(b);
    } else if (b.kind === 'corpse' && economy.time > (b.expires ?? 0) && !locks.has(b.cid)) {
      boxes.delete(b.cid);
      broadcast({ t: 'corpse-', uid: b.cid });
    }
  }
  tickDrops(alive.length > 0);
  // a new drum where one went up, once its time has come and nobody is standing on the spot
  for (const [i, at] of barrelsGone) {
    const b = world.barrels[i];
    if (now < at || alive.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < BARREL.clear)) continue;
    barrelsGone.delete(i);
    broadcast({ t: 'barrel+', i });
  }
  kickIdle(now);
  // a line that is not moving still hears from us: a connection that says nothing for long is cut off on the way
  if (queue.length && Date.now() - queueToldAt > 20_000) tellQueue();
  for (const [k, r] of records) if (now - r.leftAt > RECORD_LIFETIME) records.delete(k);
}, 5000);

setInterval(saveWorld, 60_000);

setTimeout(nudge, 30_000).unref();

setInterval(() => clients.size && nudge(), 10 * 60_000).unref();

// ------------------------------------------------------------------ http + ws

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
  '.wasm': 'application/wasm', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain',
};

const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.svg']);

const gz = new Map<string, { at: number; body: Buffer }>();

// The owner's own copy keeps the notes they pin with F9 itself, so that one page is up while they play and not the dev page
// as well ("just maintain 1", 2026-12-28). By LOCAL_ADMIN alone, which no server that players reach can have.
const desk: string = '../scripts/pin-desk.mjs';
let pinned: ((q: http.IncomingMessage, s: http.ServerResponse) => boolean) | null = null;
if (LOCAL_ADMIN) void import(desk).then((m) => (pinned = m.pinDesk('progress/pins', ['https://www.zonapvp.fun'])));

const server = http.createServer((req, res) => {
  // (an address that cannot be read is a bad request, not the end of the server)
  try {
    if (pinned?.(req, res)) return;
    serve(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(400, { 'content-type': 'text/plain' });
    res.end('bad request');
  }
});

/**
 * The changelog's hearts and comments, over plain requests from the page (which is on another host: anybody may
 * ask). What is sent is read as text and may not be long. Who is asking is told by where they ask from, and by the
 * mark their browser gives.
 */
function newsHttp(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  const say = (code: number, body: unknown) => {
    res.writeHead(code, head);
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...head, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' });
    return void res.end();
  }
  if (req.method === 'GET' && url.pathname === '/news') return say(200, { ok: true, entries: news.view(url.searchParams.get('by') ?? undefined) });
  if (req.method !== 'POST') return say(405, { ok: false, why: 'Not that way.' });
  const address = addressOf(req);
  // (the picture of a note pinned with F9, sent after its words: server/notes.ts)
  if (url.pathname === '/feedback/pic') {
    const got: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      size += d.length;
      if (size > FEEDBACK.pic) req.destroy();
      else got.push(d);
    });
    req.on('end', () => {
      const ok = notes.take(url.searchParams.get('id') ?? '', Buffer.concat(got));
      if (ok) KEPT.dirty = true;
      say(ok ? 200 : 400, { ok });
    });
    return void req.on('error', () => {});
  }
  let raw = '', over = false;
  req.setEncoding('utf8');
  req.on('data', (d: string) => {
    raw += d;
    if (raw.length > 8192 && !over) {
      over = true;
      say(413, { ok: false, why: 'Too long.' });
      req.destroy();
    }
  });
  req.on('end', () => {
    if (over) return;
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(raw) as Record<string, unknown>;
      if (!m || typeof m !== 'object') throw new Error('not a thing');
    } catch {
      return say(400, { ok: false, why: 'Not understood.' });
    }
    const now = Date.now();
    if (url.pathname === '/feedback') {
      const got = feedback.take(m, address, now, LOCAL_ADMIN ? 1000 : undefined);
      if (!got.ok) return say(200, got);
      const s = got.said, words = `#${s.n} ${s.from}, "${s.kind}": ${s.text}`;
      KEPT.dirty = true;
      log(`[feedback] ${words}`);
      for (const o of clients.values()) if (roleOf(o) === 'admin') sys(o, 'Feedback has come in:', words);
      return say(200, { ok: true, ...(s.pin ? { pic: notes.ticket(s, now) } : {}) });
    }
    const r =
      url.pathname === '/news/heart' ? news.heart(m.entry, m.by, address, now)
      : url.pathname === '/news/comment' ? news.say(m.entry, m.by, address, m.name, m.text, now)
      : url.pathname === '/news/remove' ? { ok: typeof m.id === 'number' && typeof m.by === 'string' && news.remove(m.id, m.by) }
      : null;
    if (!r) return say(404, { ok: false, why: 'No such thing.' });
    if (r.ok) {
      // (it goes into what is kept the next time that is written: nothing is written for it now)
      KEPT.dirty = true;
      if ('comment' in r) log(`[news] #${r.comment.id} under ${String(m.entry)} by ${r.comment.name}: ${r.comment.text}`);
    }
    say(200, r);
  });
  req.on('error', () => {});
}

function serve(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  // (and the same at /status: EasyPrivacy, a list Brave's Shields and uBlock Origin block by, has `||onrender.com/health`,
  // and every /healthz the game asked for from them was refused, its way in with it: the owner, 2026-10-18, "people
  // cant use our game on" Brave)
  if (url.pathname === '/healthz' || url.pathname === '/status') {
    // readable from a client hosted somewhere else (e.g. Vercel) for the start-screen player count
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    // (places: how many different addresses the players come from. One, with several players on, means the host is not passing addresses through.)
    res.end(JSON.stringify({ ok: true, boot: BOOT, protocol: PROTOCOL, why: RESTART.why, kept: KEPT.how, stashGuard: STASH_GUARD, translate: chatTranslator.state, bases: { looked: REHOMED.looked, moved: REHOMED.now?.length ?? 0, stuck: REHOMED.stuck }, saved: KEPT.last, players: [...clients.values()].filter((c) => !c.asleep).length, asleep: [...clients.values()].filter((c) => c.asleep).length, max: MAX_PLAYERS, today: seen.today(), week: roster.played(7).players, month: roster.played(30).players, came: came.last(7), queue: queue.length, uptime: Math.round(process.uptime()), checks: CHECKS, flagged, keptOff: BANS.temp.size, loot: economy.loot.size, places: new Set([...clients.values()].map((c) => c.ip)).size, unspoken: [...clients.values()].filter((c) => !c.spoke && !c.asleep).length, turned: TURNED, captcha: CAPTCHA_ON, ...(CAPTCHA_ON ? { captchaKey: CAPTCHA.site, captchaSays: SLIPS } : {}), lootPrint: LOOT_PRINT, lootOdd: LOOT_ODD.games, loop: LOOP, worst: WORST, ping: pings(), walls: WALLS.on ? `${WALLS.pieces} pieces, ${WALLS.mb} MB` : WALLS.why, botcheck: BOTCHECK.on, ...(BOTCHECK.on ? { ranges: RANGES } : {}) }));
    return;
  }
  // (how far a visitor has got, said by their page: server/came.ts)
  if (url.pathname === '/came') {
    came.mark(addressOf(req), url.searchParams.get('step') ?? '', Number(url.searchParams.get('secs')) || 0);
    res.writeHead(204, { 'cache-control': 'no-store' });
    res.end();
    return;
  }
  // whoever is about to deploy says so here first, and everything kept is written (see `deploying`)
  if (url.pathname === '/deploying') return void deploying(url, res);
  // the changelog page asks here for its hearts and comments, and gives them (see `news`)
  if (url.pathname === '/news' || url.pathname.startsWith('/news/') || url.pathname === '/feedback' || url.pathname === '/feedback/pic') return void newsHttp(req, res, url);
  // the website's function asks here what it has just been asked to do with the lists of admins and bans (see siteAdmin)
  if (url.pathname.startsWith('/adminop/')) {
    // (once, and only for a number this server made up a moment ago)
    const n = url.pathname.split('/')[2] ?? '';
    const body = ADMIN.ops.get(n);
    ADMIN.ops.delete(n);
    res.writeHead(body ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body ?? { error: 'unknown' }));
    return;
  }
  // the website's function asks here whether a cash-in it was told about is real
  if (url.pathname.startsWith('/cashins')) {
    // (one at a time, by its id, which only the site is told: the list is not given out)
    const id = url.pathname.split('/')[2];
    const body = id ? cashins.find((e) => e.id === id) : undefined;
    res.writeHead(body ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body ?? { error: 'unknown' }));
    return;
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  let file = path.join(DIST, path.normalize(rel));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    if (path.extname(rel)) {
      res.writeHead(404).end('not found');
      return;
    }
    file = path.join(DIST, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(503, { 'content-type': 'text/plain' }).end('Client not built. Run "npm run build".');
      return;
    }
  }
  const ext = path.extname(file);
  const headers: Record<string, string> = {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    // asset lists are always re-checked; everything else under /assets is either content-hashed
    // (the built script) or requested with a version in the URL, so it can be kept for good
    'cache-control': rel.startsWith('/assets/') && ext !== '.json' ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  if (COMPRESS.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
    // (kept by when the file was written: a page kept zipped from the build before asked for scripts that were gone, and
    // the game stood at "initialising" for good, 2026-12-27)
    const at = statSync(file).mtimeMs, kept = gz.get(file), body = kept?.at === at ? kept.body : zlib.gzipSync(readFileSync(file), { level: 6 });
    if (kept?.at !== at) gz.set(file, { at, body });
    headers['content-encoding'] = 'gzip';
    headers.vary = 'accept-encoding';
    res.writeHead(200, headers).end(body);
    return;
  }
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
}

/**
 * Whose page a connection is asked for from. A browser says, of every such connection, which page asked for it;
 * a program written to open connections by the dozen mostly says nothing, or something else. It can be made to
 * say anything, so this stops only what has not bothered: which, 2026-10-12, was worth stopping. Asked on the
 * host (Render) or wherever ORIGINS is set (hosts, comma between; "off" for never); a development machine and
 * the tests are let alone.
 */
const ORIGINS = (() => {
  const set = process.env.ORIGINS ?? '';
  if (set === 'off' || (!set && !process.env.RENDER)) return null;
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  const add = (u: string) => {
    try {
      const h = new URL(u.includes('://') ? u : `https://${u}`).hostname.toLowerCase();
      hosts.add(h);
      // (with and without the three letters before it)
      hosts.add(h.startsWith('www.') ? h.slice(4) : `www.${h}`);
    } catch {
      /* not an address */
    }
  };
  add(SITE_URL);
  // (and the game's own name, whatever the site is set to be here)
  add('https://www.zonapvp.fun');
  if (process.env.RENDER_EXTERNAL_URL) add(process.env.RENDER_EXTERNAL_URL);
  if (process.env.OTHER_URL) add(process.env.OTHER_URL);
  for (const h of set.split(',').map((x) => x.trim()).filter(Boolean)) add(h);
  return hosts;
})();

function fromOurPage(req: http.IncomingMessage): boolean {
  if (!ORIGINS) return true;
  const said = String(req.headers.origin ?? '');
  let host = '';
  try {
    host = new URL(said).hostname.toLowerCase();
  } catch {
    return false;
  }
  // (the site's own trial copies, before they are the site)
  return ORIGINS.has(host) || /^dayz-web-slice[\w-]*\.vercel\.app$/.test(host);
}

// (512 KB: a player's fullest load and an admin's full hold in one message, since the stash crate grew to ten by fifteen on 2026-10-18; see test/inventory.test.ts)
const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

server.on('upgrade', (req, socket, head) => {
  let wanted = '';
  try {
    wanted = new URL(req.url ?? '/', 'http://x').pathname;
  } catch {
    /* not an address at all */
  }
  if (wanted !== '/ws') {
    socket.destroy();
    return;
  }
  if (!fromOurPage(req)) {
    TURNED.origin++;
    if (TURNED.origin < 20 || TURNED.origin % 100 === 0) log(`a connection asked for from ${String(req.headers.origin ?? 'no page at all').slice(0, 80)} is not taken (${TURNED.origin} so far)`);
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws, req: http.IncomingMessage) => {
  ipOf.set(ws, addressOf(req));
  let c: Client | null = null;
  let waiting = false;
  /** Cloudflare is being asked whether the slip this connection gave is good */
  let asking = false;
  /** on the bot check's course, and not yet anybody in the world: the judge of this go, when it was dealt, which go it is */
  let range: { judge: CourseJudge; began: number; go: number; hello: Extract<C2S, { t: 'hello' }>; said: number; saidAt: number; dealtAt: number; begun: boolean } | null = null;
  /** what this connection's browser has said of itself on the range */
  let browser: { wd: boolean; gl: string } | null = null;
  /** and how it names itself and what it draws with, for the range's lines in the log: a wave of programs says the same */
  const ua = String(req.headers['user-agent'] ?? ''), agent = agentOf(ua);
  const drawsWith = () => (browser ? `draws with "${browser.gl.replace(/[^\w ().,:/+-]/g, '').slice(0, 90)}"` : 'said nothing of what it draws with');
  /** into the world, or into the line for it */
  /** @param ranged they have this moment passed the bot check's range: see CHECK.fresh */
  const letIn = (h: Extract<C2S, { t: 'hello' }>, ranged = false) => {
    const fresh = (client: Client | null) => {
      if (client && ranged) client.check.ranged = Date.now() + CHECK.fresh;
      return client;
    };
    if (mustWait(h)) {
      waiting = !!enqueue(ws, h, (client) => {
        waiting = false;
        c = fresh(client);
      });
    } else c = fresh(join(ws, h));
  };
  let ranging: ReturnType<typeof setInterval> | null = null;
  /** the figures in the player's sight, told to their game twenty times a second (src/sim/course.ts: the game is shown nothing else of them) */
  let sighting: ReturnType<typeof setInterval> | null = null;
  const offRange = () => {
    if (ranging) clearInterval(ranging);
    if (sighting) clearInterval(sighting);
    ranging = sighting = null;
    if (range) RANGES.on--;
    range = null;
  };
  const hello = setTimeout(() => !c && !waiting && !asking && !range && ws.close(), 8000);
  ws.on('message', (data, isBinary) => {
    // (what is not words is speech: see `voice`)
    if (isBinary) {
      if (c) voice(c, Buffer.isBuffer(data) ? data : Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data as ArrayBuffer)]));
      return;
    }
    let m: C2S;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (!c && range) {
      // (on the range: what the game says of where it stands and what it fires, and nothing else)
      const now = Date.now(), r = range;
      if (now - r.saidAt > 1000) {
        r.saidAt = now;
        r.said = 0;
      }
      if (++r.said > 90) return;
      const at = now - r.began;
      if (m.t === 'renv') browser = { wd: m.wd === true, gl: String(m.gl ?? '').slice(0, 160) };
      // (The game has built the range and stood the figures on it: the go's clock starts here, and not when it
      // was dealt. A slow machine is a dozen seconds at that, which were coming off its forty; a phone fetching the
      // figures over its own connection, more. Said once, and only in the first minute (RANGE_BUILD): nobody is
      // given a go that never ends. Until 2026-10-14 it was a quarter of a minute, and a phone that took longer was
      // judged from when the range was dealt: everything it said was "long before now", and its go was over before
      // it had fired.)
      else if (m.t === 'rgo') {
        if (m.g === r.go && !r.begun && now - r.dealtAt < RANGE_BUILD) {
          r.begun = true;
          r.began = now;
          r.judge = new CourseJudge(r.judge.course, BOTCHECK.sig, RULES);
        }
      }
      // (of the go before this one, and late: nothing to this one)
      else if ((m.t === 'r' || m.t === 'rs') && m.g !== r.go) return;
      else if (m.t === 'r' && Array.isArray(m.p) && m.p.length === 5) r.judge.seen(Number(m.n), Number(m.p[0]), Number(m.p[1]), Number(m.p[2]), Number(m.p[3]), Number(m.p[4]), at);
      else if (m.t === 'rs' && Array.isArray(m.o) && Array.isArray(m.d) && m.o.length === 3 && m.d.length === 3) {
        const warned = r.judge.civWarned, i = r.judge.shot(Number(m.n), m.o.map(Number), m.d.map(Number), at);
        if (!warned && r.judge.civWarned) log(`[botcheck] ${cleanName(r.hello.name)}: shot hostage once, warned (go ${r.go} of ${BOTCHECK.goes})`);
        if (process.env.RANGE_DEBUG) log(`[range] shot at ${m.n} (server ${at}) from ${m.o.map((v: number) => Number(v).toFixed(2)).join(',')} along ${m.d.map((v: number) => Number(v).toFixed(3)).join(',')}: ${i >= 0 ? `figure ${i} down` : r.judge.why || 'landed on nothing'}`);
        if (i >= 0) ws.send(JSON.stringify({ t: 'rhit', i } satisfies S2C));
        if (r.judge.passed && BOTCHECK.env && (!browser || browser.wd || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(browser.gl) || spoofedRenderer(browser.gl) || fakeGl(browser.gl))) {
          TURNED.range++;
          const spoofed = !!browser && !browser.wd && (spoofedRenderer(browser.gl) || fakeGl(browser.gl));
          log(`${cleanName(r.hello.name)} shot the course, in a browser that ${!browser ? 'said nothing of itself' : browser.wd ? 'a program is driving' : `draws with "${browser.gl}"${spoofed ? ', a Windows card named without its id' : ''}`}: turned away`);
          turnedAway(cleanName(r.hello.name), keyOf(r.hello), ipOf.get(ws) ?? '', deviceOf.get(ws) ?? '', `shot the course in a browser that ${!browser ? 'said nothing of itself' : browser.wd ? 'a program is driving' : spoofed ? 'names a card without its id' : 'draws with no card'}`);
          offRange();
          ws.send(JSON.stringify({ t: 'kick', reason: 'The bot check was not passed: this browser is being driven by a program, has no graphics card to draw with, or names one that is not there.' } satisfies S2C));
          ws.close();
          return;
        }
        if (r.judge.passed) {
          const h = r.hello, key = keyOf(h);
          log(`${cleanName(h.name)} passed the bot check in ${(at / 1000).toFixed(0)} s (go ${r.go}): ${r.judge.report} [${agent}, ${drawsWith()}]`);
          RANGES.passed++;
          offRange();
          if (key && BOTCHECK.ms) shooters.set(shooterOf(key, ipOf.get(ws) ?? '', passDevice(deviceOf.get(ws) ?? '', h.gl ?? browser?.gl), cleanName(h.name)), now + BOTCHECK.ms);
          if (shooters.size > 20000) for (const [k, until] of shooters) if (until < now) shooters.delete(k);
          ws.send(JSON.stringify({ t: 'rpass' } satisfies S2C));
          letIn(h, true);
        }
      }
      return;
    }
    if (!c) {
      if (m.t !== 'hello' || waiting) return;
      if (m.v === PROTOCOL && flooding(ipOf.get(ws) ?? '')) {
        TURNED.flood++;
        ws.send(JSON.stringify({ t: 'kick', reason: 'Too many tries from your connection in a minute. Wait a little and press Play again.' } satisfies S2C));
        ws.close();
        return;
      }
      // (a browser that names itself as the bots of 2026-10-12 and 2026-10-15 named theirs: told plainly, for the
      // person on a year-old Chrome it may be, and not let in. REFUSE_AGENTS in gate.ts.)
      const old = m.v === PROTOCOL ? refusedAgent(ua) : '';
      if (old) {
        TURNED.agent++;
        log(`${cleanName(m.name)} is not let in: an out-of-date browser (${agent}, matched "${old}")`);
        turnedAway(cleanName(m.name), keyOf(m), ipOf.get(ws) ?? '', cleanDevice(m.fp), `an out-of-date browser (${agent})`);
        ws.send(JSON.stringify({ t: 'kick', reason: 'Your browser is out of date. Update Chrome (Menu, Help, About Google Chrome) or play in another browser, then press Play again.' } satisfies S2C));
        ws.close();
        return;
      }
      // (and a name of the bots' kind: botName in gate.ts)
      if (m.v === PROTOCOL && botName(cleanName(m.name))) {
        TURNED.name++;
        log(`${cleanName(m.name)} is not let in: a name of the bots' kind (${agent})`);
        turnedAway(cleanName(m.name), keyOf(m), ipOf.get(ws) ?? '', cleanDevice(m.fp), "a name of the bots' kind");
        ws.send(JSON.stringify({ t: 'kick', reason: 'Pick another name: names with five numbers or more in a row are not let in.' } satisfies S2C));
        ws.close();
        return;
      }
      // (and a graphics name no browser of its own gives: fakeGl in botrules.ts. Those bots named theirs "NVIDIA GeForce
      // RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0", where every real player's on Windows was "ANGLE (NVIDIA, ..., D3D11)")
      const gl = String(m.gl ?? '').slice(0, 160);
      if (m.v === PROTOCOL && fakeGl(gl)) {
        TURNED.range++;
        log(`${cleanName(m.name)} is not let in: a graphics name no browser gives, "${gl.replace(/[^\w ().,:/+-]/g, '').slice(0, 90)}" (${agent})`);
        turnedAway(cleanName(m.name), keyOf(m), ipOf.get(ws) ?? '', cleanDevice(m.fp), 'a graphics name no browser gives');
        ws.send(JSON.stringify({ t: 'kick', reason: 'This browser could not be let in. Play in an up-to-date Chrome, Edge or Firefox of your own, then press Play again.' } satisfies S2C));
        ws.close();
        return;
      }
      sigOfWs.set(ws, sigOf(ua, String(req.headers['accept-language'] ?? '').slice(0, 80), gl));
      // (a game that numbers the places for things otherwise than this server lays what it is told of on the wrong
      // shelves: written down, the first few since this server started, and counted on /healthz)
      if (m.v === PROTOCOL && typeof m.lp === 'string' && m.lp !== LOOT_PRINT && ++LOOT_ODD.games <= 5) log(`[loot] ${cleanName(m.name)}'s game numbers the places for things otherwise: print ${m.lp.slice(0, 24)}, this server's ${LOOT_PRINT} (${agent})`);
      const ip = ipOf.get(ws) ?? '', key = keyOf(m), fp = cleanDevice(m.fp);
      // (The device the game runs on, said with hello (src/net/device.ts). Not said, where it is needed: the game
      // is not ours, or is one from before protocol 44, and is told what such a game is told. Said: the rules of
      // the device (server/device.ts) are asked here, before anything of the course is spent on it.)
      if (m.v === PROTOCOL && DEVICE.need && !fp) {
        TURNED.device++;
        log(`${cleanName(m.name)} is not let in: their game said nothing of the device it runs on (${agent})`);
        ws.send(JSON.stringify({ t: 'kick', reason: 'This game was updated. Reload the page.', v: PROTOCOL } satisfies S2C));
        ws.close();
        return;
      }
      if (fp) {
        deviceOf.set(ws, fp);
        const told = m.v === PROTOCOL ? deviceRules(key || 'nobody', ip, fp, cleanName(m.name)) : null;
        if (told) {
          ws.send(JSON.stringify({ t: 'kick', reason: told } satisfies S2C));
          ws.close();
          return;
        }
      }
      // (Shown to be a person's browser, or not asked: now the range, for whoever has not lately passed it.
      // Not for somebody who is to be turned away whatever they shoot: they are told so at once, by `join`.)
      const enter = (h: Extract<C2S, { t: 'hello' }>) => {
        if (h.v !== PROTOCOL || knownShooter(key, ip, passDevice(fp, h.gl), cleanName(h.name)) || comingBack(key, fp) || bannedFor(key || 'nobody', ip, fp, sigOfWs.get(ws)) || addressFull(key, ip)) return void letIn(h);
        const deal = (go: number) => {
          // (the server's own dice, from the system's: the game sees the yard's turn, and nothing it could work the
          // figures' walks out from)
          const bytes = randomBytes(4096);
          let k = 0;
          const course = dealCourse(() => (k + 4 > bytes.length ? Math.random() : bytes.readUInt32LE((k += 4) - 4) / 4294967296), true);
          if (range) RANGES.on--;
          range = { judge: new CourseJudge(course, BOTCHECK.sig, RULES), began: Date.now(), go, hello: h, said: 0, saidAt: 0, dealtAt: Date.now(), begun: false };
          RANGES.on++;
          RANGES.dealt++;
          ws.send(JSON.stringify({ t: 'range', turn: course.turn, go, need: course.need, secs: course.secs, lay: { flip: course.flip, shift: course.shift, mover: course.mover, civ: course.civ ? CIV : -1 } } satisfies S2C));
          if (process.env.RANGE_DEBUG) log(`[range] dealt go ${go}, turned ${course.turn.toFixed(2)}`);
        };
        deal(1);
        sighting = setInterval(() => {
          const r = range;
          if (!r || !r.begun || ws.readyState !== 1) return;
          const f = r.judge.reveal(Date.now() - r.began);
          if (f.length) ws.send(JSON.stringify({ t: 'rfig', f } satisfies S2C));
        }, 50);
        ranging = setInterval(() => {
          const r = range;
          if (!r || ws.readyState !== 1) return void offRange();
          // (a go's half minute is counted from when it begins: while the range is still being built, the minute it is allowed)
          if (!r.begun && Date.now() - r.dealtAt < RANGE_BUILD) return;
          if (!r.judge.failed(Date.now() - r.began)) return;
          RANGES.failed++;
          log(`[botcheck] ${cleanName(h.name)}: ${r.judge.failure} (go ${r.go} of ${BOTCHECK.goes}): ${r.judge.report} [${agent}, ${drawsWith()}]`);
          if (r.go >= BOTCHECK.goes) {
            TURNED.range++;
            log(`[botcheck] ${cleanName(h.name)}: did not pass in ${BOTCHECK.goes} goes, the last ${r.judge.failure}: turned away`);
            turnedAway(cleanName(h.name), key, ip, fp, `did not pass the bot check in ${BOTCHECK.goes} goes (the last: ${r.judge.report})`);
            offRange();
            ws.send(JSON.stringify({ t: 'kick', reason: 'The bot check was not passed. Press Deploy to try again.' } satisfies S2C));
            ws.close();
            return;
          }
          deal(r.go + 1);
        }, 500);
      };
      if (m.v !== PROTOCOL || knownPerson(key, ip) || comingBack(key, fp)) return void enter(m);
      // (not known for a person: the slip, or the asking for one)
      const again = (reason: string) => {
        TURNED.captcha++;
        ws.send(JSON.stringify({ t: 'kick', reason, captcha: CAPTCHA.site } satisfies S2C));
        ws.close();
      };
      const slip = typeof m.proof === 'string' ? m.proof.slice(0, 4096) : '';
      if (!slip) return void again('One check that you are a person, and you are in.');
      if (asking) return;
      asking = true;
      void goodSlip(slip, ip).then((good) => {
        asking = false;
        if (ws.readyState !== 1 || c) return;
        if (good === false) return void again('The check that you are a person did not pass. Press Play to try again.');
        if (good === null) {
          log(`the check that ${cleanName(m.name)} is a person could not be asked of Cloudflare: turned away`);
          return void again('The check that you are a person could not be confirmed just now. Press Play to try again in a moment.');
        }
        if (key && CAPTCHA.ms) persons.set(personOf(key, ip), Date.now() + CAPTCHA.ms);
        if (persons.size > 20000) for (const [k, until] of persons) if (until < Date.now()) persons.delete(k);
        enter(m);
      });
      return;
    }
    // crude flood guard: nobody legitimately sends more than ~80 messages a second
    const now = Date.now();
    if (now - c.msgWindow > 1000) {
      c.msgWindow = now;
      c.msgCount = 0;
    }
    if (++c.msgCount > 120) return;
    try {
      handle(c, m);
    } catch (e) {
      log('bad message from', c.name, m.t, (e as Error).message);
    }
  });
  ws.on('close', (code, reason) => {
    clearTimeout(hello);
    offRange();
    if (waiting) leaveQueue(ws);
    // (how it ended, written down: the random drops of 2026-10-16 left nothing to say why. 1006 is the connection
    // lost with no word, 1001 the page going away, 1000 a close asked for)
    if (c) gone(c, `${code}${reason?.length ? ` ${String(reason).slice(0, 80)}` : ''}`);
  });
  ws.on('error', () => ws.close());
});

loadWorld();

// (Not before the walls are in: reading them stops everything else for seconds, seventeen on a busy machine, and whoever
// came in the moment the port was open waited through it with nothing answered. 2026-12-27)
void wallsIn.then(() => server.listen(PORT, () => {
  log(RULES_NOTE);
  log(`listening on :${PORT}${existsSync(DIST) ? '' : ' (no client build found: API only)'}`);
}));

// (who may give orders here and who is kept off: read from the site, which keeps them between this server's restarts)
loadAdmin();

// (what players have bought at the store, from the site: server/perks.ts)
perks.start(perksChanged);
// (and whose own dog tag is round their neck, told to everybody as it comes and goes: server/worn.ts)
setInterval(tagsWorn, 1000).unref();
// (buried stashes, told to each player as they come near: never all of them to everybody)
setInterval(() => stashesSeen(clients.values(), boxes.values(), send), 1000).unref();
// (the animals: the server moves every one, five times a second where anybody is near: server/animals.ts)
startAnimals();
// (built fires that have stood cold their while are cleared away: src/sim/fires.ts FIRE.built)
setInterval(() => {
  for (const i of hearths.cleared(Date.now() / 1000)) broadcast({ t: 'fire-', i });
}, 10_000).unref();
setInterval(() => animalsTick(Date.now()), 200).unref();
// (the server's own armed survivors, ten times a second: server/npcs.ts)
startNpcs(animalGroundNow());
// (by the time there has really been since the last: their rows say when they moved, and a pace is distance over that)
let npcsAt = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.max(0.02, Math.min(0.25, (now - npcsAt) / 1000));
  npcsAt = now;
  npcsTick(now, dt);
}, 100).unref();

void loadKept();

let stopping = false;
/** is this server on its way out: its last word is being written, and nothing more it does is kept */
export const stoppingNow = () => stopping;

/**
 * A server that has been the one the world reaches, and now finds another answering there, has been replaced: a
 * new one is up, and the host will tell this one to stop in a minute or so. It does not wait to be told. It says
 * its last word at once (which is what the new one is waiting for before it lets anybody in), tells everybody on
 * that the server is restarting, and goes: their games find the new one, and they are in it seconds later with
 * what they had. (Left to play on here for that minute, whatever they did in it would have been played on a server
 * nobody else could join, and the new one would have stood shut for as long.)
 */
{
  let reached = false, away = 0;
  const watch = setInterval(async () => {
    if (stopping || !PUBLIC_URL || !KEPT.ready) return;
    const here = await reachedHere();
    if (here === true) {
      reached = true;
      away = 0;
    } else if (here === false && reached && ++away >= 2 && !stopping) {
      stopping = true;
      clearInterval(watch);
      log('another server answers where this one was reached: this one has been replaced, says its last word and goes');
      sayRestart(RESTART.why, 0);
      saveWorld();
      void Promise.race([keepNow(true, 'another server has taken over'), pause(12_000)]).finally(() => setTimeout(() => process.exit(0), 600));
    } else if (here !== false) away = 0;
  }, Number(process.env.REPLACED_EVERY_MS) || 4000);
  watch.unref();
}

// (A test stops it as a host does, by a word on its input: on Windows a process cannot be asked to stop, only stopped.)
if (process.env.STOP_BY_WORD) process.stdin.on('data', (d) => String(d).includes('stop') && process.emit('SIGTERM'));

/**
 * This server stops, as a host stops it or as a head admin asks (`reboot`, server/admin.ts): whoever is still on is told
 * (`why` the line their game shows), the world is written, and its last word to the site; then it goes, and the host
 * starts it again.
 */
export function stopNow(why: string, word: string) {
  if (stopping) return;
  stopping = true;
  log(`shutting down, saving world${why ? ` (${why})` : ''}`);
  // (to whoever is still on: their game says so, and looks for the server that comes after this one)
  sayRestart(why, 0);
  saveWorld();
  // (and its last word to the site, where it outlasts this server: a few seconds are allowed for it)
  void Promise.race([keepNow(true, word), pause(12_000)]).finally(() => process.exit(0));
}

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => stopNow('', 'this server is stopping'));
