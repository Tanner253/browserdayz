// One of the server's survivors about a place with nobody to fight: where it comes to the map, what it picks up, a road it
// lies by, a window it looks out of.

import { ITEMS } from '../src/sim/items';
import { LOOT_BAG } from '../src/sim/items/build';
import { clients } from './players';
import { economy, log, world } from './index';
import { safe } from './camp';
import { goneFrom } from './searched';
import { indoors, openAir, standAt, straight } from './npc-walk';
import { clear, eyeOf, yawTo } from './npc-sight';
import { NPC, SAY, ground, npcs, pick, rnd, type Npc } from './npc-self';
import { ways } from './npc-legs';

/** a place for one to come to the map: in or by a named place, in the open, with nobody near and no trader's camp */
export function place(zone: number): { x: number; z: number; r: number } | null {
  const west = zone > 0 ? NPC.zones[zone - 1].to : -Infinity, east = zone >= 0 ? NPC.zones[zone].to : Infinity;
  const places = (world.places as { x: number; z: number; radius: number; name: string }[]).filter((q) => q.radius >= 25 && q.x >= west && q.x < east);
  if (!places.length) return null;
  for (let go = 0; go < 40; go++) {
    const q = pick(places), r = Math.min(90, q.radius), a = rnd(0, Math.PI * 2), d = rnd(0, r);
    const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d;
    if (x < west || x >= east || !ground.open(x, z, 0.7) || ground.roofed(x, z) || safe(x, z)) continue;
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
export function lootNear(n: Npc): { uid: string; x: number; z: number } | null {
  if (n.pack.length >= 6) return null;
  let best: { uid: string; x: number; z: number } | null = null, bd = 45;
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
