// The server: armed survivors of its own (2026-11-14). The owner: "players are not playing the game bc its boring i
// guess and theres not enough players online maybe we need npc ai"; and of how they are to be: "our ai should be smart
// they should strafe and hide behind cover and peek over cover to shoot back at player and also should respond to long
// distance shots if they're near the npc ... it should behave like a real player".
//
// Each is told to every game as a player is (a 'join', a row of 'ps', a 'shot', a 'death', a 'leave'), under a number
// from NPC_FROM up, so a game draws, hears, shoots and searches one with what it has for players and nothing new. They
// are in no list of players: not `clients`, not the board, not the count of who is on (src/game/game/online.ts leaves
// them out). And nothing of them pays: one has no dog tag, and a hit of theirs is never `lastHitBy`, so a player one
// kills leaves no tag either (TAG_NEEDS_KILLER, server/acts.ts): two friends cannot have one shot and take the tag.
//
// The mind: it wanders about its place; hears a shot within the gun's carry, or takes a round, and turns to it; sees
// whoever is in the open in front of it; and fights from cover where there is any, stood out or stood up to fire a
// burst and gone back behind it, moving along when it is flanked, and aside in the open where there is none. They keep
// in a building as a player would: some stand about inside one, cover under a roof is taken before cover in the open,
// and a doorway or a window is fired from (2026-11-15, the owner: "should hide in buildings"). How one walks through the
// map's own walls and floors, and finds its way round them, is server/npc-walk.ts.
//
// They are no friends of one another (the owner, 2026-11-15: "the bandits shouldnt all be friendly to eachother, they
// should operate like real people. sometimes they group up but most the time theyre hostile ... especially 2 groups
// coming into contact"): one fights any other it sees but the one it keeps with, as it fights a player, and a round of
// its is as hard on them. And they do not keep to one place ("can move freely in their map zones but avoid bunching
// them up"): now and then one makes for another place of its land, none where another already is.
//
// And what one has is counted (the owner, 2026-11-15: "play like a real player ... proning in spots nearby roads to
// hunt players etc looting etc.... managing their inventories properly"): the rounds it carries go down as it fires
// and it runs when they are gone; it dresses a wound behind cover; it lies up by a road; it picks up what lies about
// its place, and all of it is in its body when it is killed.

import { F_CROUCH, F_GROUND, F_PRONE, NPC_FROM, type C2S, type PlayerInfo } from '../src/net/protocol';
import { WEAPON_RULES, hitDamage, piercedBy, type HitZone } from '../src/sim/combat';
import { ITEMS, makeItem } from '../src/sim/items';
import type { Ground } from '../src/sim/animal-ground';
import { INFECTED } from '../src/sim/infected';
import { clients, broadcast, num, send, type Client } from './players';
import { horde, log } from './index';
import { mayHit } from './tags';
import { safe } from './camp';
import { walled, zoneAt } from './solid';
import { indoors, standAt } from './npc-walk';
import { SIGHT, clear, eyeOf, noticeIn, yawTo } from './npc-sight';
import { STYLE, atOdds, rollStyle } from './npc-mind';
import { NPC, KITS, SAY, fair, going, ground, groundIs, noStairs, npcs, partyOf, pick, rnd, sq, upper, type Foe, type Npc } from './npc-self';
import { eased, face, flagsOf, step, ways } from './npc-legs';
import { calm, down, fight, flee, onTo, zeds } from './npc-fight';
import { lieSpot, lookOut, lootNear, pickUp, place, roadYaw } from './npc-about';

let nextId = NPC_FROM;

/** each that is owed: when it comes to the map, and to which of NPC.zones (-1: anywhere) */
const owed: { at: number; zone: number }[] = [];

/** Made once the animals' ground is (server/index.ts). */
export function startNpcs(g: Ground) {
  groundIs(g);
  if (!NPC.count) return void log('[npcs] none (NPCS=0)');
  if (NPC.count > 0) for (let k = 0; k < NPC.count; k++) owed.push({ at: Date.now() + k * 400, zone: -1 });
  else NPC.zones.forEach((q, zone) => {
    for (let k = 0; k < q.n; k++) owed.push({ at: Date.now() + owed.length * 400, zone });
  });
  log(`[npcs] ${owed.length} to come`);
}

function spawn(now: number, zone: number, by?: Npc): Npc | null {
  // (one of two: beside the other)
  let at = by ? null : place(zone);
  for (let go = 0; by && go < 12 && !at; go++) {
    const a = rnd(0, Math.PI * 2), x = by.pose[0] + Math.cos(a) * 4, z = by.pose[2] + Math.sin(a) * 4;
    if (ground.open(x, z, 0.7) && !ground.roofed(x, z) && !safe(x, z)) at = { x, z, r: by.home.r };
  }
  if (!at) return null;
  // (by the land it stands in, whichever it was owed to)
  const land = NPC.zones.findIndex((q) => at.x < q.to), kit = pick(KITS.filter((k) => k.in.includes(land)));
  const style = rollStyle(kit.w === 'ak' || kit.w === 'ar15'), ways = STYLE[style], mag = ITEMS[kit.w]?.weapon?.mag, cap = (mag && ITEMS[mag]?.mag?.capacity) || ITEMS[kit.w]?.weapon?.capacity || 30;
  const n: Npc = {
    id: nextId++, zone, mate: by?.id ?? 0, name: 'Bandit', pose: [at.x, ground.height(at.x, at.z), at.z, rnd(-Math.PI, Math.PI), 0, F_GROUND],
    w: kit.w, m: mag ? [mag] : [], g: kit.g.filter((id) => ITEMS[id]), bd: Math.floor(rnd(0, 4)), vo: Math.floor(rnd(0, 4)), burst: [Math.max(1, Math.round(kit.burst[0] * ways.burst)), Math.max(1, Math.round(kit.burst[1] * ways.burst))],
    hp: NPC.hp, alive: true, diedAt: 0, home: at, state: 'roam', to: null, way: [], wayFor: null, wayAt: 0, tries: 0, fails: 0, progD: Infinity, progAt: 0, pace: NPC.walk, v: 0, bear: 0, spin: 0, went: false, looks: 0, waitUntil: now + rnd(500, 4000), vx: 0, vz: 0,
    foe: 0, last: [0, 0, 0], lastV: [0, 0], sawAt: 0, aware: new Map(), wary: NaN, gaze: NaN, gazeAt: 0, flanked: false, seek: 0, seekAt: 0, cover: null, peek: null, act: 'open', until: 0, left: 0, nextShot: 0, mag: cap, coverAt: 0, pushAt: 0, hitAt: 0, ax: 2, ay: 0.5, kick: 0, skill: rnd(0.6, 1.05) * ways.aim, style, nerve: Math.random(), goRound: false, broke: false, pin: false,
    cap, rounds: cap * Math.round(rnd(2, 4)), dry: false, bandages: Math.round(rnd(1, 3)), healAt: 0, pack: [makeItem('beans')], plan: 'walk', lie: false, lootUid: '', lootAt: 0,
  };
  if (by) (n.home = by.home), (by.mate = n.id);
  npcs.set(n.id, n);
  broadcast({ t: 'join', p: infoOf(n) });
  return n;
}

const infoOf = (n: Npc): PlayerInfo => ({ id: n.id, name: n.name, pose: n.pose, w: n.w, m: n.m, g: n.g, b: [], bd: n.bd, vo: n.vo, alive: n.alive });

/** every one, as a game that has just come is told of the players already there (server/players.ts) */
export const npcInfos = (): PlayerInfo[] => [...npcs.values()].map(infoOf);

/** when they last moved, by this server's clock, ms: said in their rows, as a player's game says when its own word was true. They move ten
 * times a second and are told of fifteen: every third row was the one before it over again, taken for news, and a
 * runner was seen stopped dead for a tick and off again (2026-12-28) */
let movedAt = 0;

const BOOT = Date.now();

/** each one's row of 'ps', beside the players' (server/index.ts) */
export function npcRows() {
  const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
  return [...npcs.values()].map((n) => {
    const p = n.pose;
    return {
      id: n.id, x: p[0], z: p[2], hidden: false,
      json: JSON.stringify([n.id, r2(p[0]), r2(p[1]), r2(p[2]), r3(p[3]), r3(n.looks), p[5], n.alive ? n.w : null, n.m, movedAt]),
      body: { id: n.id, x: p[0], y: p[1], z: p[2], low: (p[5] & F_CROUCH ? 1 : 0) as 0 | 1 | 2, vx: n.vx, vz: n.vz },
    };
  });
}

/** Ten times a second: those near anybody think and move; the dead are cleared away, and the owed come. */
export function npcsTick(now: number, dt: number) {
  // (one that finds no place now tries again in a while: with somebody at every place, say)
  for (let k = owed.length - 1; k >= 0; k--) {
    if (now < owed[k].at) continue;
    const n = spawn(now, owed[k].zone);
    if (!n) {
      owed[k].at = now + 5000;
      continue;
    }
    owed.splice(k, 1);
    // (and as often as not another owed to the same land comes with it)
    const two = owed.findIndex((o) => o.zone === n.zone);
    if (two >= 0 && Math.random() < NPC.duo && spawn(now, n.zone, n)) owed.splice(two, 1);
    break;
  }
  const people = [...clients.values()].filter((c) => c.alive);
  ways.left = 1;
  for (const n of [...npcs.values()]) {
    if (!n.alive) {
      if (now - n.diedAt > 20000) {
        npcs.delete(n.id);
        broadcast({ t: 'leave', id: n.id });
        owed.push({ at: now + rnd(NPC.back[0], NPC.back[1]) * 1000, zone: n.zone });
      }
      continue;
    }
    // (nobody near, and no other of them at it: it stands as it is)
    if (!NPC.awake && !people.some((c) => Math.hypot(c.pose[0] - n.pose[0], c.pose[2] - n.pose[2]) < NPC.near) && now - n.hitAt > 30000 && !(n.state === 'fight' && n.foe >= NPC_FROM)) {
      if (n.state !== 'roam') calm(n, now);
      n.vx = n.vz = 0;
      continue;
    }
    // (a dressing on: a wound it has had a moment's peace with, behind its cover or with nobody to fight)
    if (n.healAt && now >= n.healAt) {
      n.healAt = 0;
      n.bandages--;
      n.hp = Math.min(NPC.hp, n.hp + 45);
      if (SAY) log(`[npc ${n.id}] dressed, ${Math.round(n.hp)}`);
    }
    if (!n.healAt && n.hp < 60 && n.bandages > 0 && now - n.hitAt > 2500 && (n.state !== 'fight' || n.act === 'hide')) {
      n.healAt = now + 3500;
      if (n.state === 'fight') n.until = Math.max(n.until, now + 3600);
    }
    if (zeds(n, now, dt)) continue;
    // (whoever it has had in view long enough to know of, the nearest: it is after them. One it only half knows of it
    // stops and looks toward, as somebody does who thinks they saw something move)
    n.wary = NaN;
    if (n.state !== 'fight' && !n.dry) {
      const seenBy: { c: Foe; d: number }[] = [], keen = n.state !== 'roam';
      let wd = Infinity;
      const look = (c: Foe, far: number) => {
        const d = Math.hypot(c.pose[0] - n.pose[0], c.pose[2] - n.pose[2]);
        if (d > far) return;
        const [vx, vz] = going(c), t = noticeIn(n.pose, c.pose, keen, Math.hypot(vx, vz));
        let a = n.aware.get(c.id) ?? 0;
        if (t === Infinity) {
          if ((a -= dt / 4) > 0) n.aware.set(c.id, a);
          else n.aware.delete(c.id);
          return;
        }
        n.aware.set(c.id, (a = Math.min(1, a + dt / (keen ? t * 0.5 : t))));
        if (a >= 1) seenBy.push({ c, d });
        else if (a > 0.3 && d < wd) (wd = d), (n.wary = yawTo(n.pose[0], n.pose[2], c.pose[0], c.pose[2]));
      };
      for (const c of people) if (fair(c)) look(c, SIGHT.feels);
      // (and any other of them but the one it keeps with)
      // (not every two parties that meet are at odds: server/npc-mind.ts)
      for (const o of npcs.values()) if (o !== n && o.alive && o.id !== n.mate && atOdds(partyOf(n), partyOf(o))) look(o, SIGHT.sees);
      seenBy.sort((a, b) => a.d - b.d);
      if (seenBy[0]) onTo(n, seenBy[0].c, now);
    }
    if (n.state === 'fight') {
      fight(n, now, dt);
      continue;
    }
    if (n.state === 'alert' || n.state === 'hunt') {
      // (toward what it heard or where they were, sights up, and a look about when it is there)
      const moving = step(n, dt);
      if (moving) face(n, Math.atan2(-n.vx, -n.vz), dt, 10);
      else {
        n.to = null;
        n.vx = n.vz = 0;
        // (a look this way and that, each held a moment, as a head turns: not a turning on the spot)
        if (isNaN(n.gaze) || now > n.gazeAt) (n.gaze = n.pose[3] + rnd(-1.7, 1.7)), (n.gazeAt = now + rnd(1200, 2600));
        face(n, n.gaze, dt, 3);
        // (nobody where they were: after a look about, on the way they were going, twice, before it gives them up)
        if (n.state === 'hunt' && n.seek > 0) {
          if (!n.seekAt) n.seekAt = now + rnd(1500, 3000);
          else if (now > n.seekAt) {
            const a = (Math.hypot(n.lastV[0], n.lastV[1]) > 1 ? Math.atan2(n.lastV[0], n.lastV[1]) : rnd(0, Math.PI * 2)) + rnd(-0.6, 0.6), d = rnd(10, 18);
            const x = n.pose[0] + Math.sin(a) * d, z = n.pose[2] + Math.cos(a) * d;
            if (standAt(x, z, ground.height(x, z) + 0.3) !== null) n.to = { x, z };
            n.pace = NPC.walk;
            n.seek--;
            n.seekAt = 0;
            if (SAY) log(`[npc ${n.id}] lost them: looking on`);
          }
        }
      }
      n.pose[5] = flagsOf(n, moving, !moving, n.state === 'alert' && !moving);
      if (now > n.until) calm(n, now);
      continue;
    }
    if (!isNaN(n.wary)) {
      n.vx = n.vz = 0;
      face(n, n.wary, dt, 3.5);
      n.pose[5] = n.lie ? F_GROUND | F_PRONE : flagsOf(n, false, false, false);
      continue;
    }
    // (the second of two: by the first, down where it is down)
    const lead = n.mate && n.mate < n.id ? npcs.get(n.mate) : undefined;
    if (lead?.alive) {
      const d = Math.hypot(lead.pose[0] - n.pose[0], lead.pose[2] - n.pose[2]);
      // (up the stairs after it, where it has gone up; and one that finds no way to it waits a while before it looks again)
      const far = d > 7 || Math.abs(lead.pose[1] - n.pose[1]) > 1.5;
      if (far && now > n.waitUntil && (!n.to || Math.hypot(n.to.x - lead.pose[0], n.to.z - lead.pose[2]) > 6)) {
        const a = rnd(0, Math.PI * 2), y = lead.pose[1];
        n.to = { x: lead.pose[0] + Math.cos(a) * 3, z: lead.pose[2] + Math.sin(a) * 3, y };
        const s = standAt(n.to.x, n.to.z, y);
        if (s === null || Math.abs(s - y) > 0.6) n.to = { x: lead.pose[0], z: lead.pose[2], y };
      }
      n.pace = d > 14 ? NPC.jog : NPC.walk;
      const moving = !!n.to && (d > 2.5 || far) && step(n, dt);
      if (moving) face(n, Math.atan2(-n.vx, -n.vz), dt, 6);
      else {
        if (n.to && far) n.waitUntil = now + rnd(4000, 8000);
        n.to = null;
        n.vx = n.vz = 0;
        if (lead.lie) face(n, lead.pose[3] + 0.5, dt, 2);
      }
      n.pose[5] = !moving && lead.lie && d < 12 ? F_GROUND | F_PRONE : flagsOf(n, moving, false, !moving && lead.lootAt > 0);
      continue;
    }
    // (about its place: to somewhere near, a stand, and on)
    if (!n.to && now > n.waitUntil) {
      n.lie = false;
      n.lootUid = '';
      // (now and then on to another place of its land where none of them is; and far from its place, toward it a stretch at a time)
      const reach = Math.max(30, n.home.r) + 25, off = () => Math.hypot(n.home.x - n.pose[0], n.home.z - n.pose[2]);
      if (off() <= reach && Math.random() < 0.35) n.home = place(n.zone) ?? n.home;
      for (let go = 0; go < 8 && !n.to && off() > reach; go++) {
        const a = Math.atan2(n.home.x - n.pose[0], n.home.z - n.pose[2]) + rnd(-0.6, 0.6), d = rnd(35, 55), x = n.pose[0] + Math.sin(a) * d, z = n.pose[2] + Math.cos(a) * d;
        if (standAt(x, z, ground.height(x, z) + 0.3) !== null) n.to = { x, z };
      }
      const onward = !!n.to, r = onward ? 1 : Math.random();
      n.plan = r < 0.25 ? 'lie' : r < 0.6 ? 'loot' : 'walk';
      if (n.plan === 'loot') {
        const l = lootNear(n);
        if (l) (n.to = { x: l.x, z: l.z }), (n.lootUid = l.uid);
      } else if (n.plan === 'lie') n.to = lieSpot(n);
      if (!n.to) n.plan = 'walk';
      // (as often as not into a building of the place, to stand about in it as somebody looting or lying in wait does)
      const inside = Math.random() < 0.5, wantUp = Math.random() < 0.7;
      let flat: { x: number; z: number } | null = null;
      for (let go = 0; go < (inside ? 40 : 12) && !n.to && n.plan === 'walk'; go++) {
        const a = rnd(0, Math.PI * 2), d = rnd(inside ? 0 : 8, Math.max(20, n.home.r)), x = n.home.x + Math.cos(a) * d, z = n.home.z + Math.sin(a) * d;
        if (indoors(x, z) !== inside || standAt(x, z, ground.height(x, z) + 0.3) === null) continue;
        // (and up the stairs more often than not, where a building of the place has a floor above: "go upstairs in
        // them": the first few places looked at are passed over for one that has)
        const ups = inside && wantUp ? upper(x, z) : [];
        if (inside && wantUp && !ups.length && go < 32) {
          flat ??= { x, z };
          continue;
        }
        n.to = ups.length ? { x, z, y: pick(ups) } : { x, z };
        if (SAY && ups.length) log(`[npc ${n.id}] for the floor above, ${(n.to.y! - ground.height(x, z)).toFixed(1)} m up`);
      }
      if (!n.to && n.plan === 'walk') n.to = flat;
      n.gaze = NaN;
      n.pace = onward || Math.random() < 0.4 ? NPC.jog : NPC.walk;
      n.until = now + 40000;
    }
    const moving = !!n.to && step(n, dt);
    if (moving) face(n, Math.atan2(-n.vx, -n.vz), dt, 6);
    else if (n.to || now > n.until) {
      const got = !!n.to && Math.hypot(n.to.x - n.pose[0], n.to.z - n.pose[2]) < 2 && (n.to.y === undefined || Math.abs(n.to.y - n.pose[1]) < 1.2);
      // (one that gets nowhere time after time is shut in somewhere: with nobody near to see, it is set down afresh.
      // A floor above it did not find the stairs to is not that)
      n.fails = got || !n.to ? 0 : n.to.y !== undefined ? n.fails : n.fails + 1;
      if (n.to?.y !== undefined && !got) noStairs.add(sq(n.to.x, n.to.z));
      if (SAY && n.to?.y !== undefined) log(`[npc ${n.id}] ${got ? 'upstairs' : 'did not get upstairs'}`);
      if (n.fails >= 4 && !people.some((c) => Math.hypot(c.pose[0] - n.pose[0], c.pose[2] - n.pose[2]) < 150)) {
        const at = place(n.zone);
        if (at) {
          if (SAY) log(`[npc ${n.id}] shut in at ${Math.round(n.pose[0])}, ${Math.round(n.pose[2])}: set down afresh`);
          n.pose[0] = at.x;
          n.pose[2] = at.z;
          n.pose[1] = ground.height(at.x, at.z);
          n.home = at;
          n.fails = 0;
        }
      }
      n.to = null;
      n.vx = n.vz = 0;
      if (n.plan === 'lie' && got) {
        // (down by the road, its sights along it, for a good while)
        n.lie = true;
        n.gaze = roadYaw(n);
        n.waitUntil = now + rnd(40000, 120000);
        if (SAY) log(`[npc ${n.id}] lying up ${Math.round(ground.road(n.pose[0], n.pose[2]))} m off a road`);
      } else if (n.plan === 'loot' && got) {
        n.lootAt = now + rnd(2000, 3500);
        n.waitUntil = n.lootAt + rnd(1500, 5000);
      } else {
        n.waitUntil = now + (indoors(n.pose[0], n.pose[2]) ? rnd(15000, 50000) : (Math.hypot(n.home.x - n.pose[0], n.home.z - n.pose[2]) > Math.max(30, n.home.r) + 25 ? rnd(300, 2500) : rnd(3000, 12000)));
        // (stood about indoors it watches out of a window or a door, not a wall)
        if (indoors(n.pose[0], n.pose[2])) n.gaze = lookOut(n);
      }
      n.plan = 'walk';
      n.until = Infinity;
    }
    // (down over what it went to, and it is picked up)
    if (n.lootAt && now >= n.lootAt) {
      n.lootAt = 0;
      pickUp(n);
    }
    if (!moving && !isNaN(n.gaze)) face(n, n.gaze, dt, 2);
    n.pose[5] = n.lie ? F_GROUND | F_PRONE : flagsOf(n, moving, false, !moving && n.lootAt > 0);
  }
  for (const n of npcs.values()) if (n.alive) eased(n, dt);
  // (by the clock their `dt` is measured on, or a tick that was long about it is a runner faster than any)
  movedAt = now - BOOT;
}

/** A shot fired by a player: every one within its carry turns to it, takes what cover there is, and goes to see. */
export function npcsHear(x: number, z: number, range: [number, number], by: Client) {
  const now = Date.now();
  for (const n of npcs.values()) {
    if (!n.alive || n.state === 'fight' || n.dry) continue;
    const d = Math.hypot(n.pose[0] - x, n.pose[2] - z);
    if (d > Math.min(range[1], 280) || !fair(by)) continue;
    // (a shot tells the way it came from and roughly how far, not the spot)
    const e = d * 0.2, hx = x + rnd(-1, 1) * e, hz = z + rnd(-1, 1) * e;
    n.state = 'alert';
    n.until = now + rnd(14000, 24000);
    n.pace = NPC.jog;
    // (some of the way toward it: far enough to see who it was, not into their sights)
    const k = Math.max(0, Math.min(1, (d - 45) / d));
    // (one in a building as often as not stays in it, down, its sights to where the shot was)
    n.to = indoors(n.pose[0], n.pose[2]) && Math.random() < 0.6 ? null : { x: n.pose[0] + (hx - n.pose[0]) * k, z: n.pose[2] + (hz - n.pose[2]) * k };
    n.gaze = yawTo(n.pose[0], n.pose[2], hx, hz);
    n.gazeAt = now + 2500;
  }
}

/** A player's hit on one ('hit' in server/handle.ts, where the one it names is no player): judged as a hit on a player is, in short. */
export function npcHit(c: Client, m: Extract<C2S, { t: 'hit' }>) {
  const n = npcs.get(m.to), rule = WEAPON_RULES[m.w];
  if (!n || !n.alive || !c.alive || !rule) return;
  if (!['head', 'torso', 'legs', 'arms'].includes(m.zone)) return;
  const now = Date.now(), d = Math.hypot(c.pose[0] - n.pose[0], c.pose[1] - n.pose[1], c.pose[2] - n.pose[2]);
  if (d > rule.range + 4 || safe(c.pose[0], c.pose[2])) return;
  let amount: number;
  if (rule.blast || m.w === 'barrel' || m.w === 'jeep') {
    // (a blast or a car: as far off as their game says, no more often than one could be)
    if (!num(m.dist) || !mayHit(c, `n${n.id}`, now, 400)) return;
    amount = m.w === 'jeep' ? Math.max(0, Math.min(m.dist, 40) - 4) * 6 : hitDamage(m.w, 'torso', Math.max(0, m.dist));
  } else {
    if (m.w !== 'fists' && c.w !== m.w) return;
    if (!mayHit(c, `n${n.id}`, now, rule.interval * 700)) return;
    if (walled(c.pose, zoneAt(n.pose, m.zone)) || (!rule.melee && !clear(eyeOf(c.pose), zoneAt(n.pose, m.zone), true))) return;
    amount = hitDamage(m.w, m.zone as HitZone, d, !!m.sup, num(m.bonus) ? m.bonus : 0, num(m.n) ? m.n : 1) * piercedBy(m.w, m.p);
  }
  if (amount <= 0) return;
  n.hp -= amount;
  n.hitAt = now;
  send(c, { t: 'hitok', to: n.id, amount, zone: m.zone });
  if (n.hp > 0) {
    if (!fair(c)) return;
    if (n.dry) return void ((n.last = [c.pose[0], c.pose[1], c.pose[2]]), flee(n, now));
    onTo(n, c, now);
    // (a round from somebody it cannot see tells it about where they are, not where)
    if (noticeIn(n.pose, c.pose, true, 0) === Infinity) (n.last[0] += rnd(-1, 1) * d * 0.12), (n.last[2] += rnd(-1, 1) * d * 0.12);
    return;
  }
  down(n, now, c.pose[0], c.pose[2], { by: c.id, byName: c.name, w: m.w, zone: m.zone as HitZone, dist: Math.round(d) });
  log(`${c.name} killed a ${n.name} (${m.w}, ${Math.round(d)} m)`);
}

/**
 * One of the infected has struck one ('iatk' in server/handle.ts, where the one struck is no player). The owner,
 * 2026-11-15: "zombies should be able to kill bandits". Believed as a blow on a player is: by the game that moves
 * that one, within its reach, no sooner than its arm comes round.
 */
export function npcBitten(c: Client, i: number, to: number) {
  const n = npcs.get(to), b = horde.bodies.get(i), now = Date.now();
  if (!n || !n.alive || !b || !horde.strikes(i, c.id, { id: n.id, x: n.pose[0], z: n.pose[2] }, now)) return;
  n.hp -= INFECTED.damage + Math.round((Math.random() - 0.5) * 6);
  n.hitAt = now;
  if (n.hp > 0) return;
  down(n, now, b.s[0], b.s[2], { by: null, byName: null, w: 'infected', zone: 'torso', dist: 1 });
  log(`the infected killed a ${n.name}`);
}
