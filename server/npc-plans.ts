// What a party of the server's survivors is about (2026-12-28). The owner: "their complex behaviors like teaming and
// looting and fighting eachother or ambushing hotzones and possible crossing paths etc... not just stupid ai bots that
// patrol 1 area and have aimbot". A party kept to one place and now and then rolled another. Now whoever leads it has a
// trip in mind, and the others go with them:
//   a round: a place with a name of their own land, on foot by the road or the wood's edge; short of it they stop and
//     look it over; then in, a few houses gone through for what really lies in them; and on to the next;
//   an ambush: they do not go in. They lie in spots apart that see the way in, hold their fire till somebody is well
//     inside the reach of all of them, and fire together; after some minutes they give it up;
//   to shots: a fight that is not theirs is come up on by cover and waited out, and whoever is left is taken on, or not;
//   a body: whoever they have killed is gone through for rounds or a better gun, the rest stood about with their backs to it.
// Two parties with no quarrel stop, guns half up, look, and go round each other.
//
// None of it makes one a better shot: how it fights and what it hits are npc-fight.ts's, as they were. And nobody is
// waited for where they cannot help being: no party goes to the traders', to a player's base, or near where a player
// has just come in (`barred`).

import { F_AIM, F_GROUND, F_PRONE } from '../src/net/protocol';
import { ITEMS, makeItem, stockGun } from '../src/sim/items';
import { BODY_GRID, Container } from '../src/sim/inventory';
import type { Vec3 } from '../src/sim/grenades';
import { toWorld } from '../src/sim/build/snap';
import { boxes, economy, issue, locks, log, world } from './index';
import { bases } from './build';
import { safe } from './camp';
import { clients } from './players';
import { indoors, standAt, type Spot } from './npc-walk';
import { clear, eyeOf, yawTo } from './npc-sight';
import { STYLE, atOdds, feud } from './npc-mind';
import { KITS, NPC, SAY, chestOf, ground, isNpc, leadOf, npcs, okFoe, foeOf, pick, reachOf, rnd, those, type Band, type Foe, type Npc } from './npc-self';
import { face, flagsOf, step } from './npc-legs';
import { roadTo, type By } from './npc-roads';
import { onTo } from './npc-fight';
import { lookOut, lootNear, pickUp, place, wander } from './npc-about';

export const PLANS = {
  /** how far off the next place is, metres, and how short of its edge they stop to look it over, and for how long */
  trip: [200, 700] as [number, number],
  short: 45,
  look: [10000, 20000] as [number, number],
  /** how often it is where another party is, or is bound */
  cross: 0.5,
  /** houses gone through at a place */
  houses: [2, 4] as [number, number],
  /** how often a party lies in wait and does not go in, by who leads it; and how long before it gives it up, ms */
  waits: { holder: 0.5, marksman: 0.5, flanker: 0.2, rusher: 0.12, skittish: 0.2 },
  lies: [150000, 330000] as [number, number],
  /** how far off a fight that is not theirs is gone to, metres; and the nerve it takes */
  hears: 260,
  nerve: 0.5,
  /** no nearer than this to where a player has come in, for so long after; nor to a piece of anybody's base */
  entered: 90,
  enteredMs: 120000,
  base: 50,
};

export interface Hot { x: number; z: number; r: number; name: string }
interface Nest extends Spot { prone: boolean }
export interface Trip {
  kind: 'round' | 'ambush' | 'draw' | 'body';
  at: Hot;
  stage: 'go' | 'look' | 'in' | 'set' | 'lie' | 'wait';
  until: number;
  /** by the wood's edge, not by the road */
  wood: boolean;
  /** a round: the houses to come; whether they are in one now, how many things were taken there, and how many are done */
  stops: { x: number; z: number }[];
  next: { x: number; z: number } | null;
  here: boolean;
  took: number;
  done: number;
  /** an ambush: the way in it watches, the spots looked at for it, and whose is which */
  mark: Vec3 | null;
  seen: (Nest & { score: number })[];
  tries: number;
  nests: Map<number, Nest>;
  /** to shots: when the last of them was heard. A body: whose search it is, the body, and what they were about before */
  quiet: number;
  by: number;
  uid: string;
  then: Trip | null;
}

/** what a test and the recorder are told of (scripts/npc-record.ts) */
export const NOTES: { to: ((kind: string, b: Band, x: number, z: number, says: string) => void) | null; thought: number } = { to: null, thought: 0 };
const note = (kind: string, b: Band, x: number, z: number, says: string) => {
  if (SAY) log(`[party ${b.id}] ${says}`);
  NOTES.to?.(kind, b, x, z, says);
};
const away2 = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const from = (n: Foe, x: number, z: number) => Math.hypot(n.pose[0] - x, n.pose[2] - z);
const apart = (a: Foe, b: Foe) => from(a, b.pose[0], b.pose[2]);
const allBands = () => new Set([...npcs.values()].filter((n) => n.alive).map((n) => n.band));
const nerveOf = (b: Band) => { const l = those(b); return l.reduce((s, n) => s + n.nerve, 0) / Math.max(1, l.length); };
const landOf = (x: number) => NPC.zones.findIndex((q) => x < q.to);

// ------------------------------------------------------------------ where none of them goes

const came = new Map<number, number>();
const fresh: { x: number; z: number; at: number }[] = [];
/** squares of 25 m that have a piece of somebody's base within `PLANS.base` of them */
const built = new Set<string>();
let builtAt = -Infinity;
const cell = (x: number, z: number) => `${Math.floor(x / 25)},${Math.floor(z / 25)}`;

function whereNot(now: number) {
  for (const c of clients.values()) {
    if (!c.alive || came.get(c.id) === c.lifeAt) continue;
    came.set(c.id, c.lifeAt);
    fresh.push({ x: c.pose[0], z: c.pose[2], at: now });
  }
  for (const id of came.keys()) if (!clients.has(id)) came.delete(id);
  while (fresh.length && now - fresh[0].at > PLANS.enteredMs) fresh.shift();
  if (now - builtAt < 15000) return;
  builtAt = now;
  built.clear();
  const far = PLANS.base + 18;
  for (const b of bases().bases.values()) for (const p of b.pieces.values()) {
    const [x, , z] = toWorld(b, p.x, p.y, p.z);
    for (let i = -far; i <= far; i += 25) for (let j = -far; j <= far; j += 25) if (Math.hypot(i, j) <= far + 13) built.add(cell(x + i, z + j));
  }
}

/** at the traders', or so near that whoever comes out of there would walk into them (asked of the map once for each square of 25 m) */
const theirs = new Map<string, boolean>();
function atTraders(x: number, z: number) {
  const k = cell(x, z);
  let is = theirs.get(k);
  if (is === undefined) theirs.set(k, (is = [0, 20, 40, 60, 80].some((r) => [0, 1, 2, 3, 4, 5, 6, 7].some((a) => safe(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r)))));
  return is;
}

/** Nowhere for a party to go: the traders', a player's base, where one has just come in (`off`: unless it takes them further from it). */
export function barred(x: number, z: number, off?: { x: number; z: number }): boolean {
  if (built.has(cell(x, z))) return true;
  if (atTraders(x, z) && !(off && atTraders(off.x, off.z) && !safe(x, z))) return true;
  return fresh.some((f) => away2(f, x, z) < PLANS.entered && !(off && away2(f, off.x, off.z) < away2(f, x, z)));
}

// ------------------------------------------------------------------ the next place

let named: Hot[] | null = null;
/** the map's own places with a name, and what has come down on it and not been carried off */
function hots(): Hot[] {
  named ??= (world.places as { x: number; z: number; radius: number; name: string }[]).filter((q) => q.radius >= 25 && !atTraders(q.x, q.z)).map((q) => ({ x: q.x, z: q.z, r: Math.min(110, q.radius), name: q.name }));
  const out = [...named];
  for (const b of boxes.values()) if (b.kind === 'drop') out.push({ x: b.x, z: b.z, r: 25, name: b.site ?? (b.heli ? 'the crash' : 'the airdrop') });
  return out;
}

const trip = (kind: Trip['kind'], at: Hot, until: number, wood: boolean): Trip => ({
  kind, at, stage: 'go', until, wood, stops: [], next: null, here: false, took: 0, done: 0, mark: null, seen: [], tries: 0, nests: new Map(), quiet: 0, by: 0, uid: '', then: null,
});

/** Where next: a place of its own land some way off, no more than one other party bound for it. */
function setOut(n: Npc, b: Band, now: number): Trip | null {
  const land = landOf(n.pose[0]), others = [...allBands()].filter((o) => o !== b);
  const l = hots().filter((h) => landOf(h.x) === land && h.name !== b.was && !barred(h.x, h.z) && !fresh.some((f) => away2(f, h.x, h.z) < PLANS.entered + h.r))
    .map((h) => ({ h, d: from(n, h.x, h.z) })).filter((q) => q.d > PLANS.trip[0] && others.filter((o) => o.trip?.at.name === q.h.name).length < 2);
  // (as often as not where another party is, or is bound: what is worth going to is so for more than one of them, and it is there that paths cross)
  const near = l.filter((q) => q.d < PLANS.trip[1]), met = near.filter((q) => others.some((o) => o.trip?.at.name === q.h.name || (leadOf(o) && from(leadOf(o)!, q.h.x, q.h.z) < q.h.r + 60)));
  const go = (met.length && Math.random() < PLANS.cross ? pick(met) : pick(near)) ?? l.sort((p, q) => p.d - q.d)[0];
  if (!go || go.d > 1300) return null;
  const t = trip(Math.random() < PLANS.waits[n.style] ? 'ambush' : 'round', go.h, now + 60000 + go.d * 600, Math.random() < 0.45);
  b.was = go.h.name;
  note('go', b, n.pose[0], n.pose[2], `${those(b).length} of them, a ${n.style} leading, for ${go.h.name}, ${Math.round(go.d)} m, by the ${t.wood ? 'trees' : 'road'}${t.kind === 'ambush' ? ', to lie in wait' : ''}`);
  return t;
}

/**
 * On along the way to a place (npc-roads.ts), a stretch at a time and the next begun before this one is done, so that
 * nobody stops at each. 'on' while it is on its way, or the way is still being looked for; 'no' where there is none.
 */
function travel(n: Npc, b: Band, x: number, z: number, by: By, now: number, dt: number, near?: number): 'on' | 'there' | 'no' {
  if (!b.road || b.road.x !== x || b.road.z !== z) {
    b.road = roadTo({ x: n.pose[0], z: n.pose[2] }, x, z, by, near);
    n.fails = 0;
    n.to = null;
  }
  const way = b.road.way;
  if (b.road.open) {
    n.vx = n.vz = 0;
    n.pose[5] = flagsOf(n, false, false, false);
    return 'on';
  }
  if (b.road.none) return 'no';
  while (way.length > 1 && from(n, way[0].x, way[0].z) < 6 && !n.way.length) (way.shift(), (n.fails = 0), (n.to = null));
  if (!way.length) return 'there';
  if (!n.to) {
    // (a party they are letting by is given room: the way goes by to the right of them, as people pass)
    const o = b.shy && now < b.shy.until ? leadOf(b.shy.of) : undefined, [q] = way, d = Math.max(1, from(n, q.x, q.z)), rx = -(q.z - n.pose[2]) / d, rz = (q.x - n.pose[0]) / d;
    const aside = o && apart(n, o) < 40 && !indoors(q.x, q.z) ? { x: q.x + rx * 8, z: q.z + rz * 8 } : null;
    n.to = aside && !barred(aside.x, aside.z) && standAt(aside.x, aside.z, ground.height(aside.x, aside.z) + 0.3) !== null ? aside : { x: q.x, z: q.z };
  }
  if (walk(n, dt)) {
    n.pose[5] = flagsOf(n, true, false, false);
    return 'on';
  }
  n.pose[5] = flagsOf(n, false, false, false);
  if (from(n, way[0].x, way[0].z) < 2 || way.length > 1) way.shift();
  if (from(n, x, z) < 2) return 'there';
  return ++n.fails > 4 || !way.length ? 'no' : 'on';
}

/** done with it: a while about the place, or straight on */
function over(b: Band, now: number, says = '') {
  const t = b.trip, n = leadOf(b);
  if (says && n) note('over', b, n.pose[0], n.pose[2], says);
  b.trip = null;
  b.road = null;
  b.restUntil = now + (Math.random() < 0.3 ? rnd(20000, 60000) : rnd(2000, 8000));
  for (const m of those(b)) {
    m.lie = false;
    m.to = null;
    m.lootUid = '';
    m.lootAt = 0;
    if (t && t.kind !== 'draw' && from(m, t.at.x, t.at.z) < 200) m.home = { x: t.at.x, z: t.at.z, r: t.at.r };
  }
}

// ------------------------------------------------------------------ once a second

/** Where players have come in, and who has met whom (server/npcs.ts, every tick; at work once a second). */
let plannedAt = -Infinity;
export function plansTick(now: number) {
  if (now - plannedAt < 1000) return;
  plannedAt = now;
  whereNot(now);
  const l = [...allBands()], free = (b: Band) => (!b.greet || now > b.greet.until) && b.trip?.stage !== 'lie' && b.trip?.kind !== 'body' && those(b).every((n) => n.state === 'roam' && !n.dry);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j], p = leadOf(a), q = leadOf(b);
    if (!p || !q || apart(p, q) > 34 || atOdds(a.id, b.id) || now - (a.met.get(b.id) ?? -Infinity) < 180000 || !free(a) || !free(b) || !clear(eyeOf(p.pose), eyeOf(q.pose))) continue;
    a.met.set(b.id, now);
    b.met.set(a.id, now);
    const until = now + rnd(3000, 5500);
    for (const [me, other] of [[a, b], [b, a]]) {
      me.greet = { of: other, until };
      me.shy = { of: other, until: until + 25000 };
      for (const n of those(me)) (n.to = null), (n.lootAt = 0), (n.lie = false);
    }
    note('meet', a, p.pose[0], p.pose[2], `and party ${b.id} meet at ${Math.round(apart(p, q))} m, look each other over, and let each other by`);
  }
}

/** Whoever leads thinks: what next, whether it is still worth it, where to lie. No oftener than once a second. */
function think(n: Npc, b: Band, now: number) {
  b.thinkAt = now + 1000;
  NOTES.thought++;
  const t = b.trip;
  if (!t) {
    if (now > b.restUntil && !(b.trip = setOut(n, b, now))) b.restUntil = now + 30000;
    else if (b.trip) n.to = null;
    return;
  }
  if (t.kind !== 'body' && barred(t.at.x, t.at.z)) return over(b, now, `leaves ${t.at.name}: somebody is there who has only just come in, or lives there`);
  if (now > t.until && t.stage === 'go') return over(b, now, `gives up on ${t.at.name}`);
  if (t.stage === 'set') nest(n, b, t, now);
}

// ------------------------------------------------------------------ an ambush

/** the way into a place: its road where it crosses the place's edge nearest the party, or its edge if it has none */
function wayIn(n: Npc, at: Hot): Vec3 | null {
  let best: Vec3 | null = null, bd = Infinity;
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2, r = at.r * rnd(0.6, 1) + 8, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, road = ground.road(x, z);
    if (barred(x, z) || indoors(x, z)) continue;
    const y = standAt(x, z, ground.height(x, z) + 0.3), d = from(n, x, z) + (road < 3 ? 0 : 150);
    if (y !== null && d < bd) (bd = d), (best = [x, y + 1.1, z]);
  }
  return best;
}

/** Spots that see the way in, two dozen looked at a second; the best that are apart, and not across it from one another. */
function nest(n: Npc, b: Band, t: Trip, now: number) {
  const l = those(b), m = (t.mark ??= wayIn(n, t.at)), far = Math.min(62, 0.6 * Math.min(...l.map(reachOf)));
  if (m) for (let k = 0; k < 24; k++) {
    const a = rnd(0, Math.PI * 2), d = rnd(Math.min(16, far * 0.6), far), x = m[0] + Math.sin(a) * d, z = m[2] + Math.cos(a) * d, inside = indoors(x, z);
    if (barred(x, z) || (!inside && ground.road(x, z) < 5)) continue;
    const y = standAt(x, z, ground.height(x, z) + 0.3);
    if (y === null) continue;
    const prone = !inside && clear([x, y + 0.35, z], m, true);
    if (!prone && !(clear([x, y + 1.58, z], m, true) && !clear([x, y + 0.5, z], m))) continue;
    t.seen.push({ x, y, z, prone, score: ground.cover(x, z) * 8 + (inside ? 7 : prone ? 0 : 4) + Math.max(-3, Math.min(5, y - (m[1] - 1.1))) + rnd(0, 3) });
  }
  if (++t.tries < 3 || (t.seen.length < 6 && t.tries < 7)) return;
  const s = t.seen.sort((p, q) => q.score - p.score).slice(0, 24), yaw = (q: Nest) => Math.atan2(q.x - m![0], q.z - m![2]);
  const fits = (p: Nest, q: Nest) => { const d = away2(p, q.x, q.z), o = yaw(p) - yaw(q); return d > 11 && d < 55 && Math.abs(Math.atan2(Math.sin(o), Math.cos(o))) < 1.9; };
  let got: Nest[] = l.length === 1 ? s.slice(0, 1) : [];
  for (let i = 0; i < s.length && got.length < l.length && l.length > 1; i++) {
    got = [s[i]];
    for (const q of s) if (got.length < l.length && got.every((p) => p !== q && fits(p, q))) got.push(q);
    if (got.length < Math.min(2, l.length)) got = [];
  }
  if (!got.length) {
    // (nothing to lie behind: they go in as anybody would)
    t.kind = 'round';
    t.stage = 'look';
    t.until = now + rnd(...PLANS.look);
    return;
  }
  // (a third with no spot of its own lies by the first)
  l.forEach((q, k) => t.nests.set(q.id, got[k] ?? { ...got[0], x: got[0].x + 1.6 }));
  t.stage = 'lie';
  t.until = now + rnd(...PLANS.lies);
  for (const q of l) (q.to = null), (q.fails = 0);
  note('lie', b, m![0], m![2], `lies in wait by the way into ${t.at.name}: ${got.map((q) => `${Math.round(Math.hypot(q.x - m![0], q.z - m![2]))} m off${q.prone ? '' : indoors(q.x, q.z) ? ', at a window' : ', behind a wall'}`).join('; ')}${got.length > 1 ? `; ${Math.round(away2(got[0], got[1].x, got[1].z))} m apart` : ''}`);
}

/** In its spot, or on the way to it: down, its sights on the way in, and still. */
function inNest(n: Npc, t: Trip, now: number, dt: number) {
  const s = t.nests.get(n.id)!, m = t.mark!;
  if (from(n, s.x, s.z) > 1.2 && n.fails < 3) {
    n.lie = false;
    n.to ??= { x: s.x, z: s.z };
    n.pace = NPC.jog;
    if (walk(n, dt)) return void (n.pose[5] = flagsOf(n, true, false, false));
    n.fails++;
    return;
  }
  n.vx = n.vz = 0;
  n.lie = s.prone;
  face(n, yawTo(n.pose[0], n.pose[2], m[0], m[2]) + 0.22 * Math.sin(now / 2900 + n.id * 2), dt, 1.5);
  n.pose[5] = s.prone ? F_GROUND | F_PRONE : flagsOf(n, false, false, true);
}

/**
 * Somebody has been made out by one of a party that holds its fire (server/npcs.ts): true while it goes on holding it.
 * Lying in wait: until all of them have whoever it is well inside their guns' reach and two of them see them, or they
 * are on the mark, or all but on top of one. Come up on a fight that is not theirs: until it is over, or found.
 */
export function holds(n: Npc, c: Foe, now: number): boolean {
  const b = n.band, t = b.trip, here = those(b);
  if (t?.kind === 'draw') return apart(n, c) > 25 && now - n.hitAt > 3000 && !(isNpc(c) && npcs.get(c.foe)?.band === b);
  if (t?.kind !== 'ambush' || t.stage !== 'lie' || !t.mark) return false;
  const near = here.every((m) => apart(m, c) < reachOf(m) * 0.6), on = from(c, t.mark[0], t.mark[2]) < 9, two = here.filter((m) => (m.aware.get(c.id) ?? 0) >= 1).length >= Math.min(2, here.length);
  if (!here.some((m) => apart(m, c) < 13) && !((near || on) && two)) return true;
  const them = isNpc(c) ? those(c.band) : [c], at = now + rnd(700, 1200);
  note('sprung', b, c.pose[0], c.pose[2], `springs it on ${isNpc(c) ? `party ${c.band.id} (${them.length})` : c.name} by ${t.at.name}, at ${here.map((m) => Math.round(apart(m, c))).join(' and ')} m`);
  b.trip = null;
  b.restUntil = now + 5000;
  here.forEach((m, k) => {
    const s = t.nests.get(m.id), foe = [them[k % them.length], c].find((q) => okFoe(q) && clear(eyeOf(m.pose), chestOf(q.pose), true)) ?? c;
    m.lie = false;
    onTo(m, foe, now);
    // (the first round of each at the one moment, and no truer for the wait: a fight's own sights are what they have, npc-fight.ts `track`)
    m.nextShot = at;
    m.goRound = false;
    if (!s || from(m, s.x, s.z) > 1.5) return;
    if (s.prone) m.lie = true;
    else {
      m.cover = { x: m.pose[0], y: m.pose[1], z: m.pose[2], low: true };
      m.peek = m.cover;
      m.act = 'fire';
      m.until = at + 2500;
      m.coverAt = now + 4000;
    }
  });
  return true;
}

// ------------------------------------------------------------------ shots that are not theirs

/**
 * A round has gone off: every party within its carry that is not in it (`by` fired it, at `at`). Near it they turn to it,
 * as before; further off a party with the nerve for it comes up to see who will be left, and one without keeps out of it.
 */
export function heard(x: number, z: number, carry: number, by: Foe, at: Foe | null, now: number) {
  const mine = isNpc(by) ? by.band : null, theirs = at && isNpc(at) ? at.band : null;
  for (const b of allBands()) {
    const t = b.trip;
    if (t?.kind === 'draw' && away2(t.at, x, z) < 90) t.quiet = now;
    if (b === mine || b === theirs) continue;
    const n = leadOf(b), all = those(b);
    if (!n || all.some((m) => m.state === 'fight' || m.dry)) continue;
    const d = from(n, x, z);
    if (d > Math.min(carry, PLANS.hears)) continue;
    // (in wait, over a body or on their way to it already: they keep down)
    if (t && ((t.kind === 'ambush' && t.stage === 'lie') || t.kind === 'draw')) continue;
    if (d > 60 && now < b.heardAt) continue;
    b.heardAt = now + 30000;
    // (a shot tells the way it came from and roughly how far, not the spot)
    const e = d * 0.2, hx = x + rnd(-1, 1) * e, hz = z + rnd(-1, 1) * e;
    if (d > 60 && nerveOf(b) + rnd(-0.2, 0.2) > PLANS.nerve && !barred(hx, hz)) {
      const go = trip('draw', { x: hx, z: hz, r: 20, name: 'the shots' }, now + 150000, true);
      go.quiet = now;
      b.trip = go;
      b.road = null;
      for (const m of all) (m.state = 'roam'), (m.to = null), (m.lootAt = 0), (m.lie = false);
      note('draw', b, x, z, `hears a fight ${Math.round(d)} m off, and comes up on it by cover`);
      continue;
    }
    if (d > 60 && t && away2(t.at, x, z) < 140) over(b, now, `hears a fight by ${t.at.name}, and thinks better of going there`);
    for (const m of all) {
      m.state = 'alert';
      m.pace = NPC.jog;
      m.lootAt = 0;
      m.lie = false;
      // (near it, some of the way toward it as often as not: far enough to see who it was, not into their sights)
      const k = d <= 60 && !indoors(m.pose[0], m.pose[2]) && Math.random() < 0.6 ? Math.max(0, (d - 45) / Math.max(1, d)) : 0;
      m.to = k > 0 ? { x: m.pose[0] + (hx - m.pose[0]) * k, z: m.pose[2] + (hz - m.pose[2]) * k } : null;
      m.until = now + (d <= 60 ? rnd(9000, 16000) : rnd(3000, 7000));
      m.gaze = yawTo(m.pose[0], m.pose[2], hx, hz);
      m.gazeAt = now + 2500;
    }
  }
}

/** come up on a fight, and it has gone quiet: in on whoever is left, or away */
function whoIsLeft(b: Band, t: Trip, now: number) {
  const left = [...allBands()].filter((o) => o !== b && those(o).some((n) => from(n, t.at.x, t.at.z) < 80)), many = left.reduce((s, o) => s + those(o).length, 0);
  if (nerveOf(b) + rnd(-0.15, 0.15) < 0.4 || many > those(b).length + 1) return over(b, now, 'has seen enough, and thinks better of it');
  for (const o of left) feud(b.id, o.id);
  note('third', b, t.at.x, t.at.z, `it is quiet: comes in on whoever is left${many ? ` (${many} of them)` : ''}`);
  b.trip = null;
  const dead = bodyNear(t.at.x, t.at.z, 40);
  if (dead) toBody(leadOf(b)!, dead, null, now);
  for (const n of those(b)) {
    n.state = 'hunt';
    n.to = { x: t.at.x + rnd(-6, 6), z: t.at.z + rnd(-6, 6) };
    n.pace = NPC.jog;
    n.seek = 1;
    n.seekAt = 0;
    n.lastV = [0, 0];
    n.until = now + 25000;
  }
}

// ------------------------------------------------------------------ the dead

const searched = new Set<string>();
/** somebody's body, not yet gone through, within `r` of a place (no infected's) */
function bodyNear(x: number, z: number, r: number) {
  let best: { cid: string; x: number; y: number; z: number } | null = null;
  for (const b of boxes.values()) if (b.kind === 'corpse' && b.zed === undefined && !searched.has(b.cid) && away2(b, x, z) < r) (best = b), (r = away2(b, x, z));
  return best;
}

function toBody(n: Npc, body: { cid: string; x: number; z: number }, then: Trip | null, now: number) {
  const t = trip('body', { x: body.x, z: body.z, r: 5, name: 'the body' }, now + 60000, false);
  t.uid = body.cid;
  t.by = n.id;
  t.then = then && then.kind === 'round' ? then : null;
  n.band.road = null;
  n.band.trip = t;
  searched.add(body.cid);
}

/** Whoever one of them fought is dead (npc-fight.ts): with nobody left to fight, the nearest of them goes to the body. */
export function fought(n: Npc, was: Foe, now: number) {
  const b = n.band;
  if (b.trip?.kind === 'body' || those(b).some((m) => m !== n && m.state === 'fight' && m.foe !== was.id && okFoe(foeOf(m.foe)))) return;
  if (Math.random() > 0.85 || apart(n, was) > 90) return;
  const body = bodyNear(was.pose[0], was.pose[2], 5);
  if (!body || barred(body.x, body.z)) return;
  const by = those(b).reduce((p, q) => (from(q, body.x, body.z) < from(p, body.x, body.z) ? q : p));
  toBody(by, body, b.trip, now);
  note('to body', b, body.x, body.z, `goes to the body, ${Math.round(from(by, body.x, body.z))} m`);
}

const rank = (w: string) => ['m9', 'colt', 'mpa', 'aks74u', 'ak', 'ar15'].indexOf(w);
/** its gun as a thing, with the rounds that are in it */
const gunOf = (n: Npc) => {
  const g = makeItem(n.w);
  if (n.m[0]) g.mag = n.m[0];
  stockGun(g, Math.max(0, n.mag));
  return g;
};

/**
 * What it takes off a body: rounds for its gun, dressings, and a better gun than its own of those met in its land, its
 * own left there for it. Out of the body's own bag and nothing made; never a dog tag. Says what it took.
 */
export function takeFrom(n: Npc, uid: string): string[] {
  const box = boxes.get(uid);
  // (a player has it open: it is theirs)
  if (!box || locks.has(uid)) return [];
  const land = landOf(n.pose[0]), took: string[] = [], bag = new Container(uid, 'Body', box.w || BODY_GRID[0], box.h || BODY_GRID[1], box.items.map(({ x, y, rot, ...item }) => ({ item, x, y, rot })), true);
  const best = bag.items.map((q) => q.item).filter((i) => rank(i.id) > rank(n.w) && KITS.some((k) => k.w === i.id && k.in.includes(land))).sort((p, q) => rank(q.id) - rank(p.id))[0];
  if (best) {
    const kit = KITS.find((k) => k.w === best.id)!, ways = STYLE[n.style], old = gunOf(n), ammo = ITEMS[n.w]?.weapon?.ammo;
    bag.remove(best);
    const left = [old, ...(ammo && n.rounds > 0 ? [makeItem(ammo, Math.min(n.rounds, ITEMS[ammo].stack ?? n.rounds))] : [])];
    n.w = best.id;
    n.m = best.mag ? [best.mag] : [];
    n.mag = best.loaded ?? 0;
    n.cap = (best.mag && ITEMS[best.mag]?.mag?.capacity) || ITEMS[best.id].weapon!.capacity;
    n.rounds = 0;
    n.dry = false;
    n.burst = [Math.max(1, Math.round(kit.burst[0] * ways.burst)), Math.max(1, Math.round(kit.burst[1] * ways.burst))];
    for (const it of left) {
      issue(it);
      // (what does not go into the bag is laid by it)
      if (bag.add(it)) economy.drop(it, box.x + 0.6, box.y, box.z, rnd(0, 6.28));
    }
    took.push(best.id);
  }
  const ammo = ITEMS[n.w]?.weapon?.ammo;
  for (const { item: it } of [...bag.items]) {
    if (it.id === 'dogtag') continue;
    if (it.id === ammo) n.rounds += it.qty;
    else if (it.id === n.m[0] && it.rounds) n.rounds += it.rounds;
    else if ((it.id === 'bandage' || it.id === 'rags') && n.bandages < 4) n.bandages++;
    else continue;
    bag.remove(it);
    took.push(it.id);
  }
  if (n.rounds > 0) n.dry = false;
  if (took.length) box.items = bag.serialize().items;
  return took;
}

/** down by the body, going through it */
function overBody(n: Npc, b: Band, t: Trip, now: number, dt: number) {
  if (t.stage === 'go') {
    const d = from(n, t.at.x, t.at.z);
    if (d > 1.3 && now < t.until && n.fails < 4) {
      n.to ??= { x: t.at.x + ((n.pose[0] - t.at.x) / d) * 0.8, z: t.at.z + ((n.pose[2] - t.at.z) / d) * 0.8 };
      n.pace = d > 10 ? NPC.jog : NPC.walk;
      if (walk(n, dt)) return void (n.pose[5] = flagsOf(n, true, false, false));
      n.fails++;
      return;
    }
    if (d > 2.2) return void (b.trip = t.then);
    n.fails = 0;
    t.stage = 'in';
    t.until = now + rnd(5000, 8500);
    const watch = those(b).filter((q) => q !== n && apart(q, n) < 12).length;
    note('search', b, t.at.x, t.at.z, `one of them is down by the body${watch ? `, ${watch === 1 ? 'the other' : 'the others'} on watch` : ''}`);
  }
  n.vx = n.vz = 0;
  face(n, yawTo(n.pose[0], n.pose[2], t.at.x, t.at.z), dt, 4);
  n.pose[4] = -0.5;
  n.pose[5] = flagsOf(n, false, false, true);
  if (now < t.until) return;
  n.pose[4] = 0;
  const took = takeFrom(n, t.uid);
  note('searched', b, t.at.x, t.at.z, took.length ? `took off the body: ${took.join(', ')}` : 'nothing on the body they had a use for');
  b.trip = t.then;
  b.restUntil = now + rnd(2000, 6000);
}

/** by them with its back to them, looking about */
function onWatch(n: Npc, t: Trip, now: number, dt: number) {
  const k = those(n.band).indexOf(n), d = Math.max(0.1, from(n, t.at.x, t.at.z)), out = yawTo(t.at.x, t.at.z, n.pose[0], n.pose[2]);
  if ((d > 6 || d < 2.4) && n.fails < 4) {
    const a = Math.atan2(n.pose[0] - t.at.x, n.pose[2] - t.at.z) + (d > 6 ? (k - 1) * 0.9 : 0);
    n.to ??= { x: t.at.x + Math.sin(a) * 3.8, z: t.at.z + Math.cos(a) * 3.8 };
    n.pace = d > 10 ? NPC.jog : NPC.walk;
    if (walk(n, dt)) return void (n.pose[5] = flagsOf(n, true, false, false));
    n.fails++;
    return;
  }
  n.to = null;
  n.vx = n.vz = 0;
  face(n, out + 0.75 * Math.sin(now / 1900 + n.id), dt, 2.5);
  n.pose[5] = flagsOf(n, false, false, false);
}

// ------------------------------------------------------------------ and each of them, every tick, with nobody to fight

/** a step on toward `to`, faced the way it goes; false when it is there or cannot get there */
function walk(n: Npc, dt: number) {
  const on = step(n, dt);
  n.pose[4] = 0;
  if (on) face(n, Math.atan2(-n.vx, -n.vz), dt, 6);
  else (n.to = null), (n.vx = n.vz = 0);
  return on;
}

/** houses of a place to go through, near one another first; or, where it has none, what lies about it */
function housesOf(n: Npc, at: Hot): { x: number; z: number }[] {
  const all: { x: number; z: number }[] = [], out: { x: number; z: number }[] = [], want = Math.round(rnd(...PLANS.houses));
  const add = (x: number, z: number) => { if (all.length < 12 && !barred(x, z) && all.every((q) => away2(q, x, z) > 11)) all.push({ x, z }); };
  for (let k = 0; k < 90; k++) {
    const a = rnd(0, Math.PI * 2), r = at.r * Math.sqrt(Math.random()), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
    if (indoors(x, z) && standAt(x, z, ground.height(x, z) + 0.3) !== null) add(x, z);
  }
  if (all.length < 2) for (const l of economy.loot.values()) if (away2(at, l.x, l.z) < at.r + 15 && Math.abs(l.y - ground.height(l.x, l.z)) < 1.5) add(l.x, l.z);
  let px = n.pose[0], pz = n.pose[2];
  while (out.length < want && all.length) {
    all.sort((p, q) => away2(p, px, pz) - away2(q, px, pz));
    const q = all.shift()!;
    out.push(q);
    (px = q.x), (pz = q.z);
  }
  return out;
}

/** looking a place over from short of it, down on a knee, each at a side of it */
function watchIt(n: Npc, t: Trip, now: number, dt: number) {
  n.to = null;
  n.vx = n.vz = 0;
  const k = those(n.band).indexOf(n);
  face(n, yawTo(n.pose[0], n.pose[2], t.at.x, t.at.z) + (k === 1 ? 0.45 : k === 2 ? -0.45 : 0) + 0.35 * Math.sin(now / 2100 + n.id), dt, 2);
  n.pose[5] = flagsOf(n, false, false, true);
}

function goThrough(n: Npc, b: Band, t: Trip, now: number, dt: number) {
  const stand = (low: boolean) => {
    n.vx = n.vz = 0;
    if (!isNaN(n.gaze) && !low) face(n, n.gaze, dt, 2);
    n.pose[5] = flagsOf(n, false, false, low);
  };
  if (n.lootAt) {
    stand(true);
    if (now < n.lootAt) return;
    n.lootAt = 0;
    pickUp(n);
    n.waitUntil = now + rnd(700, 1800);
    return;
  }
  if (now < n.waitUntil) return stand(false);
  // (nothing in hand to go to: also where another leads than set out, or they come back to it from a fight)
  if (n.lootUid ? !n.to : !t.next) {
    n.lootUid = '';
    n.to = null;
    if (t.here) {
      const l = t.took < 3 ? lootNear(n, 14) : null;
      if (l) (n.to = { x: l.x, z: l.z }), (n.lootUid = l.uid), t.took++;
      else (t.here = false), t.done++;
    }
    if (!n.to) {
      const h = t.stops.shift();
      if (!h) return over(b, now, `is done with ${t.at.name}: ${t.done} ${t.done === 1 ? 'house' : 'houses'} gone through, ${n.pack.length} things on whoever leads`);
      t.next = h;
    }
  }
  let got: boolean;
  if (n.lootUid) {
    const to = n.to!;
    n.pace = NPC.walk;
    if (walk(n, dt)) return void (n.pose[5] = flagsOf(n, true, false, false));
    got = from(n, to.x, to.z) < 2;
  } else {
    const h = t.next!;
    n.pace = from(n, h.x, h.z) > 9 && !indoors(n.pose[0], n.pose[2]) ? NPC.jog : NPC.walk;
    const r = travel(n, b, h.x, h.z, 'any', now, dt);
    if (r === 'on') return;
    got = r === 'there';
    n.to = null;
    t.next = null;
  }
  n.vx = n.vz = 0;
  if (n.lootUid) {
    if (got) n.lootAt = now + rnd(1800, 3200);
    // (no way to it: left lying)
    else n.lootUid = '';
  } else if (got) {
    t.here = true;
    t.took = 0;
    n.gaze = lookOut(n);
    n.waitUntil = now + rnd(2000, 5000);
  }
}

/** by whoever leads: abreast of them and a pace or two behind on the move, beside them when they stop */
function follow(n: Npc, lead: Npc, now: number, dt: number) {
  const d = apart(n, lead), up = Math.abs(lead.pose[1] - n.pose[1]) > 1.5, k = those(n.band).indexOf(n) === 2 ? -1 : 1, far = d > 7 || up;
  const beside = lead.v > 0.6 && !up && !indoors(lead.pose[0], lead.pose[2]);
  if (beside && now > n.waitUntil) {
    const s = Math.sin(lead.bear), c = Math.cos(lead.bear), x = lead.pose[0] + s * 1.2 - c * 2.8 * k, z = lead.pose[2] + c * 1.2 + s * 2.8 * k;
    if (!n.to || (away2(n.to, x, z) > (n.way.length ? 9 : 1.5) && standAt(x, z, lead.pose[1]) !== null)) n.to = { x, z };
  } else if (far && now > n.waitUntil && (!n.to || from(lead, n.to.x, n.to.z) > 6)) {
    const a = rnd(0, Math.PI * 2), y = lead.pose[1];
    n.to = { x: lead.pose[0] + Math.cos(a) * 3, z: lead.pose[2] + Math.sin(a) * 3, y };
    const s = standAt(n.to.x, n.to.z, y);
    if (s === null || Math.abs(s - y) > 0.6) n.to = { x: lead.pose[0], z: lead.pose[2], y };
  }
  n.pace = d > 18 ? NPC.run : d > 8 ? NPC.jog * 1.12 : beside ? Math.max(NPC.walk, Math.min(NPC.jog, lead.v)) : NPC.walk;
  const to = n.to, moving = !!to && (d > 2.5 || far || beside) && walk(n, dt);
  if (!moving) {
    // (one that finds no way to them waits a while before it looks again)
    if (to && far && !beside) n.waitUntil = now + rnd(4000, 8000);
    n.to = null;
    n.vx = n.vz = 0;
    if (lead.lie) face(n, lead.pose[3] + 0.5, dt, 2);
    else if (n.band.trip?.stage === 'in' && d < 9) {
      // (they go through a house: it keeps an eye on the way out)
      if (isNaN(n.gaze) || now > n.gazeAt) (n.gaze = lookOut(n)), (n.gazeAt = now + rnd(3000, 7000));
      if (!isNaN(n.gaze)) face(n, n.gaze, dt, 2);
    }
  }
  n.pose[5] = !moving && lead.lie && d < 12 ? F_GROUND | F_PRONE : flagsOf(n, moving, false, false);
}

/** Each of a party that has nobody to fight, ten times a second (server/npcs.ts). */
export function atPeace(n: Npc, now: number, dt: number, people: { pose: number[] }[]) {
  const b = n.band;
  if (b.greet && now < b.greet.until) {
    // (met, and no quarrel: stopped, guns half up, looking them over)
    const them = those(b.greet.of).sort((p, q) => apart(n, p) - apart(n, q))[0];
    n.to = null;
    n.vx = n.vz = 0;
    if (them) face(n, yawTo(n.pose[0], n.pose[2], them.pose[0], them.pose[2]), dt, 4);
    n.pose[4] = -0.45;
    n.pose[5] = F_GROUND | F_AIM;
    return;
  }
  if (n.pose[4] === -0.45) n.pose[4] = 0;
  const first = leadOf(b)!, doer = b.trip?.kind === 'body' ? npcs.get(b.trip.by) : undefined;
  if (b.trip?.kind === 'body' && (!doer?.alive || now > b.trip.until + 30000)) b.trip = b.trip.then;
  const lead = b.trip?.kind === 'body' ? doer! : first;
  if (n === lead && now >= b.thinkAt) think(n, b, now);
  const t = b.trip;
  if (t?.kind === 'body') return n === lead ? overBody(n, b, t, now, dt) : onWatch(n, t, now, dt);
  if (t?.stage === 'lie') {
    if (n === lead && now > t.until) return over(b, now, `has lain long enough by ${t.at.name}, and gives it up`);
    if (t.nests.has(n.id)) return inNest(n, t, now, dt);
  }
  if (n !== lead) {
    if (t && (t.stage === 'look' || t.stage === 'wait' || t.stage === 'set') && apart(n, lead) < 7) return watchIt(n, t, now, dt);
    return follow(n, lead, now, dt);
  }
  if (!t) return wander(n, now, dt, people);
  if (t.stage === 'look' || t.stage === 'wait' || t.stage === 'set') {
    watchIt(n, t, now, dt);
    if (t.stage === 'look' && now > t.until) {
      t.stage = 'in';
      t.stops = housesOf(n, t.at);
      n.waitUntil = 0;
      note('in', b, t.at.x, t.at.z, `goes into ${t.at.name}, ${t.stops.length} houses to go through`);
    } else if (t.stage === 'wait' && (now - t.quiet > 7000 || now > t.until)) whoIsLeft(b, t, now);
    return;
  }
  if (t.stage === 'in') return goThrough(n, b, t, now, dt);
  const d = from(n, t.at.x, t.at.z), stop = t.kind === 'draw' ? 62 : t.at.r + (t.kind === 'ambush' ? 25 : PLANS.short);
  if (d < stop) {
    n.to = null;
    n.fails = b.lost = 0;
    t.stage = t.kind === 'draw' ? 'wait' : t.kind === 'ambush' ? 'set' : 'look';
    t.until = now + (t.kind === 'draw' ? 45000 : rnd(...PLANS.look));
    if (t.kind !== 'draw') note('look', b, n.pose[0], n.pose[2], `stops ${Math.round(d)} m from the middle of ${t.at.name} and looks it over`);
    return;
  }
  n.pace = d < stop + 35 ? NPC.walk : NPC.jog;
  if (travel(n, b, t.at.x, t.at.z, t.wood ? 'wood' : 'road', now, dt, Math.max(13, t.at.r * 0.7)) === 'on') return;
  over(b, now, `finds no way on to ${t.at.name}`);
  // (time after time, from the one spot: shut in somewhere. With nobody near to see, they are set down afresh)
  if (++b.lost < 3 || people.some((c) => from(n, c.pose[0], c.pose[2]) < 150)) return;
  const at = place(n.zone);
  if (!at) return;
  b.lost = 0;
  note('afresh', b, n.pose[0], n.pose[2], `shut in at ${Math.round(n.pose[0])}, ${Math.round(n.pose[2])}: set down afresh`);
  those(b).forEach((m, k) => {
    const x = at.x + k * 1.5, y = standAt(x, at.z, ground.height(x, at.z) + 0.3);
    m.pose[0] = y === null ? at.x : x;
    m.pose[2] = at.z;
    m.pose[1] = y ?? ground.height(at.x, at.z);
    m.home = at;
  });
}
