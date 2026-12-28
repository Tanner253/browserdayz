// A buried stash whose ground the new map has put something on. The owner, 2026-10-23: "we cannot change the map around
// user stashes, or risk making them unreachable"; and 2026-12-28, asked for the list of them before a release with new
// towns in it: "why dont you just run it on the live server?". So the server that comes up looks for itself: a stash
// kept from the map before is set at the new ground's height (keep.ts), and one that nobody could stand over and dig up
// any more, under a house, in a wall or a rock, or in deep water, is moved to the nearest open ground. What is in it is
// not touched, and where any of them lies is never said (stash-sight.ts), only how many.

import { waterAt, type Waters } from '../src/sim/water';
import { roundClear } from './walls';

export interface Lay { x: number; y: number; z: number }
export interface Land { groundAt: (x: number, z: number) => number; water?: Waters }

/** how far round a place there has to be room to stand and dig, metres; how deep a water may lie over it; how far off a new place is looked for */
const ROOM = 0.9, DEEP = 0.8, FAR = 80;

/** whether somebody could stand at a place in the open and dig */
export function canDig(w: Land, x: number, z: number, clear = roundClear): boolean {
  const y = w.groundAt(x, z), over = w.water ? waterAt(w.water, x, z, w.groundAt) : null;
  if (over && over.depth > DEEP) return false;
  // (nothing over it: no floor, no roof)
  if (!clear([x, y + 0.25, z], [x, y + 9, z])) return false;
  for (const up of [0.45, 1.3]) for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, px = x + Math.cos(a) * ROOM, pz = z + Math.sin(a) * ROOM;
    // (both ways: a side of a wall that faces away stops nothing)
    const from: [number, number, number] = [x, y + up, z], to: [number, number, number] = [px, Math.max(y, w.groundAt(px, pz)) + up, pz];
    if (!clear(from, to) || !clear(to, from)) return false;
  }
  return true;
}

/** the nearest place to one where it can be dug up, itself if it still can be; null: none within FAR */
export function digSpot(w: Land, x: number, z: number, clear = roundClear): Lay | null {
  if (canDig(w, x, z, clear)) return { x, y: w.groundAt(x, z), z };
  for (let r = 1; r <= FAR; r++) for (let k = 0, n = Math.max(8, r * 4); k < n; k++) {
    const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    // (a step further than it needs: not hard against what it was moved out from)
    if (canDig(w, px, pz, clear) && canDig(w, px + Math.cos(a), pz + Math.sin(a), clear)) return { x: px, y: w.groundAt(px, pz), z: pz };
  }
  return null;
}

/** Every buried stash that cannot be reached any more, moved to where it can. @returns how many were looked at, moved, and could not be helped */
export function settleStashes(boxes: Iterable<{ kind: string; buried?: boolean } & Lay>, w: Land, clear = roundClear) {
  const out = { looked: 0, moved: 0, stuck: 0 };
  for (const b of boxes) {
    if (b.kind !== 'stash' || !b.buried) continue;
    out.looked++;
    const at = digSpot(w, b.x, b.z, clear);
    if (!at) out.stuck++;
    else if (at.x !== b.x || at.z !== b.z) Object.assign(b, at), out.moved++;
  }
  return out;
}
