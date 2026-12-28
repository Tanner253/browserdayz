// The way over the map from one place to another, for a party of the server's survivors (2026-12-28): hundreds of metres
// of it, round ridges, water and houses, along the road or the wood's edge, whichever they go by. Squares of ten metres,
// not the 0.75 m that npc-walk.ts finds a doorway by, and looked for a few squares a tick, so that no tick is long:
// feeling the way forty metres at a time, parties stood at the foot of a ridge until they gave the place up.

import { indoors } from './npc-walk';
import { barred } from './npc-plans';
import { ground } from './npc-self';

export type By = 'road' | 'wood' | 'any';
export interface Road {
  x: number;
  z: number;
  /** still being looked for; looked for and there is none; and the places on it still to come, the last of them the end */
  open: boolean;
  none: boolean;
  way: { x: number; z: number }[];
}

const CELL = 10, MOST = 5000, STEEP = 0.9;
/** squares opened a tick, for all the parties together */
export const ROADS = { a_tick: 60, opened: 0, found: 0, none: 0 };

interface Square { x: number; z: number; ok: boolean; road: number; cover: number }
const squares = new Map<number, Square>();
const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
const fit = (x: number, z: number) => ground.open(x, z, STEEP) && !indoors(x, z);
/** a square as the map has it, asked once: somewhere in it to stand, and how near the road and how deep in the trees that is */
function square(i: number, j: number): Square {
  const k = key(i, j), had = squares.get(k);
  if (had) return had;
  const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
  let s: Square = { x: cx, z: cz, ok: false, road: 99, cover: 0 };
  for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
    if (!fit(cx + a, cz + b)) continue;
    s = { x: cx + a, z: cz + b, ok: true, road: ground.road(cx + a, cz + b), cover: ground.cover(cx + a, cz + b) };
    break;
  }
  squares.set(k, s);
  return s;
}
/** nothing wide across the line between two places: a trunk is gone round, a house or a cliff is not */
function between(a: { x: number; z: number }, b: { x: number; z: number }) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 2.5);
  let shut = 0;
  for (let k = 1; k < n; k++) {
    if (fit(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) shut = 0;
    else if (++shut > 1) return false;
  }
  return true;
}

interface Node { i: number; j: number; at: { x: number; z: number }; g: number; f: number; back: Node | null; shut: boolean }
interface Search { road: Road; by: By; near: number; heap: Node[]; nodes: Map<number, Node>; opened: number; from: { x: number; z: number } }
const queue: Search[] = [];

const push = (h: Node[], n: Node) => {
  let k = h.push(n) - 1;
  for (; k > 0 && h[(k - 1) >> 1].f > n.f; k = (k - 1) >> 1) h[k] = h[(k - 1) >> 1];
  h[k] = n;
};
const pop = (h: Node[]) => {
  const top = h[0], n = h.pop()!;
  if (!h.length) return top;
  let k = 0;
  for (;;) {
    let c = k * 2 + 1;
    if (c >= h.length) break;
    if (c + 1 < h.length && h[c + 1].f < h[c].f) c++;
    if (h[c].f >= n.f) break;
    (h[k] = h[c]), (k = c);
  }
  h[k] = n;
  return top;
};
const dear = (s: Square, by: By) => (by === 'road' ? (s.road < 4 ? 0.5 : s.road < 10 ? 0.85 : 1.15) : by === 'wood' ? (s.road < 8 ? 1.7 : s.cover > 0.25 ? 0.65 : 1) : 1);

/** Asked for: it is there some ticks later (`open` until then). `near`: how near the place is there, as many have a house on the very middle of them. */
export function roadTo(from: { x: number; z: number }, x: number, z: number, by: By, near = 13): Road {
  const road: Road = { x, z, open: true, none: false, way: [] }, i = Math.floor(from.x / CELL), j = Math.floor(from.z / CELL);
  const first: Node = { i, j, at: { x: from.x, z: from.z }, g: 0, f: 0, back: null, shut: false };
  queue.push({ road, by, near, heap: [first], nodes: new Map([[key(i, j), first]]), opened: 0, from });
  return road;
}

function done(s: Search, end: Node | null) {
  s.road.open = false;
  queue.shift();
  if (!end) {
    ROADS.none++;
    s.road.none = true;
    return;
  }
  ROADS.found++;
  const l: { x: number; z: number }[] = s.near > 13 ? [] : [{ x: s.road.x, z: s.road.z }];
  for (let n: Node | null = end; n?.back; n = n.back) l.unshift(n.at);
  // (the squares' own corners taken off it, but on a road, whose bends are the road's)
  const out = s.road.way;
  for (let k = 0, at: { x: number; z: number } = s.from; k < l.length; k++) {
    const far = l[k + 1], on = s.by === 'road' && ground.road(l[k].x, l[k].z) < 4;
    if (far && k + 2 < l.length && !on && Math.hypot(far.x - at.x, far.z - at.z) < 30 && between(at, far)) continue;
    out.push((at = l[k]));
  }
}

/** A few more squares of whichever was asked for first (server/npcs.ts, every tick). */
export function roadsTick() {
  for (let left = ROADS.a_tick; left > 0 && queue.length; left--) {
    const s = queue[0], { x, z } = s.road;
    if (!s.heap.length || s.opened++ > MOST) {
      done(s, null);
      continue;
    }
    const cur = pop(s.heap);
    if (cur.shut) continue;
    cur.shut = true;
    ROADS.opened++;
    if (Math.hypot(cur.at.x - x, cur.at.z - z) < s.near) {
      done(s, cur);
      continue;
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const i = cur.i + a, j = cur.j + b, k = key(i, j), had = s.nodes.get(k), q = square(i, j);
      if (had?.shut || !q.ok) continue;
      const g = cur.g + Math.hypot(q.x - cur.at.x, q.z - cur.at.z) * dear(q, s.by);
      if (had && had.g <= g) continue;
      // (out of a house by its door, which is npc-walk.ts's to find)
      if (barred(q.x, q.z, s.from) || (cur.back && !between(cur.at, q))) continue;
      const n: Node = { i, j, at: { x: q.x, z: q.z }, g, f: g + Math.hypot(x - q.x, z - q.z) * 0.75, back: cur, shut: false };
      if (had) had.shut = true;
      s.nodes.set(k, n);
      push(s.heap, n);
    }
  }
}
