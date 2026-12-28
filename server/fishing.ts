// The server: fishing (2026-12-27; the rules are src/sim/fishing.ts). A game says where it throws its line; the server
// looks at the rod in the hands, the worms in the pockets and the water there, and keeps the line. When the fish bites is
// the server's alone to know: it says so when it does, and what is struck is judged by its own clock. One line to a
// player, and the next no sooner than the last has flown. The worm is taken when a fish has had it, the fish goes into
// the pockets, the rod wears by a fish landed; those near see the float and hear it.

import { FISHING, RODS, cast, stillThere, strike, type Line } from '../src/sim/fishing';
import { SEA_LEVEL } from '../src/world/worldgen/places';
import type { C2S } from '../src/net/protocol';
import { broadcastNear, clients, send, type Client } from './players';
import { things, world } from './index';
import { pay } from './build';
import { give } from './craft';
import { ruined, tool, use } from './gather';

/** how far off a line and its float are told of */
const SEEN = 90;
const lines = new Map<Client, { line: Line; bite: NodeJS.Timeout; gone?: NodeJS.Timeout; tries: NodeJS.Timeout[] }>();
/** when each last threw, ms */
const threw = new WeakMap<Client, number>();

const worms = (c: Client) => [...things(c.inv)].reduce((n, it) => n + (it.id === FISHING.bait ? it.qty : 0), 0);
const ground = (x: number, z: number) => world.groundAt(x, z);

/** the line in, with what came on it (nothing said to a player who is gone) */
function end(c: Client, fish: string | null, why?: string) {
  const l = lines.get(c);
  if (!l) return;
  clearTimeout(l.bite);
  clearTimeout(l.gone);
  for (const t of l.tries) clearTimeout(t);
  lines.delete(c);
  broadcastNear({ t: 'line', by: c.id, k: 'in', ...(fish ? { fish } : {}) }, l.line.x, l.line.z, SEEN, c);
  send(c, { t: 'line', by: c.id, k: 'in', ...(fish ? { fish } : {}), ...(why ? { why } : {}) });
}

/** still at it: alive, where they threw from, the same rod in the hands */
const atIt = (c: Client, l: Line) => clients.get(c.id) === c && c.alive && c.w === l.rod && stillThere(l, c.pose[0], c.pose[2], 1);

export function castLine(c: Client, m: Extract<C2S, { t: 'cast' }>) {
  if (!c.alive || !Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
  const now = Date.now(), it = tool(c, m.u, RODS as unknown as Record<string, number>);
  if (now - (threw.get(c) ?? 0) < FISHING.flight * 1000) return;
  end(c, null);
  const no = (why: string) => send(c, { t: 'line', by: c.id, k: 'in', why });
  if (!it) return void no('You need a fishing rod in your hands');
  if (ruined(c, it)) return void no('');
  const l = cast({ rod: it.id, uid: it.uid, x: m.x, z: m.z, px: c.pose[0], py: c.pose[1], pz: c.pose[2], bait: worms(c) }, world.water, ground, SEA_LEVEL, now, Math.random, 1.5);
  if (typeof l === 'string') return void no(l);
  threw.set(c, now);
  // (the float twitches at each try, and those near see it: a fish at the hook, and nothing yet to strike)
  const tries = l.tries.map((t) => setTimeout(() => lines.get(c)?.line === l && worms(c) > 0 && broadcastNear({ t: 'line', by: c.id, k: 'try' }, l.x, l.z, SEEN), t - now));
  lines.set(c, { line: l, bite: setTimeout(() => bites(c, l), l.bite - now), tries });
  broadcastNear({ t: 'line', by: c.id, k: 'out', p: [l.x, l.y, l.z] }, l.x, l.z, SEEN);
}

function bites(c: Client, l: Line) {
  const q = lines.get(c);
  if (!q || q.line !== l) return;
  // (walked off, the rod put away, or the worms dropped since: nothing is on the hook to bite)
  if (!atIt(c, l) || worms(c) < 1) return end(c, null, 'The line has come in');
  broadcastNear({ t: 'line', by: c.id, k: 'bite' }, l.x, l.z, SEEN);
  q.gone = setTimeout(() => lines.get(c)?.line === l && finish(c, l, l.gone + 10_000), l.gone - l.bite + FISHING.late * 1000 + 50);
}

/** brought in, or let go too long: what came of it */
function finish(c: Client, l: Line, now: number) {
  const r = strike(l, now, Math.random, FISHING.late);
  if (r.bait && worms(c) > 0) pay(c, { [FISHING.bait]: 1 });
  if (r.fish) {
    const it = [...things(c.inv)].find((q) => q.uid === l.uid);
    if (it) use(c, it);
    give(c, r.fish, 1);
  }
  end(c, r.fish, r.early || r.fish ? undefined : r.bait ? 'It got away, and took the worm' : 'It got away');
}

export function reelIn(c: Client) {
  const q = lines.get(c);
  if (!q) return;
  if (!atIt(c, q.line)) return end(c, null, 'The line has come in');
  finish(c, q.line, Date.now());
}
