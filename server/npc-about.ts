// One of the server's survivors about a place with nobody to fight: where it comes to the map, what it picks up, a road it
// lies by, a window it looks out of.

import { F_GROUND, F_PRONE } from '../src/net/protocol';
import { ITEMS } from '../src/sim/items';
import { LOOT_BAG } from '../src/sim/items/build';
import { clients } from './players';
import { economy, log, world } from './index';
import { safe } from './camp';
import { goneFrom } from './searched';
import { indoors, openAir, standAt, straight } from './npc-walk';
import { clear, eyeOf, yawTo } from './npc-sight';
import { NPC, SAY, ground, noStairs, npcs, pick, rnd, sq, upper, type Npc } from './npc-self';
import { face, flagsOf, step } from './npc-legs';
import { barred } from './npc-plans';

/** a place for one to come to the map: in or by a named place, in the open, with nobody near and no trader's camp */
export function place(zone: number): { x: number; z: number; r: number } | null {
  const west = zone > 0 ? NPC.zones[zone - 1].to : -Infinity, east = zone >= 0 ? NPC.zones[zone].to : Infinity;
  const places = (world.places as { x: number; z: number; radius: number; name: string }[]).filter((q) => q.radius >= 25 && q.x >= west && q.x < east);
  if (!places.length) return null;
  for (let go = 0; go < 40; go++) {
    const q = pick(places), r = Math.min(90, q.radius), a = rnd(0, Math.PI * 2), d = rnd(0, r);
    const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d;
    if (x < west || x >= east || !ground.open(x, z, 0.7) || ground.roofed(x, z) || barred(x, z)) continue;
    // (on its feet under the sky, with a way off in most directions: the owner, 2026-11-15, "some ai are spawning in or
    // getting stuck in some buildings": not every building is a box to the animals' ground)
    const y = standAt(x, z, ground.height(x, z) + 0.3);
    if (y === null || !openAir(x, z, y)) continue;
    let ways = 0;
    for (let k = 0; k < 6; k++) if (straight({ x, y, z }, { x: x + Math.sin(k * 1.047) * 6, z: z + Math.cos(k * 1.047) * 6 })) ways++;
    if (ways < 4) continue;
    if ([...clients.values()].some((c) => Math.hypot(c.pose[0] - x, c.pose[2] - z) < NPC.apart)) continue;
    if ([...npcs.values()].some((n) => n.alive && (Math.hypot(n.pose[0] - x, n.pose[2] - z) < 90 || Math.hypot(n.home.x - x, n.home.z - z) < 90))) continue;
    return { x, z, r };
  }
  return null;
}

/** what lies near that it would pick up: the nearest thing on its own floor (no tag, no bag of a broken box, nothing that holds things) */
export function lootNear(n: Npc, within = 45): { uid: string; x: number; z: number } | null {
  if (n.pack.length >= 6) return null;
  let best: { uid: string; x: number; z: number } | null = null, bd = within;
  for (const [uid, l] of economy.loot) {
    const d = Math.hypot(l.x - n.pose[0], l.z - n.pose[2]);
    if (d >= bd || Math.abs(l.y - n.pose[1]) > 2.5 || l.item.id === 'dogtag' || l.item.id === LOOT_BAG.id || l.item.cargo?.length || safe(l.x, l.z)) continue;
    best = { uid, x: l.x, z: l.z };
    bd = d;
  }
  return best;
}

/** It picks up what it went to: rounds for its gun and dressings to what it uses, anything else into its pack. */
export function pickUp(n: Npc) {
  const uid = n.lootUid, l = economy.loot.get(uid);
  n.lootUid = '';
  if (!l || Math.hypot(l.x - n.pose[0], l.z - n.pose[2]) > 2.6 || !economy.take(uid)) return;
  goneFrom(`l:${uid}`);
  const it = l.item;
  if (SAY) log(`[npc ${n.id}] picked up ${it.id}`);
  if (it.id === ITEMS[n.w]?.weapon?.ammo) {
    n.rounds += it.qty;
    n.dry = false;
  } else if (it.id === n.m[0] && it.rounds) {
    n.rounds += it.rounds;
    n.dry = false;
  } else if (it.id === 'bandage' || it.id === 'rags') n.bandages += 1;
  else n.pack.push(it);
}

/** a place to lie up by a road: a few metres off its edge, in the open air, among trees if there are any */
export function lieSpot(n: Npc): { x: number; z: number } | null {
  for (let go = 0; go < 16; go++) {
    const a = rnd(0, Math.PI * 2), d = rnd(5, 90), x = n.pose[0] + Math.cos(a) * d, z = n.pose[2] + Math.sin(a) * d, road = ground.road(x, z);
    if (road < 5 || road > 22 || indoors(x, z) || (go < 8 && ground.cover(x, z) < 0.2)) continue;
    if (standAt(x, z, ground.height(x, z) + 0.3) !== null) return { x, z };
  }
  return null;
}

/** the way to the road from where it lies */
export function roadYaw(n: Npc) {
  let best = n.pose[3], bd = Infinity;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, x = n.pose[0] + Math.sin(a) * 6, z = n.pose[2] + Math.cos(a) * 6, d = ground.road(x, z);
    if (d < bd) (bd = d), (best = yawTo(n.pose[0], n.pose[2], x, z));
  }
  return best;
}

/** the way out of where it stands that it can see furthest along: a window, a doorway, a street; NaN where there is none */
export function lookOut(n: Npc): number {
  const o = eyeOf(n.pose), k0 = Math.floor(rnd(0, 12));
  for (const far of [40, 18]) {
    for (let k = 0; k < 12; k++) {
      const a = ((k + k0) / 12) * Math.PI * 2, x = o[0] + Math.sin(a) * far, z = o[2] + Math.cos(a) * far;
      if (clear(o, [x, ground.height(x, z) + 1.2, z], true)) return yawTo(o[0], o[2], x, z);
    }
  }
  return NaN;
}

/** One with no plan for a while, about a place it is at: to somewhere near, a stand, a window, something that lies there, and on. */
export function wander(n: Npc, now: number, dt: number, people: { pose: number[] }[]) {
  // (about its place: to somewhere near, a stand, and on)
  if (!n.to && now > n.waitUntil) {
    n.lie = false;
    n.lootUid = '';
    // (far from its place, toward it a stretch at a time)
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
