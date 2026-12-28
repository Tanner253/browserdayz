// Fishing (2026-12-27, the owner: "we need fishing and a fishing rod etc."), DayZ's way: a rod in the hands, a worm for
// its hook, a line thrown out on the water, and a wait. After a while the float goes under; struck in time the fish comes,
// struck late or not at all it is gone, now and then with the worm. A found rod throws further and holds its fish; one
// made of a branch and rope throws a few metres and loses some. Carp in the lakes, the swamp and the river; mackerel where
// the river meets the sea and comes up it with the tide (nobody gets nearer the sea than that).
//
// The rules here are the server's (server/fishing.ts) and, played alone, the game's own (src/game/fishing.ts): when the
// fish bites is known to whoever keeps the line and to nobody else until it does.

import { waterAt, type WaterHere, type Waters } from './water';

/** what is fished with: how far it throws (metres), and how many of the fish struck in time it lands */
export const RODS: Record<string, { reach: number; lands: number }> = {
  fishing_rod: { reach: 17, lands: 1 },
  stick_rod: { reach: 8.5, lands: 0.7 },
};

export const FISHING = {
  bait: 'worms',
  /** seconds from the float's landing to the bite: at the least, and at the most */
  wait: [9, 32] as [number, number],
  /** seconds the float is under, which is when to strike; and what more is allowed for a word's way to the server */
  under: 1.7,
  late: 0.45,
  /** a fish tries the worm before it takes it: how many times at the most, and how long before the bite the first and the last
   *  of them may be, seconds. Struck then, there is nothing on the hook and the line comes in */
  tries: 3,
  trying: [6.5, 1.3] as [number, number],
  /** how often a fish missed has taken the worm with it */
  robbed: 0.5,
  /** the water a float needs under it, metres */
  deep: 0.3,
  /** seconds from the throw to the float on the water, and from one throw to the next */
  flight: 0.9,
  /** how far from where they threw somebody may wander before the line comes in, metres */
  stray: 3,
  /** a river's surface no higher than this over the sea's is its mouth, where the sea's fish come up */
  tide: 1.4,
  /** what digs worms, and how many a digging finds */
  dig: 3,
};

/** the fish of a water */
export const fishOf = (w: Pick<WaterHere, 'kind' | 'surface'>, sea: number) => (w.kind === 'river' && w.surface <= sea + FISHING.tide ? 'fish_mackerel' : 'fish_carp');

/** A line out: where its float lies, where it was thrown from, and (its keeper's alone to know) when the fish bites. */
export interface Line {
  x: number;
  y: number;
  z: number;
  from: [number, number];
  rod: string;
  uid: string;
  fish: string;
  /** ms, as the keeper's own clock has them: each time the fish only tries the worm, then the bite and the end of it */
  tries: number[];
  bite: number;
  gone: number;
}

/**
 * A line thrown from (px, pz) to (x, z): the line, or why it cannot be. `ground` is the ground's height, `sea` the sea's.
 * @param slack how much further than the rod throws is let go (a server's, for the lateness of a player's word)
 */
export function cast(o: { rod: string; uid: string; x: number; z: number; px: number; py: number; pz: number; bait: number }, waters: Waters | undefined, ground: (x: number, z: number) => number, sea: number, now: number, roll: () => number = Math.random, slack = 0): Line | string {
  const rod = RODS[o.rod];
  if (!rod) return 'You need a fishing rod in your hands';
  if (o.bait < 1) return 'Nothing on the hook: dig up worms with a shovel or a knife';
  const w = waters && waterAt(waters, o.x, o.z, ground);
  if (!w || w.depth < FISHING.deep) return 'Cast it out on deeper water';
  if (Math.hypot(o.x - o.px, o.z - o.pz) > rod.reach + slack || Math.abs(o.py - w.surface) > 12) return 'Too far out for this rod';
  const [least, most] = FISHING.wait, bite = now + (FISHING.flight + least + (most - least) * roll()) * 1000;
  // (none one time in four: a float that always twitched first would be a bell)
  const n = Math.floor(roll() * (FISHING.tries + 1)), [first, last] = FISHING.trying, landed = now + (FISHING.flight + 1.5) * 1000;
  const tries = Array.from({ length: n }, () => bite - (last + (first - last) * roll()) * 1000).sort((a, b) => a - b).filter((t, i, all) => t > landed && (!i || t - all[i - 1] > 600));
  return { tries, x: o.x, y: w.surface, z: o.z, from: [o.px, o.pz], rod: o.rod, uid: o.uid, fish: fishOf(w, sea), bite, gone: bite + FISHING.under * 1000 };
}

/** whether somebody is still where they threw it from */
export const stillThere = (l: Line, x: number, z: number, slack = 0) => Math.hypot(x - l.from[0], z - l.from[1]) <= FISHING.stray + slack;

/**
 * The line brought in at `now`: 'early' with nothing on it and the worm still there, or a fish landed, or lost, and in
 * both the worm is or may be gone (`bait`: how many it cost).
 */
export function strike(l: Line, now: number, roll: () => number = Math.random, slack = 0): { fish: string | null; bait: 0 | 1; early?: true } {
  if (now < l.bite) return { fish: null, bait: 0, early: true };
  if (now <= l.gone + slack * 1000 && roll() < RODS[l.rod].lands) return { fish: l.fish, bait: 1 };
  return { fish: null, bait: roll() < FISHING.robbed ? 1 : 0 };
}
