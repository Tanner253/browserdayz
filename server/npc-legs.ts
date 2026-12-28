// How one of the server's survivors gets about: a step, the way round what is in it, and its turning.

import { F_AIM, F_CROUCH, F_GROUND, F_SPRINT } from '../src/net/protocol';
import { LEGS, stride, turned } from '../src/sim/legs';
import { log } from './index';
import { ROUTES, seek, stepTo } from './npc-walk';
import { wrap } from './npc-sight';
import { SAY, spotOf, type Npc } from './npc-self';

/** the places on a floor above whose stairs have been looked for from under them */
const climbed = new WeakSet<object>();

/** squares that may still be looked at this tick for ways, by all of them together, so that no tick is long */
export const ways = { a_tick: 24, left: 0 };
/** where no way was found to, from about where, and until when that is taken for so: one of them looked twenty-nine times for a way to one spot */
const noWay = new Map<string, { x: number; z: number; until: number }>();
const spot = (to: { x: number; z: number; y?: number }) => `${Math.round(to.x)},${Math.round(to.z)},${Math.round((to.y ?? 0) / 2)}`;

/**
 * A step toward where it is going: straight at it, aside round what is in the way, and by a way found through the
 * map's walls where that fails (a doorway, a corner). False when it is there or cannot get there.
 */
export function step(n: Npc, dt: number): boolean {
  if (!n.to) return false;
  const now = Date.now(), at = spotOf(n);
  if (n.wayFor !== n.to) {
    n.wayFor = n.to;
    n.way = [];
    n.wayAt = 0;
    n.search = null;
    n.tries = 0;
    n.progD = Infinity;
    n.progAt = now;
  }
  const end = Math.hypot(n.to.x - at.x, n.to.z - at.z);
  if (n.search) return sought(n, end, now);
  // (on another floor: it walks to under it as to anywhere, and from there only a way found, by the stairs, gets it up)
  const up = n.to.y !== undefined && Math.abs(n.to.y - at.y) > 1.2, climb = up && end < 1.5;
  if (end < 0.5 && !up) return false;
  while (n.way.length && Math.hypot(n.way[0].x - at.x, n.way[0].z - at.z) < 0.4) {
    n.way.shift();
    n.progAt = now;
  }
  if (!n.way.length && end < n.progD - 1) {
    n.progD = end;
    n.progAt = now;
  }
  const stuck = now - n.progAt > (n.way.length ? 4000 : 2500);
  const goal = n.way[0] ?? n.to, want = Math.atan2(goal.x - at.x, goal.z - at.z), off = Math.hypot(goal.x - at.x, goal.z - at.z);
  stride(n, want, n.pace, n.way.length > 1 ? Infinity : off, off < 0.9, dt);
  const far = Math.min(off, n.v * dt);
  // (the way its legs have come round to; straight there, if that is into something; then aside)
  if (!stuck && (!climb || n.way.length)) for (const a of [n.bear, ...(n.way.length ? [0, 0.5, -0.5] : [0, 0.6, -0.6, 1.2, -1.2]).map((t) => want + t)]) {
    const s = stepTo(at, at.x + Math.sin(a) * far, at.z + Math.cos(a) * far, false);
    // (and room for a body half a metre on: it does not walk its face into a wall)
    if (!s || (far < 0.55 && Math.hypot(goal.x - at.x, goal.z - at.z) > 0.6 && !stepTo(at, at.x + Math.sin(a) * 0.55, at.z + Math.cos(a) * 0.55))) continue;
    n.pose[0] = s.x;
    n.pose[1] = s.y;
    n.pose[2] = s.z;
    n.vx = (Math.sin(a) * far) / dt;
    n.vz = (Math.cos(a) * far) / dt;
    // (turned aside by something in the way, more than a stride bends: it has checked its pace for it)
    if (Math.abs(wrap(a - n.bear)) > 0.7) n.v = Math.min(n.v, 1.5);
    n.bear = a;
    n.went = true;
    return true;
  }
  n.vx = n.vz = 0;
  n.way = [];
  const first = climb && !climbed.has(n.to);
  if (end > 70) return false;
  // (a way it was on and lost a step of: it stands until it may look again, a few times over, before it gives it up)
  if (now < n.wayAt && !first) return n.tries > 0 && n.tries < 4;
  n.wayAt = now + 3000;
  n.tries++;
  if (climb) climbed.add(n.to);
  const none = noWay.get(spot(n.to));
  if (none && now < none.until && Math.hypot(none.x - at.x, none.z - at.z) < 6) return false;
  n.search = seek(at, climb ? n.to : { x: n.to.x, z: n.to.z }, climb ? 1200 : 450);
  return sought(n, end, now);
}

/** its way looked for a little further: it stands meanwhile, half a second as a rule */
function sought(n: Npc, end: number, now: number): boolean {
  n.vx = n.vz = 0;
  n.progAt = now;
  if (ways.left <= 0) return true;
  const had = n.search!.looked, way = n.search!.more(ways.left);
  ways.left -= n.search!.looked - had;
  if (way === undefined) return true;
  n.search = null;
  if (SAY) log(`[npc ${n.id}] a way of ${way ? way.length : 'none'} to ${Math.round(end)} m off (${ROUTES.n} ways, ${Math.round(ROUTES.cells / ROUTES.n)} squares and ${(ROUTES.ms / ROUTES.n).toFixed(1)} ms each, ${ROUTES.none} none)`);
  if (!way) {
    if (noWay.size > 500) noWay.clear();
    noWay.set(spot(n.to!), { x: n.pose[0], z: n.pose[2], until: now + 45000 });
    return false;
  }
  n.way = way;
  return true;
}

export const face = (n: Npc, yaw: number, dt: number, rate = 7) => {
  n.pose[3] = turned(n, n.pose[3], yaw, rate, dt);
};

/** the tick's last word on each: one that has taken no step pulls up over a stride, and its sights come up or down in time */
export const eased = (n: Npc, dt: number) => {
  if (!n.went && n.v > 0) {
    n.v = Math.max(0, n.v - LEGS.down * dt);
    const s = n.v > 0.2 ? stepTo(spotOf(n), n.pose[0] + Math.sin(n.bear) * n.v * dt, n.pose[2] + Math.cos(n.bear) * n.v * dt) : null;
    if (s) (n.pose[0] = s.x), (n.pose[1] = s.y), (n.pose[2] = s.z);
    else n.v = 0;
  }
  n.went = false;
  n.looks += (n.pose[4] - n.looks) * (1 - Math.exp(-9 * dt));
};

export const flagsOf = (n: Npc, moving: boolean, aim: boolean, crouch: boolean) => F_GROUND | (aim ? F_AIM : 0) | (crouch ? F_CROUCH : 0) | (moving && n.pace > 5 ? F_SPRINT : 0);
